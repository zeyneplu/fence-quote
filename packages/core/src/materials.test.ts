import { describe, expect, it } from "vitest";
import { estimateJobCosts, estimateMaterials, type MaterialAssumptions } from "./materials";

// Test-only assumptions: 125 sq ft per gallon, 5-gallon pail at $200.00, $50.00 supplies.
const m: MaterialAssumptions = {
  productName: "Test stain",
  coverageSqFtPerGallon: 125,
  pailGallons: 5,
  pailCents: 20000,
  suppliesPerJobCents: 5000,
};

describe("estimateMaterials", () => {
  it.each([
    // area, gallons needed, whole pails, cost = pails x $200 + $50
    { area: 1000, gallons: 8, pails: 2, cost: 45000 },
    { area: 625, gallons: 5, pails: 1, cost: 25000 }, // exactly one pail
    { area: 626, gallons: 5.008, pails: 2, cost: 45000 }, // just over -> buy another
    { area: 1300, gallons: 10.4, pails: 3, cost: 65000 },
  ])("$area sq ft -> $pails pail(s), $cost cents", ({ area, gallons, pails, cost }) => {
    const e = estimateMaterials(area, m);
    expect(e.gallonsNeeded).toBeCloseTo(gallons, 6);
    expect(e.pails).toBe(pails);
    expect(e.costCents).toBe(cost);
  });

  it("costs nothing when there is nothing to stain", () => {
    expect(estimateMaterials(0, m)).toMatchObject({ pails: 0, costCents: 0 });
  });

  it("rejects a negative area", () => {
    expect(() => estimateMaterials(-1, m)).toThrow(RangeError);
  });
});

describe("estimateJobCosts", () => {
  it("shows what is left for the crew after materials", () => {
    // $1500.00 job, 1000 sq ft -> $450.00 materials, $1050.00 left, $525.00 each for 2
    expect(estimateJobCosts({ workCents: 150000, areaSqFt: 1000, crewSize: 2 }, m)).toMatchObject({
      materialsCents: 45000,
      labourCents: 105000,
      labourPerPersonCents: 52500,
      materialsSharePct: 30,
    });
  });

  it("reports a loss as negative labour instead of hiding it", () => {
    // $350.00 job needing 2 pails -> $450.00 materials
    const c = estimateJobCosts({ workCents: 35000, areaSqFt: 1000, crewSize: 2 }, m);
    expect(c.labourCents).toBe(-10000);
  });

  it("rejects a crew of zero", () => {
    expect(() => estimateJobCosts({ workCents: 1, areaSqFt: 1, crewSize: 0 }, m)).toThrow(RangeError);
  });
});
