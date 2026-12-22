import { after, NextResponse } from "next/server";
import { kick, runEngine } from "@/lib/book/engine";
import { runWeddings } from "@/lib/wedding/engine";

/** Le moteur peut travailler jusqu'à 5 minutes par passage. */
export const maxDuration = 300;

/** Un seul passage à la fois par serveur. */
let running = false;

function start(request: Request) {
  const origin = (process.env.VERCEL && process.env.SITE_URL?.replace(/\/+$/, "")) || new URL(request.url).origin;
  if (running) return NextResponse.json({ ok: true, busy: true }, { status: 202 });
  running = true;
  after(async () => {
    let more = false;
    try {
      // Un moteur qui plante ne bloque jamais l'autre.
      const [books, weddings] = await Promise.allSettled([runEngine(origin), runWeddings(origin)]);
      for (const r of [books, weddings]) if (r.status === "rejected") console.error("Moteur :", r.reason);
      more = [books, weddings].some((r) => r.status === "fulfilled" && r.value);
    } catch (e) {
      console.error("Moteur :", e);
    } finally {
      running = false;
    }
    // Il reste du travail (images en cours) : on se relance soi-même.
    if (more) await kick(origin);
  });
  return NextResponse.json({ ok: true }, { status: 202 });
}

/**
 * Relance du moteur. Sans risque : un passage ne fait qu'avancer les livres déjà payés,
 * et deux passages ne travaillent jamais sur le même livre.
 * POST : après un paiement, depuis le suivi, ou quand Kie prévient qu'une image est prête.
 * GET : la tâche planifiée de Vercel (secours, une fois par jour).
 */
export async function POST(request: Request) {
  return start(request);
}

export async function GET(request: Request) {
  return start(request);
}
