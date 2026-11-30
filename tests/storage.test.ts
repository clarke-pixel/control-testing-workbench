import { mkdtempSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { sha256 } from "@/lib/storage/hash";
import { LocalStorageProvider } from "@/lib/storage/local";

describe("LocalStorageProvider", () => {
  const root = mkdtempSync(path.join(tmpdir(), "ctw-storage-"));
  const store = new LocalStorageProvider(root);

  it("stores content under its SHA-256 and returns identical bytes", async () => {
    const bytes = Buffer.from("bank reconciliation March 2026");
    const obj = await store.put(bytes, { prefix: "eng1/evidence", fileName: "rec.pdf" });
    expect(obj.sha256).toBe(sha256(bytes));
    expect(obj.key).toBe(`eng1/evidence/${obj.sha256}/rec.pdf`);
    expect(await store.get(obj.key)).toEqual(bytes);
  });

  it("makes originals read-only and is idempotent for identical content", async () => {
    const bytes = Buffer.from("same content");
    const a = await store.put(bytes, { prefix: "p", fileName: "a.txt" });
    const b = await store.put(bytes, { prefix: "p", fileName: "a.txt" });
    expect(b).toEqual(a);
    expect(statSync(path.join(root, a.key)).mode & 0o222).toBe(0);
  });

  it("sanitises file names and rejects keys outside the root", async () => {
    const obj = await store.put(Buffer.from("x"), { prefix: "../../etc", fileName: "../../passwd" });
    expect(obj.key.startsWith("_")).toBe(true);
    expect(obj.key).not.toContain("..");
    await expect(store.get("../../etc/passwd")).rejects.toThrow(/escapes/);
  });
});
