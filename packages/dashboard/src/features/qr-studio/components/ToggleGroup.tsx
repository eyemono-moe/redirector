/** 1つだけ選べるボタンの列。選択中のボタンを押しても onChange は呼ばない */
export function ToggleGroup<T extends string>({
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
		<fieldset className="inline-flex flex-wrap gap-1 p-1 bg-gray-100 rounded-md">
			<legend className="sr-only">{label}</legend>
			{options.map((option) => (
				<button
					key={option.value}
					type="button"
					aria-pressed={option.value === value}
					onClick={() => {
						if (option.value !== value) onChange(option.value);
					}}
					className={`px-3 py-1.5 text-sm rounded transition-colors ${
						option.value === value
							? "bg-white text-gray-900 shadow-sm font-medium"
							: "text-gray-600 hover:text-gray-900"
					}`}
				>
					{option.label}
				</button>
			))}
		</fieldset>
	);
}
