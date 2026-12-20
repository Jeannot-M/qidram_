import "server-only";
import { promises as fs } from "fs";
import path from "path";
import { randomBytes } from "crypto";
import type { Order } from "./types";

/**
 * Stockage simple dans des fichiers (data/orders.json + data/uploads/).
 * Suffisant pour démarrer sur ta machine ou un serveur à disque persistant.
 * Sur un hébergement "serverless" (Vercel), le disque n'est PAS conservé :
 * il faudra alors remplacer ce fichier par une base de données (ex. Supabase).
 * Toutes les pages passent par les fonctions ci-dessous : seul ce fichier change.
 */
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

export function newId() {
  return randomBytes(12).toString("hex");
}

export async function listOrders(): Promise<Order[]> {
  return locked(readAll);
}

export async function getOrder(id: string): Promise<Order | undefined> {
  if (!/^[a-f0-9]{24}$/.test(id)) return undefined;
  return (await listOrders()).find((o) => o.id === id);
}

export async function findByNumber(number: string): Promise<Order | undefined> {
  const n = number.trim().toUpperCase();
  return (await listOrders()).find((o) => o.number === n);
}

export async function createOrder(make: (number: string, id: string) => Order): Promise<Order> {
  return locked(async () => {
    const all = await readAll();
    const next = all.reduce((m, o) => Math.max(m, parseInt(o.number.slice(3), 10) || 0), 0) + 1;
    const id = newId();
    const order = make(`MS-${String(next).padStart(4, "0")}`, id);
    all.push(order);
    await writeAll(all);
    return order;
  });
}

export async function updateOrder(id: string, patch: (o: Order) => void): Promise<Order | undefined> {
  return locked(async () => {
    const all = await readAll();
    const order = all.find((o) => o.id === id);
    if (!order) return undefined;
    patch(order);
    await writeAll(all);
    return order;
  });
}

export async function saveUpload(orderId: string, name: string, data: Buffer) {
  const dir = path.join(UPLOADS, orderId);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, name), data);
}

export async function readPhoto(orderId: string, name: string): Promise<Buffer | undefined> {
  if (!/^[a-f0-9]{24}$/.test(orderId) || !/^[a-z]+\.(jpg|png|webp)$/.test(name)) return undefined;
  try {
    return await fs.readFile(path.join(UPLOADS, orderId, name));
  } catch {
    return undefined;
  }
}

export async function readVoice(orderId: string, name: string): Promise<Buffer | undefined> {
  if (!/^[a-f0-9]{24}$/.test(orderId) || !/^voice\.(webm|mp4|ogg)$/.test(name)) return undefined;
  try {
    return await fs.readFile(path.join(UPLOADS, orderId, name));
  } catch {
    return undefined;
  }
}

/** Rang dans la file (1 = prochain). Seules les commandes payées et non livrées comptent. */
export function queuePosition(all: Order[], order: Order): number | undefined {
  if (order.status !== "paid" && order.status !== "in_production") return undefined;
  const queue = all
    .filter((o) => o.status === "paid" || o.status === "in_production")
    .sort((a, b) => (a.paidAt ?? a.createdAt).localeCompare(b.paidAt ?? b.createdAt));
  return queue.findIndex((o) => o.id === order.id) + 1;
}
