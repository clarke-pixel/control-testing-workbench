// Builds a fresh test database (prisma/test.db) from the migrations before the suite runs.
import { execSync } from "node:child_process";
import { rmSync } from "node:fs";

export default function setup() {
  const env = { ...process.env, DATABASE_URL: "file:./prisma/test.db" };
  rmSync("prisma/test.db", { force: true });
  rmSync(".test-storage", { recursive: true, force: true });
  execSync("npx prisma migrate deploy", { env, stdio: "ignore" });
  return () => rmSync(".test-storage", { recursive: true, force: true });
}
