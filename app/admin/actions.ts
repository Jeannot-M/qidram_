"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { checkPassword, clearAdminCookie, isAdmin, setAdminCookie } from "@/lib/admin-auth";
import { clientIp } from "@/lib/rate-limit";
import { after } from "next/server";
import { kick, newJob, restartBook } from "@/lib/book/engine";
import { applyVariant, ASSET_RE, newWeddingJob, redoAsset, requestVariants, startWedding } from "@/lib/wedding/engine";
import { planPreviz } from "@/lib/wedding/previz";
import { removeScene, restoreScene, type SceneChange } from "@/lib/wedding/scenes";
import type { WeddingJob } from "@/lib/wedding/types";
import { siteOrigin } from "@/lib/origin";
import { THEMES } from "@/lib/book/config";
import type { ThemeId } from "@/lib/book/types";
import { createOrder, getOrder, saveUpload, updateOrder } from "@/lib/store";
import type { OrderStatus } from "@/lib/types";
import { isVideoFormat, type VideoFormat } from "@/lib/config";

export type LoginState = {
  error?: string;
};

/** Échecs de connexion par adresse IP (et non pour tout le monde à la fois). */
const failures = new Map<string, number[]>();

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  const ip = clientIp(await headers());
  const recent = (failures.get(ip) ?? []).filter((t) => Date.now() - t < 10 * 60 * 1000);
  if (recent.length >= 8)
    return {
      error: "Trop d'essais. Attendez quelques minutes.",
    };
  if (!checkPassword(String(form.get("password") ?? ""))) {
    failures.set(ip, [...recent, Date.now()]);
    return {
      error: "Mot de passe incorrect.",
    };
  }
  failures.delete(ip);
  await setAdminCookie();
  redirect("/admin");
}

export async function logout() {
  await clearAdminCookie();
  redirect("/admin");
}

async function guard() {
  if (!(await isAdmin())) throw new Error("Non autorisé");
}

const STATUSES: OrderStatus[] = ["awaiting_payment", "failed", "paid", "in_production", "delivered"];

export async function setStatus(form: FormData) {
  await guard();
  const id = String(form.get("id"));
  const status = String(form.get("status")) as OrderStatus;
  if (!STATUSES.includes(status)) return;
  let wedding = false;
  await updateOrder(id, (o) => {
    o.status = status;
    if (status === "paid" && !o.paidAt) o.paidAt = new Date().toISOString();
    // Vidéo marquée payée à la main : le studio mariage démarre aussi.
    if (status === "paid" && o.kind !== "book" && !o.wedding) {
      o.wedding = newWeddingJob();
      wedding = true;
    }
  });
  if (wedding) {
    const origin = await siteOrigin();
    after(() => kick(origin));
  }
  revalidatePath("/admin");
}

export async function saveDelivery(form: FormData) {
  await guard();
  const id = String(form.get("id"));
  const raw = String(form.get("videoUrl") ?? "").trim();
  let videoUrl: string | undefined;
  if (raw) {
    try {
      const u = new URL(raw);
      if (u.protocol === "https:" || u.protocol === "http:") videoUrl = u.toString();
    } catch {
      /* lien invalide : on l'ignore */
    }
  }
  const note = String(form.get("note") ?? "").slice(0, 1000);
  await updateOrder(id, (o) => {
    o.videoUrl = videoUrl;
    o.note = note || undefined;
    if (videoUrl && o.status !== "delivered") o.status = "delivered";
  });
  revalidatePath("/admin");
}

/* ---------------------------- studio des livres ---------------------------- */

/** Relance un livre arrêté, puis le moteur. */
export async function restartBookAction(form: FormData) {
  await guard();
  await restartBook(String(form.get("id")));
  const origin = await siteOrigin();
  after(() => kick(origin));
  revalidatePath("/admin/studio");
}

/** Lance un passage du moteur tout de suite. */
export async function runEngineAction() {
  await guard();
  const origin = await siteOrigin();
  after(() => kick(origin));
  revalidatePath("/admin/studio");
}

/** Livre d'essai : sans paiement, pour vérifier le moteur avec une vraie photo. */
export async function createTestBook(form: FormData) {
  await guard();
  const child = String(form.get("child") ?? "")
    .trim()
    .slice(0, 30);
  const theme = String(form.get("theme") ?? "foret");
  const photo = form.get("photo");
  if (!child || !THEMES.some((t) => t.id === theme) || !(photo instanceof File) || photo.size === 0 || photo.size > 8 * 1024 * 1024) return;
  const buf = Buffer.from(await photo.arrayBuffer());
  const ext = buf[0] === 0xff && buf[1] === 0xd8 ? "jpg" : buf[0] === 0x89 && buf[1] === 0x50 ? "png" : null;
  if (!ext) return;
  const name = `child.${ext}`;
  const order = await createOrder((number, id) => ({
    id,
    number,
    kind: "book",
    createdAt: new Date().toISOString(),
    paidAt: new Date().toISOString(),
    status: "paid",
    price: 0,
    names: {
      a: child,
      b: "",
    },
    photos: {
      a: name,
      b: "",
      couple: "",
    },
    story: "Livre d’essai (studio)",
    payPhone: "",
    payment: {
      attempts: 0,
      reference: `${id}-essai`,
      mock: true,
    },
    note: "Livre d’essai (studio)",
    book: {
      child,
      gender: form.get("gender") === "garcon" ? "garcon" : "fille",
      age: Math.min(99, Math.max(1, Number(form.get("age")) || 5)),
      loves:
        String(form.get("loves") ?? "")
          .trim()
          .slice(0, 120) || "les animaux",
      theme: theme as ThemeId,
      dedication: `Pour toi, ${child}, avec tout notre amour.`,
      from: "Qidram",
      photo: name,
    },
    job: newJob(),
  }));
  await saveUpload(order.id, name, buf);
  const origin = await siteOrigin();
  after(() => kick(origin));
  revalidatePath("/admin/studio");
  redirect("/admin/studio");
}

/* ---------------------------- clés des services d'IA ---------------------------- */

/** Prix du livre et mode test, réglés dans le studio. */
export async function saveSalesAction(form: FormData) {
  await guard();
  const { saveSales } = await import("@/lib/book/keys");
  const price = Number(String(form.get("price") ?? "").replace(",", "."));
  try {
    await saveSales({
      price,
      parentPrice: Number(String(form.get("parentPrice") ?? "").replace(",", ".")),
      testMode: form.get("testMode") === "on",
    });
  } catch {
    redirect("/admin/studio?vente=prix");
  }
  revalidatePath("/admin/studio");
  revalidatePath("/livre");
  redirect("/admin/studio?vente=ok");
}

/** Enregistre les clés saisies dans le studio (chiffrées). */
export async function saveKeysAction(form: FormData) {
  await guard();
  const { saveKeys } = await import("@/lib/book/keys");
  const field = (k: string) => String(form.get(k) ?? "").slice(0, 400);
  await saveKeys({
    deepseekKey: field("deepseekKey"),
    kieKey: field("kieKey"),
    kieModel: field("kieModel"),
    deepseekModel: field("deepseekModel"),
    writerModel: field("writerModel"),
  });
  revalidatePath("/admin/studio");
  redirect("/admin/studio?cles=ok");
}

/** Vérifie les deux clés et affiche le solde de chaque service. */
export async function testKeysAction() {
  await guard();
  const [{ checkWriter, checkClaude }, { checkPainter }] = await Promise.all([import("@/lib/book/writer"), import("@/lib/book/kie")]);
  const [w, c, p] = await Promise.all([checkWriter(), checkClaude(), checkPainter()]);
  const q = new URLSearchParams({
    ds: `${w.ok ? 1 : 0}${w.text}`,
    cl: `${c.ok ? 1 : 0}${c.text}`,
    kie: `${p.ok ? 1 : 0}${p.text}`,
  });
  redirect(`/admin/studio?${q}`);
}

/* ---------------------------- studio mariage ---------------------------- */

/** Lance ou relance la préparation d'une vidéo (scénario, fiches, prompts). */
export async function startWeddingAction(form: FormData) {
  await guard();
  const id = String(form.get("id"));
  await startWedding(id);
  const origin = await siteOrigin();
  after(() => kick(origin));
  revalidatePath("/admin/studio/mariages");
  redirect(`/admin/studio/mariages/${id}`);
}

/** Mariage d'essai : sans paiement, pour vérifier le studio avec deux vraies photos. */
export async function createTestWedding(form: FormData) {
  await guard();
  const a = String(form.get("a") ?? "")
    .trim()
    .slice(0, 40);
  const b = String(form.get("b") ?? "")
    .trim()
    .slice(0, 40);
  const told = String(form.get("story") ?? "")
    .trim()
    .slice(0, 3000);
  // Les âges et l'année de la rencontre, comme dans une vraie commande.
  const num = (k: string, lo: number, hi: number) => {
    const n = Number(form.get(k));
    return Number.isInteger(n) && n >= lo && n <= hi ? n : undefined;
  };
  const ages = {
    a: num("age_a", 16, 99),
    b: num("age_b", 16, 99),
    met: num("met", 1950, new Date().getFullYear()),
  };
  const gap = ages.met ? new Date().getFullYear() - ages.met : 0;
  const agesLine = ages.a && ages.b ? `Âges aujourd’hui : ${a} a ${ages.a} ans, ${b} a ${ages.b} ans.` + (ages.met ? ` Rencontre en ${ages.met}, il y a ${gap} ans : ${a} avait environ ${ages.a - gap} ans, ${b} environ ${ages.b - gap} ans.` : "") : "";
  const story = [agesLine, told].filter(Boolean).join("\n\n");
  const seconds = Math.min(300, Math.max(60, Math.round((Number(form.get("seconds")) || 60) / 30) * 30));
  const files: {
    key: "a" | "b";
    buf: Buffer;
    ext: string;
  }[] = [];
  for (const key of ["a", "b"] as const) {
    const f = form.get(`photo_${key}`);
    if (!(f instanceof File) || f.size === 0 || f.size > 8 * 1024 * 1024) return;
    const buf = Buffer.from(await f.arrayBuffer());
    const ext = buf[0] === 0xff && buf[1] === 0xd8 ? "jpg" : buf[0] === 0x89 && buf[1] === 0x50 ? "png" : null;
    if (!ext) return;
    files.push({
      key,
      buf,
      ext,
    });
  }
  if (!a || !b || told.length < 20) return;
  const order = await createOrder((number, id) => ({
    id,
    number,
    kind: "video",
    createdAt: new Date().toISOString(),
    paidAt: new Date().toISOString(),
    status: "paid",
    seconds,
    format: isVideoFormat(form.get("format")) ? (form.get("format") as VideoFormat) : "16:9",
    price: 0,
    names: {
      a,
      b,
    },
    photos: {
      a: `a.${files[0].ext}`,
      b: `b.${files[1].ext}`,
      couple: "",
    },
    story,
    ages: ages.a || ages.b || ages.met ? ages : undefined,
    payPhone: "",
    payment: {
      attempts: 0,
      reference: `${id}-essai`,
      mock: true,
    },
    note: "Mariage d’essai (studio)",
    wedding: newWeddingJob(),
  }));
  for (const f of files) await saveUpload(order.id, `${f.key}.${f.ext}`, f.buf);
  const origin = await siteOrigin();
  after(() => kick(origin));
  revalidatePath("/admin/studio/mariages");
  redirect(`/admin/studio/mariages/${order.id}`);
}

/** Refait une image du canvas mariage (fiche d'une personne ou décor d'un lieu). */
/** Studio : 1 à 4 variantes d'un portrait, d'une fiche ou d'un décor. */
export async function requestVariantsAction(form: FormData) {
  await guard();
  const id = String(form.get("id"));
  const asset = String(form.get("asset"));
  if (!ASSET_RE.test(asset)) return;
  await requestVariants(id, asset, Number(form.get("count") ?? 1));
  const origin = await siteOrigin();
  after(() => kick(origin));
  revalidatePath(`/admin/studio/mariages/${id}`);
}

/** Studio : la variante choisie remplace l'image. */
export async function applyVariantAction(form: FormData) {
  await guard();
  const id = String(form.get("id"));
  const asset = String(form.get("asset"));
  if (!ASSET_RE.test(asset)) return;
  await applyVariant(id, asset, Number(form.get("index")));
  const origin = await siteOrigin();
  after(() => kick(origin));
  revalidatePath(`/admin/studio/mariages/${id}`);
}

/** Studio : (ré)écrit le plan de previz de toutes les scènes d'un film. */
export async function planPrevizAction(id: string) {
  await guard();
  const o = await getOrder(String(id));
  if (!o || o.kind === "book" || !o.wedding)
    return { ok: false as const, reason: "Commande introuvable." };
  const done = await planPreviz(o);
  revalidatePath(`/admin/studio/mariages/${o.id}`);
  return done;
}

async function changeScenes(id: string, change: (j: WeddingJob) => SceneChange): Promise<SceneChange> {
  await guard();
  let done: SceneChange = { ok: false, reason: "Commande introuvable." };
  await updateOrder(String(id), (o) => {
    if (o.kind !== "book" && o.wedding) done = change(o.wedding);
  });
  revalidatePath(`/admin/studio/mariages/${id}`);
  return done;
}

/** Studio : supprime une scène du film (gardée de côté, on peut la remettre). */
export async function removeSceneAction(id: string, index: number, key: string) {
  return changeScenes(id, (j) => removeScene(j, Number(index), String(key)));
}

/** Studio : remet une scène supprimée à sa place. */
export async function restoreSceneAction(id: string, at: string) {
  return changeScenes(id, (j) => restoreScene(j, String(at)));
}

export async function redoAssetAction(form: FormData) {
  await guard();
  const id = String(form.get("id"));
  const asset = String(form.get("asset"));
  if (!/^(a|b|p\d{1,2})$/.test(asset)) return;
  await redoAsset(id, asset);
  const origin = await siteOrigin();
  after(() => kick(origin));
  revalidatePath(`/admin/studio/mariages/${id}`);
}
