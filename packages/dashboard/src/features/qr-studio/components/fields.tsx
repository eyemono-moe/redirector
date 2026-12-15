import { type ReactNode, useId } from "react";

export const inputClass =
	"w-full px-3 py-2 border border-gray-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm";

export const secondaryButtonClass =
	"px-3 py-2 text-sm bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors";

export const primaryButtonClass =
	"px-3 py-2 text-sm bg-blue-500 text-white rounded-md hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors";

export function Section({
	title,
	children,
}: {
	title: string;
	children: ReactNode;
}) {
	return (
		<section className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 sm:p-6 space-y-4">
			<h2 className="text-lg font-semibold text-gray-900">{title}</h2>
			{children}
		</section>
	);
}

const labelClass = "text-sm font-medium text-gray-700 mb-1 block";

export function SelectField<T extends string>({
	label,
	value,
	options,
	onChange,
}: {
	label: string;
	value: T;
	options: readonly { value: T; label: string }[];
	onChange: (value: T) => void;
}) {
	return (
		<label className="block">
			<span className={labelClass}>{label}</span>
			<select
				value={value}
				onChange={(e) => onChange(e.target.value as T)}
				className={inputClass}
			>
				{options.map((option) => (
					<option key={option.value} value={option.value}>
						{option.label}
					</option>
				))}
			</select>
		</label>
	);
}

/** 整数を1ずつ増減する入力欄 */
export function StepperField({
	label,
	value,
	min,
	max,
	onChange,
}: {
	label: string;
	value: number;
	min: number;
	max: number;
	onChange: (value: number) => void;
}) {
	const id = useId();
	return (
		// biome-ignore lint/a11y/useSemanticElements: fieldsetにするほどの入力群ではない
		<div role="group" aria-labelledby={id}>
			<span id={id} className={labelClass}>
				{label}
			</span>
			<div className="flex items-center gap-1">
				<button
					type="button"
					aria-label={`Decrease ${label}`}
					disabled={value <= min}
					onClick={() => onChange(value - 1)}
					className={secondaryButtonClass}
				>
					−
				</button>
				<output className="min-w-8 text-center text-sm tabular-nums">
					{value}
				</output>
				<button
					type="button"
					aria-label={`Increase ${label}`}
					disabled={value >= max}
					onClick={() => onChange(value + 1)}
					className={secondaryButtonClass}
				>
					+
				</button>
			</div>
		</div>
	);
}

export function CheckboxField({
	label,
	checked,
	onChange,
}: {
	label: string;
	checked: boolean;
	onChange: (checked: boolean) => void;
}) {
	return (
		<label className="flex items-center gap-2 text-sm text-gray-700">
			<input
				type="checkbox"
				checked={checked}
				onChange={(e) => onChange(e.target.checked)}
			/>
			{label}
		</label>
	);
}

/** デザイン全体を1モジュールずつ動かすボタン */
export function MoveButtons({
	onMove,
	onCenter,
}: {
	onMove: (dx: number, dy: number) => void;
	onCenter?: () => void;
}) {
	const directions = [
		{ label: "Move left", icon: "←", dx: -1, dy: 0 },
		{ label: "Move right", icon: "→", dx: 1, dy: 0 },
		{ label: "Move up", icon: "↑", dx: 0, dy: -1 },
		{ label: "Move down", icon: "↓", dx: 0, dy: 1 },
	];
	return (
		<div className="flex flex-wrap items-center gap-1">
			{directions.map(({ label, icon, dx, dy }) => (
				<button
					key={label}
					type="button"
					aria-label={label}
					title={label}
					onClick={() => onMove(dx, dy)}
					className={secondaryButtonClass}
				>
					{icon}
				</button>
			))}
			{onCenter && (
				<button
					type="button"
					onClick={onCenter}
					className={secondaryButtonClass}
				>
					Center
				</button>
			)}
		</div>
	);
}

export function Notice({
	tone,
	children,
}: {
	tone: "warning" | "error";
	children: ReactNode;
}) {
	const color =
		tone === "error"
			? "bg-red-50 border-red-200 text-red-700"
			: "bg-amber-50 border-amber-200 text-amber-800";
	return (
		<div
			role={tone === "error" ? "alert" : "status"}
			className={`p-3 border rounded-md text-sm ${color}`}
		>
			{children}
		</div>
	);
}
