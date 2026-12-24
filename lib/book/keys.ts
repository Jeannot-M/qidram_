import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import { readSettingsBlob, saveSettingsBlob } from "../store";
import { BOOK_PRICE } from "./config";

/**
 * Les clés des services d'IA. On peut les saisir dans l'admin (studio → Connexions) :
 * elles sont alors chiffrées (AES-256-GCM, avec SESSION_SECRET) dans un espace privé.
 * Une clé saisie dans l'admin passe avant celle des variables d'environnement.
 */

export type Keys = { deepseekKey?: string; deepseekModel?: string; kieKey?: string; kieModel?: string; writerModel?: string; bookPrice?: number; testMode?: boolean; parentPrice?: number };

export const IMAGE_MODELS = [
  { id: "seedream/5-5-image-to-image", label: "Seedream 5.5 (ByteDance) · recommandé" },
  { id: "seedream/5-pro-image-to-image", label: "Seedream 5 Pro (ByteDance)" },
  { id: "seedream/4.5-edit", label: "Seedream 4.5 Edit (ByteDance)" },
  { id: "google/nano-banana-edit", label: "Nano Banana Edit (Google)" },
] as const;

const DEFAULT_IMAGE_MODEL = "seedream/5-5-image-to-image";

function secret() {
  const s = process.env.SESSION_SECRET || process.env.ADMIN_PASSWORD;
  if (!s) throw new Error("SESSION_SECRET manque : impossible de chiffrer les clés.");
  return createHash("sha256").update(`qidram-keys:${s}`).digest();
}

function seal(data: Keys): Buffer {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", secret(), iv);
  const body = Buffer.concat([c.update(JSON.stringify(data), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]);
}

function open(buf: Buffer): Keys {
  const d = createDecipheriv("aes-256-gcm", secret(), buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString("utf8")) as Keys;
}

let cache: { at: number; value: Keys } | undefined;

async function stored(): Promise<Keys> {
  if (cache && Date.now() - cache.at < 30_000) return cache.value;
  let value: Keys = {};
  try {
    const blob = await readSettingsBlob();
    if (blob) value = open(blob);
  } catch {
    value = {};
  }
  cache = { at: Date.now(), value };
  return value;
}

/** Les clés en vigueur (admin d'abord, puis variables d'environnement). */
export async function getKeys(): Promise<Required<Pick<Keys, "deepseekModel" | "kieModel" | "writerModel">> & Keys> {
  const s = await stored();
  return {
    deepseekKey: s.deepseekKey || process.env.DEEPSEEK_API_KEY || undefined,
    deepseekModel: s.deepseekModel || process.env.DEEPSEEK_MODEL || "deepseek-chat",
    kieKey: s.kieKey || process.env.KIE_API_KEY || undefined,
    kieModel: s.kieModel || process.env.KIE_IMAGE_MODEL || DEFAULT_IMAGE_MODEL,
    writerModel: s.writerModel || process.env.WRITER_MODEL || "claude-sonnet-5-6",
  };
}

/** Enregistre ce qui a été saisi. Un champ vide garde la valeur actuelle ; "-" l'efface. */
export async function saveKeys(change: Keys) {
  const cur = await stored();
  const next: Keys = { ...cur };
  for (const k of ["deepseekKey", "deepseekModel", "kieKey", "kieModel", "writerModel"] as const) {
    const v = change[k]?.trim();
    if (v === "-") delete next[k];
    else if (v) next[k] = v;
  }
  await saveSettingsBlob(seal(next));
  cache = { at: Date.now(), value: next };
}

/** Pour l'affichage : d'où vient chaque clé et ses 4 derniers caractères, jamais la clé entière. */
export async function keysOverview() {
  const s = await stored();
  const k = await getKeys();
  const tail = (v?: string) => (v ? `…${v.slice(-4)}` : undefined);
  return {
    deepseek: { set: Boolean(k.deepseekKey), from: s.deepseekKey ? "admin" : k.deepseekKey ? "serveur" : undefined, tail: tail(k.deepseekKey), model: k.deepseekModel },
    kie: { set: Boolean(k.kieKey), from: s.kieKey ? "admin" : k.kieKey ? "serveur" : undefined, tail: tail(k.kieKey), model: k.kieModel },
    writer: k.writerModel,
  };
}

/* ------------------------------ la vente ------------------------------ */

/** Prix autorisé : jamais 0, jamais négatif, jamais absurde. */
export const PRICE_MIN = 1;
export const PRICE_MAX = 500;
const validPrice = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= PRICE_MIN && n <= PRICE_MAX;

/**
 * Le prix du livre et le mode test, réglés dans l'admin.
 * Le prix est toujours lu ici, côté serveur : ce que le navigateur envoie n'est jamais cru.
 */
/** Supplément « un parent dans l'histoire » : 2 $ par défaut, entre 0,5 et 50 $. */
export const PARENT_PRICE = 2;
const validAddon = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0.5 && n <= 50;

export async function getSales(): Promise<{ price: number; testMode: boolean; parentPrice: number }> {
  const s = await stored();
  return {
    price: validPrice(s.bookPrice) ? Math.round(s.bookPrice * 100) / 100 : BOOK_PRICE,
    testMode: s.testMode === true,
    parentPrice: validAddon(s.parentPrice) ? Math.round(s.parentPrice * 100) / 100 : PARENT_PRICE,
  };
}

export async function saveSales(change: { price: number; testMode: boolean; parentPrice: number }) {
  // Un prix laissé à 0 ou vide garde le prix actuel : le mode test, lui, s'enregistre quand même.
  const current = await getSales();
  if (!change.price) change = { ...change, price: current.price };
  if (!change.parentPrice) change = { ...change, parentPrice: current.parentPrice };
  if (!validPrice(change.price)) throw new Error(`Le prix doit être entre ${PRICE_MIN} et ${PRICE_MAX} $.`);
  if (!validAddon(change.parentPrice)) throw new Error("Le supplément doit être entre 0,5 et 50 $.");
  const next: Keys = {
    ...(await stored()),
    bookPrice: Math.round(change.price * 100) / 100,
    parentPrice: Math.round(change.parentPrice * 100) / 100,
    testMode: change.testMode,
  };
  await saveSettingsBlob(seal(next));
  cache = { at: Date.now(), value: next };
}
