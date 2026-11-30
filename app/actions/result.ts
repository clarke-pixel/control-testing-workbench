import { ZodError } from "zod";

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

/** Turn a thrown error into a message for the UI. Never includes stack traces or evidence content. */
export function errorMessage(e: unknown): string {
  if (e instanceof ZodError) return e.issues.map((i) => i.message).join(" ");
  if (e instanceof Error) return e.message;
  return "Something went wrong.";
}
