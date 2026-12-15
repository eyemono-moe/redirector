import type { QArtResult } from "../engine/types";
import { rasterize } from "./raster";
import { modulesToSvg } from "./svg";

export const PNG_SCALES = [1, 4, 8, 16, 32];

/** SVGの1モジュールあたりの表示サイズ。ベクター形式なので画質には影響しない */
const SVG_SCALE = 10;

export async function toPngBlob(
	{ modules, size }: QArtResult,
	scale: number,
): Promise<Blob> {
	const { width, height, data } = rasterize(modules, size, scale);
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	const context = canvas.getContext("2d");
	if (!context) throw new Error("Canvas is not available");
	context.putImageData(new ImageData(data, width, height), 0, 0);
	return new Promise((resolve, reject) => {
		canvas.toBlob(
			(blob) =>
				blob ? resolve(blob) : reject(new Error("Failed to create PNG")),
			"image/png",
		);
	});
}

export function toSvgBlob({ modules, size }: QArtResult): Blob {
	return new Blob([modulesToSvg(modules, size, SVG_SCALE)], {
		type: "image/svg+xml",
	});
}

export function downloadBlob(blob: Blob, filename: string): void {
	const url = URL.createObjectURL(blob);
	const link = document.createElement("a");
	link.href = url;
	link.download = filename;
	link.click();
	// クリック直後に破棄すると、ダウンロードが始まらないブラウザがある
	setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function copyPng(
	result: QArtResult,
	scale: number,
): Promise<void> {
	// Safariは、クリックの処理中に同期的に write を呼ばないとコピーを拒否するため、Promiseのまま渡す
	await navigator.clipboard.write([
		new ClipboardItem({ "image/png": toPngBlob(result, scale) }),
	]);
}
