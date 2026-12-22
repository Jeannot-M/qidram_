import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { restartBookAction } from "../../../actions";
import { worldLabel } from "@/lib/book/config";
import { isAdmin } from "@/lib/admin-auth";
import { getOrder } from "@/lib/store";
import { liveBook, when } from "../../data";
import AutoRefresh from "@/components/book/AutoRefresh";

export const metadata: Metadata = { title: "Livre · Studio Qidram", robots: { index: false, follow: false } };

export default async function BookPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) redirect("/admin");
  const { id } = await params;
  const o = await getOrder(id);
  if (!o || o.kind !== "book" || !o.job) notFound();
  const j = o.job;
  const live = liveBook(o);
  const stopped = j.stage === "failed" || j.stage === "blocked";

  return (
    <main className="admin book">
      <AutoRefresh on={live.active} />
      <div className="admin__top">
        <Link href="/admin/studio/livres" className="brand">
          ← Livres
        </Link>
        <div className="studio__actions">
          {j.stage === "done" && (
            <a className="btn" href={`/api/livre/${o.id}/pdf`}>
              Ouvrir le PDF
            </a>
          )}
          <a className="btn btn--ghost" href={`/suivi/${o.id}`} target="_blank" rel="noreferrer">
            Page du parent
          </a>
          {stopped && (
            <form action={restartBookAction}>
              <input type="hidden" name="id" value={o.id} />
              <button className="btn">Relancer</button>
            </form>
          )}
        </div>
      </div>

      <h1>{live.title ?? `Le livre de ${o.book!.child}`}</h1>
      <p className="book__facts">
        {o.number} · {o.book!.child}, {o.book!.gender === "fille" ? "fille" : "garçon"} de {o.book!.age} ans · {worldLabel(o.book!.theme, o.book!.world)}
        {o.book!.loves ? ` · adore ${o.book!.loves}` : ""} · {when(o.createdAt)} · <b>{live.stageLabel}</b>
        {j.demo ? " · images d’exemple" : ""}
      </p>
      {j.error && <p className="error">{j.error}</p>}

      <div className="book__grid">
        {live.hero && (
          <figure className="book__page book__page--hero">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={live.hero} alt="Personnage" />
            <figcaption>
              <b>Le héros</b>
            </figcaption>
          </figure>
        )}
        {live.pages.map((pg) => (
          <figure key={pg.key} className="book__page" data-state={pg.state}>
            {pg.img ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={pg.img} alt={pg.label} loading="lazy" />
            ) : (
              <span className="book__ph">{pg.state === "working" ? "Dessin en cours…" : pg.state === "sample" ? "Image d’exemple" : "À venir"}</span>
            )}
            <figcaption>
              <b>{pg.label}</b>
              {pg.text && <p>{pg.text}</p>}
            </figcaption>
          </figure>
        ))}
      </div>

      {j.story?.end && <p className="book__end">Fin : « {j.story.end} »</p>}

      <h2 className="studio__h2">Journal</h2>
      <ol className="studio__log">
        {[...j.log].reverse().map((l, i) => (
          <li key={i} data-level={l.level ?? "info"}>
            <time>{when(l.at)}</time> {l.msg}
          </li>
        ))}
      </ol>
    </main>
  );
}
