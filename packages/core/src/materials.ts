export interface MaterialAssumptions {
  productName: string;
  coverageSqFtPerGallon: number;
  pailGallons: number;
  pailCents: number;
  /** Tape, rollers, sprayer tips, fuel for the washer, etc. */
  suppliesPerJobCents: number;
}

export interface MaterialEstimate {
  gallonsNeeded: number;
  pails: number;
  costCents: number;
}

export interface JobCosts {
  materialsCents: number;
  labourCents: number;
  labourPerPersonCents: number;
  materialsSharePct: number;
}

/**
 * ASSUMPTIONS, not checked figures: coverage, pail price and supplies are
 * round placeholder numbers until the owner supplies the real ones.
 */
export const DEFAULT_MATERIALS: MaterialAssumptions = {
  productName: "Ready Seal stain and sealer, 5-gallon pail",
  coverageSqFtPerGallon: 125,
  pailGallons: 5,
  pailCents: 20000,
  suppliesPerJobCents: 5000,
};

/** Stain to buy for an area. Pails are whole: any remainder means one more pail. */
export function estimateMaterials(areaSqFt: number, m: MaterialAssumptions): MaterialEstimate {
  if (!Number.isFinite(areaSqFt) || areaSqFt < 0) {
    throw new RangeError("areaSqFt must be a finite number >= 0");
  }
  if (areaSqFt === 0) {
    return { gallonsNeeded: 0, pails: 0, costCents: 0 };
  }
  // Round away float noise so an exact pail does not become pail + 1.
  const gallonsNeeded = Math.round((areaSqFt / m.coverageSqFtPerGallon) * 1e6) / 1e6;
  const pails = Math.ceil(gallonsNeeded / m.pailGallons);
  return { gallonsNeeded, pails, costCents: pails * m.pailCents + m.suppliesPerJobCents };
}

/**
 * Internal view for the business, never shown to the customer: what the
 * job leaves for the crew once materials are paid for.
 */
export function estimateJobCosts(
  job: { workCents: number; areaSqFt: number; crewSize: number },
  m: MaterialAssumptions,
): JobCosts {
  if (!Number.isInteger(job.crewSize) || job.crewSize < 1) {
    throw new RangeError("crewSize must be a whole number >= 1");
  }
  const materialsCents = estimateMaterials(job.areaSqFt, m).costCents;
  const labourCents = job.workCents - materialsCents;
  return {
    materialsCents,
    labourCents,
    labourPerPersonCents: Math.round(labourCents / job.crewSize),
    materialsSharePct: job.workCents > 0 ? Math.round((materialsCents / job.workCents) * 100) : 0,
  };
}
