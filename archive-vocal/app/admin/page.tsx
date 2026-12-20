import Link from "next/link";
import type { Metadata } from "next";
import AdminLogin from "@/components/AdminLogin";
import { adminConfigured, isAdmin } from "@/lib/admin-auth";
import { PLANS } from "@/lib/config";
import { refreshPayment } from "@/lib/payment";
import { listOrders, queuePosition } from "@/lib/store";
import type { Order, OrderStatus } from "@/lib/types";
import { logout, saveDelivery, setStatus } from "./actions";

export const metadata: Metadata = { title: "Commandes · Melostudio", robots: { index: false, follow: false } };

const LABEL: Record<OrderStatus, string> = {
  awaiting_payment: "Paiement en attente",
  failed: "Paiement échoué",
  paid: "Dans la file",
  in_production: "En création",
  delivered: "Livrée",
};

const FILTERS: { key: string; label: string; match: (o: Order) => boolean }[] = [
  { key: "file", label: "À faire", match: (o) => o.status === "paid" || o.status === "in_production" },
  { key: "attente", label: "Non payées", match: (o) => o.status === "awaiting_payment" || o.status === "failed" },
  { key: "livrees", label: "Livrées", match: (o) => o.status === "delivered" },
  { key: "toutes", label: "Toutes", match: () => true },
];

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  if (!adminConfigured()) {
    return (
      <main className="page">
        <h1>Espace privé non activé</h1>
        <p className="admin__sum">
          Ajoutez <code>ADMIN_PASSWORD</code> dans le fichier <code>.env.local</code> puis redémarrez le site.
        </p>
      </main>
    );
  }

  if (!(await isAdmin())) {
    return (
      <main className="page">
        <Link href="/" className="brand">
          Melostudio
        </Link>
        <h1 style={{ fontSize: "1.5rem", marginBottom: "1.25rem" }}>Espace privé</h1>
        <AdminLogin />
      </main>
    );
  }

  const sp = await searchParams;
  const key = (Array.isArray(sp.f) ? sp.f[0] : sp.f) ?? "file";
  const filter = FILTERS.find((f) => f.key === key) ?? FILTERS[0];

  // Revérifie auprès de FlexPay les paiements restés en attente.
  const first = await listOrders();
  await Promise.all(first.filter((o) => o.status === "awaiting_payment").map((o) => refreshPayment(o.id)));
  const all = await listOrders();
  const rows = all.filter(filter.match).sort((x, y) => (x.paidAt ?? x.createdAt).localeCompare(y.paidAt ?? y.createdAt));
  const todo = all.filter(FILTERS[0].match).length;
  const revenue = all.filter((o) => o.paidAt).reduce((s, o) => s + o.price, 0);

  return (
    <main className="admin">
      <div className="admin__top">
        <Link href="/" className="brand">
          Melostudio
        </Link>
        <form action={logout}>
          <button className="btn btn--ghost">Sortir</button>
        </form>
      </div>
      <h1>Commandes</h1>
      <p className="admin__sum">
        {todo} à faire · {revenue} $ encaissés
      </p>

      <nav className="chips" aria-label="Filtres">
        {FILTERS.map((f) => (
          <Link key={f.key} href={`/admin?f=${f.key}`} className="chip" aria-current={f.key === filter.key}>
            {f.label} ({all.filter(f.match).length})
          </Link>
        ))}
      </nav>

      {rows.length === 0 && <p className="empty">Aucune commande ici pour l’instant.</p>}

      {rows.map((o) => {
        const pos = queuePosition(all, o);
        const plan = PLANS.find((p) => p.id === o.plan);
        const pics: [string, string | undefined][] = [
          [o.names.a, o.photos.a],
          [o.names.b, o.photos.b],
          ["Couple", o.photos.couple],
        ];
        return (
          <details key={o.id} className="order">
            <summary>
              <span>
                {o.number} · {o.names.a} et {o.names.b}
              </span>
              <span className={`badge badge--${o.status}`}>{LABEL[o.status]}</span>
              <span className="order__meta">
                {plan?.name} · {o.price} ${pos ? ` · n° ${pos} dans la file` : ""} · {o.payPhone}
              </span>
            </summary>
            <div className="order__body">
              <div className="order__photos">
                {pics.map(([name, file]) =>
                  file ? (
                    <figure key={file}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/api/admin/photo/${o.id}/${file}`} alt={`Photo : ${name}`} />
                      <figcaption>{name}</figcaption>
                    </figure>
                  ) : null,
                )}
              </div>
              {o.voice && (
                <div className="order__voice">
                  <b>
                    Vocal · {Math.floor(o.voice.seconds / 60)} min {o.voice.seconds % 60} s
                  </b>
                  <audio controls preload="none" src={`/api/admin/voice/${o.id}`} />
                  <a href={`/api/admin/voice/${o.id}`} download>
                    Télécharger
                  </a>
                </div>
              )}
              {o.story && <p className="order__story">{o.story}</p>}
              <form action={setStatus} className="order__forms">
                <input type="hidden" name="id" value={o.id} />
                <div className="field">
                  <label className="field-label" htmlFor={`st-${o.id}`}>
                    Étape
                  </label>
                  <select id={`st-${o.id}`} name="status" className="select" defaultValue={o.status}>
                    {(Object.keys(LABEL) as OrderStatus[]).map((s) => (
                      <option key={s} value={s}>
                        {LABEL[s]}
                      </option>
                    ))}
                  </select>
                </div>
                <button className="btn">Enregistrer</button>
              </form>
              <form action={saveDelivery} className="order__forms">
                <input type="hidden" name="id" value={o.id} />
                <div className="field">
                  <label className="field-label" htmlFor={`v-${o.id}`}>
                    Lien de la vidéo
                  </label>
                  <input id={`v-${o.id}`} name="videoUrl" className="input" type="url" defaultValue={o.videoUrl ?? ""} placeholder="https://…" />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor={`n-${o.id}`}>
                    Note interne
                  </label>
                  <input id={`n-${o.id}`} name="note" className="input" defaultValue={o.note ?? ""} />
                </div>
                <button className="btn">Livrer</button>
              </form>
            </div>
          </details>
        );
      })}
    </main>
  );
}
