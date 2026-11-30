// Default SOX-style sample-sizing table. Editable at runtime in Settings; these
// values seed the 'sampling' setting.
import type { Frequency } from "@/lib/domain/enums";

export interface SamplingSettings {
  byFrequency: Record<Frequency, number>;
  /** Override for key controls. null = use the frequency table. */
  keyControlOverride: { size: number | null; rationale: string };
  /** Override for automated controls with ITGC reliance (benchmarking: test one). */
  automatedWithItgcOverride: { size: number | null; rationale: string };
}

export const defaultSampling: SamplingSettings = {
  byFrequency: {
    Annual: 1,
    Quarterly: 2,
    Monthly: 2,
    Weekly: 5,
    Daily: 25,
    "Multiple-daily": 25,
  },
  keyControlOverride: { size: null, rationale: "" },
  automatedWithItgcOverride: {
    size: 1,
    rationale:
      "Automated control with reliance on effective ITGCs (change management and access): a test of one instance is sufficient.",
  },
};
