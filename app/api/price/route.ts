// Looks up a market price for a card using the free Pokémon TCG API (TCGplayer market prices).
// Optional: POKEMONTCG_API_KEY in Vercel for higher rate limits.

type Prices = Record<string, { market?: number | null; mid?: number | null; low?: number | null }>;

export async function POST(req: Request) {
  const { cardName, cardNumber, setName } = await req.json().catch(() => ({}));
  if (!cardName) {
    return Response.json({ error: "Card name is required" }, { status: 400 });
  }

  const clean = (s: string) => s.replace(/["\\]/g, "").trim();
  const parts = [`name:"${clean(cardName)}"`];
  const num = typeof cardNumber === "string" ? clean(cardNumber.split("/")[0]) : "";
  if (num) parts.push(`number:${num}`);

  const headers: Record<string, string> = {};
  if (process.env.POKEMONTCG_API_KEY) headers["X-Api-Key"] = process.env.POKEMONTCG_API_KEY;

  const url = `https://api.pokemontcg.io/v2/cards?pageSize=20&q=${encodeURIComponent(parts.join(" "))}`;
  const res = await fetch(url, { headers });
  if (!res.ok) {
    return Response.json({ error: "Price lookup failed" }, { status: 502 });
  }
  const { data = [] } = await res.json();

  // Prefer the result whose set matches what was read from the photo.
  type Hit = { name: string; number: string; set?: { name?: string }; tcgplayer?: { url?: string; prices?: Prices } };
  const hits: Hit[] = data;
  const wantSet = typeof setName === "string" ? setName.toLowerCase() : "";
  const best =
    hits.find((c) => wantSet && c.set?.name?.toLowerCase() === wantSet) ??
    hits.find((c) => wantSet && c.set?.name && wantSet.includes(c.set.name.toLowerCase())) ??
    hits[0];

  if (!best) {
    return Response.json({ market: null, matches: 0 });
  }

  const prices = best.tcgplayer?.prices ?? {};
  const markets = Object.values(prices)
    .map((p) => p.market ?? p.mid ?? null)
    .filter((n): n is number => typeof n === "number");

  return Response.json({
    market: markets.length ? Math.max(...markets) : null,
    matchedName: best.name,
    matchedSet: best.set?.name ?? null,
    matchedNumber: best.number,
    source: best.tcgplayer?.url ?? null,
    matches: hits.length,
  });
}
