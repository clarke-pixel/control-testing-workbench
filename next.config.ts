import type { NextConfig } from "next";

// Cache Components is deliberately off: every page reads live engagement state
// (and the current user), so all rendering is dynamic per request.
const nextConfig: NextConfig = {
  // RCM workbooks and (from Phase 2) evidence files are uploaded through server actions.
  experimental: { serverActions: { bodySizeLimit: "25mb" } },
  serverExternalPackages: ["better-sqlite3", "@prisma/adapter-better-sqlite3", "playwright", "pdfjs-dist", "exceljs", "mailparser", "@kenjiuno/msgreader", "mammoth"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
