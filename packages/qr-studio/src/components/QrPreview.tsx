import { type MouseEvent, useState } from "react";
import type { VerifiedQArt } from "../engine/generate";
import type { QArtError, QArtErrorCode } from "../engine/types";
import type { QArtState } from "../hooks/useQArt";
import { QUIET_ZONE } from "../lib/raster";
import { modulesToPath } from "../lib/svg";
import type { TouchUp } from "../lib/touch-up";
import { CheckboxField, Notice, secondaryButtonClass } from "./fields";

const ERROR_MESSAGES: Record<QArtErrorCode, string> = {
	capacity:
		"The URL does not fit. Choose a larger version or a lower error correction level.",
	"invalid-argument": "This URL cannot be used for a QR code.",
	verification:
		"The generated QR code did not pass verification. Try another mask or version.",
	load: "Failed to load the QR code engine.",
	internal: "Failed to generate the QR code.",
};

export function QrPreview({
	state,
	target,
	touched,
	onToggleCell,
	onRetry,
}: {
	state: QArtState;
	/** 表示中のQRコードに対する希望値。不一致の強調に使う */
	target: Int8Array | undefined;
	/** 手直しした表示内容。手直ししていなければ undefined */
	touched: (TouchUp & { count: number }) | undefined;
	onToggleCell: (cell: number) => void;
	onRetry: () => void;
}) {
	const [highlight, setHighlight] = useState(false);
	const [editing, setEditing] = useState(false);
	if (state.status === "error") {
		return <GenerationError error={state.error} onRetry={onRetry} />;
	}
	const qr =
		state.status === "ready"
			? state.value
			: state.status === "generating"
				? state.previous
				: undefined;
	return (
		<div className="space-y-4" aria-busy={state.status !== "ready"}>
			<div className="aspect-square border border-gray-200 rounded-md overflow-hidden flex items-center justify-center text-sm text-gray-500">
				{qr ? (
					<QrImage
						modules={touched?.modules ?? qr.result.modules}
						size={qr.result.size}
						stale={state.status !== "ready"}
						highlighted={highlight ? target : undefined}
						onSelect={
							editing && state.status === "ready" ? onToggleCell : undefined
						}
					/>
				) : (
					"Generating..."
				)}
			</div>
			{qr && (
				<>
					<CheckboxField
						label="Highlight mismatches (not exported)"
						checked={highlight}
						onChange={setHighlight}
					/>
					<CheckboxField
						label="Touch up: click a module to flip it"
						checked={editing}
						onChange={setEditing}
					/>
					<Details qr={qr} touched={touched} />
				</>
			)}
		</div>
	);
}

function GenerationError({
	error,
	onRetry,
}: {
	error: QArtError;
	onRetry: () => void;
}) {
	return (
		<Notice tone="error">
			<p>{ERROR_MESSAGES[error.code]}</p>
			{(error.code === "load" || error.code === "internal") && (
				<>
					<p className="text-xs mt-1 break-all">{error.message}</p>
					<button
						type="button"
						onClick={onRetry}
						className={`${secondaryButtonClass} mt-2`}
					>
						Retry
					</button>
				</>
			)}
		</Notice>
	);
}

function QrImage({
	modules,
	size,
	stale,
	highlighted,
	onSelect,
}: {
	modules: Uint8Array;
	size: number;
	stale: boolean;
	highlighted: Int8Array | undefined;
	onSelect: ((cell: number) => void) | undefined;
}) {
	const total = size + QUIET_ZONE * 2;
	const mismatches = highlighted
		? modules.map((value, i) =>
				highlighted[i] >= 0 && highlighted[i] !== value ? 1 : 0,
			)
		: undefined;
	const select = (event: MouseEvent<SVGSVGElement>) => {
		const box = event.currentTarget.getBoundingClientRect();
		const toCell = (position: number, length: number) =>
			Math.floor((position / length) * total) - QUIET_ZONE;
		const x = toCell(event.clientX - box.left, box.width);
		const y = toCell(event.clientY - box.top, box.height);
		if (x >= 0 && x < size && y >= 0 && y < size) onSelect?.(y * size + x);
	};
	return (
		// biome-ignore lint/a11y/useKeyWithClickEvents: 反転する位置をポインターで指すため、対応するキー操作がない
		<svg
			// pointerdownでは、スクロールの始まりや右クリックでも反転してしまう
			onClick={onSelect && select}
			viewBox={`0 0 ${total} ${total}`}
			shapeRendering="crispEdges"
			role="img"
			aria-label="QR code preview"
			className={`w-full h-full bg-white transition-opacity ${stale ? "opacity-50" : ""} ${onSelect ? "cursor-pointer" : ""}`}
		>
			<path d={modulesToPath(modules, size)} />
			{mismatches && (
				<path
					d={modulesToPath(mismatches, size)}
					fill="#ef4444"
					fillOpacity={0.85}
				/>
			)}
		</svg>
	);
}

function Details({
	qr: { result, verification },
	touched,
}: {
	qr: VerifiedQArt;
	touched: (TouchUp & { count: number }) | undefined;
}) {
	const rows = [
		[
			"Design match",
			result.matchRate === null
				? "No design"
				: `${(result.matchRate * 100).toFixed(1)}%`,
		],
		["Version", `${result.version} (${result.size}×${result.size} modules)`],
		["Error correction", result.errorCorrection],
		["Mask", String(result.mask)],
		["Rotation", `${result.rotation}°`],
		[
			"Verification",
			touched
				? `${touched.readable ? "✓ Decoded" : "✗ Not readable"}, ${touched.count} edited by hand`
				: verification.ok
					? "✓ Decoded, no code errors"
					: "✗ Failed",
		],
	];
	return (
		<dl className="text-sm grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
			{rows.map(([term, description]) => (
				<div key={term} className="contents">
					<dt className="text-gray-500">{term}</dt>
					<dd className="text-gray-900">{description}</dd>
				</div>
			))}
		</dl>
	);
}
