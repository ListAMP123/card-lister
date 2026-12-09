import { exchangeCode, saveRefreshToken } from "@/lib/ebay";

// eBay sends the seller back here after they approve (set this as the RuName's "auth accepted URL").
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const back = new URL("/lister", url.origin);
  if (!code) {
    back.searchParams.set("ebay", "declined");
    return Response.redirect(back.toString(), 302);
  }
  try {
    const tokens = await exchangeCode(code);
    await saveRefreshToken(tokens.refresh_token, tokens.refresh_token_expires_in);
    back.searchParams.set("ebay", "connected");
  } catch {
    back.searchParams.set("ebay", "error");
  }
  return Response.redirect(back.toString(), 302);
}
