import { useMemo, useState } from "react";
import { isPrivateUrl } from "../../../lib/public-url";
import type { QArtRequest } from "../engine/types";
import { useQArt } from "../hooks/useQArt";
import { cropToVersion } from "../lib/design";
import { placeText } from "../lib/text-design";
import { ExportControls } from "./ExportControls";
import { Notice, Section, secondaryButtonClass } from "./fields";
import { QrPreview } from "./QrPreview";
import { type QArtSettings, QrSettings } from "./QrSettings";
import { type TextDesign, TextDesigner } from "./TextDesigner";

const INITIAL_SETTINGS: QArtSettings = {
	version: "auto",
	errorCorrection: "L",
	mask: "auto",
	rotation: "auto",
	seed: 1,
};

function initialText(text: string): TextDesign {
	return {
		settings: {
			text,
			font: "4x5",
			letterSpacing: 1,
			lineSpacing: 1,
			align: "center",
			background: "lined-band",
			margin: 1,
			inverted: false,
		},
		placement: { x: 0, y: 0, scale: 1 },
		autoPosition: true,
	};
}

export function QrStudio({ id, url }: { id: string; url: string }) {
	const [text, setText] = useState(() => initialText(id));
	const [settings, setSettings] = useState(INITIAL_SETTINGS);

	const placedText = useMemo(
		() => placeText(text.settings, text.placement),
		[text],
	);
	const { canvas, minVersion, clipped } = placedText;
	const { autoPosition } = text;
	const request = useMemo(
		(): QArtRequest => ({
			url,
			design: canvas,
			minVersion,
			autoPosition,
			...settings,
		}),
		[url, canvas, minVersion, autoPosition, settings],
	);
	const { state, shown, retry } = useQArt(request);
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
					<TextDesigner
						value={text}
						offset={state.status === "ready" ? state.value.offset : undefined}
						generating={
							state.status === "loading" || state.status === "generating"
						}
						onChange={setText}
					/>
				</Section>
				<Section title="QR code settings">
					<QrSettings value={settings} onChange={setSettings} />
				</Section>
			</div>
			<div className="space-y-4 sm:space-y-6 min-w-0 lg:sticky lg:top-6">
				<Section title="Preview">
					<QrPreview
						state={state}
						target={
							shown &&
							cropToVersion(
								shown.request.design,
								shown.value.result.version,
								shown.value.offset,
							)
						}
						onRetry={retry}
					/>
					{state.status === "ready" &&
						(clipped || state.value.result.version < minVersion) && (
							<Notice tone="warning">
								The design does not fit inside the QR code. Choose a larger
								version or make the design smaller.
							</Notice>
						)}
					<button
						type="button"
						onClick={() =>
							setSettings({ ...settings, seed: settings.seed + 1 })
						}
						className={secondaryButtonClass}
					>
						Try another pattern
					</button>
				</Section>
				<Section title="Export">
					<ExportControls
						id={id}
						result={
							state.status === "ready" && !isPrivate
								? state.value.result
								: undefined
						}
					/>
				</Section>
			</div>
		</div>
	);
}
