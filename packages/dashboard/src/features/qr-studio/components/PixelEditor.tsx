import {
	type PointerEvent,
	type RefObject,
	useEffect,
	useEffectEvent,
	useRef,
	useState,
} from "react";
import {
	ModuleControl,
	moduleCount,
	type PixelState,
	type QArtResult,
} from "../engine/types";
import {
	CANVAS_SIZE,
	canvasOffset,
	type DesignCanvas,
	emptyCanvas,
	invertPixels,
} from "../lib/design";
import {
	commit,
	drawLine,
	floodFill,
	type History,
	type Point,
	redo,
	shiftCanvas,
	undo,
} from "../lib/pixel-editor";
import {
	CheckboxField,
	MoveButtons,
	SelectField,
	secondaryButtonClass,
} from "./fields";
import { ToggleGroup } from "./ToggleGroup";

const TOOLS = [
	{ value: "pen", label: "Pen" },
	{ value: "fill", label: "Fill" },
	{ value: "scroll", label: "Scroll" },
] as const;
type Tool = (typeof TOOLS)[number]["value"];

const COLORS = [
	{ value: "black", label: "Black" },
	{ value: "white", label: "White" },
	{ value: "erase", label: "Erase" },
] as const;
type Color = (typeof COLORS)[number]["value"];
const COLOR_VALUES: Record<Color, PixelState> = {
	black: 1,
	white: 0,
	erase: -1,
};

const ZOOMS = ["1", "2", "3", "4"].map((value) => ({
	value,
	label: `${value}00%`,
}));

/** 描画用の、1モジュールあたりのピクセル数。表示サイズはCSSで決める */
const CELL = 16;

export function PixelEditor({
	history,
	onChange,
	version,
	result,
}: {
	history: History;
	onChange: (history: History) => void;
	/** 編集範囲にするQRコードのVersion */
	version: number;
	/** 下敷きとして薄く表示する生成結果 */
	result: QArtResult | undefined;
}) {
	const [tool, setTool] = useState<Tool>("pen");
	const [color, setColor] = useState<Color>("black");
	const [showGrid, setShowGrid] = useState(true);
	const [zoom, setZoom] = useState("1");
	const stroke = useRef<Stroke>(null);
	// ストロークは描き始めた時点の絵に描き足し、終わったときに全体を記録する。
	// 途中で履歴が変わると上書きしてしまうため、描いている間はほかの操作を受け付けない
	const change = (next: History) => {
		if (!stroke.current) onChange(next);
	};
	const edit = (next: DesignCanvas) => change(commit(history, next));

	const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
		if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
		// 文字入力欄では、ブラウザ標準の取り消しを優先する
		if (
			event.target instanceof HTMLElement &&
			event.target.closest("input, textarea, select")
		) {
			return;
		}
		const key = event.key.toLowerCase();
		if (key === "z") change(event.shiftKey ? redo(history) : undo(history));
		else if (key === "y") change(redo(history));
		else return;
		event.preventDefault();
	});
	useEffect(() => {
		const listener = (event: KeyboardEvent) => onKeyDown(event);
		window.addEventListener("keydown", listener);
		return () => window.removeEventListener("keydown", listener);
	}, []);

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap gap-2">
				<ToggleGroup
					label="Tool"
					value={tool}
					options={TOOLS}
					onChange={setTool}
				/>
				<ToggleGroup
					label="Color"
					value={color}
					options={COLORS}
					onChange={setColor}
				/>
			</div>
			<EditorCanvas
				design={history.present}
				onEdit={edit}
				stroke={stroke}
				tool={tool}
				value={COLOR_VALUES[color]}
				version={version}
				result={result}
				showGrid={showGrid}
				zoom={Number(zoom)}
			/>
			<p className="text-xs text-gray-500">
				Tinted cells are unspecified: the QR code decides them. Erase returns
				cells to this state.
			</p>
			<div className="flex flex-wrap gap-1">
				<button
					type="button"
					disabled={history.past.length === 0}
					onClick={() => change(undo(history))}
					className={secondaryButtonClass}
				>
					Undo
				</button>
				<button
					type="button"
					disabled={history.future.length === 0}
					onClick={() => change(redo(history))}
					className={secondaryButtonClass}
				>
					Redo
				</button>
				<button
					type="button"
					onClick={() => edit(invertPixels(history.present))}
					className={secondaryButtonClass}
				>
					Invert
				</button>
				<button
					type="button"
					onClick={() => edit(emptyCanvas())}
					className={secondaryButtonClass}
				>
					Clear all
				</button>
			</div>
			<MoveButtons
				onMove={(dx, dy) => edit(shiftCanvas(history.present, dx, dy))}
			/>
			<div className="flex flex-wrap items-end gap-4">
				<div className="w-32">
					<SelectField
						label="Zoom"
						value={zoom}
						options={ZOOMS}
						onChange={setZoom}
					/>
				</div>
				<div className="py-2">
					<CheckboxField
						label="Show grid"
						checked={showGrid}
						onChange={setShowGrid}
					/>
				</div>
			</div>
		</div>
	);
}

interface Stroke {
	pointerId: number;
	last: Point;
	canvas: DesignCanvas;
}

function EditorCanvas({
	design,
	onEdit,
	stroke,
	tool,
	value,
	version,
	result,
	showGrid,
	zoom,
}: {
	design: DesignCanvas;
	/** 1ストロークにつき1回、終わったときに呼ぶ */
	onEdit: (design: DesignCanvas) => void;
	/** 描いている途中のストローク。描いていない間は null */
	stroke: RefObject<Stroke | null>;
	tool: Tool;
	value: PixelState;
	version: number;
	result: QArtResult | undefined;
	showGrid: boolean;
	zoom: number;
}) {
	const ref = useRef<HTMLCanvasElement>(null);
	/** 描いている途中の表示内容 */
	const [draft, setDraft] = useState<DesignCanvas>();
	const size = moduleCount(version);
	const offset = canvasOffset(version);
	const bounds = { min: offset, max: offset + size };

	useEffect(() => {
		const context = ref.current?.getContext("2d");
		if (!context) return;
		paint(context, draft ?? design, version, result, showGrid);
	}, [draft, design, version, result, showGrid]);

	const toPoint = (event: { clientX: number; clientY: number }): Point => {
		const rect = (ref.current as HTMLCanvasElement).getBoundingClientRect();
		const scale = size / rect.width;
		return {
			x: Math.floor((event.clientX - rect.left) * scale) + offset,
			y: Math.floor((event.clientY - rect.top) * scale) + offset,
		};
	};

	const handleDown = (event: PointerEvent<HTMLCanvasElement>) => {
		if (tool === "scroll" || event.button !== 0 || stroke.current) return;
		const point = toPoint(event);
		if (tool === "fill") {
			onEdit(floodFill(design, point, value, bounds));
			return;
		}
		event.currentTarget.setPointerCapture(event.pointerId);
		const canvas = drawLine(design, point, point, value, bounds);
		stroke.current = { pointerId: event.pointerId, last: point, canvas };
		setDraft(canvas);
	};

	const handleMove = (event: PointerEvent<HTMLCanvasElement>) => {
		const current = stroke.current;
		if (current?.pointerId !== event.pointerId) return;
		// ブラウザがまとめたイベントも使い、曲線を実際の軌跡に近づける
		const events = event.nativeEvent.getCoalescedEvents?.() ?? [];
		for (const item of events.length > 0 ? events : [event]) {
			const point = toPoint(item);
			current.canvas = drawLine(
				current.canvas,
				current.last,
				point,
				value,
				bounds,
			);
			current.last = point;
		}
		setDraft(current.canvas);
	};

	const finish = (
		event: PointerEvent<HTMLCanvasElement>,
		completed: boolean,
	) => {
		const current = stroke.current;
		if (current?.pointerId !== event.pointerId) return;
		stroke.current = null;
		setDraft(undefined);
		if (completed) onEdit(current.canvas);
	};

	return (
		<div className="aspect-square overflow-auto border border-gray-300 rounded-md">
			<canvas
				ref={ref}
				width={size * CELL}
				height={size * CELL}
				aria-label="Pixel editor"
				onPointerDown={handleDown}
				onPointerMove={handleMove}
				onPointerUp={(event) => finish(event, true)}
				onPointerCancel={(event) => finish(event, false)}
				style={{
					width: `${zoom * 100}%`,
					maxWidth: "none",
					// 描画中に画面がスクロールしないようにする
					touchAction: tool === "scroll" ? "auto" : "none",
					cursor: tool === "scroll" ? "default" : "crosshair",
				}}
				className="block"
			/>
		</div>
	);
}

const PALETTE = {
	black: "#111827",
	white: "#ffffff",
	unspecified: "#e8eef9",
	/** 未指定の位置にある、生成結果の黒モジュール */
	generated: "#bccbe6",
	/** 変更できない機能パターンの黒モジュール */
	fixed: "#7d93bd",
	grid: "#9ca3af66",
};

function paint(
	context: CanvasRenderingContext2D,
	design: DesignCanvas,
	version: number,
	result: QArtResult | undefined,
	showGrid: boolean,
) {
	const size = moduleCount(version);
	const offset = canvasOffset(version);
	const generatedColor = (x: number, y: number): string => {
		if (!result) return PALETTE.unspecified;
		const shift = offset - canvasOffset(result.version);
		const rx = x + shift;
		const ry = y + shift;
		if (rx < 0 || rx >= result.size || ry < 0 || ry >= result.size) {
			return PALETTE.unspecified;
		}
		const index = ry * result.size + rx;
		if (result.modules[index] === 0) return PALETTE.unspecified;
		return result.control[index] === ModuleControl.function
			? PALETTE.fixed
			: PALETTE.generated;
	};

	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			const value = design[(y + offset) * CANVAS_SIZE + x + offset];
			context.fillStyle =
				value === 1
					? PALETTE.black
					: value === 0
						? PALETTE.white
						: generatedColor(x, y);
			context.fillRect(x * CELL, y * CELL, CELL, CELL);
		}
	}
	if (!showGrid) return;
	context.fillStyle = PALETTE.grid;
	for (let i = 1; i < size; i++) {
		context.fillRect(i * CELL, 0, 1, size * CELL);
		context.fillRect(0, i * CELL, size * CELL, 1);
	}
}
