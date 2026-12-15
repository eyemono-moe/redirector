import { useMemo, useState } from "react";
import { isPrivateUrl } from "../../../lib/public-url";
import { ModuleControl, type QArtResult } from "../engine/types";
import { useQArt } from "../hooks/useQArt";
import {
	cropToVersion,
	type DesignCanvas,
	fitsVersion,
	placeDesign,
} from "../lib/design";
import { renderText } from "../lib/text-design";
import { ExportControls } from "./ExportControls";
import { Notice, Section } from "./fields";
import { QrPreview } from "./QrPreview";
import { type QArtSettings, QrSettings } from "./QrSettings";
import { type TextDesign, TextDesigner } from "./TextDesigner";

const INITIAL_SETTINGS: QArtSettings = {
	version: "auto",
	errorCorrection: "L",
	mask: "auto",
	seed: 1,
};

function initialText(text: string): TextDesign {
	return {
		settings: {
			text,
			font: "3x5",
			letterSpacing: 1,
			lineSpacing: 1,
			align: "center",
			margin: 1,
			inverted: false,
		},
		placement: { x: 0, y: 0, scale: 1 },
	};
}

export function QrStudio({ id, url }: { id: string; url: string }) {
	const [text, setText] = useState(() => initialText(id));
	const [settings, setSettings] = useState(INITIAL_SETTINGS);

	const { canvas, clipped } = useMemo(
		() => placeDesign(renderText(text.settings), text.placement),
		[text],
	);
	const request = useMemo(
		() => ({ url, design: canvas, ...settings }),
		[url, canvas, settings],
	);
	const { state, retry } = useQArt(request);
	const result = state.status === "ready" ? state.value.result : undefined;
	const isPrivate = isPrivateUrl(url);

	return (
		<div className="grid gap-4 sm:gap-6 lg:grid-cols-2 items-start">
			<div className="space-y-4 sm:space-y-6 min-w-0">
				<Section title="Short URL">
					<p className="font-mono text-sm text-blue-600 font-medium break-all">
						{url}
					</p>
					{isPrivate && (
						<Notice tone="warning">
							This URL only works on your network, so the QR code cannot be
							exported. Set VITE_PUBLIC_ORIGIN to use the public URL.
						</Notice>
					)}
					<p className="text-xs text-gray-500">
						The QR code adds digits after “#” to draw the design. Browsers pass
						them on to the destination page. If that is a problem, end the
						destination URL with “#”.
					</p>
				</Section>
				<Section title="Design">
					<TextDesigner value={text} onChange={setText} />
				</Section>
				<Section title="QR code settings">
					<QrSettings value={settings} onChange={setSettings} />
				</Section>
			</div>
			<div className="space-y-4 sm:space-y-6 min-w-0 lg:sticky lg:top-6">
				<Section title="Preview">
					<QrPreview state={state} onRetry={retry} />
					{result && (
						<DesignWarnings canvas={canvas} clipped={clipped} result={result} />
					)}
				</Section>
				<Section title="Export">
					<ExportControls id={id} result={isPrivate ? undefined : result} />
				</Section>
			</div>
		</div>
	);
}

function DesignWarnings({
	canvas,
	clipped,
	result,
}: {
	canvas: DesignCanvas;
	clipped: boolean;
	result: QArtResult;
}) {
	const { version, modules, control } = result;
	const target = cropToVersion(canvas, version);
	const blocked = target.reduce(
		(count, want, i) =>
			want >= 0 && want !== modules[i] && control[i] === ModuleControl.function
				? count + 1
				: count,
		0,
	);
	return (
		<>
			{(clipped || !fitsVersion(canvas, version)) && (
				<Notice tone="warning">
					The design does not fit inside the QR code. Choose a larger version or
					make the design smaller.
				</Notice>
			)}
			{blocked > 0 && (
				<Notice tone="warning">
					{blocked} {blocked === 1 ? "module overlaps" : "modules overlap"}{" "}
					patterns that every QR code must have. Moving the design may help.
				</Notice>
			)}
		</>
	);
}
