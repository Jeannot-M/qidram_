#!/usr/bin/env node
/**
 * MCP Qidram — relie Claude au studio mariage de qidram.com.
 * Claude y lit les films payés (lecture de l'histoire, scénario, lieux, fiches, prompts par scène),
 * construit la previz en blocs de chaque scène dans Blender, puis la combine avec ces références et le MCP Higgsfield pour fabriquer chaque plan.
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
import { blenderPath, CAPS, renderPreviz } from "./previz-blender.mjs";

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

const INSTRUCTIONS = `Qidram fabrique des courts films sur l'histoire d'amour d'un couple, offerts pour un mariage. Le client choisit le rendu : « réaliste » (les vrais visages, comme filmés, en live-action photoréaliste) ou « animé » (personnages animés, toujours reconnaissables). Respecte ce rendu dans chaque plan : jamais d'animation pour un film réaliste, jamais de photoréalisme pour un film animé.
Après le paiement, le site prépare tout seul chaque film : lecture de l'histoire (moments clés, ton, détails vrais), scénario en scènes (voix off, plan, prompt d'image clé, prompt vidéo), décors des lieux (vides, sans personne) et la fiche de chaque personne, faite uniquement depuis sa photo (3 vues : visage de face façon photo de passeport, corps de face sans la tête, entière de dos).

Façon de travailler :
1. qidram_list_films (stage "done" = prêt à tourner) puis qidram_get_film pour le dossier complet.
2. Passe la commande en création avec qidram_mark_in_production.
3. Scène par scène : qidram_get_scene donne le pack (voix off, lieu, plan, style, tenues, prompts) les liens des références (fiches des personnes présentes + décor du lieu) et les images elles-mêmes : regarde-les avant d'écrire la cast map, et signale un visage, une tenue ou un décor qui ne va pas.
4. La previz se fait toute seule : chaque scène a un plan de previz (personnes, déplacements, décor en boîtes, caméra). qidram_render_previz la construit dans Blender et la rend en MP4 (gratuit, environ une minute), avec 3 images début, milieu, fin. Regarde-les et montre-les à l'utilisateur : c'est lui qui valide la caméra et la place des blocs. S'il veut un changement, il peut ouvrir le fichier .blend et corriger à la main, ou tu refais le plan avec qidram_plan_previz (un film plus ancien sans plan en a aussi besoin).
5. Chaque scène dure environ 30 secondes, en un seul plan continu : choisis un modèle vidéo qui tourne 30 s (jusqu'à 45 s) d'un coup, et donne-lui les temps forts à la seconde. Les répliques se génèrent avec le son et les lèvres synchronisées ; la voix off s'ajoute au montage, coupée aux endroits indiqués. Avec le MCP Higgsfield : importe les références (media_import_url), envoie le MP4 de la previz (media_upload), puis génère le plan avec la previz en vidéo de référence, les fiches et le décor en images de référence, une cast map claire (le bloc au bandeau orange = Person A, le bloc au bandeau bleu-vert = Person B ; corps : devant rouge, côtés verts, dos noir) et le prompt vidéo de la scène. Suis la skill « previz » : estime le coût, brouillon d'abord, version finale une fois validée par l'utilisateur.
6. Garde le même style, la même palette et les mêmes tenues d'une scène à l'autre. Respecte la focale et la place de la caméra écrites dans « Plan ». Chaque référence a son rôle : le visage de la fiche verrouille l'identité, le corps en pied verrouille les proportions, le décor verrouille l'espace, la palette unifie les couleurs. Ne fais jamais inventer un visage : les visages viennent des fiches, donc des photos du couple.
7. Si une fiche ou un décor ne convient pas : qidram_redo_image, puis relis la scène quelques minutes plus tard.
8. Quand le film monté est en ligne : qidram_deliver avec son lien. Demande toujours l'accord de l'utilisateur avant de livrer.
Les liens d'images durent 24 h : relis le film si un lien a expiré.`;

async function api(path, init = {}) {
  if (!KEY) throw new Error("Clé du studio absente : mets QIDRAM_STUDIO_KEY dans mcp/qidram.env.");
  const res = await fetch(`${BASE}/api/studio${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(init.long ? 300_000 : 30_000),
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
    `Rendu : ${f.render} · format : ${f.format} · durée : ${f.seconds} s · ${s.scenes.length} scènes · statut : ${f.status} · préparation : ${STAGE[f.stage] ?? f.stage}`,
    "",
    "## Lecture de l'histoire",
    f.reading?.summary ?? "",
    ...(f.reading?.moments ?? []).map((m, i) => `${i + 1}. ${m.title} — ${m.detail}`),
    f.reading ? `Ton : ${f.reading.tone}` : "",
    f.reading?.details?.length ? `Détails vrais : ${f.reading.details.join(" ; ")}` : "",
    "",
    "## Bible",
    `Style : ${s.style}`,
    s.palette ? `Palette (la même pour tous les plans) : ${s.palette}` : "",
    `Person A (${f.names.a}) : ${s.people.a}`,
    `Person B (${f.names.b}) : ${s.people.b}`,
    `Musique : ${s.music}`,
    s.credits ? `Générique de fin, à l'écran après la dernière scène (jamais en voix off) : ${s.credits}` : "",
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
    `Film : ${s.title} (${f.number}) · rendu ${f.render} · format ${f.format} — génère chaque plan dans ce rendu et ce format`,
    `Voix off : ${sc.narration}`,
    place ? `Lieu : ${place.name} — ${place.look} (${place.time})` : "",
    `Plan : ${sc.shot}`,
    sc.beats?.length ? `Temps forts :\n${sc.beats.map((b) => `- ${b.t} s : ${b.text}`).join("\n")}` : "",
    sc.lines?.length
      ? `Répliques à l'écran (la voix off se tait, la personne parle en français, lèvres synchronisées, puis la voix off reprend) :\n${sc.lines.map((l) => `- ${l.t} s · Person ${l.who.toUpperCase()} (${l.who === "a" ? f.names.a : f.names.b}) : « ${l.text} »${l.tone ? ` (${l.tone})` : ""}${l.after ? ` — après « ${l.after} »` : ""}`).join("\n")}`
      : "",
    `Style : ${s.style}`,
    s.palette ? `Palette : ${s.palette}` : "",
    ...sc.cast.map((k) => `Person ${k.toUpperCase()} (${k === "a" ? f.names.a : f.names.b}) : ${s.people[k]}`),
    `Image clé : ${sc.image}`,
    `Vidéo : ${sc.video}`,
    sc.previz
      ? `Previz : plan prêt (${sc.previz.cast.length} personne(s), ${sc.previz.set.length} élément(s) de décor, caméra ${sc.previz.camera.lens} mm${sc.previz.camera.end ? " qui bouge" : " fixe"}). Rends-la avec qidram_render_previz.`
      : "Previz : pas encore de plan, lance qidram_plan_previz.",
    `Cast map des blocs : ${sc.cast.map((k) => `le bloc au bonnet ${CAPS[k] === "orange" ? "orange" : "bleu-vert"} = Person ${k.toUpperCase()} (${k === "a" ? f.names.a : f.names.b})`).join(" ; ") || "aucune personne"}. Corps des blocs : devant rouge, côtés verts, dos noir.`,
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
      return orders.map((o) => `${o.number} · ${o.couple} · ${o.render} · ${o.format} · ${o.seconds} s · ${o.status} · ${STAGE[o.stage] ?? o.stage}${o.scenes ? ` · ${o.scenes} scènes` : ""}${o.videoUrl ? ` · livré : ${o.videoUrl}` : ""}`).join("\n");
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
    name: "qidram_plan_previz",
    description: "Écrit (ou réécrit) le plan de previz en blocs de toutes les scènes d'un film : place des personnes, déplacements, décor en boîtes, caméra (focale, position, mouvement). Les nouveaux films l'ont déjà ; sert pour les films plus anciens ou pour refaire le plan. Une réponse de Claude, environ une minute.",
    inputSchema: { type: "object", properties: { order }, required: ["order"] },
    run: async ({ order }) => {
      const r = await api(`/orders/${encodeURIComponent(order)}`, { method: "POST", body: JSON.stringify({ action: "previz" }), long: true });
      return `Plan de previz écrit pour ${r.previzScenes} scènes de ${r.number}. Rends une scène avec qidram_render_previz.`;
    },
  },
  {
    name: "qidram_render_previz",
    description: "Construit la previz d'une scène dans Blender à partir de son plan (blocs codés de la skill previz : devant rouge, côtés verts, dos noir ; décor gris ; caméra animée), la rend sans ouvrir Blender en MP4 24 i/s au format du film, et renvoie 3 images (début, milieu, fin) pour la vérifier. Gratuit : aucun crédit. Le MP4 et le .blend sont enregistrés sur cet ordinateur.",
    inputSchema: {
      type: "object",
      properties: { order, scene: { type: "integer", minimum: 1, description: "Numéro de la scène (à partir de 1)." } },
      required: ["order", "scene"],
    },
    run: async ({ order, scene }) => {
      const f = await api(`/orders/${encodeURIComponent(order)}`);
      const n = Number(scene);
      const out = join(here, "..", "previz", f.number);
      const r = await renderPreviz(f, n, out, blenderPath(conf));
      const content = [
        {
          type: "text",
          text: [
            `Previz de la scène ${n} rendue (${f.script.scenes[n - 1].seconds} s, ${f.format}).`,
            `Vidéo : ${r.mp4}`,
            `Fichier Blender (pour corriger à la main) : ${r.blend}`,
            `Script : ${r.script}`,
            "Regarde les 3 images : caméra, place et orientation des blocs. Montre-les à l'utilisateur avant de générer (porte 1 de la skill previz).",
          ].join("\n"),
        },
      ];
      for (const [i, p] of r.stills.entries()) {
        try {
          content.push({ type: "text", text: ["Début", "Milieu", "Fin"][i] }, { type: "image", data: readFileSync(p).toString("base64"), mimeType: "image/png" });
        } catch {}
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
