// RCM workbook parsing and validation. Pure functions (no database), so they
// can be unit-tested against the fixtures. Nothing is imported unless every
// row validates; errors are reported row by row.
import ExcelJS from "exceljs";
import { rcmMapping, type RcmField } from "@/config/rcm-mapping";
import type { Frequency } from "@/lib/domain/enums";
import {
  normaliseControlType,
  normaliseFrequency,
  normaliseNature,
  normaliseYesNo,
  performerType,
} from "./normalise";

export interface RcmError {
  /** Spreadsheet row number (1-based); 0 for workbook-level errors. */
  row: number;
  column?: string;
  message: string;
}

export interface ParsedControl {
  controlRef: string;
  description: string;
  owner: string;
  performer: string;
  performerType: "IN_HOUSE" | "THIRD_PARTY";
  frequency: Frequency;
  isKey: boolean;
  nature: "MANUAL" | "AUTOMATED";
  controlType: "PREVENTIVE" | "DETECTIVE";
  assertion: string | null;
  system: string | null;
  itgcReliance: boolean;
  riskRefs: string[];
  sourceRows: number[];
}

export interface ParsedRisk {
  riskRef: string;
  description: string;
  category: string | null;
}

export type RcmParseResult =
  | { ok: true; controls: ParsedControl[]; risks: ParsedRisk[]; rowCount: number }
  | { ok: false; errors: RcmError[] };

/** Fields compared when the same Control ID appears on several rows, and in diffs. */
export const CONTROL_COMPARE_FIELDS = [
  "description",
  "owner",
  "performer",
  "frequency",
  "isKey",
  "nature",
  "controlType",
  "assertion",
  "system",
  "itgcReliance",
] as const satisfies readonly (keyof ParsedControl)[];

const FIELD_LABELS: Record<(typeof CONTROL_COMPARE_FIELDS)[number], string> = {
  description: "Control Description",
  owner: "Control Owner",
  performer: "Performer",
  frequency: "Frequency",
  isKey: "Key Control",
  nature: "Nature",
  controlType: "Control Type",
  assertion: "Assertion",
  system: "System",
  itgcReliance: "ITGC Reliance",
};

export function fieldLabel(f: string): string {
  return (FIELD_LABELS as Record<string, string>)[f] ?? f;
}

/** Plain text from an ExcelJS cell value (rich text, formulas, hyperlinks, dates). */
export function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
    if ("text" in v && typeof v.text === "string") return v.text;
    if ("result" in v) return cellText((v as { result?: ExcelJS.CellValue }).result ?? null);
    if ("error" in v) return "";
  }
  return String(v);
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

export async function parseRcm(bytes: Uint8Array): Promise<RcmParseResult> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  } catch {
    return { ok: false, errors: [{ row: 0, message: "The file could not be read as an Excel workbook (.xlsx)." }] };
  }
  const ws = rcmMapping.sheetName ? wb.getWorksheet(rcmMapping.sheetName) : wb.worksheets[0];
  if (!ws) {
    return { ok: false, errors: [{ row: 0, message: `Worksheet "${rcmMapping.sheetName}" not found.` }] };
  }

  // Locate columns by header text.
  const headerRow = ws.getRow(rcmMapping.headerRow);
  const headerIndex = new Map<string, number>();
  headerRow.eachCell((cell, col) => headerIndex.set(norm(cellText(cell.value)), col));
  const colOf = {} as Record<RcmField, number | undefined>;
  const errors: RcmError[] = [];
  for (const [field, def] of Object.entries(rcmMapping.columns) as [RcmField, { header: string; required: boolean }][]) {
    colOf[field] = headerIndex.get(norm(def.header));
    if (def.required && !colOf[field]) {
      errors.push({ row: rcmMapping.headerRow, column: def.header, message: `Required column "${def.header}" is missing. Check config/rcm-mapping.ts.` });
    }
  }
  if (errors.length) return { ok: false, errors };

  const controls = new Map<string, ParsedControl>();
  const risks = new Map<string, ParsedRisk>();
  const seenPairs = new Set<string>();
  let rowCount = 0;

  for (let r = rcmMapping.headerRow + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const get = (f: RcmField) => (colOf[f] ? cellText(row.getCell(colOf[f]!).value).trim() : "");
    const values = Object.keys(rcmMapping.columns).map((f) => get(f as RcmField));
    if (values.every((v) => v === "")) continue; // blank row
    rowCount++;
    const rowErrors: RcmError[] = [];
    const err = (field: RcmField, message: string) =>
      rowErrors.push({ row: r, column: rcmMapping.columns[field].header, message });

    for (const [field, def] of Object.entries(rcmMapping.columns) as [RcmField, { header: string; required: boolean }][]) {
      if (def.required && !get(field)) err(field, `${def.header} is required.`);
    }

    const frequencyRaw = get("frequency");
    const frequency = normaliseFrequency(frequencyRaw);
    if (frequencyRaw && !frequency) {
      err("frequency", `"${frequencyRaw}" is not a recognised frequency. Use Annual, Quarterly, Monthly, Weekly, Daily or Multiple-daily.`);
    }
    const keyRaw = get("keyControl");
    const isKey = normaliseYesNo(keyRaw);
    if (keyRaw && isKey === null) err("keyControl", `"${keyRaw}" must be Y or N.`);
    const natureRaw = get("nature");
    const nature = normaliseNature(natureRaw);
    if (natureRaw && !nature) err("nature", `"${natureRaw}" must be Manual or Automated.`);
    const typeRaw = get("controlType");
    const controlType = normaliseControlType(typeRaw);
    if (typeRaw && !controlType) err("controlType", `"${typeRaw}" must be Preventive or Detective.`);
    const itgcRaw = get("itgcReliance");
    const itgc = itgcRaw ? normaliseYesNo(itgcRaw) : false;
    if (itgcRaw && itgc === null) err("itgcReliance", `"${itgcRaw}" must be Y or N.`);

    const riskRef = get("riskId");
    const controlRef = get("controlId");
    const pair = `${riskRef}\u0000${controlRef}`;
    if (riskRef && controlRef && seenPairs.has(pair)) {
      err("controlId", `Risk ${riskRef} and control ${controlRef} appear together on more than one row.`);
    }
    seenPairs.add(pair);

    if (rowErrors.length) {
      errors.push(...rowErrors);
      continue;
    }

    // Risk: first occurrence wins; later rows must agree.
    const risk: ParsedRisk = { riskRef, description: get("riskDescription"), category: get("riskCategory") || null };
    const existingRisk = risks.get(riskRef);
    if (!existingRisk) risks.set(riskRef, risk);
    else if (existingRisk.description !== risk.description) {
      errors.push({ row: r, column: rcmMapping.columns.riskDescription.header, message: `Risk ${riskRef} has a different description from an earlier row.` });
      continue;
    }

    const control: ParsedControl = {
      controlRef,
      description: get("controlDescription"),
      owner: get("controlOwner"),
      performer: get("performer"),
      performerType: performerType(get("performer")),
      frequency: frequency!,
      isKey: isKey!,
      nature: nature!,
      controlType: controlType!,
      assertion: get("assertion") || null,
      system: get("system") || null,
      itgcReliance: itgc ?? false,
      riskRefs: [riskRef],
      sourceRows: [r],
    };
    const existing = controls.get(controlRef);
    if (!existing) {
      controls.set(controlRef, control);
    } else {
      // Repeated rows are how a control links to several risks; the control fields must match.
      const differing = CONTROL_COMPARE_FIELDS.filter((f) => existing[f] !== control[f]);
      if (differing.length) {
        errors.push({
          row: r,
          column: rcmMapping.columns.controlId.header,
          message: `Duplicate Control ID ${controlRef}: differs from row ${existing.sourceRows[0]} in ${differing.map(fieldLabel).join(", ")}.`,
        });
        continue;
      }
      existing.riskRefs.push(riskRef);
      existing.sourceRows.push(r);
    }
  }

  if (rowCount === 0) errors.push({ row: 0, message: "The RCM contains no data rows." });
  if (errors.length) return { ok: false, errors: errors.sort((a, b) => a.row - b.row) };
  return { ok: true, controls: [...controls.values()], risks: [...risks.values()], rowCount };
}

// ─────────────────────────────── Diff ───────────────────────────────

export interface ControlSnapshot {
  controlRef: string;
  riskRefs: string[];
  [field: string]: unknown;
}

export interface RcmDiff {
  added: string[];
  removed: string[];
  changed: { controlRef: string; fields: { field: string; before: unknown; after: unknown }[] }[];
  unchanged: string[];
}

export function diffControls(previous: ControlSnapshot[], next: ControlSnapshot[]): RcmDiff {
  const prev = new Map(previous.map((c) => [c.controlRef, c]));
  const nxt = new Map(next.map((c) => [c.controlRef, c]));
  const diff: RcmDiff = { added: [], removed: [], changed: [], unchanged: [] };
  for (const [ref, c] of nxt) {
    const p = prev.get(ref);
    if (!p) {
      diff.added.push(ref);
      continue;
    }
    const fields: RcmDiff["changed"][number]["fields"] = [];
    for (const f of CONTROL_COMPARE_FIELDS) {
      if ((p[f] ?? null) !== (c[f] ?? null)) fields.push({ field: fieldLabel(f), before: p[f] ?? null, after: c[f] ?? null });
    }
    const pr = [...p.riskRefs].sort().join(", ");
    const nr = [...c.riskRefs].sort().join(", ");
    if (pr !== nr) fields.push({ field: "Linked risks", before: pr, after: nr });
    if (fields.length) diff.changed.push({ controlRef: ref, fields });
    else diff.unchanged.push(ref);
  }
  for (const ref of prev.keys()) if (!nxt.has(ref)) diff.removed.push(ref);
  diff.added.sort();
  diff.removed.sort();
  diff.unchanged.sort();
  diff.changed.sort((a, b) => a.controlRef.localeCompare(b.controlRef));
  return diff;
}
