import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { createTestBook } from "../../actions";
import SidePanel from "@/components/wedding/SidePanel";
import { THEMES, worldLabel } from "@/lib/book/config";
import { NODES } from "@/lib/book/engine";
import { isAdmin } from "@/lib/admin-auth";
import { listOrders } from "@/lib/store";
import { STAGE_LABEL, stageIndex, when } from "../data";

export const metadata: Metadata = {
  title: "Livres · Studio Qidram",
  robots: { index: false, follow: false },
};

const FILTERS = [
  { id: "tous", label: "Tous" },
  { id: "cours", label: "En cours" },
  { id: "livres", label: "Livrés" },
  { id: "arretes", label: "Arrêtés" },
] as const;

export default async function BooksPage({
  searchParams,
}: {
  searchParams: Promise<{ f?: string }>;
}) {
  if (!(await isAdmin())) redirect("/admin");
  const { f = "tous" } = await searchParams;
  const all = (await listOrders())
    .filter((o) => o.kind === "book" && o.job)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const stopped = (s: string) => s === "failed" || s === "blocked";
  const books = all.filter((o) => {
    const s = o.job!.stage;
    if (f === "cours") return s !== "done" && !stopped(s);
    if (f === "livres") return s === "done";
    if (f === "arretes") return stopped(s);
    return true;
  });

  return (
    <main className="admin books wl">
      <div className="admin__top">
        <Link href="/admin/studio" className="brand">
          ← Studio
        </Link>
        <nav className="admin__nav" aria-label="Studios">
          <Link href="/admin/studio/mariages">Studio mariage</Link>
          <Link href="/admin/studio" aria-current="page">
            Studio livres
          </Link>
        </nav>
      </div>

      <div className="wl__grid">
        <div className="wl__main">
          <h1>Livres</h1>
          <nav className="books__filters" aria-label="Filtrer">
            {FILTERS.map((x) => (
              <Link
                key={x.id}
                href={`/admin/studio/livres?f=${x.id}`}
                aria-current={f === x.id ? "page" : undefined}
              >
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
                    <Link
                      href={`/admin/studio/livres/${o.id}`}
                      className="books__row"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {j.pictures.cover?.file ? (
                        <img
                          src={`/api/livre/${o.id}/image/cover.jpg`}
                          alt=""
                          className="books__cover"
                        />
                      ) : (
                        <span
                          className="books__cover books__cover--empty"
                          aria-hidden="true"
                        />
                      )}
                      <span className="books__who">
                        <b>
                          {j.story?.title ?? `Le livre de ${o.book!.child}`}
                        </b>
                        <span>
                          {o.number} · {o.book!.child}, {o.book!.age} ans ·{" "}
                          {worldLabel(o.book!.theme, o.book!.world)} ·{" "}
                          {when(o.createdAt)}
                          {o.price === 0 ? " · essai" : ""}
                        </span>
                      </span>
                      <span className="books__end">
                        <span className="pips" aria-hidden="true">
                          {NODES.map((n, i) => (
                            <span
                              key={n.id}
                              data-on={
                                stopped(j.stage)
                                  ? i < Math.max(idx, 0)
                                  : i <= idx
                              }
                            />
                          ))}
                        </span>
                        <span
                          className={`badge badge--${stopped(j.stage) ? "failed" : j.stage === "done" ? "delivered" : "in_production"}`}
                        >
                          {STAGE_LABEL[j.stage]}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <SidePanel
          id="essai"
          title="Livre d’essai"
          icon={
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5z" />
              <path d="M12 6.5V19.5" />
            </svg>
          }
        >
          <p className="sp__lead">
            Sans paiement, pour vérifier le moteur avec une vraie photo. Utilise
            vos crédits Kie.ai : l’histoire et les illustrations.
          </p>
          <form action={createTestBook} className="tw">
            <div className="tw__row">
              <label className="tw__field">
                <span>Prénom</span>
                <input
                  name="child"
                  className="input"
                  placeholder="Prénom"
                  required
                  maxLength={30}
                  autoComplete="off"
                />
              </label>
              <label className="tw__field">
                <span>Âge</span>
                <input
                  name="age"
                  type="number"
                  min={1}
                  max={99}
                  defaultValue={5}
                  className="input"
                />
              </label>
            </div>
            <div className="tw__row">
              <label className="tw__field">
                <span>Enfant</span>
                <select name="gender" className="input" defaultValue="fille">
                  <option value="fille">Fille</option>
                  <option value="garcon">Garçon</option>
                </select>
              </label>
              <label className="tw__field">
                <span>Univers</span>
                <select name="theme" className="input" defaultValue="foret">
                  {THEMES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="tw__field">
              <span>Ce qu’il ou elle adore</span>
              <input
                name="loves"
                className="input"
                placeholder="Les girafes, le foot, chanter…"
                maxLength={120}
                autoComplete="off"
              />
            </label>
            <label className="tw__file tw__file--wide">
              <input
                type="file"
                name="photo"
                accept="image/jpeg,image/png"
                required
              />
              <span>Photo de l’enfant, de face</span>
            </label>
            <button className="btn tw__go">
              Créer et suivre dans le studio
            </button>
          </form>
        </SidePanel>
      </div>
    </main>
  );
}
