import { listOrders } from "@/lib/store";
import { denied, studioAllowed, summary } from "@/lib/studio-api";

export const dynamic = "force-dynamic";

/** Les films de mariage payés, du plus ancien au plus récent. ?stage=done pour ceux prêts à tourner. */
export async function GET(req: Request) {
  if (!studioAllowed(req)) return denied();
  const stage = new URL(req.url).searchParams.get("stage");
  const orders = (await listOrders())
    .filter((o) => o.kind !== "book" && ["paid", "in_production", "delivered"].includes(o.status))
    .filter((o) => !stage || (o.wedding?.stage ?? "none") === stage)
    .sort((a, b) => (a.paidAt ?? a.createdAt).localeCompare(b.paidAt ?? b.createdAt))
    .map(summary);
  return Response.json({ orders });
}
