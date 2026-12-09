import { authHost, ebayConfig, SCOPES } from "@/lib/ebay";

// Sends the seller to eBay to approve FlipSlab posting on their behalf.
export async function GET() {
  const cfg = ebayConfig();
  if (!cfg) return Response.json({ error: "eBay isn't set up yet." }, { status: 500 });
  const url = new URL(`${authHost()}/oauth2/authorize`);
  url.search = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: cfg.ruName,
    response_type: "code",
    scope: SCOPES,
    prompt: "login",
  }).toString();
  return Response.redirect(url.toString(), 302);
}
