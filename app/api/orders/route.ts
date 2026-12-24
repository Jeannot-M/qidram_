import { NextResponse } from "next/server";
import { z } from "zod";
import { MAX_SECONDS, MIN_SECONDS, DOSSIER_MAX, priceFor, STEP_SECONDS, STORY_MIN, VIDEO_FORMATS, type VideoFormat } from "@/lib/config";
import { normalizePhone, requestPayment } from "@/lib/flexpay";
import { rateLimiter } from "@/lib/rate-limit";
import { createOrder, readDraft, saveDraft, saveUpload, updateOrder } from "@/lib/store";
import type { Order } from "@/lib/types";
import { sourceFromRequest } from "@/lib/visit";
import { after } from "next/server";
import { isAdmin } from "@/lib/admin-auth";
import { kick } from "@/lib/book/engine";
import { getSales } from "@/lib/book/keys";
import { siteOrigin } from "@/lib/origin";
import { newWeddingJob } from "@/lib/wedding/engine";

const MAX_PHOTO = 8 * 1024 * 1024;

const schema = z.object({
  a: z.string().trim().min(1).max(40),
  b: z.string().trim().min(1).max(40),
  story: z.string().trim().min(STORY_MIN).max(DOSSIER_MAX),
  seconds: z.coerce.number().int().min(MIN_SECONDS).max(MAX_SECONDS).multipleOf(STEP_SECONDS),
  format: z.enum(Object.keys(VIDEO_FORMATS) as [VideoFormat, ...VideoFormat[]]).default("16:9"),
  render: z.enum(["realistic", "animated"]).default("animated"),
  ageA: z.coerce.number().int().min(16).max(99).optional().catch(undefined),
  ageB: z.coerce.number().int().min(16).max(99).optional().catch(undefined),
  met: z.coerce.number().int().min(1950).max(2100).optional().catch(undefined),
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
  if (tooMany(request.headers)) {
    return NextResponse.json(
      {
        error: "Trop d'envois depuis cette connexion. Réessayez plus tard.",
      },
      {
        status: 429,
      },
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json(
      {
        error: "Envoi invalide.",
      },
      {
        status: 400,
      },
    );
  }

  let data: z.infer<typeof schema>;
  try {
    data = schema.parse({
      a: form.get("a"),
      b: form.get("b"),
      story: form.get("story"),
      seconds: form.get("seconds"),
      format: form.get("format") ?? undefined,
      render: form.get("render") ?? undefined,
      ageA: form.get("age_a") || undefined,
      ageB: form.get("age_b") || undefined,
      met: form.get("met") || undefined,
      phone: form.get("phone"),
      accepted: form.get("accepted") === "oui",
    });
  } catch {
    return NextResponse.json(
      {
        error: "Le formulaire est incomplet. Vérifiez chaque champ.",
      },
      {
        status: 400,
      },
    );
  }

  const phone = normalizePhone(data.phone);
  if (!phone)
    return NextResponse.json(
      {
        error: "Numéro invalide. Exemple : 0812345678.",
      },
      {
        status: 400,
      },
    );

  const files: {
    key: "a" | "b";
    buf: Buffer;
    ext: string;
  }[] = [];
  for (const key of ["a", "b"] as const) {
    const file = form.get(`photo_${key}`);
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        {
          error: "Les deux photos sont nécessaires.",
        },
        {
          status: 400,
        },
      );
    }
    if (file.size > MAX_PHOTO)
      return NextResponse.json(
        {
          error: "Une photo est trop lourde (8 Mo maximum).",
        },
        {
          status: 400,
        },
      );
    const buf = Buffer.from(await file.arrayBuffer());
    const ext = kind(buf);
    if (!ext)
      return NextResponse.json(
        {
          error: "Les photos doivent être en JPG, PNG ou WebP.",
        },
        {
          status: 400,
        },
      );
    files.push({
      key,
      buf,
      ext,
    });
  }

  const price = priceFor(data.seconds);
  // Mode test (réglé dans le studio) : seulement pour l'admin connecté. Les clients paient toujours.
  const free = (await getSales()).testMode && (await isAdmin());
  const order = await createOrder((number, id): Order => ({
    id,
    source: sourceFromRequest(request),
    number,
    createdAt: new Date().toISOString(),
    status: free ? "paid" : "awaiting_payment",
    paidAt: free ? new Date().toISOString() : undefined,
    note: free ? "Vidéo de test (mode test, sans paiement)" : undefined,
    wedding: free ? newWeddingJob() : undefined,
    seconds: data.seconds,
    format: data.format,
    render: data.render,
    price,
    names: {
      a: data.a,
      b: data.b,
    },
    photos: {
      a: "",
      b: "",
      couple: "",
    },
    story: data.story,
    ages:
      data.ageA || data.ageB || data.met
        ? {
            a: data.ageA,
            b: data.ageB,
            met: data.met,
          }
        : undefined,
    payPhone: phone,
    payment: {
      attempts: 1,
      reference: `${id}-1`,
      test: free || undefined,
    },
  }));

  const photos: Order["photos"] = {
    a: "",
    b: "",
    couple: "",
  };
  for (const f of files) {
    const name = `${f.key}.${f.ext}`;
    await saveUpload(order.id, name, f.buf);
    photos[f.key] = name;
  }

  // La commande commencée sur le site devient une vraie commande : on la relie, sans bloquer si ça échoue.
  const draftId = String(form.get("draft") ?? "");
  try {
    const draft = await readDraft(draftId);
    if (draft)
      await saveDraft({
        ...draft,
        step: "pay",
        progress: 100,
        orderNumber: order.number,
        updatedAt: new Date().toISOString(),
      });
  } catch (e) {
    console.error("Brouillon non relié", e);
  }

  if (free) {
    await updateOrder(order.id, (o) => {
      o.photos = photos;
    });
    const origin = await siteOrigin();
    after(() => kick(origin));
    return NextResponse.json({
      id: order.id,
      number: order.number,
      free: true,
    });
  }

  const init = await requestPayment({
    phone,
    amount: price,
    reference: order.payment.reference,
  });
  await updateOrder(order.id, (o) => {
    o.photos = photos;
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
