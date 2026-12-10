import { hashPassword, newId, startSession, validEmail } from "@/lib/auth";
import { hasDb, ready, sql } from "@/lib/db";

export async function POST(req: Request) {
  if (!hasDb()) return Response.json({ error: "Accounts aren't set up yet." }, { status: 503 });
  const { email, password } = await req.json().catch(() => ({}));
  if (!validEmail(email)) return Response.json({ error: "Enter a valid email." }, { status: 400 });
  if (typeof password !== "string" || password.length < 8) {
    return Response.json({ error: "Use a password with at least 8 characters." }, { status: 400 });
  }
  await ready();
  const id = newId();
  const rows = await sql()`
    INSERT INTO fs_users (id, email, pass_hash)
    VALUES (${id}, ${email.trim().toLowerCase()}, ${await hashPassword(password)})
    ON CONFLICT (email) DO NOTHING
    RETURNING id`;
  if (!rows.length) return Response.json({ error: "That email already has an account. Sign in instead." }, { status: 409 });
  await startSession(id);
  return Response.json({ id, email: email.trim().toLowerCase() });
}
