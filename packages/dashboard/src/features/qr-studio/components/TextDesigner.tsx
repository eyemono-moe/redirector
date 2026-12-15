import type { DesignPlacement } from "../lib/design";
import { FONTS, type FontId } from "../lib/fonts";
import { type TextSettings, unsupportedCharacters } from "../lib/text-design";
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
}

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
	value: { settings, placement },
	onChange,
}: {
	value: TextDesign;
	onChange: (value: TextDesign) => void;
}) {
	const update = (changes: Partial<TextSettings>) =>
		onChange({ settings: { ...settings, ...changes }, placement });
	const place = (changes: Partial<DesignPlacement>) =>
		onChange({ settings, placement: { ...placement, ...changes } });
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
					onChange={(scale) => place({ scale })}
				/>
			</div>
			<MoveButtons
				onMove={(dx, dy) => place({ x: placement.x + dx, y: placement.y + dy })}
				onCenter={() => place({ x: 0, y: 0 })}
			/>
			<CheckboxField
				label="White text on black"
				checked={settings.inverted}
				onChange={(inverted) => update({ inverted })}
			/>
		</div>
	);
}
