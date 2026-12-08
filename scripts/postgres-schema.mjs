// Makes prisma/postgres/schema.prisma from the main schema, for real deployments on PostgreSQL.
// The main schema stays on SQLite so local development and Codespaces need no database server.
// Run after any schema change: npm run db:pg:schema
import { readFileSync, writeFileSync } from "node:fs";

const src = readFileSync("prisma/schema.prisma", "utf8");
if (!/provider\s*=\s*"sqlite"/.test(src)) throw new Error("Expected the main schema to use sqlite");
const out =
  "// GENERATED from prisma/schema.prisma by scripts/postgres-schema.mjs. Don't edit by hand.\n" +
  src.replace(/provider\s*=\s*"sqlite"/, 'provider = "postgresql"');
writeFileSync("prisma/postgres/schema.prisma", out);
console.log("Wrote prisma/postgres/schema.prisma");
