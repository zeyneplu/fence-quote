export interface StainableAreaInput {
  /** Total fence length in feet (0 or more). */
  lengthFt: number;
  /** Fence height in feet (more than 0). */
  heightFt: number;
  /** How many faces of the fence are stained. */
  sides: 1 | 2;
}

/** Surface area to stain, in square feet: length x height x sides. */
export function stainableAreaSqFt({ lengthFt, heightFt, sides }: StainableAreaInput): number {
  if (!Number.isFinite(lengthFt) || lengthFt < 0) {
    throw new RangeError("lengthFt must be a finite number >= 0");
  }
  if (!Number.isFinite(heightFt) || heightFt <= 0) {
    throw new RangeError("heightFt must be a finite number > 0");
  }
  return lengthFt * heightFt * sides;
}
