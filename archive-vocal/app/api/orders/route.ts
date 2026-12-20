import { NextResponse } from "next/server";
import { z } from "zod";
import { audioKind, MAX_VOICE_BYTES } from "@/lib/audio";
import { PLANS, STORY_MAX, STORY_MIN, VOICE_MAX_SECONDS, VOICE_MIN_SECONDS } from "@/lib/config";
import { normalizePhone, requestPayment } from "@/lib/flexpay";
import { rateLimiter } from "@/lib/rate-limit";
import { createOrder, saveUpload, updateOrder } from "@/lib/store";
import type { Order } from "@/lib/types";

const MAX_PHOTO = 8 * 1024 * 1024;

const schema = z.object({
  a: z.string().trim().min(1).max(40),
  b: z.string().trim().min(1).max(40),
  story: z.string().trim().max(STORY_MAX),
  plan: z.enum(PLANS.map((p) => p.id) as [string, ...string[]]),
  phone: z.string().trim().min(8).max(20),
  accepted: z.literal(true),
});

function kind(buf: Buffer): "jpg" | "png" | "webp" | null {
  if (buf[0] === 0xff && buf[1] === 0xd8) return "jpg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP") return "webp";
  return null;
}

const tooMany = rateLimiter(12);

export async function POST(request: Request) {
  if (tooMany(request)) {
    return NextResponse.json({ error: "Trop d'envois depuis cette connexion. Réessayez plus tard." }, { status: 429 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Envoi invalide." }, { status: 400 });
  }

  let data: z.infer<typeof schema>;
  try {
    data = schema.parse({
      a: form.get("a"),
      b: form.get("b"),
      story: form.get("story"),
      plan: form.get("plan"),
      phone: form.get("phone"),
      accepted: form.get("accepted") === "oui",
    });
  } catch {
    return NextResponse.json({ error: "Le formulaire est incomplet. Vérifiez chaque champ." }, { status: 400 });
  }

  const phone = normalizePhone(data.phone);
  if (!phone) return NextResponse.json({ error: "Numéro invalide. Exemple : 0812345678." }, { status: 400 });

  const files: { key: "a" | "b"; buf: Buffer; ext: string }[] = [];
  for (const key of ["a", "b"] as const) {
    const file = form.get(`photo_${key}`);
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "Les deux photos sont nécessaires." }, { status: 400 });
    }
    if (file.size > MAX_PHOTO) return NextResponse.json({ error: "Une photo est trop lourde (8 Mo maximum)." }, { status: 400 });
    const buf = Buffer.from(await file.arrayBuffer());
    const ext = kind(buf);
    if (!ext) return NextResponse.json({ error: "Les photos doivent être en JPG, PNG ou WebP." }, { status: 400 });
    files.push({ key, buf, ext });
  }

  // L'histoire arrive par écrit, en vocal, ou les deux.
  let voice: { buf: Buffer; file: string; seconds: number } | undefined;
  const audio = form.get("voice");
  if (audio instanceof File && audio.size > 0) {
    if (audio.size > MAX_VOICE_BYTES) return NextResponse.json({ error: "Le vocal est trop lourd. Enregistrez-en un plus court." }, { status: 400 });
    const buf = Buffer.from(await audio.arrayBuffer());
    const ext = audioKind(buf);
    const seconds = Math.round(Number(form.get("voice_seconds")));
    if (!ext || !(seconds >= VOICE_MIN_SECONDS && seconds <= VOICE_MAX_SECONDS)) {
      return NextResponse.json({ error: "Le vocal est illisible. Enregistrez-le à nouveau ou écrivez votre histoire." }, { status: 400 });
    }
    voice = { buf, file: `voice.${ext}`, seconds };
  }
  if (!voice && data.story.length < STORY_MIN) {
    return NextResponse.json({ error: "Racontez votre histoire, à voix haute ou par écrit." }, { status: 400 });
  }

  const plan = PLANS.find((p) => p.id === data.plan)!;
  const order = await createOrder(
    (number, id): Order => ({
      id,
      number,
      createdAt: new Date().toISOString(),
      status: "awaiting_payment",
      plan: plan.id,
      price: plan.price,
      names: { a: data.a, b: data.b },
      photos: { a: "", b: "", couple: "" },
      story: data.story,
      payPhone: phone,
      payment: { attempts: 1, reference: `${id}-1` },
    }),
  );

  const photos: Order["photos"] = { a: "", b: "", couple: "" };
  for (const f of files) {
    const name = `${f.key}.${f.ext}`;
    await saveUpload(order.id, name, f.buf);
    photos[f.key] = name;
  }

  if (voice) await saveUpload(order.id, voice.file, voice.buf);

  const init = await requestPayment({ phone, amount: plan.price, reference: order.payment.reference });
  await updateOrder(order.id, (o) => {
    o.photos = photos;
    if (voice) o.voice = { file: voice.file, seconds: voice.seconds };
    if (init.ok) {
      o.payment.orderNumber = init.orderNumber;
      o.payment.mock = init.mock;
    }
  });

  return NextResponse.json({
    id: order.id,
    number: order.number,
    paymentStarted: init.ok,
    mock: init.ok ? init.mock : false,
    error: init.ok ? undefined : init.message,
  });
}
