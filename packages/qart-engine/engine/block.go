// Copyright 2022 The Go Authors. All rights reserved.
// Use of this source code is governed by a BSD-style
// license that can be found in the LICENSE file.

// Derived from BitBlock in rsc.io/qr/qart/qr.go.

package engine

import "rsc.io/qr/gf256"

// bitBlock は1つのReed-Solomonブロックを表す。
//
// rows の各行は「あるデータビットを反転させ、対応する誤り訂正ビットも反転させる」
// 差分であり、どの行をXORしても正しい符号語のままになる。
// ビットを1つ確定させるたびに行を1つ消費するため、残りの行数が残りの自由度になる。
type bitBlock struct {
	dataBytes int
	word      []byte // データコードワード + 誤り訂正コードワード
	rows      [][]byte
}

func newBitBlock(data []byte, checkBytes int, rs *gf256.RSEncoder) *bitBlock {
	nd := len(data)
	b := &bitBlock{
		dataBytes: nd,
		word:      make([]byte, nd+checkBytes),
		rows:      make([][]byte, nd*8),
	}
	copy(b.word, data)
	rs.ECC(b.word[:nd], b.word[nd:])
	for i := range b.rows {
		row := make([]byte, nd+checkBytes)
		row[i/8] = 1 << (7 - i%8)
		rs.ECC(row[:nd], row[nd:])
		b.rows[i] = row
	}
	return b
}

func bitAt(p []byte, i int) byte {
	return p[i/8] >> (7 - i%8) & 1
}

func xorInto(dst, src []byte) {
	for i, v := range src {
		dst[i] ^= v
	}
}

// set はビットiの値をvに確定させる。
// 既に確定済みのビットに従属していて自由に選べない場合はfalseを返し、何も変更しない。
func (b *bitBlock) set(i int, v byte) bool {
	pivot := -1
	for j, row := range b.rows {
		if bitAt(row, i) == 0 {
			continue
		}
		if pivot < 0 {
			pivot = j
			continue
		}
		xorInto(row, b.rows[pivot])
	}
	if pivot < 0 {
		return false
	}
	if bitAt(b.word, i) != v {
		xorInto(b.word, b.rows[pivot])
	}
	last := len(b.rows) - 1
	b.rows[pivot] = b.rows[last]
	b.rows = b.rows[:last]
	return true
}

// freeze はビットiを現在の値のまま確定させる。
func (b *bitBlock) freeze(i int) {
	b.set(i, bitAt(b.word, i))
}
