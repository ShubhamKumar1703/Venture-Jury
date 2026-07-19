import { getResearchReadiness } from "@/lib/research/readiness";

export const runtime = "nodejs";

export async function GET() {
  return Response.json(
    { checkedAt: new Date().toISOString(), research: await getResearchReadiness() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
