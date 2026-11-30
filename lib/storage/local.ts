// Local-disk StorageProvider. Files are stored at <root>/<prefix>/<sha256>/<fileName>
// and made read-only once written, so originals are never modified.
import { promises as fs } from "node:fs";
import path from "node:path";
import { sha256 } from "./hash";
import type { StorageProvider, StoredObject } from "./types";

const SAFE_NAME = /[^A-Za-z0-9._ -]/g;

export class LocalStorageProvider implements StorageProvider {
  constructor(private readonly root: string) {}

  private resolve(key: string): string {
    const full = path.resolve(this.root, key);
    const rootResolved = path.resolve(this.root);
    if (!full.startsWith(rootResolved + path.sep)) {
      throw new Error("Storage key escapes the storage root.");
    }
    return full;
  }

  async put(bytes: Uint8Array, opts: { prefix: string; fileName: string }): Promise<StoredObject> {
    const hash = sha256(bytes);
    const safeName = path.basename(opts.fileName).replace(SAFE_NAME, "_") || "file";
    const safePrefix = opts.prefix.replace(/[^A-Za-z0-9/_-]/g, "_").replace(/\.\./g, "_");
    const key = path.posix.join(safePrefix, hash, safeName);
    const full = this.resolve(key);
    try {
      await fs.access(full);
      // Same content at the same key already stored: nothing to do.
    } catch {
      await fs.mkdir(path.dirname(full), { recursive: true });
      await fs.writeFile(full, bytes, { flag: "wx" });
      await fs.chmod(full, 0o444);
    }
    return { key, sha256: hash, sizeBytes: bytes.byteLength };
  }

  async get(key: string): Promise<Buffer> {
    return fs.readFile(this.resolve(key));
  }

  async exists(key: string): Promise<boolean> {
    try {
      await fs.access(this.resolve(key));
      return true;
    } catch {
      return false;
    }
  }
}
