// Enum-like domain values. Stored as strings in the database (portable across
// SQLite and Postgres) and validated with Zod at every write boundary.
import { z } from "zod";

export const UserRole = z.enum(["TESTER", "REVIEWER"]);
export type UserRole = z.infer<typeof UserRole>;

export const EngagementStatus = z.enum([
  "PLANNING",
  "FIELDWORK",
  "REVIEW",
  "SIGNED_OFF", // signed off and locked (read-only)
]);
export type EngagementStatus = z.infer<typeof EngagementStatus>;

export const Frequency = z.enum([
  "Annual",
  "Quarterly",
  "Monthly",
  "Weekly",
  "Daily",
  "Multiple-daily",
]);
export type Frequency = z.infer<typeof Frequency>;

export const PerformerType = z.enum(["IN_HOUSE", "THIRD_PARTY"]);
export const ControlNature = z.enum(["MANUAL", "AUTOMATED"]);
export const ControlType = z.enum(["PREVENTIVE", "DETECTIVE"]);

export const ScriptType = z.enum(["TOD", "TOE"]);
export const ScriptStatus = z.enum(["DRAFT", "APPROVED", "SUPERSEDED"]);

export const SelectionMethod = z.enum(["RANDOM_SEEDED", "MANUAL"]);

export const ExtractionStatus = z.enum(["PENDING", "DONE", "FAILED", "UNSUPPORTED"]);

export const LinkSource = z.enum(["AI", "HUMAN"]);
export const LinkStatus = z.enum(["SUGGESTED", "CONFIRMED", "REJECTED"]);

export const AiVerdict = z.enum(["SATISFIED", "NOT_SATISFIED", "INSUFFICIENT_EVIDENCE"]);
export type AiVerdict = z.infer<typeof AiVerdict>;
export const Confidence = z.enum(["HIGH", "MEDIUM", "LOW"]);

export const HumanDecision = z.enum(["ACCEPTED", "OVERRIDDEN", "MORE_EVIDENCE_REQUESTED"]);
export const FinalVerdict = z.enum(["SATISFIED", "NOT_SATISFIED"]);

export const Severity = z.enum(["DEFICIENCY", "SIGNIFICANT_DEFICIENCY", "MATERIAL_WEAKNESS"]);
export const Extent = z.enum(["ISOLATED", "SYSTEMIC"]);

export const ControlConclusion = z.enum(["EFFECTIVE", "EFFECTIVE_WITH_EXCEPTIONS", "INEFFECTIVE"]);

export const ReportFormat = z.enum(["DOCX", "XLSX", "PDF"]);

export const AuditAction = z.enum([
  "CREATE",
  "UPDATE",
  "DELETE",
  "IMPORT",
  "AI_CALL",
  "DECISION",
  "APPROVE",
  "SIGN_OFF",
  "LOCK",
  "UNLOCK",
  "UPLOAD",
  "GENERATE_REPORT",
  "SETTINGS_CHANGE",
]);
export type AuditAction = z.infer<typeof AuditAction>;

/** UK-English display labels. */
export const labels = {
  role: { TESTER: "Tester", REVIEWER: "Reviewer" },
  engagementStatus: {
    PLANNING: "Planning",
    FIELDWORK: "Fieldwork",
    REVIEW: "In review",
    SIGNED_OFF: "Signed off (locked)",
  },
  conclusion: {
    EFFECTIVE: "Effective",
    EFFECTIVE_WITH_EXCEPTIONS: "Effective with exceptions",
    INEFFECTIVE: "Ineffective",
  },
} as const;

/** TOD design attributes must cover all four aspects. */
export const DesignAspect = z.enum(["RISK_ADDRESSED", "PRECISION", "COMPETENCE_AUTHORITY", "EVIDENCE_OF_REVIEW"]);
export type DesignAspect = z.infer<typeof DesignAspect>;
export const designAspectLabels: Record<DesignAspect, string> = {
  RISK_ADDRESSED: "Addresses the risk",
  PRECISION: "Precision",
  COMPETENCE_AUTHORITY: "Competence and authority",
  EVIDENCE_OF_REVIEW: "Evidence of review",
};
