import { billingStatus } from "@/lib/billing";

export async function GET(req: Request) {
  const refresh = new URL(req.url).searchParams.get("refresh") === "1";
  return Response.json(await billingStatus(refresh));
}
