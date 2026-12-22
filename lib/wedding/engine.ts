import "server-only";
import { promises as fs } from "fs";
import path from "path";
import sharp from "sharp";
import { z } from "zod";
import { askJson } from "../book/writer";
import { fetchPainting, paint, paintState } from "../book/kie";
import type { Picture } from "../book/types";
import { canShareFiles, getOrder, listOrders, photoUrl, saveUpload, updateOrder } from "../store";
import type { Order } from "../types";
import type { WeddingJob, WeddingReading, WeddingScript } from "./types";

/**
 * Le studio mariage : dès qu'une vidéo est payée, le moteur prépare un vrai mini-film.
 * 1. Lecture : Claude lit leur histoire, en tire les moments clés, le ton, les détails vrais et les lieux.
 * 2. Scénario : la voix off, scène par scène, avec le plan, l'image clé et le prompt vidéo.
 * 3. Images : la fiche de chaque personne (uniquement depuis sa photo) et le décor de chaque lieu (sans personne).
 * Il ne reste plus qu'à copier les références et les prompts pour la previz et la vidéo.
 */

const LEASE_MS = 5 * 60 * 1000;
const MAX_TRIES = 3;
const now = () => new Date().toISOString();

export function newWeddingJob(): WeddingJob {
  const t = now();
  return { stage: "queued", sheets: {}, log: [], startedAt: t, updatedAt: t };
}

type Node = WeddingJob["log"][number]["node"];

function log(job: WeddingJob, node: Node, msg: string, level: "info" | "warn" | "error" = "info") {
  job.log.push({ at: now(), node, msg, level });
  if (job.log.length > 80) job.log.splice(0, job.log.length - 80);
  job.updatedAt = now();
}

/** Vidéos payées dont la préparation n'est pas finie. */
const isActive = (o: Order) =>
  o.kind !== "book" &&
  (o.status === "paid" || o.status === "in_production" || o.status === "delivered") &&
  !!o.wedding &&
  !["done", "failed"].includes(o.wedding.stage);

async function save(id: string, change: (job: WeddingJob, o: Order) => void) {
  return updateOrder(id, (o) => {
    if (!o.wedding) return;
    change(o.wedding, o);
    o.wedding.updatedAt = now();
  });
}

const fail = (id: string, node: Node, msg: string) =>
  save(id, (j) => {
    j.stage = "failed";
    j.error = msg;
    log(j, node, msg, "error");
  });

async function rules() {
  return fs.readFile(path.join(process.cwd(), "lib", "wedding", "scenariste.md"), "utf8");
}

/** Combien de scènes pour la durée choisie (un plan d'environ 8 secondes). */
const sceneCount = (seconds: number) => Math.min(36, Math.max(6, Math.round(seconds / 8)));

/** Nombre d'essais déjà ratés sur une étape d'écriture. */
const misses = (o: Order, node: Node) => o.wedding!.log.filter((l) => l.node === node && l.level === "warn").length;

/* ---------------------------- 1. la lecture ---------------------------- */

const readingSchema = z.object({
  summary: z.string().min(20).max(1500),
  moments: z.array(z.object({ title: z.string().min(2).max(120), detail: z.string().min(5).max(600) })).min(3).max(12),
  tone: z.string().min(3).max(300),
  details: z.array(z.string().min(2).max(200)).max(15),
  places: z
    .array(
      z.object({
        id: z.string().regex(/^p\d{1,2}$/),
        name: z.string().min(2).max(80),
        look: z.string().min(20).max(1200),
        time: z.string().min(3).max(200),
      }),
    )
    .min(2)
    .max(8),
});

async function stepRead(o: Order) {
  const system = [
    "Tu es le lecteur et le directeur artistique des films de couple Qidram. Avant toute écriture, tu lis leur histoire avec attention.",
    "La première ligne donne l'occasion du film (mariage, dot, anniversaire de mariage, déclaration, anniversaire, simple histoire) : choisis les moments et les lieux qui servent cette occasion.",
    await rules(),
    `Réponds uniquement en JSON, sous cette forme :
{"summary": "leur histoire résumée en français, fidèle", "moments": [{"title": "titre court", "detail": "ce qui se passe, avec leurs détails vrais"}], "tone": "l'émotion du film", "details": ["petits détails vrais à garder : objets, mots, habitudes, musique"], "places": [{"id": "p1", "name": "nom du lieu en français", "look": "English: precise visual description of this place as a film set — architecture, materials, colours, props, plants, signage without readable text, atmosphere; specific to their story and city; describe ONLY the empty set: never mention people, students, passers-by or crowds", "time": "English: time of day, weather and light"}]}
Les lieux viennent de leur récit (là où ils se sont rencontrés, leurs rendez-vous, la demande, le mariage). S'il manque un lieu, propose-en un qui colle à leur vie, simple et crédible. 3 à 6 lieux. Aucun texte avant ou après le JSON.`,
  ].join("\n\n");
  const user = [`Personne A : ${o.names.a}`, `Personne B : ${o.names.b}`, `Leur histoire, avec leurs mots :\n${o.story}`].join("\n");

  const res = await askJson(system, user);
  if (!res.ok) return void (await fail(o.id, "read", `Lecture impossible : ${res.reason}`));
  const parsed = readingSchema.safeParse(res.data);
  if (!parsed.success) {
    if (misses(o, "read") + 1 >= MAX_TRIES) return void (await fail(o.id, "read", "La lecture revient incomplète. Relancez plus tard."));
    await save(o.id, (j) => log(j, "read", "Lecture incomplète, on recommence.", "warn"));
    return false;
  }
  const reading: WeddingReading = parsed.data;
  await save(o.id, (j) => {
    j.reading = reading;
    j.stage = "script";
    log(j, "read", `Histoire lue : ${reading.moments.length} moments clés, ${reading.places.length} lieux.`);
  });
  return true;
}

/* ---------------------------- 2. le scénario ---------------------------- */

const sceneSchema = z.object({
  narration: z.string().min(3).max(500),
  seconds: z.coerce.number().min(3).max(15),
  place: z.string().max(4),
  shot: z.string().min(5).max(400),
  image: z.string().min(10).max(1500),
  video: z.string().min(10).max(1500),
  cast: z.array(z.enum(["a", "b"])).max(2),
});

const scriptSchema = z.object({
  title: z.string().min(2).max(90),
  logline: z.string().min(5).max(300),
  style: z.string().min(10).max(800),
  people: z.object({ a: z.string().min(10).max(700), b: z.string().min(10).max(700) }),
  scenes: z.array(sceneSchema).min(4).max(40),
  music: z.string().min(3).max(300),
});

async function stepScript(o: Order) {
  const seconds = o.seconds ?? 60;
  const format = o.format ?? "16:9";
  const n = sceneCount(seconds);
  const r = o.wedding!.reading!;
  const system = [
    "Tu es le scénariste des films de couple Qidram. Tu suis exactement ces règles.",
    "L'histoire commence par « Occasion du film » : c'est elle qui décide de la forme. Mariage : de la rencontre jusqu'au jour J, fin tournée vers les invités. Dot ou fiançailles : la rencontre puis l'union des deux familles. Anniversaire de mariage : le jour du mariage, puis les années construites ensemble. Déclaration ou demande : tout mène à la phrase finale, qui est une surprise. Anniversaire de naissance : un portrait tendre de la personne fêtée. Simple histoire : la rencontre et les souvenirs. Si un message ou une phrase de fin est donné, la dernière scène le porte mot pour mot dans la narration. Si « Style du film » est donné, il décide de la lumière, du rythme, des mouvements de caméra et de la musique de chaque scène. Si « Qui offre le film » est donné, la narration parle depuis celui ou celle qui offre, à la personne qui le reçoit.",
    await rules(),
    `Réponds uniquement en JSON, sous cette forme :
{"title": "titre du film en français", "logline": "l'histoire en une phrase", "style": "English visual bible shared by every shot", "people": {"a": "English: outfit and look of person A that stays the same (never describe the face: it comes from their photo)", "b": "same for person B"}, "scenes": [{"narration": "voix off en français", "seconds": 8, "place": "p1", "shot": "English: framing and camera move", "image": "English keyframe image prompt", "video": "English video prompt: action, motion, pace", "cast": ["a", "b"]}], "music": "ambiance musicale conseillée, en français"}
"scenes" contient exactement ${n} scènes, dont la somme des durées fait environ ${seconds} secondes. Chaque scène se passe dans un des lieux ci-dessous (son identifiant dans "place"). Dans les prompts anglais, appelle les personnes « Person A (prénom) » et « Person B (prénom) » et nomme le lieu. Aucun texte avant ou après le JSON.`,
  ].join("\n\n");
  const user = [
    `Personne A : ${o.names.a}`,
    `Personne B : ${o.names.b}`,
    `Durée du film : ${seconds} secondes`,
    `Format du film : ${format} (${format === "9:16" ? "vertical, pour téléphone : cadrages serrés, sujets au centre, mouvements verticaux" : format === "1:1" ? "carré : compositions centrées" : "horizontal, pour grand écran : plans larges et profondeur"}). Chaque plan et chaque prompt anglais sont pensés pour ce cadre et le mentionnent.`,
    `Ce que le lecteur a compris :\n${r.summary}`,
    `Moments clés, dans l'ordre :\n${r.moments.map((m, i) => `${i + 1}. ${m.title} : ${m.detail}`).join("\n")}`,
    `Ton : ${r.tone}`,
    r.details.length ? `Détails vrais à glisser : ${r.details.join(" ; ")}` : "",
    `Lieux disponibles :\n${r.places.map((p) => `${p.id} · ${p.name} : ${p.look} (${p.time})`).join("\n")}`,
    `Leur histoire, avec leurs mots :\n${o.story}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const res = await askJson(system, user);
  if (!res.ok) return void (await fail(o.id, "script", `Scénario impossible : ${res.reason}`));
  const parsed = scriptSchema.safeParse(res.data);
  if (!parsed.success) {
    if (misses(o, "script") + 1 >= MAX_TRIES) return void (await fail(o.id, "script", "Le scénario revient incomplet. Relancez plus tard."));
    await save(o.id, (j) => log(j, "script", "Scénario incomplet, on recommence.", "warn"));
    return false;
  }
  const ids = new Set(r.places.map((p) => p.id));
  const script: WeddingScript = { ...parsed.data, scenes: parsed.data.scenes.map((s) => ({ ...s, place: ids.has(s.place) ? s.place : r.places[0].id })) };
  await save(o.id, (j) => {
    j.script = script;
    j.stage = "pictures";
    j.places = Object.fromEntries(r.places.map((p) => [p.id, j.places?.[p.id] ?? { tries: 0 }]));
    log(j, "script", `Scénario écrit : « ${script.title} », ${script.scenes.length} scènes.`);
  });
  return true;
}

/* ---------------------------- 3. les images ---------------------------- */

const SHEET = { a: "sheeta.jpg", b: "sheetb.jpg" } as const;
const placeFile = (id: string) => `place${id.slice(1)}.jpg`;

/**
 * La fiche d'une personne, faite UNIQUEMENT depuis sa photo, sur une seule image en trois vues :
 * le visage de face comme une photo de passeport, le corps de face coupé au menton, la personne entière de dos.
 */
function sheetPrompt(o: Order, who: "a" | "b") {
  const s = o.wedding!.script!;
  const name = who === "a" ? o.names.a : o.names.b;
  return [
    `Character reference sheet for an animated short film, made ONLY from the real person in the photo (${name}). Never invent another face or another person: the identity comes entirely from this photo.`,
    "Keep the identity exactly: same face shape, eyes, eyebrows, nose, mouth, ears, hairline, hair texture, hairstyle and length, facial hair if any, same skin tone (do not lighten or darken), same age and body type.",
    `Style: ${s.style}`,
    `Outfit: ${s.people[who]}.`,
    "ONE wide image divided into THREE panels side by side, on a plain light-grey studio background, thin white gaps between panels, even soft light:",
    "Panel 1 (left): a passport-style portrait — head and top of the shoulders, facing the camera straight on, looking directly into the lens, head level and centred, neutral calm expression with a slight soft smile, both ears and the whole face evenly lit and clearly visible, no turn of the head, no tilt.",
    "Panel 2 (centre): the body seen from the front, from the base of the neck down to the feet. The top edge of this panel cuts just below the chin: no mouth, no nose, no eyes, no part of the face is visible. It shows the outfit, hands and shoes.",
    "Panel 3 (right): the whole person seen from the back, head to toe, showing the hairstyle from behind and the back of the outfit.",
    "Same person, same outfit and same proportions in the three panels. No text, no labels, no numbers.",
  ].join("\n");
}

function placePrompt(o: Order, id: string) {
  const s = o.wedding!.script!;
  const p = o.wedding!.reading!.places.find((x) => x.id === id)!;
  return [
    `Establishing shot of a location for an animated short film, composed for a ${o.format ?? "16:9"} frame. ${s.style}`,
    `Place: ${p.name}. ${p.look}`,
    `Light: ${p.time}.`,
    "Empty set: absolutely NO people anywhere, not even small figures or passers-by in the background — ignore any mention of people in the description. No characters, no silhouettes, no animals in the foreground. Cinematic composition with depth and a clear space where characters can later stand.",
    "Ignore the content of the reference image: it is only a blank canvas. No text, no readable signs, no watermark.",
  ].join("\n");
}

/** Une toile vierge : les modèles d'images de Kie demandent toujours une image de départ. */
async function blankCanvas(o: Order) {
  const name = "canvas.jpg";
  const have = await photoUrl(o.id, name);
  if (have) return have;
  const buf = await sharp({ create: { width: 1280, height: 720, channels: 3, background: { r: 236, g: 233, b: 230 } } }).jpeg().toBuffer();
  await saveUpload(o.id, name, buf);
  return photoUrl(o.id, name);
}

type Slot = { kind: "sheet"; who: "a" | "b" } | { kind: "place"; id: string };

const getPic = (o: Order, slot: Slot): Picture =>
  (slot.kind === "sheet" ? o.wedding!.sheets[slot.who] : o.wedding!.places?.[slot.id]) ?? { tries: 0 };

function setPic(j: WeddingJob, slot: Slot, pic: Picture) {
  if (slot.kind === "sheet") j.sheets[slot.who] = pic;
  else j.places = { ...(j.places ?? {}), [slot.id]: pic };
}

function labelOf(o: Order, slot: Slot) {
  if (slot.kind === "sheet") return `Fiche de ${slot.who === "a" ? o.names.a : o.names.b}`;
  return `Lieu « ${o.wedding!.reading!.places.find((p) => p.id === slot.id)?.name ?? slot.id} »`;
}

/** Une image : envoi, attente, récupération. Renvoie vrai quand elle est prête. */
async function drawOne(o: Order, origin: string, slot: Slot): Promise<boolean | undefined> {
  const pic = getPic(o, slot);
  if (pic.file) return true;
  if (!pic.task) {
    const refs = slot.kind === "sheet" ? [await photoUrl(o.id, slot.who === "a" ? o.photos.a : o.photos.b)] : [await blankCanvas(o)];
    if (refs.some((r) => !r)) return void (await fail(o.id, "pictures", "Une photo est introuvable."));
    try {
      const prompt = slot.kind === "sheet" ? sheetPrompt(o, slot.who) : placePrompt(o, slot.id);
      const ratio = slot.kind === "sheet" ? "16:9" : (o.format ?? "16:9");
      const task = await paint(prompt, refs as string[], `${origin}/api/engine/tick?from=kie`, { ratio });
      await save(o.id, (j) => setPic(j, slot, { ...pic, task, sentAt: now(), tries: pic.tries + 1, error: undefined }));
    } catch (e) {
      await save(o.id, (j) => log(j, "pictures", `Envoi raté : ${(e as Error).message}`, "warn"));
    }
    return false;
  }
  const st = await paintState(pic.task).catch(() => ({ state: "running" as const }));
  if (st.state === "running") return false;
  if (st.state === "failed") {
    if (pic.tries >= MAX_TRIES) return void (await fail(o.id, "pictures", `${labelOf(o, slot)} impossible : ${st.reason}`));
    await save(o.id, (j) => {
      setPic(j, slot, { tries: pic.tries, error: st.reason });
      log(j, "pictures", `${labelOf(o, slot)} ratée (${st.reason}), on recommence.`, "warn");
    });
    return false;
  }
  const file = slot.kind === "sheet" ? SHEET[slot.who] : placeFile(slot.id);
  await saveUpload(o.id, file, await fetchPainting(st.url));
  await save(o.id, (j) => {
    setPic(j, slot, { ...pic, file });
    log(j, "pictures", `${labelOf(o, slot)} prête.`);
  });
  return true;
}

async function stepPictures(o: Order, origin: string) {
  if (!canShareFiles) {
    await save(o.id, (j) => {
      j.stage = "done";
      j.doneAt = now();
      log(j, "pictures", "Images non faites (stockage local) : lecture, scénario et prompts prêts.", "warn");
    });
    return true;
  }
  const slots: Slot[] = [
    { kind: "sheet", who: "a" },
    { kind: "sheet", who: "b" },
    ...o.wedding!.reading!.places.map((p) => ({ kind: "place" as const, id: p.id })),
  ];
  let ready = 0;
  for (const slot of slots) {
    const fresh = (await getOrder(o.id))!;
    if (fresh.wedding?.stage !== "pictures") return;
    const r = await drawOne(fresh, origin, slot);
    if (r === undefined) return;
    if (r) ready++;
  }
  if (ready < slots.length) return false;
  await save(o.id, (j) => {
    j.stage = "done";
    j.doneAt = now();
    log(j, "done", "Tout est prêt : fiches, lieux et prompts à copier.");
  });
  return true;
}

/* ---------------------------- le passage ---------------------------- */

async function lease(id: string) {
  let got = false;
  const order = await updateOrder(id, (o) => {
    if (!o.wedding || !isActive(o)) return;
    if (o.wedding.lease && o.wedding.lease > now()) return;
    o.wedding.lease = new Date(Date.now() + LEASE_MS).toISOString();
    got = true;
  });
  return got ? order : undefined;
}

async function advance(id: string, origin: string, until: number) {
  let order = await lease(id);
  if (!order) return;
  try {
    while (Date.now() < until) {
      const stage = order!.wedding!.stage;
      let moved: boolean | undefined = false;
      if (stage === "queued") {
        await save(id, (j) => {
          j.stage = "read";
          log(j, "queued", "Vidéo payée : préparation lancée.");
        });
        moved = true;
      } else if (stage === "read") moved = await stepRead(order!);
      else if (stage === "script") moved = await stepScript(order!);
      else if (stage === "pictures") moved = await stepPictures(order!, origin);
      else break;
      order = await getOrder(id);
      if (!order?.wedding || ["done", "failed"].includes(order.wedding.stage)) break;
      if (!moved) {
        if (Date.now() + 8000 > until) break;
        await new Promise((r) => setTimeout(r, 6000));
      }
    }
  } catch (e) {
    await save(id, (j) => log(j, j.stage, `Erreur : ${(e as Error).message}`, "error"));
  } finally {
    await updateOrder(id, (o) => {
      if (o.wedding) o.wedding.lease = undefined;
    });
  }
}

/** Un passage sur toutes les vidéos en préparation. Renvoie s'il reste du travail. */
export async function runWeddings(origin: string, budgetMs = 240_000): Promise<boolean> {
  const until = Date.now() + budgetMs;
  const active = (await listOrders()).filter(isActive);
  await Promise.all(active.map((o) => advance(o.id, origin, until)));
  return (await listOrders()).some(isActive);
}

/** Lance (ou relance après un arrêt) la préparation d'une vidéo, en gardant ce qui est déjà fait. */
export async function startWedding(id: string) {
  return updateOrder(id, (o) => {
    if (o.kind === "book" || !(o.status === "paid" || o.status === "in_production" || o.status === "delivered")) return;
    if (!o.wedding) {
      o.wedding = newWeddingJob();
      log(o.wedding, "queued", "Lancé depuis le studio.");
      return;
    }
    const j = o.wedding;
    if (j.stage !== "failed") return;
    j.stage = !j.reading ? "read" : !j.script ? "script" : "pictures";
    // Les images arrêtées repartent de zéro essai.
    for (const k of ["a", "b"] as const) if (j.sheets[k] && !j.sheets[k]!.file) j.sheets[k] = { tries: 0 };
    for (const [k, p] of Object.entries(j.places ?? {})) if (!p.file) j.places![k] = { tries: 0 };
    j.error = undefined;
    log(j, j.stage, "Relancé depuis le studio.");
  });
}

/** Refait une seule image (fiche ou lieu) depuis le canvas. */
export async function redoAsset(id: string, asset: string) {
  return updateOrder(id, (o) => {
    const j = o.wedding;
    if (!j?.script || !j.reading) return;
    if (asset === "a" || asset === "b") j.sheets[asset] = { tries: 0 };
    else if (j.places && asset in j.places) j.places[asset] = { tries: 0 };
    else return;
    j.stage = "pictures";
    j.error = undefined;
    j.doneAt = undefined;
    log(j, "pictures", `Image relancée depuis le studio (${asset === "a" ? o.names.a : asset === "b" ? o.names.b : asset}).`);
  });
}
