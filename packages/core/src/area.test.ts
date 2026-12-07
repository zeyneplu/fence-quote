import { describe, expect, it } from "vitest";
import { stainableAreaSqFt } from "./area";

describe("stainableAreaSqFt", () => {
  it.each([
    { lengthFt: 100, heightFt: 6, sides: 1 as const, want: 600 },
    { lengthFt: 100, heightFt: 6, sides: 2 as const, want: 1200 },
    { lengthFt: 82.5, heightFt: 4, sides: 2 as const, want: 660 },
    { lengthFt: 0, heightFt: 6, sides: 2 as const, want: 0 },
  ])("$lengthFt ft x $heightFt ft, $sides side(s) -> $want sq ft", ({ lengthFt, heightFt, sides, want }) => {
    expect(stainableAreaSqFt({ lengthFt, heightFt, sides })).toBe(want);
  });

  it("rejects a negative length", () => {
    expect(() => stainableAreaSqFt({ lengthFt: -1, heightFt: 6, sides: 1 })).toThrow(RangeError);
  });

  it("rejects a zero or negative height", () => {
    expect(() => stainableAreaSqFt({ lengthFt: 10, heightFt: 0, sides: 1 })).toThrow(RangeError);
  });

  it("rejects a non-finite length", () => {
    expect(() => stainableAreaSqFt({ lengthFt: Number.NaN, heightFt: 6, sides: 1 })).toThrow(RangeError);
  });
});
