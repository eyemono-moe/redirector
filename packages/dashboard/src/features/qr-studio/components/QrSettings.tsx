import type { ErrorCorrection, QArtRequest } from "../engine/types";
import { moduleCount } from "../engine/types";
import { MAX_VERSION, MIN_VERSION } from "../lib/design";
import { SelectField } from "./fields";

export type QArtSettings = Pick<
	QArtRequest,
	"version" | "errorCorrection" | "mask" | "seed"
>;

const VERSION_OPTIONS = [
	{ value: "auto", label: "Auto" },
	...Array.from({ length: MAX_VERSION - MIN_VERSION + 1 }, (_, i) => {
		const version = MIN_VERSION + i;
		const size = moduleCount(version);
		return { value: String(version), label: `${version} (${size}×${size})` };
	}),
];

/** 括弧内は復元できるコードワードの割合。低いほどデザインに使える領域が広い */
const ERROR_CORRECTION_OPTIONS: { value: ErrorCorrection; label: string }[] = [
	{ value: "L", label: "L (7%)" },
	{ value: "M", label: "M (15%)" },
	{ value: "Q", label: "Q (25%)" },
	{ value: "H", label: "H (30%)" },
];

const MASK_OPTIONS = [
	{ value: "auto", label: "Auto" },
	...Array.from({ length: 8 }, (_, mask) => ({
		value: String(mask),
		label: String(mask),
	})),
];

const parseAuto = (value: string) =>
	value === "auto" ? "auto" : Number(value);

export function QrSettings({
	value,
	onChange,
}: {
	value: QArtSettings;
	onChange: (value: QArtSettings) => void;
}) {
	return (
		<div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
			<SelectField
				label="Version"
				value={String(value.version)}
				options={VERSION_OPTIONS}
				onChange={(version) =>
					onChange({ ...value, version: parseAuto(version) })
				}
			/>
			<SelectField
				label="Error correction"
				value={value.errorCorrection}
				options={ERROR_CORRECTION_OPTIONS}
				onChange={(errorCorrection) => onChange({ ...value, errorCorrection })}
			/>
			<SelectField
				label="Mask"
				value={String(value.mask)}
				options={MASK_OPTIONS}
				onChange={(mask) => onChange({ ...value, mask: parseAuto(mask) })}
			/>
		</div>
	);
}
