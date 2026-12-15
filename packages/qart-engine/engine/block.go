// Copyright 2022 The Go Authors. All rights reserved.
// Use of this source code is governed by a BSD-style
// license that can be found in the LICENSE file.

// Derived from BitBlock in rsc.io/qr/qart/qr.go.

package engine

import (
	"encoding/binary"
	"slices"
	"sync"

	"rsc.io/qr/gf256"
)

// bitVector は先頭のバイトの最上位ビットを0番とするビット列。
// 消去計算の大半を占めるXORを速くするため、64ビット単位で持つ。
type bitVector []uint64

func newBitVector(p []byte) bitVector {
	padded := make([]byte, (len(p)+7)/8*8)
	copy(padded, p)
	v := make(bitVector, len(padded)/8)
	for i := range v {
		v[i] = binary.BigEndian.Uint64(padded[i*8:])
	}
	return v
}

func (v bitVector) at(i int) byte {
	return byte(v[i/64] >> (63 - i%64) & 1)
}

func (v bitVector) xor(w bitVector) {
	w = w[:len(v)]
	for i := range v {
		v[i] ^= w[i]
	}
}

// bitBlock は1つのReed-Solomonブロックを表す。
//
// rows の各行は「あるデータビットを反転させ、対応する誤り訂正ビットも反転させる」
// 差分であり、どの行をXORしても正しい符号語のままになる。
// ビットを1つ確定させるたびに行を1つ消費するため、残りの行数が残りの自由度になる。
type bitBlock struct {
	word bitVector // データコードワード + 誤り訂正コードワード
	rows []bitVector
}

func newBitBlock(data []byte, checkBytes int, rs *gf256.RSEncoder) *bitBlock {
	nd := len(data)
	codeword := make([]byte, nd+checkBytes)
	copy(codeword, data)
	rs.ECC(codeword[:nd], codeword[nd:])
	return &bitBlock{
		word: newBitVector(codeword),
		rows: splitRows(slices.Clone(basis(nd, checkBytes, rs)), nd*8),
	}
}

type blockShape struct{ dataBytes, checkBytes int }

// basisCache は blockShape ごとの、何も確定させていない状態の rows。
// マスクや配置を変えて何度も生成する間、同じものを使い回す。
var basisCache sync.Map // blockShape -> bitVector

// basis は全行を1つにつなげて返す。戻り値を書き換えてはならない。
func basis(dataBytes, checkBytes int, rs *gf256.RSEncoder) bitVector {
	shape := blockShape{dataBytes, checkBytes}
	if cached, ok := basisCache.Load(shape); ok {
		return cached.(bitVector)
	}
	var rows bitVector
	codeword := make([]byte, dataBytes+checkBytes)
	for i := range dataBytes * 8 {
		clear(codeword)
		codeword[i/8] = 1 << (7 - i%8)
		rs.ECC(codeword[:dataBytes], codeword[dataBytes:])
		rows = append(rows, newBitVector(codeword)...)
	}
	basisCache.Store(shape, rows)
	return rows
}

func splitRows(joined bitVector, count int) []bitVector {
	width := len(joined) / count
	rows := make([]bitVector, count)
	for i := range rows {
		rows[i] = joined[i*width : (i+1)*width]
	}
	return rows
}

// set はビットiの値をvに確定させる。
// 既に確定済みのビットに従属していて自由に選べない場合はfalseを返し、何も変更しない。
func (b *bitBlock) set(i int, v byte) bool {
	index, mask := i/64, uint64(1)<<(63-i%64)
	var pivot bitVector
	pivotAt := 0
	for j, row := range b.rows {
		if row[index]&mask == 0 {
			continue
		}
		if pivot == nil {
			pivot, pivotAt = row, j
			continue
		}
		row.xor(pivot)
	}
	if pivot == nil {
		return false
	}
	if b.word.at(i) != v {
		b.word.xor(pivot)
	}
	last := len(b.rows) - 1
	b.rows[pivotAt] = b.rows[last]
	b.rows = b.rows[:last]
	return true
}

// freeze はビットiを現在の値のまま確定させる。
func (b *bitBlock) freeze(i int) {
	b.set(i, b.word.at(i))
}

// copyData はデータコードワードをdstに書き出す。
func (b *bitBlock) copyData(dst []byte) {
	for i := range dst {
		dst[i] = byte(b.word[i/8] >> (56 - i%8*8))
	}
}
