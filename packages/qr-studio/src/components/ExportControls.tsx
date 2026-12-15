import { useState } from "react";
import type { QArtResult } from "../engine/types";
import {
	copyPng,
	downloadBlob,
	PNG_SCALES,
	toPngBlob,
	toSvgBlob,
} from "../lib/export";
import { QUIET_ZONE } from "../lib/raster";
import {
	Notice,
	primaryButtonClass,
	SelectField,
	secondaryButtonClass,
} from "./fields";

/** result は検証を通った最新の結果。ない間は出力できない。 */
export function ExportControls({
	fileName,
	result,
}: {
	fileName: string;
	result: QArtResult | undefined;
}) {
	const [scale, setScale] = useState(8);
	const [message, setMessage] = useState<{ ok: boolean; text: string }>();

	const run = async (
		action: (result: QArtResult) => Promise<void>,
		done?: string,
	) => {
		if (!result) return;
		setMessage(undefined);
		try {
			await action(result);
			if (done) setMessage({ ok: true, text: done });
		} catch (error) {
			setMessage({
				ok: false,
				text: error instanceof Error ? error.message : String(error),
			});
		}
	};

	return (
		<div className="space-y-4">
			<SelectField
				label="PNG size"
				value={String(scale)}
				options={PNG_SCALES.map((value) => {
					const pixels = result && (result.size + QUIET_ZONE * 2) * value;
					return {
						value: String(value),
						label: `${value} px/module${pixels ? ` (${pixels}×${pixels})` : ""}`,
					};
				})}
				onChange={(value) => setScale(Number(value))}
			/>
			<div className="flex flex-wrap gap-2">
				<button
					type="button"
					disabled={!result}
					onClick={() =>
						run(async (result) =>
							downloadBlob(
								await toPngBlob(result, scale),
								`${fileName}.qr.png`,
							),
						)
					}
					className={primaryButtonClass}
				>
					Download PNG
				</button>
				<button
					type="button"
					disabled={!result}
					onClick={() =>
						run(async (result) =>
							downloadBlob(toSvgBlob(result), `${fileName}.qr.svg`),
						)
					}
					className={primaryButtonClass}
				>
					Download SVG
				</button>
				<button
					type="button"
					disabled={!result}
					onClick={() => run((result) => copyPng(result, scale), "Copied")}
					className={secondaryButtonClass}
				>
					Copy PNG
				</button>
			</div>
			{message &&
				(message.ok ? (
					<output className="block text-sm text-gray-600">
						{message.text}
					</output>
				) : (
					<Notice tone="error">{message.text}</Notice>
				))}
		</div>
	);
}
