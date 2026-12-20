"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { checkPassword, clearAdminCookie, isAdmin, setAdminCookie } from "@/lib/admin-auth";
import { clientIp } from "@/lib/rate-limit";
import { updateOrder } from "@/lib/store";
import type { OrderStatus } from "@/lib/types";

export type LoginState = { error?: string };

/** Échecs de connexion par adresse IP (et non pour tout le monde à la fois). */
const failures = new Map<string, number[]>();

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  const ip = clientIp(await headers());
  const recent = (failures.get(ip) ?? []).filter((t) => Date.now() - t < 10 * 60 * 1000);
  if (recent.length >= 8) return { error: "Trop d'essais. Attendez quelques minutes." };
  if (!checkPassword(String(form.get("password") ?? ""))) {
    failures.set(ip, [...recent, Date.now()]);
    return { error: "Mot de passe incorrect." };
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
  await updateOrder(id, (o) => {
    o.status = status;
    if (status === "paid" && !o.paidAt) o.paidAt = new Date().toISOString();
  });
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
