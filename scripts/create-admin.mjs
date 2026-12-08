// First sign-in for a brand-new (empty) database. Creates an administrator with a one-time password.
//   node scripts/create-admin.mjs <username> "<Full Name>"
// In Docker: docker exec -it <container> node scripts/create-admin.mjs jsmith "Jane Smith"
// The admin must set up two-step sign-in at first sign-in, then creates houses and staff in the app.
import { randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const [username, name] = process.argv.slice(2);
if (!username || !name) {
  console.error('Usage: node scripts/create-admin.mjs <username> "<Full Name>"');
  process.exit(1);
}
const db = new PrismaClient();
const password = randomBytes(9).toString("base64url");
const initials = name.split(/\s+/).map((w) => w[0]?.toUpperCase() ?? "").join("").slice(0, 3);
try {
  if (await db.user.findUnique({ where: { username } })) throw new Error(`User ${username} already exists`);
  const u = await db.user.create({ data: { username, name, initials, role: "ADMIN", passwordHash: await bcrypt.hash(password, 10) } });
  await db.auditLog.create({ data: { userId: null, action: "ADMIN_CREATED_CLI", entity: "User", entityId: u.id, details: JSON.stringify({ username }) } });
  console.log(`Created administrator ${username}. One-time password: ${password}`);
  console.log("Sign in, change the password under Your account, and turn on two-step sign-in.");
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
