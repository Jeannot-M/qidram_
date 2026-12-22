import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { createTestWedding, startWeddingAction } from "../../actions";
import { isAdmin } from "@/lib/admin-auth";
import { listOrders } from "@/lib/store";
import { when } from "../data";
import { WEDDING_LABEL } from "./labels";

export const metadata: Metadata = { title: "Mariages · Studio Qidram", robots: { index: false, follow: false } };

export default async function WeddingsPage() {
  if (!(await isAdmin())) redirect("/admin");
  const paid = (o: { status: string }) => ["paid", "in_production", "delivered"].includes(o.status);
  const all = (await listOrders()).filter((o) => o.kind !== "book" && (paid(o) || o.wedding)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <main className="admin books">
      <div className="admin__top">
        <Link href="/admin/studio" className="brand">
          ← Studio
        </Link>
        <a href="#essai" className="btn btn--ghost">
          Mariage d’essai
        </a>
      </div>

      <h1>Mariages</h1>
      <p className="studio__lead">Après chaque paiement, le scénario en voix off, les prompts de chaque scène et les fiches personnages se préparent tout seuls.</p>

      {all.length === 0 ? (
        <p className="empty">Aucune vidéo payée pour l’instant.</p>
      ) : (
        <ul className="books__list">
          {all.map((o) => {
            const w = o.wedding;
            return (
              <li key={o.id}>
                {w ? (
                  <Link href={`/admin/studio/mariages/${o.id}`} className="books__row">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {w.sheets.a?.file ? <img src={`/api/admin/photo/${o.id}/${w.sheets.a.file}`} alt="" className="books__cover" /> : <span className="books__cover books__cover--empty" aria-hidden="true" />}
                    <span className="books__who">
                      <b>{w.script?.title ?? `${o.names.a} & ${o.names.b}`}</b>
                      <span>
                        {o.number} · {o.names.a} & {o.names.b} · {o.seconds ?? 60} s · {when(o.createdAt)}
                        {o.price === 0 ? " · essai" : ""}
                      </span>
                    </span>
                    <span className="books__end">
                      <span className={`badge badge--${w.stage === "failed" ? "failed" : w.stage === "done" ? "delivered" : "in_production"}`}>{WEDDING_LABEL[w.stage]}</span>
                    </span>
                  </Link>
                ) : (
                  <div className="books__row">
                    <span className="books__cover books__cover--empty" aria-hidden="true" />
                    <span className="books__who">
                      <b>
                        {o.names.a} & {o.names.b}
                      </b>
                      <span>
                        {o.number} · {o.seconds ?? 60} s · payée avant le studio
                      </span>
                    </span>
                    <form action={startWeddingAction} className="books__end">
                      <input type="hidden" name="id" value={o.id} />
                      <button className="btn">Préparer</button>
                    </form>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <section id="essai" className="studio__test" aria-labelledby="test-title">
        <h2 id="test-title" className="studio__h2">
          Mariage d’essai
        </h2>
        <p className="studio__lead">Sans paiement, pour vérifier le studio avec deux vraies photos. Il utilise vos crédits Kie.ai (3 images et un scénario).</p>
        <form action={createTestWedding} className="studio__form">
          <input name="a" className="input" placeholder="Prénom de la première personne" required maxLength={40} />
          <input type="file" name="photo_a" accept="image/jpeg,image/png" required className="input" aria-label="Sa photo" />
          <input name="b" className="input" placeholder="Prénom de la seconde personne" required maxLength={40} />
          <input type="file" name="photo_b" accept="image/jpeg,image/png" required className="input" aria-label="Sa photo" />
          <select name="seconds" className="input" defaultValue="60" aria-label="Durée">
            <option value="60">1 minute</option>
            <option value="90">1 min 30</option>
            <option value="120">2 minutes</option>
            <option value="180">3 minutes</option>
          </select>
          <select name="format" className="input" defaultValue="16:9" aria-label="Format">
            <option value="16:9">Horizontal 16:9 · écran</option>
            <option value="9:16">Vertical 9:16 · téléphone</option>
            <option value="1:1">Carré 1:1 · réseaux</option>
          </select>
          <textarea name="story" className="input" rows={4} required minLength={20} maxLength={3000} placeholder="Leur histoire : comment ils se sont rencontrés, leurs moments forts…" />
          <button className="btn">Créer et suivre</button>
        </form>
      </section>
    </main>
  );
}
