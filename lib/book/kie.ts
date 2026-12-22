import "server-only";

import { getKeys } from "./keys";

/** Le dessinateur : Kie.ai, qui dessine à partir d'images de référence (photo, fiche du héros, style). */

const BASE = "https://api.kie.ai";

/** Le dessinateur est-il branché ? */
export async function painterReady() {
  return Boolean((await getKeys()).kieKey);
}

/** Chaque modèle de Kie attend ses paramètres sous un nom un peu différent. */
function inputFor(model: string, prompt: string, refs: string[], spot = false, ar: "1:1" | "16:9" | "9:16" = "1:1") {
  const p = prompt.slice(0, 5000);
  // Petit dessin détouré : Seedream 5.5 sait rendre un fond transparent.
  if (spot && model === "seedream/5-5-image-to-image")
    return { prompt: p, image_urls: refs.slice(0, 10), aspect_ratio: "1:1", size: "1K", output_format: "png", background: "transparent" };
  if (model === "nano-banana-pro") return { prompt: p, image_input: refs.slice(0, 8), aspect_ratio: ar, resolution: "2K", output_format: "jpg" };
  // Seedream (ByteDance) : le format change selon la version.
  if (model === "seedream/5-5-image-to-image") return { prompt: p, image_urls: refs.slice(0, 10), aspect_ratio: ar, size: "2K", output_format: "jpeg" };
  if (model === "seedream/5-pro-image-to-image") return { prompt: p, image_urls: refs.slice(0, 10), aspect_ratio: ar, quality: "high", output_format: "jpeg" };
  if (model === "seedream/5-lite-image-to-image") return { prompt: p.slice(0, 2995), image_urls: refs.slice(0, 14), aspect_ratio: ar, quality: "basic", output_format: "jpeg" };
  if (model === "seedream/4.5-edit") return { prompt: p.slice(0, 3000), image_urls: refs.slice(0, 14), aspect_ratio: ar, quality: "basic" };
  if (model.startsWith("bytedance/seedream")) return { prompt: p, image_urls: refs.slice(0, 10), image_size: ar === "16:9" ? "landscape_16_9" : ar === "9:16" ? "portrait_16_9" : "square_hd", image_resolution: "2K", max_images: 1 };
  return { prompt: p, image_urls: refs.slice(0, 10), output_format: "jpeg", image_size: ar };
}

type Envelope<T> = { code: number; msg?: string; data?: T };

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const { kieKey: KEY } = await getKeys();
  if (!KEY) throw new Error("Clé Kie absente.");
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(30_000),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({ code: res.status }))) as Envelope<T>;
  // Kie répond 200 en HTTP et met la vraie erreur dans `code`.
  if (json.code !== 200 || !json.data) throw new Error(`Kie ${json.code}${json.msg ? ` : ${json.msg}` : ""}`);
  return json.data;
}

/** Lance un dessin. Renvoie l'identifiant de la tâche. */
export async function paint(prompt: string, refs: string[], callBackUrl?: string, opts: { spot?: boolean; wide?: boolean; ratio?: "1:1" | "16:9" | "9:16" } = {}): Promise<string> {
  const { kieModel } = await getKeys();
  const data = await call<{ taskId: string }>("/api/v1/jobs/createTask", {
    method: "POST",
    body: JSON.stringify({
      model: kieModel,
      ...(callBackUrl ? { callBackUrl } : {}),
      input: inputFor(kieModel, prompt, refs, opts.spot, opts.ratio ?? (opts.wide ? "16:9" : "1:1")),
    }),
  });
  return data.taskId;
}

export type PaintState = { state: "running" } | { state: "done"; url: string } | { state: "failed"; reason: string };

/** Où en est un dessin. */
export async function paintState(taskId: string): Promise<PaintState> {
  const data = await call<{ state: string; resultJson?: string | null; failMsg?: string; failCode?: string }>(
    `/api/v1/jobs/recordInfo?taskId=${encodeURIComponent(taskId)}`,
  );
  if (data.state === "success") {
    try {
      const url = (JSON.parse(data.resultJson ?? "{}") as { resultUrls?: string[] }).resultUrls?.[0];
      if (url) return { state: "done", url };
    } catch {
      /* résultat illisible */
    }
    return { state: "failed", reason: "Image introuvable dans la réponse." };
  }
  if (data.state === "fail") return { state: "failed", reason: data.failMsg || `Échec ${data.failCode ?? ""}`.trim() };
  return { state: "running" };
}

/** Télécharge l'image terminée (les fichiers de Kie expirent après 14 jours : on la garde chez nous). */
export async function fetchPainting(url: string): Promise<Buffer> {
  const u = new URL(url);
  if (u.protocol !== "https:") throw new Error("Adresse d'image refusée.");
  const res = await fetch(u, { signal: AbortSignal.timeout(60_000), cache: "no-store" });
  if (!res.ok) throw new Error(`Téléchargement ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > 12 * 1024 * 1024) throw new Error("Image trop lourde.");
  return buf;
}

/** Vérifie la clé Kie et donne les crédits restants. */
export async function checkPainter(): Promise<{ ok: boolean; text: string }> {
  const { kieKey } = await getKeys();
  if (!kieKey) return { ok: false, text: "Aucune clé Kie.ai." };
  try {
    const credits = await call<number>("/api/v1/chat/credit");
    return { ok: true, text: `Clé valide · ${credits} crédits` };
  } catch (e) {
    const m = (e as Error).message;
    return { ok: false, text: /401/.test(m) ? "Clé Kie.ai refusée." : `Kie.ai : ${m}` };
  }
}
