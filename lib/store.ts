import "server-only";
import { promises as fs } from "fs";
import path from "path";
import { randomBytes } from "crypto";
import type { Order } from "./types";

/**
 * Stockage des commandes et des photos.
 *
 * - En ligne (Vercel) : Supabase. Il suffit de renseigner SUPABASE_URL et
 *   SUPABASE_SECRET_KEY. Les commandes vont dans la table `melostudio_orders`,
 *   les photos dans le bucket privé `melostudio-photos` (voir supabase/schema.sql).
 * - Sans ces deux variables : fichiers locaux (data/orders.json + data/uploads/),
 *   pratique pour travailler sur sa machine. À ne pas utiliser sur Vercel :
 *   le disque n'y est pas conservé.
 *
 * Toutes les pages passent par les fonctions exportées ci-dessous.
 */

const SB_URL = process.env.SUPABASE_URL?.replace(/\/+$/, "");
const SB_KEY = process.env.SUPABASE_SECRET_KEY;
const useSupabase = Boolean(SB_URL && SB_KEY);
if (!useSupabase && process.env.VERCEL) {
  console.error("SUPABASE_URL et SUPABASE_SECRET_KEY manquent : les commandes ne seront pas conservées.");
}

const TABLE = "melostudio_orders";
const BUCKET = "melostudio-photos";
const ID_RE = /^[a-f0-9]{24}$/;
const PHOTO_RE = /^[a-z][a-z0-9]{0,15}\.(jpg|png|webp)$/;
const BOOK_BUCKET = "melostudio-books";
const PDF_RE = /^[a-z][a-z0-9-]{0,40}\.pdf$/;
const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", pdf: "application/pdf" };

export function newId() {
  return randomBytes(12).toString("hex");
}

/* ------------------------------------------------------------------ */
/* Supabase (API REST, sans dépendance)                                */
/* ------------------------------------------------------------------ */

function sbHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const h: Record<string, string> = { apikey: SB_KEY!, ...extra };
  // Les anciennes clés (JWT service_role) passent aussi dans Authorization ;
  // les nouvelles clés sb_secret_… seulement dans apikey.
  if (!SB_KEY!.startsWith("sb_")) h.Authorization = `Bearer ${SB_KEY}`;
  return h;
}

async function sb(pathAndQuery: string, init: RequestInit & { headers?: Record<string, string> } = {}) {
  const res = await fetch(`${SB_URL}${pathAndQuery}`, {
    ...init,
    headers: sbHeaders(init.headers),
    cache: "no-store",
  });
  if (!res.ok && res.status !== 404) {
    throw new Error(`Supabase ${init.method ?? "GET"} ${pathAndQuery.split("?")[0]} : ${res.status} ${await res.text()}`);
  }
  return res;
}

type Row = { id: string; number: string; status: string; version: number; data: Order };

const rowOf = (o: Order) => ({ id: o.id, number: o.number, status: o.status, data: o });

let bookBucketReady = false;

const sbStore = {
  async list(): Promise<Order[]> {
    const res = await sb(`/rest/v1/${TABLE}?select=data&order=created_at.asc`);
    return ((await res.json()) as Pick<Row, "data">[]).map((r) => r.data);
  },

  async getRow(filter: string): Promise<Row | undefined> {
    const res = await sb(`/rest/v1/${TABLE}?select=id,number,status,version,data&${filter}&limit=1`);
    return ((await res.json()) as Row[])[0];
  },

  async create(make: (number: string, id: string) => Order): Promise<Order> {
    const res = await sb(`/rest/v1/rpc/melostudio_next_number`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    const n = Number(await res.json());
    const order = make(`MS-${String(n).padStart(4, "0")}`, newId());
    await sb(`/rest/v1/${TABLE}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ ...rowOf(order), created_at: order.createdAt }),
    });
    return order;
  },

  /** Lecture puis écriture, en vérifiant que personne n'a modifié la commande entre-temps. */
  async update(id: string, patch: (o: Order) => void): Promise<Order | undefined> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const row = await this.getRow(`id=eq.${id}`);
      if (!row) return undefined;
      const order = row.data;
      patch(order);
      const res = await sb(`/rest/v1/${TABLE}?id=eq.${id}&version=eq.${row.version}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Prefer: "return=representation" },
        body: JSON.stringify({ ...rowOf(order), version: row.version + 1 }),
      });
      if (((await res.json()) as unknown[]).length === 1) return order;
    }
    throw new Error(`Commande ${id} : trop de modifications simultanées.`);
  },

  async saveUpload(orderId: string, name: string, data: Buffer) {
    await sb(`/storage/v1/object/${BUCKET}/${orderId}/${name}`, {
      method: "POST",
      headers: { "Content-Type": TYPES[name.split(".")[1]] ?? "application/octet-stream", "x-upsert": "true" },
      body: new Uint8Array(data),
    });
  },

  /** Crée une fois le bucket privé des livres PDF (les photos ont le leur). */
  async ensureBookBucket() {
    if (bookBucketReady) return;
    const res = await fetch(`${SB_URL}/storage/v1/bucket`, {
      method: "POST",
      headers: sbHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        id: BOOK_BUCKET,
        name: BOOK_BUCKET,
        public: false,
        file_size_limit: 52428800,
        allowed_mime_types: ["application/pdf"],
      }),
      cache: "no-store",
    });
    // 200 : créé ; 400/409 : existe déjà
    if (res.ok || res.status === 400 || res.status === 409) bookBucketReady = true;
  },

  async saveBook(orderId: string, name: string, data: Buffer) {
    await this.ensureBookBucket();
    await sb(`/storage/v1/object/${BOOK_BUCKET}/${orderId}/${name}`, {
      method: "POST",
      headers: { "Content-Type": "application/pdf", "x-upsert": "true" },
      body: new Uint8Array(data),
    });
  },

  /** Lien temporaire vers un fichier privé (pour le fournisseur d'images ou le téléchargement). */
  async signedUrl(bucket: string, orderId: string, name: string, seconds: number): Promise<string | undefined> {
    const res = await fetch(`${SB_URL}/storage/v1/object/sign/${bucket}/${orderId}/${name}`, {
      method: "POST",
      headers: sbHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ expiresIn: seconds }),
      cache: "no-store",
    });
    if (!res.ok) return undefined;
    const json = (await res.json()) as { signedURL?: string };
    return json.signedURL ? `${SB_URL}/storage/v1${json.signedURL}` : undefined;
  },

  async remove(orderId: string, name: string) {
    await fetch(`${SB_URL}/storage/v1/object/${BUCKET}/${orderId}/${name}`, {
      method: "DELETE",
      headers: sbHeaders(),
      cache: "no-store",
    });
  },

  async readPhoto(orderId: string, name: string): Promise<Buffer | undefined> {
    const res = await fetch(`${SB_URL}/storage/v1/object/authenticated/${BUCKET}/${orderId}/${name}`, {
      headers: sbHeaders(),
      cache: "no-store",
    });
    if (!res.ok) return undefined;
    return Buffer.from(await res.arrayBuffer());
  },
};

/* ------------------------------------------------------------------ */
/* Fichiers locaux                                                     */
/* ------------------------------------------------------------------ */

const DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
const FILE = path.join(DIR, "orders.json");
const UPLOADS = path.join(DIR, "uploads");

let chain: Promise<unknown> = Promise.resolve();
function locked<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(fn, fn);
  chain = run.catch(() => undefined);
  return run;
}

async function readAll(): Promise<Order[]> {
  try {
    return JSON.parse(await fs.readFile(FILE, "utf8")) as Order[];
  } catch {
    return [];
  }
}

async function writeAll(orders: Order[]) {
  await fs.mkdir(DIR, { recursive: true });
  const tmp = `${FILE}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(orders, null, 2));
  await fs.rename(tmp, FILE);
}

const fileStore = {
  list: () => locked(readAll),

  create: (make: (number: string, id: string) => Order) =>
    locked(async () => {
      const all = await readAll();
      const next = all.reduce((m, o) => Math.max(m, parseInt(o.number.slice(3), 10) || 0), 0) + 1;
      const order = make(`MS-${String(next).padStart(4, "0")}`, newId());
      all.push(order);
      await writeAll(all);
      return order;
    }),

  update: (id: string, patch: (o: Order) => void) =>
    locked(async () => {
      const all = await readAll();
      const order = all.find((o) => o.id === id);
      if (!order) return undefined;
      patch(order);
      await writeAll(all);
      return order;
    }),

  async saveUpload(orderId: string, name: string, data: Buffer) {
    const dir = path.join(UPLOADS, orderId);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, name), data);
  },

  async remove(orderId: string, name: string) {
    await fs.rm(path.join(UPLOADS, orderId, name), { force: true });
  },

  async readPhoto(orderId: string, name: string) {
    try {
      return await fs.readFile(path.join(UPLOADS, orderId, name));
    } catch {
      return undefined;
    }
  },
};

/* ------------------------------------------------------------------ */
/* Fonctions utilisées par le site                                     */
/* ------------------------------------------------------------------ */

export async function listOrders(): Promise<Order[]> {
  return useSupabase ? sbStore.list() : fileStore.list();
}

export async function getOrder(id: string): Promise<Order | undefined> {
  if (!ID_RE.test(id)) return undefined;
  if (useSupabase) return (await sbStore.getRow(`id=eq.${id}`))?.data;
  return (await fileStore.list()).find((o) => o.id === id);
}

export async function findByNumber(number: string): Promise<Order | undefined> {
  const n = number.trim().toUpperCase();
  if (!/^MS-\d{1,9}$/.test(n)) return undefined;
  if (useSupabase) return (await sbStore.getRow(`number=eq.${n}`))?.data;
  return (await fileStore.list()).find((o) => o.number === n);
}

export async function createOrder(make: (number: string, id: string) => Order): Promise<Order> {
  return useSupabase ? sbStore.create(make) : fileStore.create(make);
}

export async function updateOrder(id: string, patch: (o: Order) => void): Promise<Order | undefined> {
  if (!ID_RE.test(id)) return undefined;
  return useSupabase ? sbStore.update(id, patch) : fileStore.update(id, patch);
}

export async function saveUpload(orderId: string, name: string, data: Buffer) {
  if (!ID_RE.test(orderId) || !PHOTO_RE.test(name)) throw new Error("Nom de photo invalide.");
  return useSupabase ? sbStore.saveUpload(orderId, name, data) : fileStore.saveUpload(orderId, name, data);
}

export async function readPhoto(orderId: string, name: string): Promise<Buffer | undefined> {
  if (!ID_RE.test(orderId) || !PHOTO_RE.test(name)) return undefined;
  return useSupabase ? sbStore.readPhoto(orderId, name) : fileStore.readPhoto(orderId, name);
}

/** Livre PDF terminé. */
export async function saveBook(orderId: string, name: string, data: Buffer) {
  if (!ID_RE.test(orderId) || !PDF_RE.test(name)) throw new Error("Nom de livre invalide.");
  return useSupabase ? sbStore.saveBook(orderId, name, data) : fileStore.saveUpload(orderId, name, data);
}

/** Le PDF : un lien temporaire en ligne, ou le fichier lui-même en local. */
export async function bookDownload(orderId: string, name: string): Promise<{ url: string } | { data: Buffer } | undefined> {
  if (!ID_RE.test(orderId) || !PDF_RE.test(name)) return undefined;
  if (useSupabase) {
    const url = await sbStore.signedUrl(BOOK_BUCKET, orderId, name, 600);
    return url ? { url } : undefined;
  }
  const data = await fileStore.readPhoto(orderId, name);
  return data ? { data } : undefined;
}

/** Lien public temporaire vers une image (le fournisseur d'images doit pouvoir la lire). Hors Supabase : aucun. */
export async function photoUrl(orderId: string, name: string, seconds = 3600): Promise<string | undefined> {
  if (!useSupabase || !ID_RE.test(orderId) || !PHOTO_RE.test(name)) return undefined;
  return sbStore.signedUrl(BUCKET, orderId, name, seconds);
}

export async function removePhoto(orderId: string, name: string) {
  if (!ID_RE.test(orderId) || !PHOTO_RE.test(name)) return;
  return useSupabase ? sbStore.remove(orderId, name) : fileStore.remove(orderId, name);
}

/** Les images peuvent-elles être lues par un service extérieur ? (seulement avec Supabase) */
export const canShareFiles = useSupabase;

/** Rang dans la file (1 = prochain). Seules les commandes payées et non livrées comptent. */
export function queuePosition(all: Order[], order: Order): number | undefined {
  if (order.kind === "book" || (order.status !== "paid" && order.status !== "in_production")) return undefined;
  const queue = all
    .filter((o) => o.kind !== "book" && (o.status === "paid" || o.status === "in_production"))
    .sort((a, b) => (a.paidAt ?? a.createdAt).localeCompare(b.paidAt ?? b.createdAt));
  return queue.findIndex((o) => o.id === order.id) + 1;
}

/* ------------------------------------------------------------------ */
/* Réglages privés (clés API saisies dans l'admin)                     */
/* ------------------------------------------------------------------ */

const SETTINGS_BUCKET = "melostudio-settings";
const SETTINGS_FILE = "keys.bin";
let settingsBucketReady = false;

async function ensureSettingsBucket() {
  if (settingsBucketReady) return;
  const res = await fetch(`${SB_URL}/storage/v1/bucket`, {
    method: "POST",
    headers: sbHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ id: SETTINGS_BUCKET, name: SETTINGS_BUCKET, public: false, file_size_limit: 65536 }),
    cache: "no-store",
  });
  if (res.ok || res.status === 400 || res.status === 409) settingsBucketReady = true;
}

/** Le fichier chiffré des réglages, tel quel. */
export async function readSettingsBlob(): Promise<Buffer | undefined> {
  if (useSupabase) {
    const res = await fetch(`${SB_URL}/storage/v1/object/authenticated/${SETTINGS_BUCKET}/${SETTINGS_FILE}`, {
      headers: sbHeaders(),
      cache: "no-store",
    });
    return res.ok ? Buffer.from(await res.arrayBuffer()) : undefined;
  }
  try {
    return await fs.readFile(path.join(DIR, SETTINGS_FILE));
  } catch {
    return undefined;
  }
}

export async function saveSettingsBlob(data: Buffer) {
  if (useSupabase) {
    await ensureSettingsBucket();
    const res = await fetch(`${SB_URL}/storage/v1/object/${SETTINGS_BUCKET}/${SETTINGS_FILE}`, {
      method: "POST",
      headers: sbHeaders({ "Content-Type": "application/octet-stream", "x-upsert": "true" }),
      body: new Uint8Array(data),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Enregistrement des réglages impossible (${res.status}).`);
    return;
  }
  await fs.mkdir(DIR, { recursive: true });
  await fs.writeFile(path.join(DIR, SETTINGS_FILE), data);
}

/* ------------------------------------------------------------------ */
/* Commandes commencées (brouillons)                                   */
/* ------------------------------------------------------------------ */

/**
 * Une commande de film commencée sur le site, qu'elle soit payée ou non.
 * Seulement de quoi suivre l'avancée : ni photo, ni histoire, ni numéro de téléphone.
 */
export type Draft = {
  id: string;
  step: string;
  progress: number;
  names: { a: string; b: string };
  occasion?: string;
  style?: string;
  format?: string;
  seconds?: number;
  orderNumber?: string;
  startedAt: string;
  updatedAt: string;
};

const DRAFT_BUCKET = "melostudio-drafts";
const DRAFT_RE = /^[a-z0-9]{16,32}$/;
let draftBucketReady = false;

async function ensureDraftBucket() {
  if (draftBucketReady) return;
  const res = await fetch(`${SB_URL}/storage/v1/bucket`, {
    method: "POST",
    headers: sbHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ id: DRAFT_BUCKET, name: DRAFT_BUCKET, public: false, file_size_limit: 16384 }),
    cache: "no-store",
  });
  if (res.ok || res.status === 400 || res.status === 409) draftBucketReady = true;
}

export async function readDraft(id: string): Promise<Draft | undefined> {
  if (!DRAFT_RE.test(id)) return undefined;
  if (useSupabase) {
    const res = await fetch(`${SB_URL}/storage/v1/object/authenticated/${DRAFT_BUCKET}/${id}.json`, { headers: sbHeaders(), cache: "no-store" });
    return res.ok ? ((await res.json()) as Draft) : undefined;
  }
  try {
    return JSON.parse(await fs.readFile(path.join(DIR, "drafts", `${id}.json`), "utf8")) as Draft;
  } catch {
    return undefined;
  }
}

export async function saveDraft(d: Draft) {
  if (!DRAFT_RE.test(d.id)) throw new Error("Brouillon invalide.");
  const body = JSON.stringify(d);
  if (useSupabase) {
    await ensureDraftBucket();
    const res = await fetch(`${SB_URL}/storage/v1/object/${DRAFT_BUCKET}/${d.id}.json`, {
      method: "POST",
      headers: sbHeaders({ "Content-Type": "application/json", "x-upsert": "true" }),
      body,
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Brouillon non enregistré (${res.status}).`);
    return;
  }
  await fs.mkdir(path.join(DIR, "drafts"), { recursive: true });
  await fs.writeFile(path.join(DIR, "drafts", `${d.id}.json`), body);
}

/** Les commandes commencées, les plus récentes d'abord. */
export async function listDrafts(limit = 100): Promise<Draft[]> {
  let ids: string[] = [];
  if (useSupabase) {
    await ensureDraftBucket();
    const res = await fetch(`${SB_URL}/storage/v1/object/list/${DRAFT_BUCKET}`, {
      method: "POST",
      headers: sbHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ prefix: "", limit, sortBy: { column: "updated_at", order: "desc" } }),
      cache: "no-store",
    });
    if (!res.ok) return [];
    ids = ((await res.json()) as { name: string }[]).map((f) => f.name.replace(/\.json$/, ""));
  } else {
    try {
      ids = (await fs.readdir(path.join(DIR, "drafts"))).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));
    } catch {
      return [];
    }
  }
  const all = (await Promise.all(ids.filter((id) => DRAFT_RE.test(id)).map(readDraft))).filter((d): d is Draft => Boolean(d));
  return all.sort((x, y) => y.updatedAt.localeCompare(x.updatedAt)).slice(0, limit);
}
