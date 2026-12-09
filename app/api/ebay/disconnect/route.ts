import { clearRefreshToken } from "@/lib/ebay";

export async function POST() {
  await clearRefreshToken();
  return Response.json({ ok: true });
}
