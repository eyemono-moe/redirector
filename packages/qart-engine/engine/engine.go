// Copyright 2022 The Go Authors. All rights reserved.
// Use of this source code is governed by a BSD-style
// license that can be found in the LICENSE file.

// Package engine は、符号誤りを含まないままデザインに似せたQRコードを生成する。
//
// rsc.io/qr/qart (package main のため import できない) の Image.Encode を、
// 画像の読み込みやDOM操作から切り離して移植したもの。
// 原理は https://research.swtch.com/qart を参照。
package engine // import "github.com/eyemono-moe/redirector/packages/qart-engine/engine"

import (
	"bytes"
	"errors"
	"fmt"
	"math/rand"
	"sort"
	"strings"

	"rsc.io/qr/coding"
	"rsc.io/qr/gf256"
)

// デザインの各モジュールの希望値。
const (
	Unspecified int8 = -1
	White       int8 = 0
	Black       int8 = 1
)

// Control は各モジュールをデザインのために操作できたかどうかを表す。
type Control = byte

const (
	ControlFunction   Control = 0 // 機能パターンなど、データを持たないモジュール
	ControlFixed      Control = 1 // URLやヘッダーなど、値が決まっているモジュール
	ControlFree       Control = 2 // 可変領域だが、デザインのためには確定させていないモジュール
	ControlControlled Control = 3 // デザインの希望値に確定させたモジュール
)

var (
	// ErrCapacity は、URLが指定のVersionと誤り訂正レベルに収まらないことを表す。
	ErrCapacity = errors.New("URL does not fit in the selected version and error correction level")
	// ErrInvalidArgument は、入力が不正であることを表す。
	ErrInvalidArgument = errors.New("invalid argument")
)

type Params struct {
	URL     string // フラグメントを含まないURL
	Version int
	Level   coding.Level
	Mask    int
	Seed    int64
	Target  []int8 // 行優先で size*size 個の希望値
}

type Result struct {
	Payload string // 実際に符号化した文字列 (URL + "#" + 数字列)
	Size    int
	Modules []byte    // 行優先。1が黒
	Control []Control // 行優先
}

// module はデータビットまたは誤り訂正ビットを置くモジュールの情報。
type module struct {
	index    int // Target, Modules での位置
	inverted bool
	control  Control
	// mustBeZero は、数値モードの3桁が1000以上にならないようビットを0に固定することを表す。
	mustBeZero bool
}

// Generate はデザインに似せたQRコードを生成する。
//
// 選ぶのは符号化するデータだけで、完成したモジュールは上書きしない。
// そのため、再現できないモジュールはデザインと異なるまま残る。
func Generate(p Params) (*Result, error) {
	if p.URL == "" || strings.Contains(p.URL, "#") {
		return nil, fmt.Errorf("%w: URL must be non-empty and must not have a fragment", ErrInvalidArgument)
	}
	if p.Version < coding.MinVersion || p.Version > coding.MaxVersion {
		return nil, fmt.Errorf("%w: version %d", ErrInvalidArgument, p.Version)
	}
	if p.Level < coding.L || p.Level > coding.H {
		return nil, fmt.Errorf("%w: level %d", ErrInvalidArgument, p.Level)
	}
	if p.Mask < 0 || p.Mask > 7 {
		return nil, fmt.Errorf("%w: mask %d", ErrInvalidArgument, p.Mask)
	}
	plan, err := coding.NewPlan(coding.Version(p.Version), p.Level, coding.Mask(p.Mask))
	if err != nil {
		return nil, err
	}
	size := len(plan.Pixel)
	if len(p.Target) != size*size {
		return nil, fmt.Errorf("%w: target has %d modules, want %d", ErrInvalidArgument, len(p.Target), size*size)
	}

	prefix := p.URL + "#"
	var header coding.Bits
	coding.String(prefix).Encode(&header, plan.Version)
	coding.Num("").Encode(&header, plan.Version)
	// 可変領域は [numStart, numStart+groups*10)。10ビットで3桁の数字を表す。
	numStart := header.Bits()
	groups := (plan.DataBytes*8 - numStart) / 10
	if plan.DataBytes*8 < numStart || groups < 1 {
		return nil, ErrCapacity
	}

	modules := make([]module, (plan.DataBytes+plan.CheckBytes)*8)
	for y, row := range plan.Pixel {
		for x, pix := range row {
			if isCodeword(pix) {
				modules[pix.Offset()] = module{index: y*size + x, inverted: pix&coding.Invert != 0}
			}
		}
	}

	rng := rand.New(rand.NewSource(p.Seed))
	initial := make([]byte, groups*3)
	for i := range initial {
		initial[i] = byte('0' + rng.Intn(10))
	}
	initialData := encodeData(plan, prefix, initial)

	// 1000以上になった組があれば該当ビットを0に固定してやり直す。
	// 固定済みの組は二度と1000以上にならないので、高々groups回で終わる。
	var digits []byte
	var data []byte
	for {
		data = bytes.Clone(initialData)
		fitTarget(plan, data, numStart, numStart+groups*10, modules, p.Target, rng)
		var overflow []int
		digits, overflow = readDigits(data, numStart, groups)
		if len(overflow) == 0 {
			break
		}
		for _, g := range overflow {
			// 1000以上なら上位5ビットはすべて1なので、64の位を落とせば必ず1000未満になる。
			modules[numStart+g*10+3].mustBeZero = true
		}
	}

	// 選んだ数字列を通常の手順で符号化し直し、同じデータになることを確かめる。
	if !bytes.Equal(encodeData(plan, prefix, digits), data) {
		return nil, errors.New("internal error: re-encoded data does not match")
	}
	code, err := plan.Encode(coding.String(prefix), coding.Num(digits))
	if err != nil {
		return nil, err
	}

	r := &Result{
		Payload: prefix + string(digits),
		Size:    size,
		Modules: make([]byte, size*size),
		Control: make([]Control, size*size),
	}
	for y := range size {
		for x := range size {
			if code.Black(x, y) {
				r.Modules[y*size+x] = 1
			}
		}
	}
	for _, m := range modules {
		r.Control[m.index] = m.control
	}
	return r, nil
}

func bitAt(p []byte, i int) byte {
	return p[i/8] >> (7 - i%8) & 1
}

func isCodeword(pix coding.Pixel) bool {
	return pix.Role() == coding.Data || pix.Role() == coding.Check
}

// encodeData は誤り訂正コードワードを除いたデータコードワードを返す。
func encodeData(plan *coding.Plan, prefix string, digits []byte) []byte {
	var b coding.Bits
	coding.String(prefix).Encode(&b, plan.Version)
	coding.Num(digits).Encode(&b, plan.Version)
	b.AddCheckBytes(plan.Version, plan.Level)
	return b.Bytes()[:plan.DataBytes]
}

// fitTarget はdataの [editStart, editEnd) のビットをtargetに近づくように書き換える。
func fitTarget(plan *coding.Plan, data []byte, editStart, editEnd int, modules []module, target []int8, rng *rand.Rand) {
	checkBytes := plan.CheckBytes / plan.Blocks
	shortBytes := plan.DataBytes / plan.Blocks
	longBlocks := plan.DataBytes % plan.Blocks
	rs := gf256.NewRSEncoder(coding.Field, checkBytes)

	type candidate struct {
		bit      int // ブロック内のビット位置
		module   *module
		priority int
	}

	dataStart := 0 // ブロック先頭のバイト位置
	for n := range plan.Blocks {
		dataBytes := shortBytes
		if n >= plan.Blocks-longBlocks {
			dataBytes++
		}
		blockData := data[dataStart : dataStart+dataBytes]
		block := newBitBlock(blockData, checkBytes, rs)

		var candidates []candidate
		add := func(bit int, m *module) {
			m.control = ControlFree
			switch {
			case m.mustBeZero:
				candidates = append(candidates, candidate{bit, m, 1 << 30})
			case target[m.index] != Unspecified:
				priority := rng.Intn(1 << 28)
				if isOutline(target, len(plan.Pixel), m.index) {
					priority += 1 << 28
				}
				candidates = append(candidates, candidate{bit, m, priority})
			}
		}

		for bit := range dataBytes * 8 {
			offset := dataStart*8 + bit
			m := &modules[offset]
			if offset < editStart || offset >= editEnd {
				block.freeze(bit)
				m.control = ControlFixed
				continue
			}
			add(bit, m)
		}
		hasFreedom := len(block.rows) > 0
		for bit := range checkBytes * 8 {
			m := &modules[(plan.DataBytes+n*checkBytes)*8+bit]
			if !hasFreedom {
				m.control = ControlFixed
				continue
			}
			add(dataBytes*8+bit, m)
		}

		sort.SliceStable(candidates, func(i, j int) bool {
			return candidates[i].priority > candidates[j].priority
		})
		for _, c := range candidates {
			if c.module.mustBeZero {
				block.set(c.bit, 0)
				continue
			}
			v := byte(target[c.module.index])
			if c.module.inverted {
				v ^= 1
			}
			if block.set(c.bit, v) {
				c.module.control = ControlControlled
			}
		}

		block.copyData(blockData)
		dataStart += dataBytes
	}
}

// isOutline は、周囲8モジュールに反対の色が指定されているかどうかを返す。
//
// 自由度は全モジュールを揃えるには足りないことが多い。
// 輪郭を先に確定させると、不一致が背景や塗りの内側に寄り、同じ一致率でも形を読み取りやすい。
func isOutline(target []int8, size, index int) bool {
	x, y := index%size, index/size
	for ny := max(y-1, 0); ny <= min(y+1, size-1); ny++ {
		for nx := max(x-1, 0); nx <= min(x+1, size-1); nx++ {
			if target[ny*size+nx] == 1-target[index] {
				return true
			}
		}
	}
	return false
}

// readDigits は可変領域を数字列として読み、1000以上になった組の番号も返す。
func readDigits(data []byte, start, groups int) (digits []byte, overflow []int) {
	digits = make([]byte, 0, groups*3)
	for g := range groups {
		v := 0
		for i := range 10 {
			v = v<<1 | int(bitAt(data, start+g*10+i))
		}
		if v >= 1000 {
			overflow = append(overflow, g)
			continue
		}
		digits = append(digits, byte('0'+v/100), byte('0'+v/10%10), byte('0'+v%10))
	}
	return digits, overflow
}
