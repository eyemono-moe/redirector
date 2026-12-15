//go:build js && wasm

// wasm はQArtエンジンをJavaScriptから呼び出せるようにする。
//
// 起動すると globalThis.__qartGenerate を登録する。呼び出し側の型定義は
// packages/dashboard/src/features/qr-studio/engine/qart-wasm.ts にある。
package main

import (
	"errors"
	"fmt"
	"syscall/js"

	"github.com/eyemono-moe/redirector/packages/qart-engine/engine"
	"rsc.io/qr/coding"
)

func main() {
	js.Global().Set("__qartGenerate", js.FuncOf(generate))
	select {}
}

// generate(url, version, level, mask, seed, target)
func generate(_ js.Value, args []js.Value) (result any) {
	// panicするとGoのランタイムごと終了し、以後の呼び出しができなくなる。
	defer func() {
		if r := recover(); r != nil {
			result = failure("internal", fmt.Sprint(r))
		}
	}()

	raw := make([]byte, args[5].Length())
	js.CopyBytesToGo(raw, args[5])
	target := make([]int8, len(raw))
	for i, v := range raw {
		target[i] = int8(v)
	}

	r, err := engine.Generate(engine.Params{
		URL:     args[0].String(),
		Version: args[1].Int(),
		Level:   coding.Level(args[2].Int()),
		Mask:    args[3].Int(),
		Seed:    int64(args[4].Int()),
		Target:  target,
	})
	switch {
	case errors.Is(err, engine.ErrCapacity):
		return failure("capacity", err.Error())
	case errors.Is(err, engine.ErrInvalidArgument):
		return failure("invalid-argument", err.Error())
	case err != nil:
		return failure("internal", err.Error())
	}
	return map[string]any{
		"payload": r.Payload,
		"size":    r.Size,
		"modules": toUint8Array(r.Modules),
		"control": toUint8Array(r.Control),
	}
}

func failure(code, message string) map[string]any {
	return map[string]any{"errorCode": code, "errorMessage": message}
}

func toUint8Array(b []byte) js.Value {
	a := js.Global().Get("Uint8Array").New(len(b))
	js.CopyBytesToJS(a, b)
	return a
}
