import { NextResponse } from "next/server";
import { useScan } from "@/lib/billing";

// Reads one card from its front and back photos and returns structured details.
// Needs ANTHROPIC_API_KEY set in Vercel (never committed to the code).

const PROMPT = `You are a Pokemon card expert. You will see the FRONT and BACK photo of one card.
Return ONLY a JSON object with these keys:
{
  "game": "Pokemon",
  "cardName": string,
  "setName": string | null,
  "cardNumber": string | null,
  "rarity": string | null,
  "language": string | null,
  "isGraded": boolean,
  "grader": string | null,
  "grade": string | null,
  "certNumber": string | null,
  "condition": "Near Mint" | "Lightly Played" | "Moderately Played" | "Heavily Played" | "Damaged" | null,
  "finish": "Regular" | "Holo" | "Reverse Holo" | null,
  "features": string[],
  "year": string | null,
  "glare": boolean,
  "flags": string[],
  "confidence": number
}
Rules:
- Use null when you cannot read something. Never guess a card number or set.
- "flags" lists visible issues: blur, whitening, edge or corner wear, scratches, creases, centering problems, a back that doesn't match the front, or anything that looks counterfeit. Say "possible counterfeit, needs review" rather than claiming it is fake.
- Glare and light reflections are normal on holo and foil cards. Never refuse or give up because of glare: identify the card from whatever is readable. Set "glare" to true when there is noticeable glare, and do not list glare in "flags".
- "features" only from this list, and only when clearly visible: "1st Edition", "Shadowless", "Full Art", "Alternate Art", "Secret Rare", "Promo", "Error".
- "year" is the copyright year printed on the card, if readable.
- "confidence" is 0 to 1 for how sure you are of the identification.
- Output JSON only, no commentary.`;

export async function POST(req: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "Missing ANTHROPIC_API_KEY" }, { status: 500 });
  }

  const { front, back } = await req.json();
  if (!front || !back) {
    return NextResponse.json({ error: "Front and back photos are both required" }, { status: 400 });
  }

  // Each read uses one scan from the seller's plan. Failed reads are given back.
  const scan = await useScan();
  if (!scan.ok) {
    return NextResponse.json({ error: scan.message, limitReached: true, signedIn: scan.signedIn }, { status: 402 });
  }

  const toImage = (dataUrl: string) => {
    const [meta, data] = dataUrl.split(",");
    const mediaType = meta.slice(5, meta.indexOf(";"));
    return { type: "image", source: { type: "base64", media_type: mediaType, data } };
  };

  const res = await fetch(`${process.env.ANTHROPIC_BASE_URL ?? "https://api.anthropic.com"}/v1/messages`, {
    signal: AbortSignal.timeout(45_000),
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL ?? "claude-haiku-5-5",
      max_tokens: 800,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: "FRONT:" },
            toImage(front),
            { type: "text", text: "BACK:" },
            toImage(back),
            { type: "text", text: PROMPT },
          ],
        },
      ],
    }),
  }).catch(() => null);

  if (!res || !res.ok) {
    await scan.refund();
    return NextResponse.json({ error: "Card reading is busy right now. Try again in a moment." }, { status: 502 });
  }

  const json = await res.json();
  const blocks: { type: string; text?: string }[] = json.content ?? [];
  const text = blocks.filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
  try {
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) throw new Error("no json");
    const card = JSON.parse(match[0]);
    return NextResponse.json(card);
  } catch {
    await scan.refund();
    return NextResponse.json({ error: "Could not read this card. Try a clearer photo." }, { status: 502 });
  }
}
