import Link from "next/link";
import type { Metadata } from "next";
import OrderTracker from "@/components/OrderTracker";
import { BRAND, orderLength } from "@/lib/config";
import { refreshPayment } from "@/lib/payment";
import { listOrders, queuePosition } from "@/lib/store";

export const metadata: Metadata = {
  title: "Suivi de votre vidéo · Melostudio",
  robots: { index: false, follow: false },
};

export default async function SuiviOrderPage({ params }: PageProps<"/suivi/[id]">) {
  const { id } = await params;
  const order = await refreshPayment(id);

  if (!order) {
    return (
      <main className="page">
        <div className="topbar">
          <Link href="/" className="brand">
            <span>{BRAND}</span>
          </Link>
        </div>
        <div className="state">
          <h1>Commande introuvable</h1>
          <p>Vérifiez le lien ou retrouvez votre commande avec votre code et votre numéro.</p>
          <Link href="/suivi" className="btn">
            Retrouver ma commande
          </Link>
        </div>
      </main>
    );
  }

  const all = await listOrders();

  return (
    <main className="page">
      <OrderTracker
        initial={{
          id: order.id,
          number: order.number,
          status: order.status,
          queue: queuePosition(all, order) ?? null,
          names: order.names,
          length: orderLength(order),
          price: order.price,
          payPhone: order.payPhone,
          videoUrl: order.status === "delivered" ? (order.videoUrl ?? null) : null,
          mock: Boolean(order.payment.mock),
        }}
      />
    </main>
  );
}
