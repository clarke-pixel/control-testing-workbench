// Prisma CLI configuration. Loads DATABASE_URL from .env (Node's built-in loader, no dotenv).
import { existsSync } from "node:fs";
import { defineConfig } from "prisma/config";

for (const f of [".env", ".env.local"]) if (existsSync(f)) process.loadEnvFile(f);

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env.DATABASE_URL ?? "file:./prisma/dev.db",
  },
});
