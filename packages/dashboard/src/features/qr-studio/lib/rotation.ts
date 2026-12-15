/** 時計回りの回転角 */
export type Rotation = 0 | 90 | 180 | 270;

export const ROTATIONS: readonly Rotation[] = [0, 90, 180, 270];

/** size * size の格子を時計回りに回転する。 */
export function rotateGrid<T extends Int8Array | Uint8Array>(
	grid: T,
	size: number,
	rotation: Rotation,
): T {
	const rotated = grid.slice() as T;
	const last = size - 1;
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			const [sx, sy] =
				rotation === 0
					? [x, y]
					: rotation === 90
						? [y, last - x]
						: rotation === 180
							? [last - x, last - y]
							: [last - y, x];
			rotated[y * size + x] = grid[sy * size + sx];
		}
	}
	return rotated;
}

export function inverseRotation(rotation: Rotation): Rotation {
	return ((360 - rotation) % 360) as Rotation;
}
