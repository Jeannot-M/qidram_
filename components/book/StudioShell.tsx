"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import BookReader from "./BookReader";
import StudioGraph, { SOURCES, type StudioNode } from "./StudioGraph";

export type LivePage = { key: string; label: string; text?: string; img?: string; state: "done" | "working" | "waiting" | "sample" };

export type LiveBook = {
  id: string;
  number: string;
  child: string;
  title?: string;
  stage: string;
  stageLabel: string;
  active: boolean;
  demo: boolean;
  hero?: string;
  done: number;
  total: number;
  pages: LivePage[];
  log: { at: string; msg: string; level?: string }[];
  /** Le PDF, quand le livre est terminé. */
  pdf?: string;
};

type KeyCard = { set: boolean; from?: string; tail?: string; model: string };
type Test = { ok: boolean; text: string } | undefined;

type Props = {
  nodes: StudioNode[];
  running: boolean;
  live: LiveBook | null;
  booksCount: number;
  toDeliver: number;
  keys: { deepseek: KeyCard; kie: KeyCard; writer: string };
  models: { id: string; label: string }[];
  writerModels: { id: string; label: string }[];
  tests: { ds: Test; cl: Test; kie: Test; saved: boolean };
  canShareFiles: boolean;
  sales: { price: number; parentPrice: number; testMode: boolean; min: number; max: number; saved: boolean; badPrice: boolean };
  saveSales: (form: FormData) => Promise<void>;
  saveKeys: (form: FormData) => Promise<void>;
  testKeys: () => Promise<void>;
  runEngine: () => Promise<void>;
};

type Tab = "live" | "node" | "sales" | "keys";

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "live", label: "En direct", icon: "M4 5h16v14H4z M4 16l5-5 4 4 3-3 4 4" },
  { id: "node", label: "Nœud", icon: "M5 12h4m6 0h4 M9 9h6v6H9z M12 5v4m0 6v4" },
  { id: "sales", label: "Vente", icon: "M4 7h16v12H4z M4 11h16 M8 15h3" },
  { id: "keys", label: "Connexions", icon: "M15 7a4 4 0 1 1-3.9 5H4v3H2v-5h9.1A4 4 0 0 1 15 7z" },
];

const time = (iso: string) => new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Kinshasa" }).format(new Date(iso));

function Icon({ d, size = 18 }: { d: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d={d} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function StudioShell(p: Props) {
  const [open, setOpen] = useState("story");
  const [tab, setTab] = useState<Tab>(p.sales.saved || p.sales.badPrice ? "sales" : p.tests.ds || p.tests.kie || p.tests.saved ? "keys" : "live");
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    setCollapsed(localStorage.getItem("studio-side") === "closed");
  }, []);

  const toggle = (next: boolean) => {
    setCollapsed(next);
    localStorage.setItem("studio-side", next ? "closed" : "open");
  };

  const show = (t: Tab) => {
    setTab(t);
    if (collapsed) toggle(false);
  };

  const engineSel = p.nodes.find((n) => n.id === open);
  const sourceSel = SOURCES.find((s) => s.id === open);
  const ready = p.keys.kie.set && p.canShareFiles;

  return (
    <div className="sx" data-collapsed={collapsed}>
      <header className="sx__bar">
        <Link href="/admin" className="sx__back">
          ← Commandes
        </Link>
        <h1 className="sx__title">Studio des livres</h1>
        <span className="sx__pill" data-state={p.running ? "run" : ready ? "ok" : "demo"}>
          <i aria-hidden="true" />
          {p.running ? "Le moteur travaille" : ready ? "Prêt · tourne tout seul" : p.keys.kie.set ? "Mode démo · stockage local" : "Mode démo · clé manquante"}
        </span>
        <nav className="sx__nav">
          <Link href="/admin/studio/livres" className="sx__link">
            Livres
            <b>{p.booksCount}</b>
            {p.toDeliver > 0 && <em>{p.toDeliver} en cours</em>}
          </Link>
          <Link href="/admin/studio/mariages" className="sx__link">
            Mariages
          </Link>
          <form action={p.runEngine}>
            <button className="sx__btn">Lancer un passage</button>
          </form>
        </nav>
      </header>

      <div className="sx__body">
        <section className="sx__canvas" aria-label="Le moteur des livres">
          <StudioGraph
            key={collapsed ? "wide" : "narrow"}
            nodes={p.nodes}
            running={p.running}
            open={open}
            onOpen={(id) => {
              setOpen(id);
              show("node");
            }}
          />
        </section>

        <aside className="sx__side" aria-label="Panneau du studio">
          <div className="sx__tabs" role="tablist">
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                className="sx__tab"
                title={t.label}
                onClick={() => show(t.id)}
              >
                <Icon d={t.icon} />
                <span>{t.label}</span>
                {t.id === "live" && p.running && <i className="sx__dot" aria-hidden="true" />}
                {t.id === "keys" && !ready && <i className="sx__dot sx__dot--warn" aria-hidden="true" />}
              </button>
            ))}
            <button className="sx__fold" onClick={() => toggle(!collapsed)} aria-label={collapsed ? "Ouvrir le panneau" : "Replier le panneau"}>
              <Icon d={collapsed ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} />
            </button>
          </div>

          <div className="sx__panel" role="tabpanel">
            {tab === "live" && <LivePanel live={p.live} running={p.running} />}

            {tab === "node" && (
              <div className="sx__node">
                {engineSel && (
                  <>
                    <p className="sx__eyebrow">Étape du moteur</p>
                    <h2>{engineSel.title}</h2>
                    <p className="sx__state" data-status={engineSel.status}>
                      {engineSel.statusText}
                    </p>
                    <p className="sx__text">{engineSel.text}</p>
                    {engineSel.engine && (
                      <dl className="sx__facts">
                        <dt>Outil</dt>
                        <dd>{engineSel.engine}</dd>
                        <dt>Livres ici</dt>
                        <dd>{engineSel.count}</dd>
                      </dl>
                    )}
                    {engineSel.skills.map((s) => (
                      <details key={s.title} className="sx__skill">
                        <summary>Règles · {s.title}</summary>
                        <pre>{s.body}</pre>
                      </details>
                    ))}
                  </>
                )}
                {sourceSel && (
                  <>
                    <p className="sx__eyebrow">Entrée</p>
                    <h2>{sourceSel.title}</h2>
                    <p className="sx__text">{sourceSel.text}</p>
                  </>
                )}
              </div>
            )}

            {tab === "sales" && (
              <div className="sx__keys">
                <p className="sx__eyebrow">Vente</p>
                <h2>Prix et mode test</h2>
                <p className="sx__text">Le prix est appliqué par le serveur à chaque commande : personne ne peut le changer depuis son téléphone.</p>
                {p.sales.saved && <p className="sx__ok">Enregistré.</p>}
                {p.sales.badPrice && (
                  <p className="sx__err">
                    Prix refusé : le livre doit être entre {p.sales.min} et {p.sales.max} $, le supplément parent entre 0,5 et 50 $.
                  </p>
                )}
                <form action={p.saveSales} className="sx__form">
                  <fieldset className="sx__key" data-on="true">
                    <legend>
                      <b>Prix du livre</b> <span>en dollars</span>
                    </legend>
                    <label className="sx__label">
                      Prix ($)
                      <input
                        name="price"
                        type="number"
                        inputMode="decimal"
                        min={p.sales.min}
                        max={p.sales.max}
                        step="0.5"
                        required
                        defaultValue={p.sales.price}
                        className="sx__input"
                      />
                    </label>
                    <label className="sx__label">
                      Supplément « un parent dans l’histoire » ($)
                      <input
                        name="parentPrice"
                        type="number"
                        inputMode="decimal"
                        min={0.5}
                        max={50}
                        step="0.5"
                        required
                        defaultValue={p.sales.parentPrice}
                        className="sx__input"
                      />
                    </label>
                  </fieldset>
                  <fieldset className="sx__key" data-on={!p.sales.testMode}>
                    <legend>
                      <b>Mode test</b> <span>sans paiement</span>
                    </legend>
                    <label className="sx__check">
                      <input name="testMode" type="checkbox" defaultChecked={p.sales.testMode} />
                      <span>Activer le mode test</span>
                    </label>
                    <p className="sx__text">
                      Quand il est activé, <b>vous seul</b> (connecté à l’admin, sur le même navigateur) commandez un livre sans payer : il part
                      directement en fabrication. Les clients, eux, paient toujours.
                    </p>
                    {p.sales.testMode && <p className="sx__warn">Mode test activé. Pensez à le couper après vos essais.</p>}
                  </fieldset>
                  <button className="sx__btn sx__btn--main">Enregistrer</button>
                </form>
                <a href="/livre/commander" target="_blank" rel="noreferrer" className="sx__btn">
                  Ouvrir le formulaire parent
                </a>
              </div>
            )}

            {tab === "keys" && (
              <div className="sx__keys">
                <p className="sx__eyebrow">Connexions</p>
                <h2>Clés des services d’IA</h2>
                <p className="sx__text">
                  Chiffrées, jamais réaffichées en entier. Champ vide : on garde la clé actuelle. « - » : on l’efface.
                </p>
                {p.tests.saved && <p className="sx__ok">Enregistré.</p>}
                <form action={p.saveKeys} className="sx__form">
                  <fieldset className="sx__key" data-on={p.keys.kie.set}>
                    <legend>
                      <b>Kie.ai</b> <span>écrit avec Claude et dessine</span>
                    </legend>
                    <p className="sx__keystate">
                      {p.keys.kie.set ? `Branchée ${p.keys.kie.tail}${p.keys.kie.from === "serveur" ? " · Vercel" : ""}` : "Pas de clé"}
                    </p>
                    <input name="kieKey" type="password" autoComplete="off" className="sx__input" placeholder={p.keys.kie.set ? "Remplacer la clé" : "Clé API Kie.ai"} />
                    <label className="sx__label">
                      Écrivain
                      <select name="writerModel" className="sx__input" defaultValue={p.keys.writer}>
                        {p.writerModels.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    {p.tests.cl && <p className={p.tests.cl.ok ? "sx__ok" : "sx__err"}>{p.tests.cl.text}</p>}
                    <label className="sx__label">
                      Modèle d’images
                      <select name="kieModel" className="sx__input" defaultValue={p.keys.kie.model}>
                        {p.models.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))}
                        {!p.models.some((m) => m.id === p.keys.kie.model) && <option value={p.keys.kie.model}>{p.keys.kie.model}</option>}
                      </select>
                    </label>
                    {p.tests.kie && <p className={p.tests.kie.ok ? "sx__ok" : "sx__err"}>{p.tests.kie.text}</p>}
                  </fieldset>
                  <fieldset className="sx__key" data-on={p.keys.deepseek.set}>
                    <legend>
                      <b>DeepSeek</b> <span>écrivain de secours</span>
                    </legend>
                    <p className="sx__keystate">
                      {p.keys.deepseek.set ? `Branchée ${p.keys.deepseek.tail}${p.keys.deepseek.from === "serveur" ? " · Vercel" : ""}` : "Pas de clé"}
                    </p>
                    <input name="deepseekKey" type="password" autoComplete="off" className="sx__input" placeholder={p.keys.deepseek.set ? "Remplacer la clé" : "sk-…"} />
                    {p.tests.ds && <p className={p.tests.ds.ok ? "sx__ok" : "sx__err"}>{p.tests.ds.text}</p>}
                  </fieldset>
                  <button className="sx__btn sx__btn--main">Enregistrer</button>
                </form>
                <form action={p.testKeys}>
                  <button className="sx__btn">Tester les clés et voir les soldes</button>
                </form>
                {!p.canShareFiles && <p className="sx__err">Stockage local : le dessinateur ne peut pas lire les photos. En ligne (Supabase), tout fonctionne.</p>}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

function LivePanel({ live, running }: { live: LiveBook | null; running: boolean }) {
  const [reading, setReading] = useState(false);
  if (!live)
    return (
      <div className="sx__empty">
        <p className="sx__eyebrow">En direct</p>
        <h2>Aucun livre pour l’instant</h2>
        <p className="sx__text">Dès qu’un parent paie, le livre apparaît ici et ses pages se dessinent sous vos yeux. Rien à faire de votre côté.</p>
        <Link href="/admin/studio/livres#essai" className="sx__btn">
          Faire un livre d’essai
        </Link>
      </div>
    );
  const pct = Math.round((live.done / Math.max(live.total, 1)) * 100);
  return (
    <div className="sx__live">
      <p className="sx__eyebrow">{live.active ? (running ? "En train de se fabriquer" : "En attente") : "Dernier livre"}</p>
      <h2>{live.title ?? `Le livre de ${live.child}`}</h2>
      <p className="sx__meta">
        {live.number} · {live.stageLabel}
        {live.demo ? " · images d’exemple" : ""}
      </p>
      <div className="sx__progress" aria-label={`${live.done} pages sur ${live.total}`}>
        <span style={{ width: `${pct}%` }} />
      </div>
      <p className="sx__meta">
        {live.done}/{live.total} images prêtes
      </p>

      {live.hero && (
        <figure className="sx__hero">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={live.hero} alt={`Personnage de ${live.child}`} />
          <figcaption>Le héros dessiné</figcaption>
        </figure>
      )}

      <ol className="sx__pages">
        {live.pages.map((pg) => (
          <li key={pg.key} className="sx__page" data-state={pg.state}>
            <div className="sx__thumb">
              {pg.img ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={pg.img} alt={pg.label} loading="lazy" />
              ) : (
                <span>{pg.state === "working" ? "Dessin…" : pg.state === "sample" ? "Exemple" : "À venir"}</span>
              )}
            </div>
            <div className="sx__pagetext">
              <b>{pg.label}</b>
              {pg.text && <p>{pg.text}</p>}
            </div>
          </li>
        ))}
      </ol>

      <div className="sx__actions">
        <button type="button" className="sx__btn sx__btn--read" onClick={() => setReading(true)}>
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5z" />
            <path d="M12 6.5V19.5" />
          </svg>
          Lire le livre
        </button>
        <Link href={`/admin/studio/livres/${live.id}`} className="sx__link sx__link--quiet">
          Fiche du livre
        </Link>
      </div>
      {reading && <BookReader title={live.title ?? `Le livre de ${live.child}`} child={live.child} pages={live.pages} pdf={live.pdf} onClose={() => setReading(false)} />}

      <ol className="sx__log">
        {live.log.map((l, i) => (
          <li key={i} data-level={l.level ?? "info"}>
            <time>{time(l.at)}</time> {l.msg}
          </li>
        ))}
      </ol>
    </div>
  );
}
