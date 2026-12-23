#!/usr/bin/env node
/**
 * MCP Qidram — relie Claude au studio mariage de qidram.com.
 * Claude y lit les films payés (lecture de l'histoire, scénario, lieux, fiches, prompts par scène),
 * puis combine ces références avec tes previz et le MCP Higgsfield pour fabriquer chaque plan.
 *
 * Réglages (variables d'environnement, ou fichier qidram.env à côté de ce script) :
 *   QIDRAM_URL         https://qidram.com  (ou http://localhost:3100 pour tester)
 *   QIDRAM_STUDIO_KEY  la clé STUDIO_API_KEY du site
 * Aucun paquet à installer : Node 18 ou plus suffit (sharp, s'il est présent, réduit les images affichées).
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline";

const here = dirname(fileURLToPath(import.meta.url));
const conf = {};
try {
  for (const line of readFileSync(join(here, "qidram.env"), "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m) conf[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
} catch {}
const BASE = (process.env.QIDRAM_URL || conf.QIDRAM_URL || "https://qidram.com").replace(/\/$/, "");
const KEY = process.env.QIDRAM_STUDIO_KEY || conf.QIDRAM_STUDIO_KEY || "";

const INSTRUCTIONS = `Qidram fabrique des mini-films d'animation sur l'histoire d'amour d'un couple, offerts pour un mariage.
Après le paiement, le site prépare tout seul chaque film : lecture de l'histoire (moments clés, ton, détails vrais), scénario en scènes (voix off, plan, prompt d'image clé, prompt vidéo), décors des lieux (vides, sans personne) et la fiche de chaque personne, faite uniquement depuis sa photo (3 vues : visage de face façon photo de passeport, corps de face sans la tête, entière de dos).

Façon de travailler :
1. qidram_list_films (stage "done" = prêt à tourner) puis qidram_get_film pour le dossier complet.
2. Passe la commande en création avec qidram_mark_in_production.
3. Scène par scène : qidram_get_scene donne le pack (voix off, lieu, plan, style, tenues, prompts) les liens des références (fiches des personnes présentes + décor du lieu) et les images elles-mêmes : regarde-les avant d'écrire la cast map, et signale un visage, une tenue ou un décor qui ne va pas.
4. L'utilisateur fournit sa previz Blender de la scène (vidéo de blocs). Avec le MCP Higgsfield : importe les références (media_import_url), envoie la previz (media_upload), puis génère le plan en vidéo de référence avec une cast map claire (quel bloc = quelle personne, d'après les fiches) et le prompt vidéo de la scène. Suis la skill « previz » si elle est disponible : brouillon d'abord, version finale une fois validée.
5. Garde le même style et les mêmes tenues d'une scène à l'autre. Ne fais jamais inventer un visage : les visages viennent des fiches, donc des photos du couple.
6. Si une fiche ou un décor ne convient pas : qidram_redo_image, puis relis la scène quelques minutes plus tard.
7. Quand le film monté est en ligne : qidram_deliver avec son lien. Demande toujours l'accord de l'utilisateur avant de livrer.
Les liens d'images durent 24 h : relis le film si un lien a expiré.`;

async function api(path, init = {}) {
  if (!KEY) throw new Error("Clé du studio absente : mets QIDRAM_STUDIO_KEY dans mcp/qidram.env.");
  const res = await fetch(`${BASE}/api/studio${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(30_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Erreur ${res.status} du site`);
  return data;
}

const cast = (c, names) => c.map((k) => (k === "a" ? names.a : names.b)).join(" et ") || "décor seul";
const STAGE = { none: "pas lancé", queued: "en attente", read: "lecture", script: "scénario", pictures: "fiches et lieux", done: "prêt à tourner", failed: "arrêté" };

function filmText(f) {
  if (!f.script) return `${f.number} · ${f.couple} · ${STAGE[f.stage] ?? f.stage}${f.error ? ` · ${f.error}` : ""}\n${f.note ?? "Le dossier n'est pas encore prêt."}`;
  const s = f.script;
  const L = [
    `# ${s.title} — ${f.couple} (${f.number})`,
    `${s.logline}`,
    `Format : ${f.format} · durée : ${f.seconds} s · ${s.scenes.length} scènes · statut : ${f.status} · préparation : ${STAGE[f.stage] ?? f.stage}`,
    "",
    "## Lecture de l'histoire",
    f.reading?.summary ?? "",
    ...(f.reading?.moments ?? []).map((m, i) => `${i + 1}. ${m.title} — ${m.detail}`),
    f.reading ? `Ton : ${f.reading.tone}` : "",
    f.reading?.details?.length ? `Détails vrais : ${f.reading.details.join(" ; ")}` : "",
    "",
    "## Bible",
    `Style : ${s.style}`,
    `Person A (${f.names.a}) : ${s.people.a}`,
    `Person B (${f.names.b}) : ${s.people.b}`,
    `Musique : ${s.music}`,
    "",
    "## Références",
    `Fiche ${f.names.a} : ${f.images.sheetA ?? "pas encore prête"}`,
    `Fiche ${f.names.b} : ${f.images.sheetB ?? "pas encore prête"}`,
    `Photo ${f.names.a} : ${f.images.photoA ?? "—"}`,
    `Photo ${f.names.b} : ${f.images.photoB ?? "—"}`,
    "",
    "## Lieux",
    ...f.places.map((p) => `${p.id} · ${p.name} — ${p.look} (${p.time})\n   décor : ${p.image ?? "pas encore prêt"}`),
    "",
    "## Scènes",
    ...s.scenes.map((sc, i) => `${i + 1}. [${sc.seconds} s · ${f.places.find((p) => p.id === sc.place)?.name ?? sc.place} · ${cast(sc.cast, f.names)}] ${sc.narration}`),
    "",
    "Voix off complète :",
    s.scenes.map((sc) => sc.narration).join(" "),
  ];
  return L.filter((x) => x !== undefined).join("\n");
}

function sceneText(f, n) {
  const s = f.script;
  const sc = s?.scenes[n - 1];
  if (!sc) throw new Error(`Scène ${n} introuvable (le film en a ${s?.scenes.length ?? 0}).`);
  const place = f.places.find((p) => p.id === sc.place);
  const refs = [
    ...sc.cast.map((k) => `- Fiche ${k === "a" ? f.names.a : f.names.b} (Person ${k.toUpperCase()}) : ${(k === "a" ? f.images.sheetA : f.images.sheetB) ?? "pas encore prête"}`),
    place ? `- Décor « ${place.name} » : ${place.image ?? "pas encore prêt"}` : "",
  ].filter(Boolean);
  return [
    `# Scène ${n} / ${s.scenes.length} · ${sc.seconds} s · ${cast(sc.cast, f.names)}`,
    `Film : ${s.title} (${f.number}) · format ${f.format} — génère chaque plan dans ce format`,
    `Voix off : ${sc.narration}`,
    place ? `Lieu : ${place.name} — ${place.look} (${place.time})` : "",
    `Plan : ${sc.shot}`,
    `Style : ${s.style}`,
    ...sc.cast.map((k) => `Person ${k.toUpperCase()} (${k === "a" ? f.names.a : f.names.b}) : ${s.people[k]}`),
    `Image clé : ${sc.image}`,
    `Vidéo : ${sc.video}`,
    "",
    "Références à donner :",
    ...refs,
  ]
    .filter(Boolean)
    .join("\n");
}

/** Les références d'une scène : fiches des personnes présentes, puis le décor. */
function sceneRefs(f, n) {
  const sc = f.script?.scenes[n - 1];
  if (!sc) return [];
  const place = f.places.find((p) => p.id === sc.place);
  return [
    ...sc.cast.map((k) => ({ label: `Fiche ${k === "a" ? f.names.a : f.names.b} (Person ${k.toUpperCase()})`, url: k === "a" ? f.images.sheetA : f.images.sheetB })),
    place ? { label: `Décor « ${place.name} »`, url: place.image } : null,
  ].filter((r) => r && r.url);
}

/** Télécharge une image et la réduit (1280 px au plus grand côté) pour qu'elle s'affiche vite. */
let sharpMod;
async function fetchImage(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`image ${res.status}`);
  let buf = Buffer.from(await res.arrayBuffer());
  let mime = res.headers.get("content-type")?.split(";")[0] || "image/jpeg";
  if (sharpMod === undefined) sharpMod = await import("sharp").then((m) => m.default).catch(() => null);
  if (sharpMod) {
    buf = await sharpMod(buf).resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
    mime = "image/jpeg";
  } else if (buf.length > 1_500_000) {
    throw new Error("image trop lourde à afficher");
  }
  return { type: "image", data: buf.toString("base64"), mimeType: mime };
}

const order = { type: "string", description: "Numéro de commande (ex. QD-0042) ou identifiant interne." };
const TOOLS = [
  {
    name: "qidram_list_films",
    description: "Liste les films de mariage payés et l'état de leur préparation. stage « done » = dossier prêt à tourner.",
    inputSchema: { type: "object", properties: { stage: { type: "string", enum: ["done", "failed", "pictures", "script", "read", "queued"], description: "Filtrer par étape (facultatif)." } } },
    annotations: { readOnlyHint: true },
    run: async ({ stage }) => {
      const { orders } = await api(`/orders${stage ? `?stage=${stage}` : ""}`);
      if (!orders.length) return "Aucun film pour ce filtre.";
      return orders.map((o) => `${o.number} · ${o.couple} · ${o.format} · ${o.seconds} s · ${o.status} · ${STAGE[o.stage] ?? o.stage}${o.scenes ? ` · ${o.scenes} scènes` : ""}${o.videoUrl ? ` · livré : ${o.videoUrl}` : ""}`).join("\n");
    },
  },
  {
    name: "qidram_get_film",
    description: "Le dossier complet d'un film : lecture de l'histoire, bible (style, tenues, musique), liens des fiches et des décors, liste des scènes et voix off.",
    inputSchema: { type: "object", properties: { order }, required: ["order"] },
    annotations: { readOnlyHint: true },
    run: async ({ order }) => filmText(await api(`/orders/${encodeURIComponent(order)}`)),
  },
  {
    name: "qidram_get_scene",
    description: "Le pack d'une scène pour la previz et la vidéo : voix off, lieu, plan caméra, style, tenues, prompts, liens des références (fiches + décor) et, par défaut, les images elles-mêmes pour les voir directement.",
    inputSchema: {
      type: "object",
      properties: {
        order,
        scene: { type: "integer", minimum: 1, description: "Numéro de la scène (à partir de 1)." },
        images: { type: "boolean", description: "Joindre les images des références (par défaut oui). false = texte et liens seulement." },
      },
      required: ["order", "scene"],
    },
    annotations: { readOnlyHint: true },
    run: async ({ order, scene, images = true }) => {
      const f = await api(`/orders/${encodeURIComponent(order)}`);
      const n = Number(scene);
      const text = sceneText(f, n);
      if (images === false) return text;
      const content = [{ type: "text", text }];
      for (const r of sceneRefs(f, n)) {
        try {
          const img = await fetchImage(r.url);
          content.push({ type: "text", text: r.label }, img);
        } catch (e) {
          content.push({ type: "text", text: `${r.label} : image non affichée (${e.message}), utilise le lien.` });
        }
      }
      return content;
    },
  },
  {
    name: "qidram_redo_image",
    description: "Refait une image du film : « a » ou « b » pour la fiche d'une personne, « p1 », « p2 »… pour le décor d'un lieu. Consomme des crédits Kie ; l'image revient en quelques minutes.",
    inputSchema: { type: "object", properties: { order, asset: { type: "string", pattern: "^(a|b|p\\d{1,2})$" } }, required: ["order", "asset"] },
    run: async ({ order, asset }) => {
      const o = await api(`/orders/${encodeURIComponent(order)}`, { method: "POST", body: JSON.stringify({ action: "redo", asset }) });
      return `${o.number} : image « ${asset} » relancée. Préparation : ${STAGE[o.stage] ?? o.stage}.`;
    },
  },
  {
    name: "qidram_start",
    description: "Lance la préparation d'un film payé, ou la relance après un arrêt (ce qui est déjà fait est gardé).",
    inputSchema: { type: "object", properties: { order }, required: ["order"] },
    run: async ({ order }) => {
      const o = await api(`/orders/${encodeURIComponent(order)}`, { method: "POST", body: JSON.stringify({ action: "start" }) });
      return `${o.number} : préparation ${STAGE[o.stage] ?? o.stage}.`;
    },
  },
  {
    name: "qidram_mark_in_production",
    description: "Passe la commande « en création » : le couple voit sur son suivi que son film est en cours.",
    inputSchema: { type: "object", properties: { order }, required: ["order"] },
    run: async ({ order }) => {
      const o = await api(`/orders/${encodeURIComponent(order)}`, { method: "POST", body: JSON.stringify({ action: "produce" }) });
      return `${o.number} : statut ${o.status}.`;
    },
  },
  {
    name: "qidram_deliver",
    description: "Livre le film : enregistre son lien et passe la commande « livrée » (le couple le voit sur son suivi). Demande l'accord de l'utilisateur avant.",
    inputSchema: { type: "object", properties: { order, video_url: { type: "string", description: "Lien https du film final." } }, required: ["order", "video_url"] },
    annotations: { destructiveHint: true },
    run: async ({ order, video_url }) => {
      const o = await api(`/orders/${encodeURIComponent(order)}`, { method: "POST", body: JSON.stringify({ action: "deliver", videoUrl: video_url }) });
      return `${o.number} livré : ${o.videoUrl}`;
    },
  },
];

/* ---------- protocole MCP (JSON-RPC sur stdin/stdout) ---------- */
const send = (msg) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...msg }) + "\n");

async function handle(m) {
  const { id, method, params } = m;
  if (id === undefined) return; // notifications
  try {
    if (method === "initialize")
      return send({
        id,
        result: {
          protocolVersion: params?.protocolVersion ?? "2025-06-18",
          capabilities: { tools: {} },
          serverInfo: { name: "qidram", title: "Qidram · studio mariage", version: "1.0.0" },
          instructions: INSTRUCTIONS,
        },
      });
    if (method === "ping") return send({ id, result: {} });
    if (method === "tools/list") return send({ id, result: { tools: TOOLS.map(({ run, ...t }) => t) } });
    if (method === "tools/call") {
      const tool = TOOLS.find((t) => t.name === params?.name);
      if (!tool) return send({ id, error: { code: -32602, message: `Outil inconnu : ${params?.name}` } });
      try {
        const out = await tool.run(params.arguments ?? {});
        const content = Array.isArray(out) ? out : [{ type: "text", text: out }];
        return send({ id, result: { content } });
      } catch (e) {
        return send({ id, result: { content: [{ type: "text", text: `Erreur : ${e.message}` }], isError: true } });
      }
    }
    send({ id, error: { code: -32601, message: `Méthode inconnue : ${method}` } });
  } catch (e) {
    send({ id, error: { code: -32603, message: e.message } });
  }
}

createInterface({ input: process.stdin }).on("line", (line) => {
  if (!line.trim()) return;
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    return send({ id: null, error: { code: -32700, message: "JSON invalide" } });
  }
  handle(msg);
});
