// Synthetic RCM for London Insurance Co., a fictitious London Market insurer.
// Single source of truth for the fixture workbook (scripts/generate-fixtures.ts)
// and the seed (prisma/seed.ts). All names and figures are invented.

export interface RcmRow {
  "Risk ID": string;
  "Risk Description": string;
  "Risk Category": string;
  "Control ID": string;
  "Control Description": string;
  "Control Owner": string;
  Performer: string;
  Frequency: string;
  "Key Control (Y/N)": "Y" | "N";
  "Control Type": "Preventive" | "Detective";
  "Nature (Manual/Automated)": "Manual" | "Automated";
  Assertion: string;
  System: string;
  "ITGC Reliance (Y/N)": "Y" | "N" | "";
}

export const RCM_HEADERS: (keyof RcmRow)[] = [
  "Risk ID",
  "Risk Description",
  "Risk Category",
  "Control ID",
  "Control Description",
  "Control Owner",
  "Performer",
  "Frequency",
  "Key Control (Y/N)",
  "Control Type",
  "Nature (Manual/Automated)",
  "Assertion",
  "System",
  "ITGC Reliance (Y/N)",
];

const FIN01 = {
  "Control ID": "FIN-01",
  "Control Description":
    "Each month the Financial Controller's team prepares a reconciliation of the main GBP operating bank account (account ending 4471) between the bank statement and the general ledger. Reconciling items over £10,000 are investigated. The reconciliation is signed by the preparer and independently reviewed and signed by the Financial Controller within 5 working days of month end.",
  "Control Owner": "Financial Controller",
  Performer: "In-house",
  Frequency: "Monthly",
  "Key Control (Y/N)": "Y",
  "Control Type": "Detective",
  "Nature (Manual/Automated)": "Manual",
  Assertion: "Existence; Completeness; Accuracy",
  System: "General ledger",
  "ITGC Reliance (Y/N)": "",
} as const;

const FIN02 = {
  "Control ID": "FIN-02",
  "Control Description":
    "Each month the third-party claims administrator reconciles the paid claims bordereau to the claims bank account and confirms that every payment is within its delegated authority limit (£250,000 per claim). London Insurance Co.'s Delegated Authority Manager reviews the reconciliation and evidences approval by email within 10 working days of receipt.",
  "Control Owner": "Delegated Authority Manager",
  Performer: "Harbour Claims Services Ltd (TPA)",
  Frequency: "monthly", // deliberately lower-case to exercise normalisation
  "Key Control (Y/N)": "Y",
  "Control Type": "Detective",
  "Nature (Manual/Automated)": "Manual",
  Assertion: "Occurrence; Accuracy",
  System: "TPA claims system; general ledger",
  "ITGC Reliance (Y/N)": "",
} as const;

const INV01 = {
  "Control ID": "INV-01",
  "Control Description":
    "Each quarter the outsourced investment manager provides a portfolio valuation report. London Insurance Co.'s Investment Accountant compares the manager's valuation to the independent custodian statement; differences above 0.1% of portfolio value are investigated and the comparison is approved by the Head of Investments.",
  "Control Owner": "Head of Investments",
  Performer: "Meridian Example Asset Management",
  Frequency: "Quarterly",
  "Key Control (Y/N)": "Y",
  "Control Type": "Detective",
  "Nature (Manual/Automated)": "Manual",
  Assertion: "Valuation; Existence",
  System: "Custodian portal; Excel",
  "ITGC Reliance (Y/N)": "",
} as const;

const ACT01 = {
  "Control ID": "ACT-01",
  "Control Description":
    "Each quarter the Reserving Committee reviews and challenges the actuarial best estimate of IBNR by class of business, including movements against the prior quarter and actual-versus-expected analysis. The committee's challenge and approval are minuted and the minutes are approved by the Chair.",
  "Control Owner": "Chief Actuary",
  Performer: "In-house",
  Frequency: "Quarterly",
  "Key Control (Y/N)": "Y",
  "Control Type": "Detective",
  "Nature (Manual/Automated)": "Manual",
  Assertion: "Valuation; Completeness",
  System: "ResQ; Excel",
  "ITGC Reliance (Y/N)": "",
} as const;

const SOX01 = {
  "Control ID": "SOX-01",
  "Control Description":
    "The general ledger system enforces a workflow under which any manual journal of £50,000 or more cannot be posted until it has been approved by a user other than the preparer who holds the GL Journal Approver role.",
  "Control Owner": "Financial Controller",
  Performer: "In-house",
  Frequency: "Multiple-daily",
  "Key Control (Y/N)": "Y",
  "Control Type": "Preventive",
  "Nature (Manual/Automated)": "Automated",
  Assertion: "Occurrence; Accuracy",
  System: "General ledger",
  "ITGC Reliance (Y/N)": "Y",
} as const;

const CLM01 = {
  "Control ID": "CLM-01",
  "Control Description":
    "Each month the Head of Claims reviews the large loss report of every claim with a payment or reserve movement of £250,000 or more against the claims authority matrix. Any payment or reserve change above the handler's individual authority without a documented second approval is investigated and escalated to the Claims Committee. The review is evidenced by the Head of Claims' sign-off on the report within 10 working days of month end.",
  "Control Owner": "Head of Claims",
  Performer: "In-house",
  Frequency: "Monthly",
  "Key Control (Y/N)": "Y",
  "Control Type": "Detective",
  "Nature (Manual/Automated)": "Manual",
  Assertion: "Occurrence; Accuracy; Valuation",
  System: "Claims system",
  "ITGC Reliance (Y/N)": "",
} as const;

const UW01 = {
  "Control ID": "UW-01",
  "Control Description":
    "Each week Underwriting Operations compares every risk bound in the week with the underwriter's individual authority letter (line size, class and territory). Any risk bound outside authority without an approved referral to a Class Underwriter is escalated to the Chief Underwriting Officer, who decides on cancellation or ratification. The weekly check and its outcome are recorded in the authority-monitoring log.",
  "Control Owner": "Chief Underwriting Officer",
  Performer: "In-house",
  Frequency: "Weekly",
  "Key Control (Y/N)": "Y",
  "Control Type": "Detective",
  "Nature (Manual/Automated)": "Manual",
  Assertion: "Occurrence; Completeness",
  System: "Policy administration system",
  "ITGC Reliance (Y/N)": "",
} as const;

export const rcmRows: RcmRow[] = [
  {
    "Risk ID": "R-01",
    "Risk Description": "Cash balances are misstated because bank and ledger differences are not identified and resolved promptly.",
    "Risk Category": "Financial reporting",
    ...FIN01,
  },
  {
    "Risk ID": "R-02",
    "Risk Description": "Claims paid by the TPA are inaccurate or not recorded in the ledger.",
    "Risk Category": "Insurance – claims",
    ...FIN02,
  },
  {
    // Repeated row: FIN-02 also mitigates R-03.
    "Risk ID": "R-03",
    "Risk Description": "Claims are settled outside the delegated authority granted to the TPA.",
    "Risk Category": "Outsourcing / delegated authority",
    ...FIN02,
  },
  {
    "Risk ID": "R-04",
    "Risk Description": "Investments are misvalued in the financial statements because the outsourced manager's valuation is wrong.",
    "Risk Category": "Market / investments",
    ...INV01,
  },
  {
    "Risk ID": "R-05",
    "Risk Description": "IBNR reserves are materially misstated because actuarial assumptions are not challenged.",
    "Risk Category": "Reserving",
    ...ACT01,
  },
  {
    "Risk ID": "R-06",
    "Risk Description": "Unauthorised or erroneous manual journals are posted to the general ledger.",
    "Risk Category": "Financial reporting (SOX)",
    ...SOX01,
  },
  {
    "Risk ID": "R-07",
    "Risk Description": "Claims are paid or reserved outside approved claims authority, leading to overpayment or misstated claims reserves.",
    "Risk Category": "Insurance – claims",
    ...CLM01,
  },
  {
    "Risk ID": "R-08",
    "Risk Description": "Risks are written outside underwriting authority, exposing the company to losses it did not intend to accept.",
    "Risk Category": "Insurance – underwriting",
    ...UW01,
  },
];

export const engagementFixture = {
  name: "London Insurance Co. – 2026 Key Controls Testing (Q1–Q3)",
  periodStart: "2026-01-01",
  periodEnd: "2026-09-30",
};

export const userFixtures = [
  { name: "Tess Tester", email: "tester@example.test", role: "TESTER" },
  { name: "Rory Reviewer", email: "reviewer@example.test", role: "REVIEWER" },
] as const;
