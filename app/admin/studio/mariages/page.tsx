import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { createTestWedding, startWeddingAction } from "../../actions";
import { isAdmin } from "@/lib/admin-auth";
import SidePanel from "@/components/wedding/SidePanel";
import { listOrders } from "@/lib/store";
import { when } from "../data";
import { WEDDING_LABEL } from "./labels";

export const metadata: Metadata = {
  title: "Mariages · Studio Qidram",
  robots: { index: false, follow: false },
};

export default async function WeddingsPage() {
  if (!(await isAdmin())) redirect("/admin");
  const paid = (o: { status: string }) =>
    ["paid", "in_production", "delivered"].includes(o.status);
  const all = (await listOrders())
    .filter((o) => o.kind !== "book" && (paid(o) || o.wedding))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <main className="admin books wl">
      <div className="admin__top">
        <Link href="/admin" className="brand">
          ← Commandes
        </Link>
        <nav className="admin__nav" aria-label="Studios">
          <Link href="/admin/studio/mariages" aria-current="page">
            Studio mariage
          </Link>
          <Link href="/admin/studio">Studio livres</Link>
        </nav>
      </div>

      <div className="wl__grid">
        <div className="wl__main">
          <h1>Mariages</h1>
          <p className="studio__lead">
            Après chaque paiement, le scénario en voix off, les prompts de
            chaque scène et les fiches personnages se préparent tout seuls.
          </p>

          {all.length === 0 ? (
            <p className="empty">Aucune vidéo payée pour l’instant.</p>
          ) : (
            <ul className="books__list">
              {all.map((o) => {
                const w = o.wedding;
                return (
                  <li key={o.id}>
                    {w ? (
                      <Link
                        href={`/admin/studio/mariages/${o.id}`}
                        className="books__row"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {w.sheets.a?.file ? (
                          <img
                            src={`/api/admin/photo/${o.id}/${w.sheets.a.file}`}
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
                            {w.script?.title ?? `${o.names.a} & ${o.names.b}`}
                          </b>
                          <span>
                            {o.number} · {o.names.a} & {o.names.b} ·{" "}
                            {o.seconds ?? 60} s · {when(o.createdAt)}
                            {o.price === 0 ? " · essai" : ""}
                          </span>
                        </span>
                        <span className="books__end">
                          <span
                            className={`badge badge--${w.stage === "failed" ? "failed" : w.stage === "done" ? "delivered" : "in_production"}`}
                          >
                            {WEDDING_LABEL[w.stage]}
                          </span>
                        </span>
                      </Link>
                    ) : (
                      <div className="books__row">
                        <span
                          className="books__cover books__cover--empty"
                          aria-hidden="true"
                        />
                        <span className="books__who">
                          <b>
                            {o.names.a} & {o.names.b}
                          </b>
                          <span>
                            {o.number} · {o.seconds ?? 60} s · payée avant le
                            studio
                          </span>
                        </span>
                        <form
                          action={startWeddingAction}
                          className="books__end"
                        >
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
        </div>

        <SidePanel
          id="essai"
          title="Mariage d’essai"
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
              <path d="M9 3h6M10 3v6L5 18a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3" />
              <path d="M7.5 14h9" />
            </svg>
          }
        >
          <p className="sp__lead">
            Sans paiement, pour vérifier tout le studio avec deux vraies photos.
            Utilise vos crédits Kie.ai : un scénario et les images.
          </p>
          <form action={createTestWedding} className="tw">
            <fieldset className="tw__pair">
              <legend>Le couple</legend>
              <label className="tw__field">
                <span>Première personne</span>
                <input
                  name="a"
                  className="input"
                  placeholder="Prénom"
                  required
                  maxLength={40}
                  autoComplete="off"
                />
              </label>
              <label className="tw__file">
                <input
                  type="file"
                  name="photo_a"
                  accept="image/jpeg,image/png"
                  required
                />
                <span>Sa photo de face</span>
              </label>
              <label className="tw__field">
                <span>Seconde personne</span>
                <input
                  name="b"
                  className="input"
                  placeholder="Prénom"
                  required
                  maxLength={40}
                  autoComplete="off"
                />
              </label>
              <label className="tw__file">
                <input
                  type="file"
                  name="photo_b"
                  accept="image/jpeg,image/png"
                  required
                />
                <span>Sa photo de face</span>
              </label>
            </fieldset>
            <div className="tw__row tw__row--3">
              <label className="tw__field">
                <span>Âge 1</span>
                <input
                  name="age_a"
                  type="number"
                  min={16}
                  max={99}
                  className="input"
                  placeholder="34"
                />
              </label>
              <label className="tw__field">
                <span>Âge 2</span>
                <input
                  name="age_b"
                  type="number"
                  min={16}
                  max={99}
                  className="input"
                  placeholder="31"
                />
              </label>
              <label className="tw__field">
                <span>Rencontre</span>
                <input
                  name="met"
                  type="number"
                  min={1950}
                  max={2100}
                  className="input"
                  placeholder="2015"
                />
              </label>
            </div>
            <div className="tw__row">
              <label className="tw__field">
                <span>Durée</span>
                <select name="seconds" className="input" defaultValue="60">
                  <option value="60">1 min · 2 scènes</option>
                  <option value="90">1 min 30 · 3 scènes</option>
                  <option value="120">2 min · 4 scènes</option>
                  <option value="180">3 min · 6 scènes</option>
                </select>
              </label>
              <label className="tw__field">
                <span>Format</span>
                <select name="format" className="input" defaultValue="16:9">
                  <option value="16:9">16:9 · écran</option>
                  <option value="9:16">9:16 · téléphone</option>
                  <option value="1:1">1:1 · réseaux</option>
                </select>
              </label>
            </div>
            <label className="tw__field">
              <span>Leur histoire</span>
              <textarea
                name="story"
                className="input"
                rows={5}
                required
                minLength={20}
                maxLength={3000}
                placeholder="Comment ils se sont rencontrés, leurs moments forts, une phrase qu’ils se sont dite…"
              />
            </label>
            <button className="btn tw__go">Créer et suivre</button>
          </form>
        </SidePanel>
      </div>
    </main>
  );
}
