// eBay requires every app to accept "marketplace account deletion" notices before it turns on
// live (production) keys. eBay first checks the address with a challenge, then sends a notice
// whenever an eBay member deletes their account.
// Env: EBAY_VERIFICATION_TOKEN (32-80 letters, numbers, _ or -; the same value goes in eBay's form)
//      EBAY_DELETION_ENDPOINT (optional: the exact URL registered with eBay, if it differs from this one)
import { createHash } from "node:crypto";

function endpointUrl(req: Request) {
  if (process.env.EBAY_DELETION_ENDPOINT) return process.env.EBAY_DELETION_ENDPOINT;
  const u = new URL(req.url);
  return `${u.origin}${u.pathname}`;
}

export async function GET(req: Request) {
  const code = new URL(req.url).searchParams.get("challenge_code");
  const token = process.env.EBAY_VERIFICATION_TOKEN;
  if (!code || !token) return Response.json({ error: "Not set up" }, { status: 400 });
  const challengeResponse = createHash("sha256").update(code).update(token).update(endpointUrl(req)).digest("hex");
  return Response.json({ challengeResponse });
}

// FlipSlab keeps no eBay member data on its servers (the eBay sign-in lives only in the seller's
// own browser), so there is nothing to erase: acknowledge the notice.
export async function POST() {
  return new Response(null, { status: 204 });
}
