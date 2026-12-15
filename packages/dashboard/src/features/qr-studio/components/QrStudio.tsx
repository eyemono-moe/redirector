import { useMemo, useState } from "react";
import { isPrivateUrl } from "../../../lib/public-url";
import type { QArtRequest, QArtResult } from "../engine/types";
import { useQArt } from "../hooks/useQArt";
import { type AutoPin, applyPin, changePinned, pinTo } from "../lib/auto-pin";
import {
	contentBounds,
	cropToVersion,
	type DesignCanvas,
	MAX_VERSION,
	placeDesign,
	smallestVersion,
} from "../lib/design";
import { commit, createHistory } from "../lib/pixel-editor";
import { placeText } from "../lib/text-design";
import { toggleCell, touchUp } from "../lib/touch-up";
import { ExportControls } from "./ExportControls";
import { Notice, Section, secondaryButtonClass } from "./fields";
import { PixelEditor } from "./PixelEditor";
import { QrPreview } from "./QrPreview";
import { type QArtSettings, QrSettings } from "./QrSettings";
import { type TextDesign, TextDesigner } from "./TextDesigner";
import { ToggleGroup } from "./ToggleGroup";

const MODES = [
	{ value: "text", label: "Text" },
	{ value: "pixel", label: "Pixel" },
] as const;
type Mode = (typeof MODES)[number]["value"];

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
	const [mode, setMode] = useState<Mode>("text");
	const [pixels, setPixels] = useState(createHistory);
	const [text, setText] = useState(() => initialText(id));
	const [settings, setSettings] = useState(INITIAL_SETTINGS);
	const [pin, setPin] = useState<AutoPin>({});
	const activeSettings = useMemo(
		() => (mode === "pixel" ? applyPin(settings, pin) : settings),
		[mode, settings, pin],
	);

	const placedText = useMemo(
		() => placeText(text.settings, text.placement),
		[text],
	);
	const placedPixels = useMemo(
		() => ({
			canvas: pixels.present,
			minVersion: smallestVersion(contentBounds(pixels.present)),
			clipped: false,
		}),
		[pixels.present],
	);
	const { canvas, minVersion, clipped } =
		mode === "text" ? placedText : placedPixels;
	// 手で描いた絵は、描いた位置から動かさない
	const autoPosition = mode === "text" && text.autoPosition;
	const request = useMemo(
		(): QArtRequest => ({
			url,
			design: canvas,
			minVersion,
			autoPosition,
			...activeSettings,
		}),
		[url, canvas, minVersion, autoPosition, activeSettings],
	);
	const { state, shown, retry } = useQArt(request);
	const isPrivate = isPrivateUrl(url);

	// 手直しはその結果だけのもので、生成し直したら破棄する
	const [flipped, setFlipped] = useState<{
		result: QArtResult;
		cells: ReadonlySet<number>;
	}>();
	const result = shown?.value.result;
	const touched = useMemo(
		() =>
			result && flipped?.result === result && flipped.cells.size > 0
				? { ...touchUp(result, flipped.cells), count: flipped.cells.size }
				: undefined,
		[result, flipped],
	);
	const toggle = (cell: number) => {
		if (!result) return;
		const cells =
			flipped?.result === result ? flipped.cells : new Set<number>();
		setFlipped({ result, cells: toggleCell(cells, cell) });
	};
	const exportable =
		state.status === "ready" && !isPrivate && touched?.readable !== false
			? { ...state.value.result, ...(touched && { modules: touched.modules }) }
			: undefined;
	const shownTarget =
		shown &&
		cropToVersion(
			shown.request.design,
			shown.value.result.version,
			shown.value.offset,
		);

	const enterPixelMode = (canvas: DesignCanvas) => {
		setMode("pixel");
		if (shown) setPin(pinTo(shown.value.result, canvas));
	};
	const changeMode = (next: Mode) => {
		if (next === "pixel") enterPixelMode(pixels.present);
		else setMode(next);
	};

	const changeSettings = (next: QArtSettings) => {
		const changed = changePinned(settings, pin, activeSettings, next);
		setSettings(changed.settings);
		setPin(changed.pin);
	};

	const editAsPixels = () => {
		if (!shown || !shownTarget) return;
		const { size } = shown.value.result;
		const { canvas } = placeDesign(
			{ width: size, height: size, pixels: shownTarget },
			{ x: 0, y: 0, scale: 1 },
		);
		setPixels(commit(pixels, canvas));
		enterPixelMode(canvas);
	};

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
					<ToggleGroup
						label="Design mode"
						value={mode}
						options={MODES}
						onChange={changeMode}
					/>
					{mode === "text" ? (
						<>
							<TextDesigner
								value={text}
								offset={
									state.status === "ready" ? state.value.offset : undefined
								}
								generating={
									state.status === "loading" || state.status === "generating"
								}
								onChange={setText}
							/>
							<button
								type="button"
								disabled={state.status !== "ready"}
								onClick={editAsPixels}
								className={secondaryButtonClass}
							>
								Edit as pixels
							</button>
						</>
					) : (
						<PixelEditor
							history={pixels}
							onChange={setPixels}
							version={
								activeSettings.version === "auto"
									? MAX_VERSION
									: activeSettings.version
							}
							result={shown?.value.result}
						/>
					)}
				</Section>
				<Section title="QR code settings">
					<QrSettings value={activeSettings} onChange={changeSettings} />
				</Section>
			</div>
			<div className="space-y-4 sm:space-y-6 min-w-0 lg:sticky lg:top-6">
				<Section title="Preview">
					<QrPreview
						state={state}
						target={shownTarget}
						touched={touched}
						onToggleCell={toggle}
						onRetry={retry}
					/>
					{touched && (
						<Notice tone="warning">
							{touched.readable
								? "Each edited module uses up some of the error correction. Keep edits to a few modules and test the code with a phone."
								: "This QR code can no longer be read, so it cannot be exported. Undo some edits."}{" "}
							Changing the design or settings discards the edits.
							<button
								type="button"
								onClick={() => setFlipped(undefined)}
								className={`${secondaryButtonClass} mt-2 block`}
							>
								Reset edits
							</button>
						</Notice>
					)}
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
					<ExportControls id={id} result={exportable} />
				</Section>
			</div>
		</div>
	);
}
