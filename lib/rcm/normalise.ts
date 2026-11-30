// Normalisation of raw RCM cell values, driven by config/rcm-mapping.ts.
import { rcmMapping } from "@/config/rcm-mapping";
import { Frequency } from "@/lib/domain/enums";

export function normaliseFrequency(raw: unknown): Frequency | null {
  const key = String(raw ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  const mapped = rcmMapping.frequencyAliases[key];
  const parsed = Frequency.safeParse(mapped);
  return parsed.success ? parsed.data : null;
}

export function normaliseYesNo(raw: unknown): boolean | null {
  const v = String(raw ?? "").trim().toLowerCase();
  if (["y", "yes", "true", "1"].includes(v)) return true;
  if (["n", "no", "false", "0"].includes(v)) return false;
  return null;
}

export function performerType(performer: string): "IN_HOUSE" | "THIRD_PARTY" {
  const v = performer.trim().toLowerCase();
  return (rcmMapping.inHousePerformerValues as readonly string[]).includes(v) ? "IN_HOUSE" : "THIRD_PARTY";
}

export function normaliseNature(raw: unknown): "MANUAL" | "AUTOMATED" | null {
  const v = String(raw ?? "").trim().toLowerCase();
  if (v.startsWith("manual")) return "MANUAL";
  if (v.startsWith("auto")) return "AUTOMATED";
  return null;
}

export function normaliseControlType(raw: unknown): "PREVENTIVE" | "DETECTIVE" | null {
  const v = String(raw ?? "").trim().toLowerCase();
  if (v.startsWith("prevent")) return "PREVENTIVE"; // accepts "preventive" and "preventative"
  if (v.startsWith("detect")) return "DETECTIVE";
  return null;
}
