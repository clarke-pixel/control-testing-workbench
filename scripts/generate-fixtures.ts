// Generates the synthetic fixtures in /fixtures. Run with: npm run fixtures
// Output is committed; re-run only when the fixture content needs to change.
//
//   fixtures/rcm/sample-rcm.xlsx           valid 5-control RCM (FIN-02 on two rows)
//   fixtures/rcm/sample-rcm-invalid.xlsx   validation failures (for Phase 1 tests)
//   fixtures/rcm/sample-rcm-v2.xlsx        re-import: one added, one removed, one changed
//   fixtures/populations/sox01-manual-journals-2026.xlsx
//   fixtures/evidence/*                    PDF (text + scanned), DOCX, XLSX, PNG, EML, MSG
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";
import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import { chromium, type Browser } from "playwright";
import { RCM_HEADERS, rcmRows, type RcmRow } from "../fixtures/data/rcm";
import { buildMsg } from "./lib/msg-writer";

const ROOT = path.resolve(__dirname, "../fixtures");
const FIXED_DATE = new Date("2026-10-01T09:00:00Z");

function out(rel: string, bytes: Uint8Array | Buffer | string) {
  const p = path.join(ROOT, rel);
  mkdirSync(path.dirname(p), { recursive: true });
  writeFileSync(p, bytes);
  console.log("  wrote", path.relative(process.cwd(), p));
}

function newWorkbook() {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Control Testing Workbench fixtures";
  wb.created = FIXED_DATE;
  wb.modified = FIXED_DATE;
  return wb;
}

// ─────────────────────────────── RCM workbooks ───────────────────────────────

async function writeRcm(rel: string, rows: Partial<RcmRow>[]) {
  const wb = newWorkbook();
  const ws = wb.addWorksheet("RCM");
  ws.addRow(RCM_HEADERS);
  ws.getRow(1).font = { bold: true };
  for (const r of rows) ws.addRow(RCM_HEADERS.map((h) => r[h] ?? null));
  ws.columns.forEach((c, i) => (c.width = i === 4 || i === 1 ? 60 : 18));
  ws.views = [{ state: "frozen", ySplit: 1 }];
  out(rel, Buffer.from(await wb.xlsx.writeBuffer()));
}

async function rcmFixtures() {
  await writeRcm("rcm/sample-rcm.xlsx", rcmRows);

  // Invalid: missing required field, bad frequency, bad Y/N, conflicting duplicate Control ID.
  const invalid: Partial<RcmRow>[] = rcmRows.map((r) => ({ ...r }));
  invalid[0]["Control Owner"] = ""; // row 2: required field missing
  invalid[3].Frequency = "Fortnightly"; // row 5: not a recognised frequency
  invalid[4]["Key Control (Y/N)"] = "Maybe" as "Y"; // row 6: invalid Y/N
  invalid.push({
    ...rcmRows[5],
    "Risk ID": "R-09",
    "Control Description": "A different control that reuses the SOX-01 identifier.", // row 10: conflicting duplicate
  });
  await writeRcm("rcm/sample-rcm-invalid.xlsx", invalid);

  // v2: FIN-01 threshold changed, ACT-01 removed, INV-02 added.
  const v2: Partial<RcmRow>[] = rcmRows
    .filter((r) => r["Control ID"] !== "ACT-01")
    .map((r) =>
      r["Control ID"] === "FIN-01"
        ? {
            ...r,
            "Control Description": r["Control Description"].replace("£10,000", "£5,000"),
          }
        : { ...r },
    );
  v2.push({
    "Risk ID": "R-04",
    "Risk Description": rcmRows[3]["Risk Description"],
    "Risk Category": rcmRows[3]["Risk Category"],
    "Control ID": "INV-02",
    "Control Description":
      "Each month the Investment Accountant reconciles investment income reported by the outsourced manager to cash received at the custodian; the reconciliation is reviewed by the Head of Investments.",
    "Control Owner": "Head of Investments",
    Performer: "Meridian Example Asset Management",
    Frequency: "Monthly",
    "Key Control (Y/N)": "N",
    "Control Type": "Detective",
    "Nature (Manual/Automated)": "Manual",
    Assertion: "Completeness; Accuracy",
    System: "Custodian portal; Excel",
    "ITGC Reliance (Y/N)": "",
  });
  await writeRcm("rcm/sample-rcm-v2.xlsx", v2);
}

// ─────────────────────────────── Population ───────────────────────────────

/** Small deterministic PRNG so the population is identical on every run. */
function prng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function populationFixture() {
  const rand = prng(20260930);
  const preparers = ["A.Shah", "B.Morgan", "C.Nwosu", "D.Kowalski"];
  const approvers = ["F.Controller", "G.Deputy"];
  const wb = newWorkbook();
  const ws = wb.addWorksheet("Journals");
  ws.addRow([
    "Journal ID",
    "Posting Date",
    "Ledger",
    "Description",
    "Amount (GBP)",
    "Prepared By",
    "Approved By",
    "Approval Date",
  ]);
  ws.getRow(1).font = { bold: true };
  const start = Date.UTC(2026, 0, 2);
  const end = Date.UTC(2026, 8, 30);
  for (let i = 0; i < 412; i++) {
    const d = new Date(start + Math.floor(rand() * (end - start)));
    const amount = Math.round((50000 + rand() * 1450000) * 100) / 100;
    ws.addRow([
      `JNL-${String(4001 + i).padStart(6, "0")}`,
      d,
      "London Insurance Co. – GBP",
      ["Accrual", "Reclassification", "FX revaluation", "Reinsurance recoveries", "IBNR movement"][
        Math.floor(rand() * 5)
      ],
      amount,
      preparers[Math.floor(rand() * preparers.length)],
      approvers[Math.floor(rand() * approvers.length)],
      d,
    ]);
  }
  ws.getColumn(2).numFmt = "dd/mm/yyyy";
  ws.getColumn(8).numFmt = "dd/mm/yyyy";
  ws.getColumn(5).numFmt = "#,##0.00";
  ws.views = [{ state: "frozen", ySplit: 1 }];
  out("populations/sox01-manual-journals-2026.xlsx", Buffer.from(await wb.xlsx.writeBuffer()));
}

// ─────────────────────────────── HTML → PDF / PNG ───────────────────────────────

const docCss = `
  body { font-family: Arial, Helvetica, sans-serif; font-size: 11pt; color: #111; margin: 32px; }
  h1 { font-size: 16pt; margin-bottom: 4px; } h2 { font-size: 12pt; margin-top: 20px; }
  table { border-collapse: collapse; width: 100%; margin-top: 8px; }
  td, th { border: 1px solid #999; padding: 4px 6px; text-align: left; }
  td.num, th.num { text-align: right; }
  .muted { color: #555; font-size: 9pt; }
  .sig { margin-top: 24px; border-top: 1px solid #333; padding-top: 6px; width: 60%; }
`;

function bankRecHtml(o: {
  month: string;
  periodEnd: string;
  bankBalance: string;
  glBalance: string;
  items: [string, string, string][];
  preparer: string;
  preparedOn: string;
  reviewer: string;
  reviewedOn: string;
}) {
  const rows = o.items.map(([d, desc, amt]) => `<tr><td>${d}</td><td>${desc}</td><td class="num">${amt}</td></tr>`).join("");
  return `<html><head><style>${docCss}</style></head><body>
  <h1>London Insurance Co. – Bank Reconciliation</h1>
  <div class="muted">GBP operating account ending 4471 · general ledger account 1010-0100</div>
  <h2>Period: ${o.month} (as at ${o.periodEnd})</h2>
  <table>
    <tr><th>Item</th><th class="num">GBP</th></tr>
    <tr><td>Balance per bank statement</td><td class="num">${o.bankBalance}</td></tr>
    <tr><td>Balance per general ledger</td><td class="num">${o.glBalance}</td></tr>
  </table>
  <h2>Reconciling items</h2>
  <table><tr><th>Date</th><th>Description</th><th class="num">GBP</th></tr>${rows}</table>
  <p>All reconciling items over £10,000 have been investigated and are explained above. Unreconciled difference: £0.00.</p>
  <div class="sig">Prepared by: ${o.preparer} &nbsp; Date: ${o.preparedOn}</div>
  <div class="sig">Reviewed and approved by: ${o.reviewer}, Financial Controller &nbsp; Date: ${o.reviewedOn}</div>
  </body></html>`;
}

async function htmlToPdf(browser: Browser, html: string): Promise<Buffer> {
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: "load" });
  const pdf = await page.pdf({ format: "A4", printBackground: true });
  await page.close();
  return pdf;
}

async function htmlToPng(browser: Browser, html: string, width = 1000, height = 700): Promise<Buffer> {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: "load" });
  const png = await page.screenshot({ fullPage: true });
  await page.close();
  return png;
}

/** A "scanned" PDF: the page is a raster image with no text layer (needs OCR). */
async function scannedPdf(browser: Browser, html: string): Promise<Buffer> {
  const png = await htmlToPng(browser, html, 794, 1123);
  const img = `<html><head><style>@page{margin:0} body{margin:0} img{width:100%;filter:grayscale(1) contrast(1.1);transform:rotate(0.4deg)}</style></head>
    <body><img src="data:image/png;base64,${png.toString("base64")}"></body></html>`;
  return htmlToPdf(browser, img);
}

// ─────────────────────────────── Evidence ───────────────────────────────

async function evidenceFixtures(browser: Browser) {
  // 1. PDF (text layer): FIN-01 March 2026 – compliant (reviewed within 5 working days;
  //    3 and 6 April 2026 are Good Friday and Easter Monday).
  out(
    "evidence/FIN-01_bank-reconciliation_Mar-26.pdf",
    await htmlToPdf(
      browser,
      bankRecHtml({
        month: "March 2026",
        periodEnd: "31/03/2026",
        bankBalance: "4,812,340.17",
        glBalance: "4,790,115.42",
        items: [
          ["30/03/2026", "Outstanding lodgement – premium receipt, Broker ref LMB-22871", "-18,400.00"],
          ["31/03/2026", "Unpresented payment – claims settlement CHQ 100482", "40,624.75"],
        ],
        preparer: "Amira Shah",
        preparedOn: "02/04/2026",
        reviewer: "Fiona Controller",
        reviewedOn: "08/04/2026",
      }),
    ),
  );

  // 2. Scanned PDF (no text layer): FIN-01 June 2026 – reviewed late (planted exception:
  //    10/07/2026 is the 8th working day after 30 June).
  out(
    "evidence/FIN-01_bank-reconciliation_Jun-26_scan.pdf",
    await scannedPdf(
      browser,
      bankRecHtml({
        month: "June 2026",
        periodEnd: "30/06/2026",
        bankBalance: "5,104,882.60",
        glBalance: "5,104,882.60",
        items: [["—", "No reconciling items", "0.00"]],
        preparer: "Amira Shah",
        preparedOn: "03/07/2026",
        reviewer: "Fiona Controller",
        reviewedOn: "10/07/2026",
      }),
    ),
  );

  // 3. DOCX: ACT-01 Reserving Committee minutes Q1 2026.
  const cell = (t: string, bold = false) =>
    new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: t, bold })] })] });
  const ibnr: [string, string, string, string][] = [
    ["Class of business", "Q4 2025 IBNR (£m)", "Q1 2026 IBNR (£m)", "Movement (£m)"],
    ["Property treaty", "84.2", "91.7", "+7.5"],
    ["Marine cargo", "22.9", "21.4", "-1.5"],
    ["Casualty treaty", "143.6", "149.0", "+5.4"],
    ["Specialty (political risk)", "18.1", "18.3", "+0.2"],
  ];
  const minutes = new Document({
    creator: "London Insurance Co.",
    title: "Reserving Committee minutes – Q1 2026",
    sections: [
      {
        children: [
          new Paragraph({ text: "London Insurance Co. – Reserving Committee", heading: HeadingLevel.HEADING_1 }),
          new Paragraph({ text: "Minutes of the meeting held on 22 April 2026", heading: HeadingLevel.HEADING_2 }),
          new Paragraph("Present: Jide Okafor (Chair, Chief Financial Officer), Priya Raman (Chief Actuary), Tom Ellis (Head of Claims), Fiona Controller (Financial Controller). In attendance: Sam Hughes (Reserving Actuary, secretary)."),
          new Paragraph({ text: "1. Q1 2026 IBNR best estimate", heading: HeadingLevel.HEADING_2 }),
          new Paragraph("The Chief Actuary presented the Q1 2026 actuarial best estimate of IBNR by class of business, summarised below, together with the actual-versus-expected analysis for the quarter."),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: ibnr.map((r, i) => new TableRow({ children: r.map((c) => cell(c, i === 0)) })),
          }),
          new Paragraph({ text: "2. Challenge", heading: HeadingLevel.HEADING_2 }),
          new Paragraph("The Committee challenged the £7.5m increase in Property treaty IBNR. The Chief Actuary explained that it reflects the late-reported losses from the January 2026 European windstorm and an increase in the selected loss ratio for the 2025 underwriting year from 58% to 61%. The Head of Claims confirmed that the claims team's view of the windstorm is consistent with the actuarial estimate."),
          new Paragraph("The Committee also challenged the Casualty treaty actual-versus-expected result, where actual reported claims exceeded expected by £3.1m. The Committee requested a sensitivity analysis on the US casualty tail factor for the Q2 meeting."),
          new Paragraph({ text: "3. Resolution", heading: HeadingLevel.HEADING_2 }),
          new Paragraph("The Committee approved the Q1 2026 IBNR best estimate of £280.4m for inclusion in the quarterly financial statements, after the challenge recorded above."),
          new Paragraph({ text: "Action: Chief Actuary to present US casualty tail factor sensitivity at the Q2 2026 meeting.", alignment: AlignmentType.LEFT }),
          new Paragraph(""),
          new Paragraph({ children: [new TextRun({ text: "Minutes approved by the Chair, Jide Okafor, on 6 May 2026.", bold: true })] }),
        ],
      },
    ],
  });
  out("evidence/ACT-01_reserving-committee-minutes_Q1-26.docx", await Packer.toBuffer(minutes));

  // 4. XLSX: FIN-02 TPA bordereau reconciliation March 2026.
  const wb = newWorkbook();
  const sum = wb.addWorksheet("Summary");
  sum.addRows([
    ["Harbour Claims Services Ltd – Paid Claims Bordereau Reconciliation"],
    ["Client", "London Insurance Co."],
    ["Bordereau period", "March 2026"],
    [],
    ["Total paid per bordereau (GBP)", 1286450.0],
    ["Total paid per claims bank account (GBP)", 1286450.0],
    ["Difference (GBP)", 0],
    [],
    ["Claims above delegated authority limit (£250,000)", 0],
    [],
    ["Prepared by", "L. Brennan, Harbour Claims Services"],
    ["Date prepared", new Date(Date.UTC(2026, 3, 6))],
  ]);
  sum.getCell("A1").font = { bold: true, size: 13 };
  sum.getColumn(1).width = 52;
  sum.getColumn(2).width = 36;
  sum.getCell("B12").numFmt = "dd/mm/yyyy";
  ["B5", "B6", "B7"].forEach((c) => (sum.getCell(c).numFmt = "#,##0.00"));
  const bdx = wb.addWorksheet("Bordereau");
  bdx.addRow(["Claim Ref", "Insured", "Date of Loss", "Payment Date", "Paid (GBP)", "Within DA limit"]);
  bdx.getRow(1).font = { bold: true };
  const claims: [string, string, number, number, number][] = [
    ["HCS-26-0142", "Northgate Logistics", Date.UTC(2025, 10, 12), Date.UTC(2026, 2, 3), 248000.0],
    ["HCS-26-0157", "Riverside Foods plc", Date.UTC(2026, 0, 18), Date.UTC(2026, 2, 9), 186250.0],
    ["HCS-26-0161", "Calder Engineering", Date.UTC(2026, 0, 24), Date.UTC(2026, 2, 12), 97400.0],
    ["HCS-26-0170", "Moorfield Retail", Date.UTC(2026, 1, 2), Date.UTC(2026, 2, 17), 212800.0],
    ["HCS-26-0176", "Saltash Marine", Date.UTC(2026, 1, 9), Date.UTC(2026, 2, 20), 154000.0],
    ["HCS-26-0183", "Penrose Hotels", Date.UTC(2026, 1, 15), Date.UTC(2026, 2, 25), 231500.0],
    ["HCS-26-0190", "Ashby Construction", Date.UTC(2026, 1, 21), Date.UTC(2026, 2, 30), 156500.0],
  ];
  for (const [ref, ins, dol, pay, amt] of claims) bdx.addRow([ref, ins, new Date(dol), new Date(pay), amt, "Yes"]);
  bdx.addRow(["Total", null, null, null, { formula: "SUM(E2:E8)", result: 1286450.0 }, null]);
  bdx.getColumn(3).numFmt = "dd/mm/yyyy";
  bdx.getColumn(4).numFmt = "dd/mm/yyyy";
  bdx.getColumn(5).numFmt = "#,##0.00";
  bdx.columns.forEach((c) => (c.width = 20));
  const bordereauXlsx = Buffer.from(await wb.xlsx.writeBuffer());
  out("evidence/FIN-02_TPA-bordereau-reconciliation_Mar-26.xlsx", bordereauXlsx);

  // 5. PNG: SOX-01 system configuration screenshot (synthetic).
  out(
    "evidence/SOX-01_journal-approval-rule_screenshot.png",
    await htmlToPng(
      browser,
      `<html><head><style>
        body{font-family:Arial,sans-serif;margin:0;background:#eef1f5}
        .bar{background:#24394f;color:#fff;padding:10px 16px;font-size:14px}
        .panel{background:#fff;margin:18px;padding:16px;border:1px solid #c9d0d8}
        table{border-collapse:collapse;width:100%;font-size:13px} td,th{border:1px solid #d5dbe2;padding:6px 8px;text-align:left}
        th{background:#f3f5f8} .tag{font-size:11px;color:#666}
      </style></head><body>
      <div class="bar">General Ledger · Journal Approval Rules · Environment: PROD · Synthetic screenshot for testing</div>
      <div class="panel">
        <h3 style="margin-top:0">Approval rule: GL_MANUAL_JNL_GE_50K</h3>
        <table>
          <tr><th>Setting</th><th>Value</th></tr>
          <tr><td>Rule status</td><td>Active</td></tr>
          <tr><td>Applies to</td><td>Manual journals, ledger "London Insurance Co. – GBP"</td></tr>
          <tr><td>Condition</td><td>Journal total debits &gt;= 50,000.00 GBP</td></tr>
          <tr><td>Approver</td><td>Role: GL Journal Approver</td></tr>
          <tr><td>Self-approval</td><td>Not permitted (approver must differ from preparer)</td></tr>
          <tr><td>Post before approval</td><td>Blocked</td></tr>
          <tr><td>Last changed</td><td>14/11/2025 by change ticket CHG-20931</td></tr>
        </table>
        <p class="tag">Screenshot taken 15/07/2026 10:42 by T. Tester</p>
      </div></body></html>`,
    ),
  );

  // 6. EML with a PDF attachment: INV-01 Q1 2026 valuation from the outsourced manager.
  const valPdf = await htmlToPdf(
    browser,
    `<html><head><style>${docCss}</style></head><body>
     <h1>Meridian Example Asset Management</h1>
     <h2>Portfolio valuation – London Insurance Co. – as at 31 March 2026</h2>
     <table><tr><th>Asset class</th><th class="num">Manager valuation (£)</th><th class="num">Custodian (£)</th><th class="num">Difference (£)</th></tr>
     <tr><td>UK gilts</td><td class="num">412,880,000</td><td class="num">412,880,000</td><td class="num">0</td></tr>
     <tr><td>US Treasuries</td><td class="num">265,104,500</td><td class="num">265,061,200</td><td class="num">43,300</td></tr>
     <tr><td>Investment-grade corporate bonds</td><td class="num">188,730,250</td><td class="num">188,730,250</td><td class="num">0</td></tr>
     <tr><td>Money market funds</td><td class="num">54,200,000</td><td class="num">54,200,000</td><td class="num">0</td></tr>
     <tr><td><b>Total</b></td><td class="num"><b>920,914,750</b></td><td class="num"><b>920,871,450</b></td><td class="num"><b>43,300</b></td></tr></table>
     <p>Total difference of £43,300 represents 0.005% of portfolio value, below the 0.1% investigation threshold. Difference relates to a pricing-source timing difference on one US Treasury holding.</p>
     <p class="muted">Comparison performed by London Insurance Co. Investment Accounting: K. Adeyemi, 09/04/2026. Approved: H. Lowe, Head of Investments, 14/04/2026.</p>
     </body></html>`,
  );
  const boundary = "----=_Part_CTW_0001";
  const eml = [
    "From: Meridian Client Reporting <reporting@meridian-example.test>",
    "To: Investment Accounting <invacct@londoninsurance.test>",
    "Cc: Harriet Lowe <h.lowe@londoninsurance.test>",
    "Subject: London Insurance Co. - Q1 2026 portfolio valuation and custodian comparison",
    "Date: Thu, 09 Apr 2026 16:05:00 +0100",
    "Message-ID: <q1-2026-valuation@meridian-example.test>",
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    'Content-Type: text/plain; charset="utf-8"',
    "Content-Transfer-Encoding: 8bit",
    "",
    "Dear Investment Accounting team,",
    "",
    "Please find attached the portfolio valuation for London Insurance Co. as at 31 March 2026,",
    "with the comparison to the custodian statement. The total difference is £43,300",
    "(0.005% of portfolio value), which is below the 0.1% threshold.",
    "",
    "Kind regards,",
    "Meridian Client Reporting",
    "",
    `--${boundary}`,
    'Content-Type: application/pdf; name="Meridian_valuation_LondonInsurance_31Mar26.pdf"',
    "Content-Transfer-Encoding: base64",
    'Content-Disposition: attachment; filename="Meridian_valuation_LondonInsurance_31Mar26.pdf"',
    "",
    valPdf.toString("base64").replace(/.{76}/g, "$&\r\n"),
    `--${boundary}--`,
    "",
  ].join("\r\n");
  out("evidence/INV-01_valuation-email_Q1-26.eml", eml);

  // 7. MSG with an XLSX attachment: FIN-02 DA Manager's approval. The attachment is the
  //    same bordereau workbook as item 4, so it exercises duplicate detection.
  out(
    "evidence/FIN-02_DA-manager-approval_Mar-26.msg",
    buildMsg({
      subject: "RE: March 2026 paid claims bordereau reconciliation – approved",
      body: [
        "Hi Liam,",
        "",
        "I have reviewed the March 2026 paid claims bordereau reconciliation (attached).",
        "Total paid per bordereau of £1,286,450.00 agrees to the claims bank account, and no",
        "claim exceeds the £250,000 delegated authority limit. Approved.",
        "",
        "Regards,",
        "Dana Mercer",
        "Delegated Authority Manager, London Insurance Co.",
      ].join("\r\n"),
      fromName: "Dana Mercer",
      fromEmail: "d.mercer@londoninsurance.test",
      to: [{ name: "Liam Brennan", email: "l.brennan@harbour-claims.test" }],
      sentAt: new Date("2026-04-14T11:20:00Z"),
      attachments: [
        {
          fileName: "FIN-02_TPA-bordereau-reconciliation_Mar-26.xlsx",
          mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          data: bordereauXlsx,
        },
      ],
    }),
  );
}

async function main() {
  console.log("Generating fixtures…");
  await rcmFixtures();
  await populationFixture();
  const browser = await chromium.launch();
  try {
    await evidenceFixtures(browser);
  } finally {
    await browser.close();
  }
  console.log("Done.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
