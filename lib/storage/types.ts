// Storage abstraction. Local disk today; S3, Azure Blob or Google Drive later.
// Originals are write-once: put() never overwrites an existing key.

export interface StoredObject {
  key: string;
  sha256: string;
  sizeBytes: number;
}

export interface StorageProvider {
  /** Store bytes under a content-addressed key. Idempotent for identical content. */
  put(bytes: Uint8Array, opts: { prefix: string; fileName: string }): Promise<StoredObject>;
  get(key: string): Promise<Buffer>;
  exists(key: string): Promise<boolean>;
}
