import { LocalStorageProvider } from "./local";
import type { StorageProvider } from "./types";

export type { StorageProvider, StoredObject } from "./types";

let provider: StorageProvider | undefined;

/** The configured storage provider. Swap the implementation here for cloud storage. */
export function storage(): StorageProvider {
  provider ??= new LocalStorageProvider(process.env.STORAGE_DIR ?? "./storage");
  return provider;
}
