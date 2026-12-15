import type { DesignPlacement } from "../lib/design";
import { FONTS, type FontId } from "../lib/fonts";
import {
	type Background,
	type TextSettings,
	unsupportedCharacters,
} from "../lib/text-design";
import {
	CheckboxField,
	inputClass,
	MoveButtons,
	Notice,
	SelectField,
	StepperField,
} from "./fields";

export interface TextDesign {
	settings: TextSettings;
	placement: DesignPlacement;
	/** 再現しやすい位置を自動で選ぶ */
	autoPosition: boolean;
}

const BACKGROUND_OPTIONS: { value: Background; label: string }[] = [
	{ value: "lined-band", label: "Full width with lines" },
	{ value: "band", label: "Full width" },
	{ value: "box", label: "Around text" },
];

const FONT_OPTIONS = (Object.keys(FONTS) as FontId[]).map((id) => ({
	value: id,
	label: FONTS[id].label,
}));

const ALIGN_OPTIONS = [
	{ value: "left", label: "Left" },
	{ value: "center", label: "Center" },
	{ value: "right", label: "Right" },
] as const;

export function TextDesigner({
	value,
	offset,
	generating,
	onChange,
}: {
	value: TextDesign;
	/** 現在のデザインを自動配置で実際に動かした量。まだ結果がない間や、生成に失敗した場合は undefined */
	offset: { x: number; y: number } | undefined;
	/** 現在のデザインの結果を待っている */
	generating: boolean;
	onChange: (value: TextDesign) => void;
}) {
	const { settings, placement, autoPosition } = value;
	const update = (changes: Partial<TextSettings>) =>
		onChange({ ...value, settings: { ...settings, ...changes } });
	const origin = autoPosition ? offset : placement;
	const unsupported = unsupportedCharacters(settings);

	return (
		<div className="space-y-4">
			<label className="block">
				<span className="text-sm font-medium text-gray-700 mb-1 block">
					Text
				</span>
				<textarea
					value={settings.text}
					onChange={(e) => update({ text: e.target.value })}
					rows={3}
					spellCheck={false}
					className={`${inputClass} font-mono`}
				/>
			</label>
			{unsupported.length > 0 && (
				<Notice tone="warning">
					These characters are not in the font and were skipped:{" "}
					{unsupported.join(" ")}
				</Notice>
			)}
			<div className="grid grid-cols-2 gap-4">
				<SelectField
					label="Font"
					value={settings.font}
					options={FONT_OPTIONS}
					onChange={(font) => update({ font })}
				/>
				<SelectField
					label="Align"
					value={settings.align}
					options={ALIGN_OPTIONS}
					onChange={(align) => update({ align })}
				/>
				<div className="col-span-2">
					<SelectField
						label="Background"
						value={settings.background}
						options={BACKGROUND_OPTIONS}
						onChange={(background) => update({ background })}
					/>
				</div>
				<StepperField
					label="Letter spacing"
					value={settings.letterSpacing}
					min={0}
					max={8}
					onChange={(letterSpacing) => update({ letterSpacing })}
				/>
				<StepperField
					label="Line spacing"
					value={settings.lineSpacing}
					min={0}
					max={8}
					onChange={(lineSpacing) => update({ lineSpacing })}
				/>
				<StepperField
					label="Margin"
					value={settings.margin}
					min={0}
					max={8}
					onChange={(margin) => update({ margin })}
				/>
				<StepperField
					label="Scale"
					value={placement.scale}
					min={1}
					max={4}
					onChange={(scale) =>
						onChange({ ...value, placement: { ...placement, scale } })
					}
				/>
			</div>
			<CheckboxField
				label="Find the best position automatically"
				checked={autoPosition}
				// 結果が出る前に手動へ切り替えると、今の位置を引き継げない。
				// 生成に失敗した場合は引き継ぐ位置がないので、切り替えられるようにする
				disabled={autoPosition && generating}
				onChange={(autoPosition) =>
					onChange({
						...value,
						autoPosition,
						// 手動に切り替えても、見えている位置から動かさない
						placement: autoPosition
							? { ...placement, x: 0, y: 0 }
							: { ...placement, ...offset },
					})
				}
			/>
			<MoveButtons
				disabled={!origin}
				onMove={(dx, dy) => {
					if (!origin) return;
					const { x, y } = origin;
					onChange({
						...value,
						autoPosition: false,
						placement: { ...placement, x: x + dx, y: y + dy },
					});
				}}
			/>
			<CheckboxField
				label="White text on black"
				checked={settings.inverted}
				onChange={(inverted) => update({ inverted })}
			/>
		</div>
	);
}
