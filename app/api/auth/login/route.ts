import { checkPassword, startSession, validEmail } from "@/lib/auth";
import { hasDb, ready, sql } from "@/lib/db";

export async function POST(req: Request) {
  if (!hasDb()) return Response.json({ error: "Accounts aren't set up yet." }, { status: 503 });
  const { email, password } = await req.json().catch(() => ({}));
  if (!validEmail(email) || typeof password !== "string") {
    return Response.json({ error: "Wrong email or password." }, { status: 401 });
  }
  await ready();
  const [user] = await sql()`SELECT id, email, pass_hash FROM fs_users WHERE email = ${email.trim().toLowerCase()}`;
  if (!user || !(await checkPassword(password, user.pass_hash))) {
    return Response.json({ error: "Wrong email or password." }, { status: 401 });
  }
  await startSession(user.id);
  return Response.json({ id: user.id, email: user.email });
}
