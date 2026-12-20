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
const PHOTO_RE = /^[a-z]+\.(jpg|png|webp)$/;
const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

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

/** Rang dans la file (1 = prochain). Seules les commandes payées et non livrées comptent. */
export function queuePosition(all: Order[], order: Order): number | undefined {
  if (order.status !== "paid" && order.status !== "in_production") return undefined;
  const queue = all
    .filter((o) => o.status === "paid" || o.status === "in_production")
    .sort((a, b) => (a.paidAt ?? a.createdAt).localeCompare(b.paidAt ?? b.createdAt));
  return queue.findIndex((o) => o.id === order.id) + 1;
}
