import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { createTestBook } from "../../actions";
import { THEMES, worldLabel } from "@/lib/book/config";
import { NODES } from "@/lib/book/engine";
import { isAdmin } from "@/lib/admin-auth";
import { listOrders } from "@/lib/store";
import { STAGE_LABEL, stageIndex, when } from "../data";

export const metadata: Metadata = { title: "Livres · Studio Qidram", robots: { index: false, follow: false } };

const FILTERS = [
  { id: "tous", label: "Tous" },
  { id: "cours", label: "En cours" },
  { id: "livres", label: "Livrés" },
  { id: "arretes", label: "Arrêtés" },
] as const;

export default async function BooksPage({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  if (!(await isAdmin())) redirect("/admin");
  const { f = "tous" } = await searchParams;
  const all = (await listOrders()).filter((o) => o.kind === "book" && o.job).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const stopped = (s: string) => s === "failed" || s === "blocked";
  const books = all.filter((o) => {
    const s = o.job!.stage;
    if (f === "cours") return s !== "done" && !stopped(s);
    if (f === "livres") return s === "done";
    if (f === "arretes") return stopped(s);
    return true;
  });

  return (
    <main className="admin books">
      <div className="admin__top">
        <Link href="/admin/studio" className="brand">
          ← Studio
        </Link>
        <a href="#essai" className="btn btn--ghost">
          Livre d’essai
        </a>
      </div>

      <h1>Livres</h1>
      <nav className="books__filters" aria-label="Filtrer">
        {FILTERS.map((x) => (
          <Link key={x.id} href={`/admin/studio/livres?f=${x.id}`} aria-current={f === x.id ? "page" : undefined}>
            {x.label}
          </Link>
        ))}
      </nav>

      {books.length === 0 ? (
        <p className="empty">Aucun livre ici.</p>
      ) : (
        <ul className="books__list">
          {books.map((o) => {
            const j = o.job!;
            const idx = stageIndex(j.stage);
            return (
              <li key={o.id}>
                <Link href={`/admin/studio/livres/${o.id}`} className="books__row">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {j.pictures.cover?.file ? <img src={`/api/livre/${o.id}/image/cover.jpg`} alt="" className="books__cover" /> : <span className="books__cover books__cover--empty" aria-hidden="true" />}
                  <span className="books__who">
                    <b>{j.story?.title ?? `Le livre de ${o.book!.child}`}</b>
                    <span>
                      {o.number} · {o.book!.child}, {o.book!.age} ans · {worldLabel(o.book!.theme, o.book!.world)} · {when(o.createdAt)}
                      {o.price === 0 ? " · essai" : ""}
                    </span>
                  </span>
                  <span className="books__end">
                    <span className="pips" aria-hidden="true">
                      {NODES.map((n, i) => (
                        <span key={n.id} data-on={stopped(j.stage) ? i < Math.max(idx, 0) : i <= idx} />
                      ))}
                    </span>
                    <span className={`badge badge--${stopped(j.stage) ? "failed" : j.stage === "done" ? "delivered" : "in_production"}`}>{STAGE_LABEL[j.stage]}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <section id="essai" className="studio__test" aria-labelledby="test-title">
        <h2 id="test-title" className="studio__h2">
          Livre d’essai
        </h2>
        <p className="studio__lead">Sans paiement, pour vérifier le moteur avec une vraie photo. Il utilise vos crédits Kie.ai.</p>
        <form action={createTestBook} className="studio__form">
          <input name="child" className="input" placeholder="Prénom" required maxLength={30} />
          <select name="gender" className="input" defaultValue="fille">
            <option value="fille">Fille</option>
            <option value="garcon">Garçon</option>
          </select>
          <input name="age" type="number" min={1} max={99} defaultValue={5} className="input" aria-label="Âge" />
          <input name="loves" className="input" placeholder="Ce qu’il ou elle adore" maxLength={120} />
          <select name="theme" className="input" defaultValue="foret">
            {THEMES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
          <input name="photo" type="file" accept="image/jpeg,image/png" required className="input" aria-label="Photo de l’enfant" />
          <button className="btn">Créer et suivre dans le studio</button>
        </form>
      </section>
    </main>
  );
}
