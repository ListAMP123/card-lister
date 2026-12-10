import { billingStatus } from "@/lib/billing";

export async function GET() {
  return Response.json(await billingStatus());
}
