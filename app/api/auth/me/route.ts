import { currentUserId } from "@/lib/auth";
import { hasDb, ready, sql } from "@/lib/db";

export async function GET() {
  // Read the cookie first so this always runs per request (never frozen at build time).
  const id = await currentUserId();
  if (!hasDb()) return Response.json({ enabled: false, user: null });
  if (!id) return Response.json({ enabled: true, user: null });
  await ready();
  const [user] = await sql()`SELECT id, email FROM fs_users WHERE id = ${id}`;
  return Response.json({ enabled: true, user: user ? { id: user.id, email: user.email } : null });
}
