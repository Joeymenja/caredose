import { PrismaClient } from "@prisma/client";

process.env.TZ = process.env.FACILITY_TZ || process.env.TZ || "America/New_York";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
