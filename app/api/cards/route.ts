// A signed-in seller's cards.
// GET ?offset=&limit=  -> one page of cards (pages keep each response small; photos are big)
// PUT  { card }         -> save one card
// DELETE ?id=           -> remove one card
import { currentUserId } from "@/lib/auth";
import { hasDb, ready, sql } from "@/lib/db";

const MAX_PHOTO = 1_500_000; // characters of base64 per photo

async function who() {
  if (!hasDb()) return null;
  const id = await currentUserId();
  if (!id) return null;
  await ready();
  return id;
}

export async function GET(req: Request) {
  const uid = await who();
  if (!uid) return Response.json({ error: "Sign in first." }, { status: 401 });
  const url = new URL(req.url);
  const offset = Math.max(0, Number(url.searchParams.get("offset")) || 0);
  const limit = Math.min(10, Math.max(1, Number(url.searchParams.get("limit")) || 5));
  const rows = await sql()`
    SELECT data, front, back FROM fs_cards WHERE user_id = ${uid}
    ORDER BY created_at DESC, id LIMIT ${limit + 1} OFFSET ${offset}`;
  const cards = rows.slice(0, limit).map((r) => ({ ...r.data, front: r.front, back: r.back }));
  return Response.json({ cards, more: rows.length > limit });
}

export async function PUT(req: Request) {
  const uid = await who();
  if (!uid) return Response.json({ error: "Sign in first." }, { status: 401 });
  const { card } = await req.json().catch(() => ({}));
  if (!card || typeof card.id !== "string" || card.id.length > 64) {
    return Response.json({ error: "Bad card" }, { status: 400 });
  }
  const { front = "", back = "", ...data } = card;
  if (typeof front !== "string" || typeof back !== "string" || front.length > MAX_PHOTO || back.length > MAX_PHOTO) {
    return Response.json({ error: "Photo too large" }, { status: 413 });
  }
  const extras: unknown = data.extras;
  if (extras !== undefined && (!Array.isArray(extras) || extras.length > 8 || extras.some((x) => typeof x !== "string" || x.length > MAX_PHOTO))) {
    return Response.json({ error: "Too many or too large extra photos" }, { status: 413 });
  }
  const createdAt = Number(data.createdAt) || Date.now();
  await sql()`
    INSERT INTO fs_cards (user_id, id, data, front, back, created_at, updated_at)
    VALUES (${uid}, ${card.id}, ${sql().json(data)}, ${front}, ${back}, ${createdAt}, now())
    ON CONFLICT (user_id, id) DO UPDATE
      SET data = EXCLUDED.data, front = EXCLUDED.front, back = EXCLUDED.back, updated_at = now()`;
  return Response.json({ ok: true });
}

export async function DELETE(req: Request) {
  const uid = await who();
  if (!uid) return Response.json({ error: "Sign in first." }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return Response.json({ error: "Missing id" }, { status: 400 });
  await sql()`DELETE FROM fs_cards WHERE user_id = ${uid} AND id = ${id}`;
  return Response.json({ ok: true });
}
