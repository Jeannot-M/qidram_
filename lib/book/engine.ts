import "server-only";
import { SCENES, themeOf, COVER_FRAMING, coverStyleOf } from "./config";
import { writerReady, writeStory } from "./writer";
import { demoStory } from "./demo";
import { fetchPainting, painterReady, paint, paintState } from "./kie";
import { buildBookPdf } from "./pdf";
import { illustrationStyle } from "./skills";
import type { BookJob, JobLog, Picture, Stage } from "./types";
import { canShareFiles, getOrder, listOrders, photoUrl, readPhoto, removePhoto, saveBook, saveUpload, updateOrder } from "../store";
import type { Order } from "../types";

/**
 * Le moteur des livres. Chaque passage fait avancer chaque livre d'une ou plusieurs étapes,
 * enregistre où il en est, puis s'arrête : le passage suivant reprend exactement là.
 * Il est relancé tout seul : après chaque paiement, par la page de suivi, par Kie quand
 * une image est prête, et une fois par jour par Vercel en secours.
 */

export const NODES: { id: Stage; title: string; text: string }[] = [
  { id: "queued", title: "Commande payée", text: "Le paiement est confirmé, le livre entre dans le moteur." },
  { id: "guard", title: "Garde-fou", text: "Vérifie les réponses du parent avant toute création." },
  { id: "story", title: "Écrivain", text: "Claude écrit 10 pages et les scènes à dessiner (DeepSeek en secours)." },
  { id: "hero", title: "Personnage", text: "Dessine la fiche du héros à partir de la photo." },
  { id: "pictures", title: "Illustrations", text: "La couverture et 10 images, avec le même héros." },
  { id: "layout", title: "Mise en page", text: "Assemble l’album carré 21 × 21 cm en PDF." },
  { id: "done", title: "Livraison", text: "Le parent télécharge le livre depuis sa page de suivi." },
];

const PAGE_KEYS = ["cover", ...Array.from({ length: SCENES }, (_, i) => `p${String(i + 1).padStart(2, "0")}`)];
/** Les petits dessins détourés posés à côté du texte (un par page). */
const SPOT_KEYS = Array.from({ length: SCENES }, (_, i) => `s${String(i + 1).padStart(2, "0")}`);
const isSpot = (k: string) => k.startsWith("s");
const MAX_TRIES = 3;
const LEASE_MS = 4 * 60 * 1000;

const now = () => new Date().toISOString();

export function newJob(): BookJob {
  return { stage: "queued", demo: false, pictures: {}, log: [], startedAt: now(), updatedAt: now() };
}

function log(job: BookJob, node: Stage, msg: string, level: JobLog["level"] = "info") {
  job.log.push({ at: now(), node, msg, level });
  if (job.log.length > 80) job.log.splice(0, job.log.length - 80);
  job.updatedAt = now();
}

/** Livres à faire avancer : payés, pas encore finis. */
const isActive = (o: Order) =>
  o.kind === "book" && (o.status === "paid" || o.status === "in_production") && o.job && !["done", "failed", "blocked"].includes(o.job.stage);

/** Prend la main sur un livre pour quelques minutes (deux passages ne travaillent jamais sur le même). */
async function lease(id: string): Promise<Order | undefined> {
  let got = false;
  const order = await updateOrder(id, (o) => {
    if (!o.job || !isActive(o)) return;
    if (o.job.lease && o.job.lease > now()) return;
    o.job.lease = new Date(Date.now() + LEASE_MS).toISOString();
    if (o.status === "paid") o.status = "in_production";
    got = true;
  });
  return got ? order : undefined;
}

/** Enregistre le travail fait sur le livre. */
async function save(id: string, change: (job: BookJob, o: Order) => void) {
  return updateOrder(id, (o) => {
    if (!o.job) return;
    change(o.job, o);
    o.job.updatedAt = now();
  });
}

const fail = (id: string, node: Stage, msg: string) =>
  save(id, (job) => {
    job.stage = "failed";
    job.error = msg;
    job.lease = undefined;
    log(job, node, msg, "error");
  });

/* ---------------------------- les nœuds ---------------------------- */

const BAD_WORDS = /\b(sexe|sexy|nu(e|s)?|tuer|meurtre|sang|arme|fusil|drogue|alcool|porno|pute|connard|salope|nazi)\b/i;

async function stepGuard(o: Order) {
  const s = o.book!;
  const all = [s.child, s.loves, s.companion ?? "", s.dedication, s.from].join(" ");
  if (BAD_WORDS.test(all)) {
    await save(o.id, (job) => {
      job.stage = "blocked";
      job.lease = undefined;
      log(job, "guard", "Réponses refusées par le garde-fou : à vérifier et rembourser si besoin.", "warn");
    });
    return false;
  }
  await save(o.id, (job) => {
    job.stage = "story";
    log(job, "guard", "Réponses vérifiées.");
  });
  return true;
}

async function stepStory(o: Order) {
  const spec = o.book!;
  if (!(await writerReady())) {
    const story = demoStory(spec);
    await save(o.id, (job) => {
      job.story = story;
      job.stage = "hero";
      log(job, "story", "Histoire d’exemple (mode démo, sans écrivain branché).");
    });
    return true;
  }
  const res = await writeStory(spec);
  if (res.ok) {
    await save(o.id, (job) => {
      job.story = res.story;
      job.stage = "hero";
      log(job, "story", `Histoire écrite par ${res.by.startsWith("claude") ? "Claude" : "DeepSeek"} : « ${res.story.title} ».`);
    });
    return true;
  }
  if (res.refused) {
    await save(o.id, (job) => {
      job.stage = "blocked";
      job.lease = undefined;
      log(job, "story", `L’écrivain a refusé : ${res.reason}`, "warn");
    });
    return false;
  }
  const tries = o.job!.log.filter((l) => l.node === "story" && l.level === "warn").length + 1;
  if (tries >= MAX_TRIES) {
    await fail(o.id, "story", `Écriture impossible après ${tries} essais : ${res.reason}`);
    return false;
  }
  await save(o.id, (job) => log(job, "story", `Essai ${tries} raté (${res.reason}), nouvel essai au prochain passage.`, "warn"));
  return false;
}

/** Le parent (option payante) apparaît-il sur cette image ? */
function withParentIn(o: Order, key: string) {
  if (!o.book?.parent || key === "cover" || isSpot(key)) return false;
  return !!o.job?.story?.pages[Number(key.slice(1)) - 1]?.parent;
}

/** Phrase envoyée au dessinateur pour une image. */
async function promptFor(o: Order, key: string) {
  const story = o.job!.story!;
  const style = await illustrationStyle();
  const world = themeOf(o.book!.theme).world;
  if (isSpot(key)) {
    const spot = story.pages[Number(key.slice(1)) - 1].spot ?? story.pages[Number(key.slice(1)) - 1].scene;
    return [
      `Small spot illustration for a children's picture book. ${style}`,
      `Draw ONLY this one element, whole and centred, isolated: ${spot}.`,
      `If the hero ${o.book!.child} appears: ${story.hero} Same face, skin tone, hair and outfit as the FIRST reference image (character sheet), faithful likeness of the child in the SECOND image.`,
      "No background, no scenery, no ground, no frame, no shadow box: transparent background (or pure white). No text, no letters.",
    ].join("\n");
  }
  const scene =
    key === "cover"
      ? `${story.cover}. A striking, memorable picture-book cover: the hero in an expressive pose with a clear silhouette, depth, warm cinematic light. ${COVER_FRAMING[coverStyleOf(story.title, o.book!.child)]}`
      : story.pages[Number(key.slice(1)) - 1].scene;
  return [
    `Children's picture-book illustration. ${style}`,
    `The hero is ${o.book!.child}: ${story.hero}.`,
    "Reference images: the FIRST is the hero's character sheet (copy exactly the same face, skin tone, hair and outfit), the SECOND is the real photo of the child: the hero's face must stay a faithful likeness of this child.",
    ...(withParentIn(o, key)
      ? [
          `The child's ${o.book!.parent!.role === "Papa" || o.book!.parent!.role === "Papi" || o.book!.parent!.role === "Tonton" ? "father figure" : "mother figure"} (${o.book!.parent!.role}) is also in this scene: ${story.parent ?? ""}. The THIRD reference is this adult's character sheet and the FOURTH is their real photo: same face, skin tone, hair and outfit, faithful likeness. The child stays the main character.`,
        ]
      : []),
    `World: ${world}.`,
    `Scene: ${scene}`,
    "Square composition. No text, no letters, no numbers, no watermark.",
  ].join("\n");
}

/**
 * Une fiche personnage (l'enfant, ou le parent pour l'option payante) dessinée à partir de sa photo seule.
 * Renvoie vrai quand la fiche est prête.
 */
async function drawSheet(o: Order, origin: string, who: "hero" | "parentHero"): Promise<boolean | undefined> {
  const job = o.job!;
  const isParent = who === "parentHero";
  const file = isParent ? "parentsheet.jpg" : "hero.jpg";
  const pic: Picture = job[who] ?? { tries: 0 };
  if (pic.file) return true;
  if (!pic.task) {
    const photo = await photoUrl(o.id, isParent ? o.book!.parent!.photo : o.book!.photo);
    if (!photo) return void (await fail(o.id, "hero", isParent ? "La photo du parent est introuvable." : "La photo de l’enfant est introuvable."));
    const style = await illustrationStyle();
    const prompt = isParent
      ? [
          "Redraw THIS exact adult from the photo as a character of a children's animated picture book (the child's parent). This is a portrait: the cartoon must be instantly recognisable as this same person.",
          "Keep the identity exactly: same face shape, eyes, eyebrows, nose, mouth and smile, ears, hairline, hair texture, hairstyle and length, facial hair if any, same skin tone (do not lighten or darken), same age. Only the rendering changes into the book's style.",
          `Style: ${style}`,
          `Outfit and details: ${job.story!.parent ?? "simple, warm, colourful everyday clothes"}. Full body, standing, front three-quarter view, warm smile, plain soft warm background.`,
          "No other person. No text.",
        ].join("\n")
      : [
          "Redraw THIS exact child from the photo as the hero of a children's animated picture book. This is a portrait: the cartoon must be instantly recognisable as this same child.",
          "Keep the identity exactly: same face shape, same eyes (shape, size, spacing, colour), same eyebrows, same nose, same mouth and smile, same ears, same cheeks, same hairline, same hair texture, hairstyle and length, same skin tone (do not lighten or darken), same age. Only the rendering changes into the book's style.",
          `Style: ${style}`,
          `Outfit and details: ${job.story!.hero}. Full body, standing, front three-quarter view, friendly smile, plain soft warm background.`,
          "No other person. No text.",
        ].join("\n");
    try {
      const task = await paint(prompt, [photo], `${origin}/api/engine/tick?from=kie`);
      await save(o.id, (j) => {
        j[who] = { ...pic, task, sentAt: now(), tries: pic.tries + 1 };
        log(j, "hero", isParent ? "Fiche du parent envoyée au dessinateur." : "Fiche du héros envoyée au dessinateur.");
      });
    } catch (e) {
      await save(o.id, (j) => log(j, "hero", `Envoi raté : ${(e as Error).message}`, "warn"));
    }
    return false;
  }
  const st = await paintState(pic.task).catch((e: Error) => ({ state: "running" as const, err: e.message }));
  if (st.state === "running") return false;
  if (st.state === "failed") {
    if (pic.tries >= MAX_TRIES) return void (await fail(o.id, "hero", `Personnage impossible : ${st.reason}`));
    await save(o.id, (j) => {
      j[who] = { tries: pic.tries, error: st.reason };
      log(j, "hero", `Dessin raté (${st.reason}), on recommence.`, "warn");
    });
    return false;
  }
  const buf = await fetchPainting(st.url);
  await saveUpload(o.id, file, buf);
  await save(o.id, (j) => {
    j[who] = { ...pic, file };
    log(j, "hero", isParent ? "Fiche du parent prête." : "Fiche du héros prête.");
  });
  return true;
}

async function stepHero(o: Order, origin: string) {
  const job = o.job!;
  if (job.demo) {
    await save(o.id, (j) => {
      j.hero = { tries: 0 };
      j.stage = "pictures";
      log(j, "hero", "Personnage d’exemple (mode démo).");
    });
    return true;
  }
  // L'enfant et le parent sont dessinés en même temps.
  const child = await drawSheet(o, origin, "hero");
  if (child === undefined) return;
  const parent = o.book!.parent ? await drawSheet(o, origin, "parentHero") : true;
  if (parent === undefined) return;
  if (!child || !parent) return false;
  await save(o.id, (j) => {
    j.stage = "pictures";
  });
  return true;
}

async function stepPictures(o: Order, origin: string) {
  const job = o.job!;
  if (job.demo) {
    await save(o.id, (j) => {
      for (const k of [...PAGE_KEYS, ...SPOT_KEYS]) j.pictures[k] = { tries: 0 };
      j.stage = "layout";
      log(j, "pictures", "Illustrations d’exemple (mode démo).");
    });
    return true;
  }
  const refs = [await photoUrl(o.id, "hero.jpg"), await photoUrl(o.id, o.book!.photo)].filter(Boolean) as string[];
  // Option parent : sa fiche et sa photo s'ajoutent aux images où il apparaît.
  const parentRefs = o.book!.parent
    ? ([await photoUrl(o.id, "parentsheet.jpg"), await photoUrl(o.id, o.book!.parent.photo)].filter(Boolean) as string[])
    : [];
  const withParent = (key: string) => key !== "cover" && !isSpot(key) && !!job.story?.pages[Number(key.slice(1)) - 1]?.parent;
  const keys = [...PAGE_KEYS, ...(job.story?.pages.some((p) => p.spot) ? SPOT_KEYS : [])];
  let pending = 0;
  for (const key of keys) {
    const pic: Picture = job.pictures[key] ?? { tries: 0 };
    if (pic.file || pic.skipped) continue;
    pending++;
    if (!pic.task) {
      try {
        const task = await paint(await promptFor(o, key), withParent(key) ? [...refs, ...parentRefs] : refs, `${origin}/api/engine/tick?from=kie`, { spot: isSpot(key) });
        await save(o.id, (j) => {
          j.pictures[key] = { ...pic, task, sentAt: now(), tries: pic.tries + 1 };
        });
      } catch (e) {
        await save(o.id, (j) => log(j, "pictures", `${key} : envoi raté (${(e as Error).message}).`, "warn"));
      }
      continue;
    }
    const st = await paintState(pic.task).catch(() => ({ state: "running" as const }));
    if (st.state === "running") continue;
    if (st.state === "failed") {
      if (pic.tries >= MAX_TRIES) {
        // Un petit dessin raté ne bloque jamais le livre : la page s'en passe.
        if (isSpot(key)) {
          pending--;
          await save(o.id, (j) => {
            j.pictures[key] = { ...pic, skipped: true };
            log(j, "pictures", `Petit dessin ${key} abandonné (${st.reason}).`, "warn");
          });
          continue;
        }
        return void (await fail(o.id, "pictures", `Image ${key} impossible : ${st.reason}`));
      }
      await save(o.id, (j) => {
        j.pictures[key] = { tries: pic.tries, error: st.reason };
        log(j, "pictures", `${key} : dessin raté (${st.reason}), on recommence.`, "warn");
      });
      continue;
    }
    try {
      let buf = await fetchPainting(st.url);
      const name = isSpot(key) ? `${key}.png` : `${key}.jpg`;
      if (isSpot(key)) buf = await clearBackground(buf);
      await saveUpload(o.id, name, buf);
      pending--;
      await save(o.id, (j) => {
        j.pictures[key] = { ...pic, file: name };
        const done = keys.filter((k) => j.pictures[k]?.file).length;
        const label = key === "cover" ? "Couverture" : isSpot(key) ? `Petit dessin ${Number(key.slice(1))}` : `Page ${Number(key.slice(1))}`;
        log(j, "pictures", `${label} dessiné(e) (${done}/${keys.length}).`);
      });
    } catch (e) {
      await save(o.id, (j) => log(j, "pictures", `${key} : téléchargement raté (${(e as Error).message}).`, "warn"));
    }
  }
  if (pending > 0) return false;
  await save(o.id, (j) => {
    j.stage = "layout";
    log(j, "pictures", "Toutes les illustrations sont prêtes.");
  });
  return true;
}

/**
 * Petit dessin : s'il revient sans transparence (fond blanc), on rend le blanc transparent
 * pour qu'il se pose proprement sur le papier crème du livre.
 */
async function clearBackground(buf: Buffer): Promise<Buffer> {
  try {
    const sharp = (await import("sharp")).default;
    const img = sharp(buf).ensureAlpha();
    const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
    let opaque = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 250) opaque++;
    // Déjà transparent : on ne touche à rien.
    if (opaque < (data.length / 4) * 0.9) return await sharp(buf).png().toBuffer();
    for (let i = 0; i < data.length; i += 4) {
      const lightest = Math.min(data[i], data[i + 1], data[i + 2]);
      if (lightest > 244) data[i + 3] = 0;
      else if (lightest > 228) data[i + 3] = Math.round(((244 - lightest) / 16) * 255);
    }
    return await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
  } catch {
    return buf;
  }
}

async function stepLayout(o: Order) {
  const job = o.job!;
  const read = async (k: string) => (job.pictures[k]?.file ? readPhoto(o.id, job.pictures[k].file!) : undefined);
  const pages = await Promise.all(PAGE_KEYS.slice(1).map(read));
  const spots = await Promise.all(SPOT_KEYS.map(read));
  const pdf = await buildBookPdf(o.book!, job.story!, { cover: await read("cover"), pages, spots });
  const name = "livre.pdf";
  await saveBook(o.id, name, pdf);
  await save(o.id, (j, order) => {
    j.pdf = name;
    j.stage = "done";
    j.doneAt = now();
    j.lease = undefined;
    order.status = "delivered";
    log(j, "layout", `Album mis en page (${Math.round(pdf.length / 1024)} Ko).`);
    log(j, "done", "Livre livré au parent.");
  });
  // La photo de l'enfant n'est plus utile : on la supprime.
  if (!job.demo) {
    await removePhoto(o.id, o.book!.photo).catch(() => undefined);
    if (o.book!.parent) await removePhoto(o.id, o.book!.parent.photo).catch(() => undefined);
  }
  return true;
}

/* ---------------------------- le passage ---------------------------- */

/** Fait avancer un livre autant que possible pendant `until` (horodatage). */
async function advance(id: string, origin: string, until: number) {
  let order = await lease(id);
  if (!order) return;
  try {
    while (Date.now() < until) {
      const stage = order!.job!.stage;
      let moved = false;
      if (stage === "queued") {
        const artDemo = !(await painterReady()) || !canShareFiles;
        await save(id, (j) => {
          j.demo = artDemo;
          j.stage = "guard";
          log(j, "queued", j.demo ? "Livre en route (illustrations d’exemple : clé Kie.ai ou stockage manquant)." : "Livre en route.");
        });
        moved = true;
      } else if (stage === "guard") moved = await stepGuard(order!);
      else if (stage === "story") moved = await stepStory(order!);
      else if (stage === "hero") moved = Boolean(await stepHero(order!, origin));
      else if (stage === "pictures") moved = Boolean(await stepPictures(order!, origin));
      else if (stage === "layout") moved = await stepLayout(order!);
      else break;
      order = await getOrder(id);
      if (!order?.job || ["done", "failed", "blocked"].includes(order.job.stage)) break;
      if (!moved) {
        // On attend le dessinateur, puis on regarde à nouveau.
        if (Date.now() + 8000 > until) break;
        await new Promise((r) => setTimeout(r, 6000));
      }
    }
  } catch (e) {
    await save(id, (j) => log(j, j.stage, `Erreur : ${(e as Error).message}`, "error"));
  } finally {
    await updateOrder(id, (o) => {
      if (o.job) o.job.lease = undefined;
    });
  }
}

/** Un passage du moteur sur tous les livres en cours. Renvoie s'il reste du travail. */
export async function runEngine(origin: string, budgetMs = 240_000): Promise<boolean> {
  const until = Date.now() + budgetMs;
  const active = (await listOrders()).filter(isActive);
  await Promise.all(active.map((o) => advance(o.id, origin, until)));
  return (await listOrders()).some(isActive);
}

/** Relance un livre arrêté (bouton du studio). */
export async function restartBook(id: string) {
  return updateOrder(id, (o) => {
    if (o.kind !== "book" || !o.job) return;
    const j = o.job;
    if (j.stage === "failed" || j.stage === "blocked") {
      j.stage = j.story ? (j.hero?.file || j.demo ? (PAGE_KEYS.every((k) => j.pictures[k]?.file) ? "layout" : "pictures") : "hero") : "guard";
      if (j.stage === "pictures") for (const k of PAGE_KEYS) if (!j.pictures[k]?.file) j.pictures[k] = { tries: 0 };
      if (j.stage === "hero") j.hero = { tries: 0 };
    }
    j.error = undefined;
    j.lease = undefined;
    if (o.status === "delivered" || o.status === "paid") o.status = "in_production";
    log(j, j.stage, "Relancé depuis le studio.");
  });
}

/** Déclenche un passage du moteur sans attendre (après un paiement, depuis le suivi…). */
export async function kick(origin: string) {
  // La route répond tout de suite et travaille en arrière-plan : on n'attend que l'accusé de réception.
  await fetch(`${origin}/api/engine/tick`, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(15_000) }).catch(
    () => undefined,
  );
}

export const PICTURE_KEYS = PAGE_KEYS;
