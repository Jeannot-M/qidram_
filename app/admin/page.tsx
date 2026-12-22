import Link from "next/link";
import type { Metadata } from "next";
import AdminLogin from "@/components/AdminLogin";
import { adminConfigured, isAdmin } from "@/lib/admin-auth";
import { orderLength } from "@/lib/config";
import { refreshPayment } from "@/lib/payment";
import { listDrafts, listOrders, queuePosition, type Draft } from "@/lib/store";
import type { Order, OrderStatus } from "@/lib/types";
import { logout, saveDelivery, setStatus } from "./actions";

export const metadata: Metadata = { title: "Commandes · Qidram", robots: { index: false, follow: false } };

const LABEL: Record<OrderStatus, string> = {
  awaiting_payment: "Paiement en attente",
  failed: "Paiement échoué",
  paid: "Dans la file",
  in_production: "En création",
  delivered: "Livrée",
};

/** Où le client s'est arrêté, en mots simples. */
function stepLabel(d: Draft) {
  if (d.step.startsWith("q:")) return "répond aux questions";
  const map: Record<string, string> = { photos: "photos", occasion: "choix de l’occasion", style: "choix du style", format: "choix du format", length: "choix de la durée", pay: "écran de paiement" };
  return map[d.step] ?? d.step;
}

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
      <main>
        <AdminLogin />
      </main>
    );
  }

  const sp = await searchParams;
  const f = Array.isArray(sp.f) ? sp.f[0] : sp.f;
  const tab = f === "tentatives" ? "tentatives" : f === "commencees" ? "commencees" : "payees";
  const started = (await listDrafts(200)).filter((d) => !d.orderNumber);

  // Revérifie auprès de FlexPay les paiements restés en attente.
  const first = await listOrders();
  await Promise.all(first.filter((o) => o.status === "awaiting_payment").map((o) => refreshPayment(o.id)));
  const all = await listOrders();

  const paid = all.filter((o) => o.status === "paid" || o.status === "in_production" || o.status === "delivered");
  const tried = all.filter((o) => o.status === "awaiting_payment" || o.status === "failed");
  const revenue = paid.reduce((s, o) => s + o.price, 0);
  const rows = (tab === "payees" ? paid : tried).sort((x, y) => y.createdAt.localeCompare(x.createdAt));

  return (
    <main className="admin">
      <div className="admin__top">
        <Link href="/" className="brand">
          Qidram
        </Link>
        <Link href="/admin/studio" className="btn btn--ghost">
          Studio des livres
        </Link>
        <form action={logout}>
          <button className="btn btn--ghost">Sortir</button>
        </form>
      </div>

      <h1>Commandes</h1>
      <dl className="stats">
        <div>
          <dt>Payées</dt>
          <dd>{paid.length}</dd>
        </div>
        <div>
          <dt>Encaissé</dt>
          <dd>{revenue}&nbsp;$</dd>
        </div>
        <div>
          <dt>Ont tenté</dt>
          <dd>{tried.length}</dd>
        </div>
      </dl>

      <nav className="tabs" aria-label="Listes">
        <Link href="/admin" className="tab" aria-current={tab === "payees" ? "page" : undefined}>
          Payées <span>{paid.length}</span>
        </Link>
        <Link href="/admin?f=tentatives" className="tab" aria-current={tab === "tentatives" ? "page" : undefined}>
          Ont tenté <span>{tried.length}</span>
        </Link>
        <Link href="/admin?f=commencees" className="tab" aria-current={tab === "commencees" ? "page" : undefined}>
          Commencées <span>{started.length}</span>
        </Link>
      </nav>

      {tab === "commencees" && (
        <>
          <p className="admin__hint">Les personnes qui ont commencé une commande de film sans aller jusqu’au paiement. Sans photo ni histoire : seulement les prénoms et l’étape atteinte.</p>
          {started.length === 0 ? (
            <p className="empty">Personne n’a encore commencé de commande.</p>
          ) : (
            <ul className="rows drafts">
              {started.map((d) => (
                <li key={d.id} className="draft">
                  <span className="row__who">
                    <b>{d.names.a || "?"} &amp; {d.names.b || "?"}</b>
                    <span>
                      {when(d.updatedAt)}
                      {d.occasion ? ` · ${d.occasion}` : ""}
                    </span>
                  </span>
                  <span className="draft__where">
                    <span>Arrêté à : {stepLabel(d)}</span>
                    <span className="draft__bar" aria-label={`${d.progress} %`}>
                      <span style={{ width: `${d.progress}%` }} />
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {tab !== "commencees" && rows.length === 0 && (
        <p className="empty">{tab === "payees" ? "Aucune commande payée pour l’instant." : "Personne n’a abandonné le paiement."}</p>
      )}

      <ul className="rows" hidden={tab === "commencees"}>
        {(tab === "commencees" ? [] : rows).map((o) => {
          const pos = queuePosition(all, o);
          const wa = waLink(o.payPhone, `Bonjour ${o.names.a}, c’est Qidram au sujet de votre commande ${o.number}.`);
          const pics: [string, string | undefined][] = [
            [o.names.a, o.photos.a],
            [o.names.b, o.photos.b],
            ["Couple", o.photos.couple],
          ];
          return (
            <li key={o.id}>
              <details className="row">
                <summary>
                  <span className="row__who">
                    <b>{o.kind === "book" ? `Livre · ${o.names.a}` : `${o.names.a} & ${o.names.b}`}</b>
                    <span>
                      {when(o.createdAt)} · {o.payPhone}
                    </span>
                  </span>
                  <span className="row__end">
                    <b>{o.price}&nbsp;$</b>
                    <span className={`badge badge--${o.status}`}>{LABEL[o.status]}</span>
                  </span>
                </summary>

                <div className="order__body">
                  <p className="row__facts">
                    {o.number} · {o.kind === "book" ? (o.job ? `moteur : ${o.job.stage}` : "livre") : `${orderLength(o)} · ${o.format ?? "16:9"}`}
                    {pos ? ` · n° ${pos} dans la file` : ""}
                    {wa && (
                      <>
                        {" · "}
                        <a href={wa} target="_blank" rel="noopener noreferrer">
                          Écrire sur WhatsApp
                        </a>
                      </>
                    )}
                  </p>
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
                  <p className="order__story">{o.story}</p>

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

                  {tab === "payees" && (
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
                  )}
                </div>
              </details>
            </li>
          );
        })}
      </ul>
    </main>
  );
}

/** « 22 déc., 14:05 », à l'heure de Kinshasa. */
function when(iso: string) {
  return new Date(iso).toLocaleString("fr-FR", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Kinshasa",
  });
}

/** Lien WhatsApp vers le numéro du client (0812… ou 243812… -> 243812…). */
function waLink(phone: string | undefined, text: string) {
  let d = (phone ?? "").replace(/\D/g, "");
  if (d.startsWith("0")) d = "243" + d.slice(1);
  if (d.length === 9) d = "243" + d;
  return d.length >= 11 ? `https://wa.me/${d}?text=${encodeURIComponent(text)}` : null;
}
