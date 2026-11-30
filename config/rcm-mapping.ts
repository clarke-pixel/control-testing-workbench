// RCM column mapping. Correct the header text here if your RCM uses different
// headings; nothing else in the codebase refers to the raw header strings.
// Matching is case-insensitive and ignores surrounding whitespace.

export const rcmMapping = {
  /** Worksheet to read. null = the first sheet in the workbook. */
  sheetName: null as string | null,
  /** 1-based row that holds the column headers. */
  headerRow: 1,
  columns: {
    riskId: { header: "Risk ID", required: true },
    riskDescription: { header: "Risk Description", required: true },
    riskCategory: { header: "Risk Category", required: false },
    controlId: { header: "Control ID", required: true },
    controlDescription: { header: "Control Description", required: true },
    controlOwner: { header: "Control Owner", required: true },
    performer: { header: "Performer", required: true },
    frequency: { header: "Frequency", required: true },
    keyControl: { header: "Key Control (Y/N)", required: true },
    controlType: { header: "Control Type", required: true }, // Preventive / Detective
    nature: { header: "Nature (Manual/Automated)", required: true },
    assertion: { header: "Assertion", required: false },
    system: { header: "System", required: false },
    itgcReliance: { header: "ITGC Reliance (Y/N)", required: false },
  },
  /**
   * Performer values that mean the control is run in-house. Anything else is
   * treated as the name of a third-party provider.
   */
  inHousePerformerValues: ["in-house", "in house", "internal"],
  /** Raw frequency text → normalised frequency. Keys are lower-case. */
  frequencyAliases: {
    annual: "Annual",
    annually: "Annual",
    yearly: "Annual",
    quarterly: "Quarterly",
    monthly: "Monthly",
    weekly: "Weekly",
    daily: "Daily",
    "multiple-daily": "Multiple-daily",
    "multiple daily": "Multiple-daily",
    "multiple times a day": "Multiple-daily",
    "multiple times per day": "Multiple-daily",
    "ad hoc": "Multiple-daily",
    recurring: "Multiple-daily",
    continuous: "Multiple-daily",
  } as Record<string, string>,
} as const;

export type RcmField = keyof typeof rcmMapping.columns;
