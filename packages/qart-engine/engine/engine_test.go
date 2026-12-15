package engine

import (
	"bytes"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"testing"

	"rsc.io/qr/coding"
)

const testURL = "https://q.eyemono.moe/r/card"

func blankTarget(version int) []int8 {
	size := 17 + version*4
	t := make([]int8, size*size)
	for i := range t {
		t[i] = Unspecified
	}
	return t
}

// checkerTarget は中央付近の帯に市松模様を希望する。
func checkerTarget(version int) []int8 {
	size := 17 + version*4
	t := blankTarget(version)
	for y := 9; y < size-9; y++ {
		for x := 8; x < size; x++ {
			t[y*size+x] = int8((x/2 + y/2) % 2)
		}
	}
	return t
}

func TestGenerateAllSettings(t *testing.T) {
	payload := regexp.MustCompile("^" + regexp.QuoteMeta(testURL) + `#(\d{3})+$`)
	for version := 2; version <= 10; version++ {
		for level := coding.L; level <= coding.H; level++ {
			for mask := range 8 {
				t.Run(fmt.Sprintf("v%d-%v-mask%d", version, level, mask), func(t *testing.T) {
					target := checkerTarget(version)
					r, err := Generate(Params{testURL, version, level, mask, 1, target})
					if errors.Is(err, ErrCapacity) {
						if bits := coding.Version(version).DataBytes(level) * 8; bits >= 4+16+8*(len(testURL)+1)+4+12+10 {
							t.Fatalf("capacity error although %d bits are available", bits)
						}
						return
					}
					if err != nil {
						t.Fatal(err)
					}
					if !payload.MatchString(r.Payload) {
						t.Errorf("unexpected payload %q", r.Payload)
					}
					if r.Size != 17+version*4 {
						t.Errorf("size = %d", r.Size)
					}
					for i, c := range r.Control {
						if c == ControlControlled && int8(r.Modules[i]) != target[i] {
							t.Fatalf("controlled module %d does not match the target", i)
						}
					}
				})
			}
		}
	}
}

// 全モジュールを黒または白にすると、数値の組が1000以上になりやすい。
func TestGenerateAvoidsNumericOverflow(t *testing.T) {
	for _, color := range []int8{White, Black} {
		for mask := range 8 {
			target := blankTarget(6)
			for i := range target {
				target[i] = color
			}
			if _, err := Generate(Params{testURL, 6, coding.L, mask, 1, target}); err != nil {
				t.Errorf("color %d mask %d: %v", color, mask, err)
			}
		}
	}
}

// 自由度が足りないとき、不一致は輪郭よりも背景に多く残る。
func TestGeneratePrefersOutline(t *testing.T) {
	const version = 5
	size := 17 + version*4
	target := blankTarget(version)
	for y := 9; y < size-9; y++ {
		for x := range size {
			target[y*size+x] = White
			if x%6 == 3 {
				target[y*size+x] = Black
			}
		}
	}
	var missed, total [2]float64 // 背景, 輪郭
	for mask := range 8 {
		r, err := Generate(Params{testURL, version, coding.L, mask, 1, target})
		if err != nil {
			t.Fatal(err)
		}
		for i, want := range target {
			if want == Unspecified || r.Control[i] == ControlFunction || r.Control[i] == ControlFixed {
				continue
			}
			kind := 0
			if isOutline(target, size, i) {
				kind = 1
			}
			total[kind]++
			if int8(r.Modules[i]) != want {
				missed[kind]++
			}
		}
	}
	if background, outline := missed[0]/total[0], missed[1]/total[1]; outline >= background/2 {
		t.Errorf("mismatch rate: outline %.3f, background %.3f", outline, background)
	}
}

func TestGenerateIsDeterministic(t *testing.T) {
	gen := func(seed int64) *Result {
		r, err := Generate(Params{testURL, 5, coding.L, 3, seed, checkerTarget(5)})
		if err != nil {
			t.Fatal(err)
		}
		return r
	}
	a, b, c := gen(1), gen(1), gen(2)
	if !bytes.Equal(a.Modules, b.Modules) || a.Payload != b.Payload {
		t.Error("same seed produced different codes")
	}
	if bytes.Equal(a.Modules, c.Modules) {
		t.Error("different seeds produced the same code")
	}
}

func TestGenerateWithoutDesign(t *testing.T) {
	r, err := Generate(Params{testURL, 4, coding.M, 0, 1, blankTarget(4)})
	if err != nil {
		t.Fatal(err)
	}
	if bytes.IndexByte(r.Control, ControlControlled) >= 0 {
		t.Error("no module should be controlled without a design")
	}
}

func TestGenerateErrors(t *testing.T) {
	long := testURL + strings.Repeat("a", 100)
	tests := []struct {
		name   string
		params Params
		want   error
	}{
		{"too long", Params{long, 5, coding.L, 0, 1, blankTarget(5)}, ErrCapacity},
		{"fragment", Params{testURL + "#a", 5, coding.L, 0, 1, blankTarget(5)}, ErrInvalidArgument},
		{"empty URL", Params{"", 5, coding.L, 0, 1, blankTarget(5)}, ErrInvalidArgument},
		{"version", Params{testURL, 41, coding.L, 0, 1, blankTarget(5)}, ErrInvalidArgument},
		{"level", Params{testURL, 5, coding.Level(4), 0, 1, blankTarget(5)}, ErrInvalidArgument},
		{"mask", Params{testURL, 5, coding.L, 8, 1, blankTarget(5)}, ErrInvalidArgument},
		{"target size", Params{testURL, 5, coding.L, 0, 1, blankTarget(6)}, ErrInvalidArgument},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if _, err := Generate(tt.params); !errors.Is(err, tt.want) {
				t.Errorf("err = %v, want %v", err, tt.want)
			}
		})
	}
}
