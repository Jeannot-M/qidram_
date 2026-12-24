import "server-only";
import { z } from "zod";
import { SCENES, themeOf } from "./config";
import { jsonOf, UNREADABLE } from "./json";
import { getKeys } from "./keys";
import { readSkill } from "./skills";
import type { BookSpec, Story } from "./types";

/**
 * L'écrivain : Claude Sonnet (via Kie.ai) par défaut, DeepSeek en secours.
 * Si le modèle choisi ne répond pas, on essaie l'autre automatiquement.
 */
export const WRITER_MODELS = [
  { id: "claude-sonnet-5-6", label: "Claude Sonnet 5.6 (via Kie.ai) · recommandé" },
  { id: "deepseek-chat", label: "DeepSeek (clé DeepSeek) · moins cher" },
] as const;

const isClaude = (m: string) => m.startsWith("claude");

/** Les écrivains utilisables, dans l'ordre d'essai. */
async function writers() {
  const k = await getKeys();
  const list: { model: string; key: string }[] = [];
  const claude = isClaude(k.writerModel) ? k.writerModel : "claude-sonnet-5-6";
  const order = isClaude(k.writerModel) ? ["claude", "deepseek"] : ["deepseek", "claude"];
  for (const w of order) {
    if (w === "claude" && k.kieKey) list.push({ model: claude, key: k.kieKey });
    if (w === "deepseek" && k.deepseekKey) list.push({ model: k.deepseekModel, key: k.deepseekKey });
  }
  return list;
}

/** L'écrivain est-il branché ? */
export async function writerReady() {
  return (await writers()).length > 0;
}

/** Envoie la demande à un écrivain et rend son texte brut. */
async function ask(w: { model: string; key: string }, system: string, user: string): Promise<string> {
  if (isClaude(w.model)) {
    const res = await fetch("https://api.kie.ai/claude/v1/messages", {
      method: "POST",
      headers: { Authorization: `Bearer ${w.key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: w.model,
        system,
        messages: [{ role: "user", content: user }],
        max_tokens: 12000,
        stream: false,
        thinkingFlag: false,
      }),
      signal: AbortSignal.timeout(180_000),
      cache: "no-store",
    });
    const j = (await res.json().catch(() => ({}))) as { msg?: string; content?: { type: string; text?: string }[]; stop_reason?: string };
    if (!res.ok || !j.content) throw new Error(`Claude : ${j.msg || res.status}`);
    if (j.stop_reason === "max_tokens") throw new Error(UNREADABLE);
    return j.content.filter((c) => c.type === "text").map((c) => c.text ?? "").join("");
  }
  const res = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${w.key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: w.model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      response_format: { type: "json_object" },
      temperature: 0.8,
      max_tokens: 8000,
    }),
    signal: AbortSignal.timeout(150_000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`DeepSeek ${res.status}`);
  const json = (await res.json()) as { choices?: { message?: { content?: string }; finish_reason?: string }[] };
  if (json.choices?.[0]?.finish_reason === "length") throw new Error(UNREADABLE);
  return json.choices?.[0]?.message?.content ?? "";
}

/** La raison d'un échec, en mots simples. */
function why(w: { model: string }, e: unknown) {
  const m = e instanceof Error ? e.message : "";
  const name = isClaude(w.model) ? "Claude" : "DeepSeek";
  if (/insufficient|credit|balance|\b402\b/i.test(m)) return `${name} : le solde ${isClaude(w.model) ? "Kie.ai" : "DeepSeek"} est épuisé, rechargez-le.`;
  if (e instanceof Error && e.name === "TimeoutError") return `${name} a mis trop de temps à répondre.`;
  return m.startsWith(name) ? m : `${name} : ${m || "injoignable."}`;
}

/** Pose une question à l'écrivain (Claude, puis DeepSeek en secours) et rend l'objet JSON de sa réponse. */
export async function askJson(system: string, user: string): Promise<{ ok: true; data: unknown; by: string } | { ok: false; reason: string }> {
  const list = await writers();
  if (!list.length) return { ok: false, reason: "Aucun écrivain branché (clé Kie.ai ou DeepSeek)." };
  const failed: string[] = [];
  for (const w of list) {
    try {
      return { ok: true, data: jsonOf(await ask(w, system, user)), by: w.model };
    } catch (e) {
      failed.push(why(w, e));
    }
  }
  return { ok: false, reason: failed.join(" ") || "Écrivain injoignable." };
}

const storySchema = z.object({
  ok: z.literal(true),
  title: z.string().min(3).max(90),
  hero: z.string().min(10).max(600),
  parent: z.string().min(10).max(600).optional(),
  cover: z.string().min(10).max(600),
  pages: z
    .array(z.object({ text: z.string().min(5).max(1800), scene: z.string().min(10).max(700), spot: z.string().min(5).max(300).optional(), parent: z.boolean().optional() }))
    .length(SCENES),
  end: z.string().min(3).max(300),
});

const refusal = z.object({ ok: z.literal(false), reason: z.string().max(300) });

export type WriteResult = { ok: true; story: Story; by: string } | { ok: false; reason: string; refused: boolean };

/** L'agent écrivain : lit ses skills, puis écrit les 10 pages et les scènes à illustrer. */
export async function writeStory(spec: BookSpec): Promise<WriteResult> {
  const list = await writers();
  if (!list.length) return { ok: false, reason: "Aucun écrivain branché (clé Kie.ai ou DeepSeek).", refused: false };
  const theme = themeOf(spec.theme);
  const system = [
    "Tu es l'auteur des livres pour enfants Qidram. Tu suis exactement ces règles.",
    await readSkill("format"),
    await readSkill("histoire"),
    await readSkill("securite"),
    `Réponds uniquement en JSON, sous cette forme :
{"ok": true, "title": "titre en français", "hero": "English description of the child as a picture-book character: age, gender, skin tone, hair, a simple colourful outfit that stays the same on every page", "cover": "English cover scene", "pages": [{"text": "texte de la page en français", "scene": "English illustration scene", "spot": "English: ONE small isolated element for a spot illustration beside the text"}], "end": "dernière phrase en français"}
${
      spec.parent
        ? `Ajoute aussi "parent": "English description of the ${spec.parent.role} as a picture-book character: clothing that stays the same on every page" et, dans chaque page où ce parent est présent, "parent": true.\n`
        : ""
    }"pages" contient exactement ${SCENES} pages. Aucun texte avant ou après le JSON. Si tu dois refuser : {"ok": false, "reason": "raison courte en français"}.`,
  ].join("\n\n");
  const words = spec.age <= 4 ? "25 à 45" : spec.age <= 7 ? "50 à 80" : "80 à 120";
  const user = [
    `Prénom : ${spec.child}`,
    `Longueur : ${words} mots par page (un vrai récit, pas une simple légende). 2 à 3 petits paragraphes séparés par \\n.`,
    `Enfant : ${spec.gender === "fille" ? "une petite fille" : "un petit garçon"} de ${spec.age} ans`,
    spec.loves ? `Une petite chose qu'il ou elle adore (à glisser dans l'histoire) : ${spec.loves}` : "Aucun détail particulier : invente une passion simple et universelle.",
    spec.theme === "custom" && spec.world
      ? `Univers imaginé par le parent (respecte-le, en restant doux et adapté à un enfant) : ${spec.world}`
      : spec.theme === "surprise"
        ? "Univers : surprise. Choisis toi-même un univers magique, doux et original, adapté à cet enfant."
        : `Aventure choisie : ${theme.title} (${theme.world})`,
    spec.companion ? `Compagnon d'aventure : ${spec.companion}` : "Pas de compagnon particulier.",
    spec.parent
      ? `Option choisie par la famille : ${spec.parent.role} vit l'aventure avec l'enfant. ${spec.child} reste le héros et prend les décisions ; ${spec.parent.role} est présent(e) sur 4 à 6 pages, dont la première et la dernière, avec des moments de tendresse, de complicité et d'humour (un câlin, un regard fier, un fou rire, un encouragement). L'enfant l'appelle « ${spec.parent.role} ».`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  const failed: string[] = [];
  for (const w of list) {
    let data: unknown;
    try {
      data = jsonOf(await ask(w, system, user));
    } catch (e) {
      failed.push(why(w, e));
      continue;
    }
    const no = refusal.safeParse(data);
    if (no.success) return { ok: false, reason: no.data.reason, refused: true };
    const yes = storySchema.safeParse(data);
    if (!yes.success) {
      failed.push("Histoire incomplète (format).");
      continue;
    }
    const { title, hero, cover, pages, end, parent } = yes.data;
    return { ok: true, story: { title, hero, cover, pages, end, parent: spec.parent ? parent : undefined }, by: w.model };
  }
  return { ok: false, reason: failed.join(" ") || "Écrivain injoignable.", refused: false };
}

/** Vérifie que Claude répond, avec la clé Kie.ai. */
export async function checkClaude(): Promise<{ ok: boolean; text: string }> {
  const k = await getKeys();
  if (!k.kieKey) return { ok: false, text: "Aucune clé Kie.ai." };
  const model = isClaude(k.writerModel) ? k.writerModel : "claude-sonnet-5-6";
  try {
    const text = await ask({ model, key: k.kieKey }, "Réponds par un seul mot.", "Dis bonjour.");
    return text.trim() ? { ok: true, text: `Claude répond (${model}).` } : { ok: false, text: "Claude ne répond rien." };
  } catch (e) {
    const m = (e as Error).message;
    return { ok: false, text: /not authorized/i.test(m) ? `La clé Kie.ai n’a pas accès à ${model}.` : m };
  }
}

/** Vérifie la clé DeepSeek et donne le solde restant. */
export async function checkWriter(): Promise<{ ok: boolean; text: string }> {
  const { deepseekKey } = await getKeys();
  if (!deepseekKey) return { ok: false, text: "Aucune clé DeepSeek." };
  try {
    const res = await fetch("https://api.deepseek.com/user/balance", {
      headers: { Authorization: `Bearer ${deepseekKey}` },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    if (res.status === 401) return { ok: false, text: "Clé DeepSeek refusée." };
    if (!res.ok) return { ok: false, text: `DeepSeek répond ${res.status}.` };
    const j = (await res.json()) as { is_available?: boolean; balance_infos?: { currency: string; total_balance: string }[] };
    const b = j.balance_infos?.[0];
    return { ok: j.is_available !== false, text: b ? `Clé valide · solde ${b.total_balance} ${b.currency}` : "Clé valide." };
  } catch (e) {
    return { ok: false, text: `DeepSeek injoignable (${(e as Error).message}).` };
  }
}
