import { NextResponse } from "next/server";
import { z } from "zod";
import { rateLimiter } from "@/lib/rate-limit";
import { readDraft, saveDraft } from "@/lib/store";

// Le site note l'avancée de chaque commande de film commencée, pour que l'admin voie
// qui a essayé sans aller au bout. Rien de personnel au-delà des prénoms.

const schema = z.object({
  id: z.string().regex(/^[a-z0-9]{16,32}$/),
  step: z.string().regex(/^[a-z:-]{2,40}$/),
  progress: z.number().int().min(0).max(100),
  names: z.object({ a: z.string().trim().max(40), b: z.string().trim().max(40) }),
  occasion: z.string().max(60).optional(),
  style: z.string().max(40).optional(),
  format: z.string().max(10).optional(),
  seconds: z.number().int().min(0).max(600).optional(),
});

const tooMany = rateLimiter(240);

export async function POST(request: Request) {
  if (tooMany(request.headers)) return NextResponse.json({ ok: false }, { status: 429 });
  let data: z.infer<typeof schema>;
  try {
    data = schema.parse(await request.json());
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const now = new Date().toISOString();
  const old = await readDraft(data.id);
  // Une commande déjà payée ne redevient pas un brouillon.
  if (old?.orderNumber) return NextResponse.json({ ok: true });
  await saveDraft({ ...data, startedAt: old?.startedAt ?? now, updatedAt: now });
  return NextResponse.json({ ok: true });
}
