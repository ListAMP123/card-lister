import { ebayConfig, readRefreshToken } from "@/lib/ebay";

export async function GET() {
  return Response.json({
    configured: Boolean(ebayConfig()),
    connected: Boolean(await readRefreshToken()),
    sandbox: (process.env.EBAY_ENV ?? "sandbox") !== "production",
  });
}
