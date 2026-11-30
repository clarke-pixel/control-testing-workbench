// Fixture integrity: each synthetic evidence file opens with the parser the
// stack prescribes for it, and carries the content later phases rely on.
import { readFileSync } from "node:fs";
import path from "node:path";
import MsgReader from "@kenjiuno/msgreader";
import ExcelJS from "exceljs";
import { simpleParser } from "mailparser";
import mammoth from "mammoth";
import { describe, expect, it } from "vitest";

const fx = (p: string) => readFileSync(path.join(__dirname, "../fixtures", p));
/** exceljs and msgreader type their inputs as ArrayBuffer; Node 22 Buffer typings differ. */
const ab = (b: Buffer) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;

async function pdfText(bytes: Buffer) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes) }).promise;
  let text = "";
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    text += content.items.map((it) => ("str" in it ? it.str : "")).join(" ");
  }
  return { text, pages: doc.numPages };
}

describe("fixtures", () => {
  it("RCM workbook has the default headers and 8 data rows", async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(ab(fx("rcm/sample-rcm.xlsx")));
    const ws = wb.getWorksheet("RCM")!;
    expect(ws.getRow(1).getCell(1).value).toBe("Risk ID");
    expect(ws.actualRowCount).toBe(9);
  });

  it("text PDF has a text layer with the reviewer sign-off", async () => {
    const { text } = await pdfText(fx("evidence/FIN-01_bank-reconciliation_Mar-26.pdf"));
    expect(text).toContain("Fiona Controller");
    expect(text).toContain("08/04/2026");
    expect(text).toContain("London Insurance Co.");
    expect(text).not.toMatch(/Barclays|Oracle/);
  });

  it("scanned PDF has no text layer (needs OCR)", async () => {
    const { text, pages } = await pdfText(fx("evidence/FIN-01_bank-reconciliation_Jun-26_scan.pdf"));
    expect(pages).toBeGreaterThan(0);
    expect(text.trim()).toBe("");
  });

  it("DOCX minutes parse with mammoth", async () => {
    const { value } = await mammoth.extractRawText({ buffer: fx("evidence/ACT-01_reserving-committee-minutes_Q1-26.docx") });
    expect(value).toContain("Minutes approved by the Chair, Jide Okafor, on 6 May 2026.");
  });

  it("XLSX keeps sheet names and cell references", async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(ab(fx("evidence/FIN-02_TPA-bordereau-reconciliation_Mar-26.xlsx")));
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Summary", "Bordereau"]);
    expect(wb.getWorksheet("Summary")!.getCell("A9").value).toMatch(/delegated authority limit/);
  });

  it("PNG is a valid image", () => {
    expect(fx("evidence/SOX-01_journal-approval-rule_screenshot.png").subarray(0, 8)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    );
  });

  it("EML parses with mailparser and carries a PDF attachment", async () => {
    const mail = await simpleParser(fx("evidence/INV-01_valuation-email_Q1-26.eml"));
    expect(mail.subject).toContain("Q1 2026 portfolio valuation");
    expect(mail.attachments).toHaveLength(1);
    expect(mail.attachments[0].contentType).toBe("application/pdf");
    const { text } = await pdfText(mail.attachments[0].content);
    expect(text).toContain("0.005%");
  });

  it("MSG parses with msgreader and its attachment duplicates the bordereau workbook", () => {
    const reader = new MsgReader(ab(fx("evidence/FIN-02_DA-manager-approval_Mar-26.msg")));
    const data = reader.getFileData();
    expect(data.subject).toContain("approved");
    expect(data.senderName).toBe("Dana Mercer");
    const att = reader.getAttachment(data.attachments![0]);
    expect(Buffer.from(att.content)).toEqual(fx("evidence/FIN-02_TPA-bordereau-reconciliation_Mar-26.xlsx"));
  });

  it("population listing has 412 journals", async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(ab(fx("populations/sox01-manual-journals-2026.xlsx")));
    expect(wb.getWorksheet("Journals")!.actualRowCount).toBe(413);
  });
});
