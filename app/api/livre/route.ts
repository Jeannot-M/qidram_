import { NextResponse, after } from "next/server";
import { z } from "zod";
import { isAdmin } from "@/lib/admin-auth";
import { AGE_MAX, AGE_MIN, THEMES, worldLabel } from "@/lib/book/config";
import { kick, newJob } from "@/lib/book/engine";
import { getSales } from "@/lib/book/keys";
import { siteOrigin } from "@/lib/origin";
import { normalizePhone, requestPayment } from "@/lib/flexpay";
import { rateLimiter } from "@/lib/rate-limit";
import { createOrder, saveUpload, updateOrder } from "@/lib/store";
import type { ThemeId } from "@/lib/book/types";
import type { Order } from "@/lib/types";
import { sourceFromRequest } from "@/lib/visit";

const MAX_PHOTO = 8 * 1024 * 1024;
const themeIds = ["custom", "surprise", ...THEMES.map((t) => t.id)] as unknown as [string, ...string[]];

const schema = z.object({
  child: z.string().trim().min(1).max(30),
  gender: z.enum(["fille", "garcon"]),
  age: z.coerce.number().int().min(AGE_MIN).max(AGE_MAX),
  loves: z.string().trim().max(160),
  theme: z.enum(themeIds),
  world: z.string().trim().max(200).optional(),
  companion: z.string().trim().max(60).optional(),
  dedication: z.string().trim().max(400),
  from: z.string().trim().max(60),
  phone: z.string().trim().min(8).max(20),
  accepted: z.literal(true),
  parentRole: z.enum(["Maman", "Papa", "Mamie", "Papi", "Tata", "Tonton"]).optional(),
});

function imageKind(buf: Buffer): "jpg" | "png" | "webp" | null {
  if (buf[0] === 0xff && buf[1] === 0xd8) return "jpg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP") return "webp";
  return null;
}

const tooMany = rateLimiter(12);

/** Nouvelle commande de livre : photo de l'enfant, réponses du parent, puis demande de paiement. */
export async function POST(request: Request) {
  if (tooMany(request.headers)) {
    return NextResponse.json({ error: "Trop d'envois depuis cette connexion. Réessayez plus tard." }, { status: 429 });
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Envoi invalide." }, { status: 400 });
  }

  const parsed = schema.safeParse({
    child: form.get("child"),
    gender: form.get("gender"),
    age: form.get("age"),
    loves: form.get("loves") ?? "",
    theme: form.get("theme"),
    world: form.get("world") || undefined,
    companion: form.get("companion") || undefined,
    dedication: form.get("dedication"),
    from: form.get("from") ?? "",
    phone: form.get("phone"),
    accepted: form.get("accepted") === "oui",
    parentRole: form.get("parentRole") || undefined,
  });
  if (parsed.success && parsed.data.theme === "custom" && !parsed.data.world) {
    return NextResponse.json({ error: "Décrivez l’univers imaginé." }, { status: 400 });
  }
  if (!parsed.success) {
    return NextResponse.json({ error: "Le formulaire est incomplet. Vérifiez chaque réponse." }, { status: 400 });
  }
  const data = parsed.data;

  const phone = normalizePhone(data.phone);
  if (!phone) return NextResponse.json({ error: "Numéro invalide. Exemple : 0812345678." }, { status: 400 });

  const file = form.get("photo");
  if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: "La photo de l'enfant est nécessaire." }, { status: 400 });
  if (file.size > MAX_PHOTO) return NextResponse.json({ error: "La photo est trop lourde (8 Mo maximum)." }, { status: 400 });
  const buf = Buffer.from(await file.arrayBuffer());
  const ext = imageKind(buf);
  if (!ext) return NextResponse.json({ error: "La photo doit être en JPG, PNG ou WebP." }, { status: 400 });

  // Option « un parent dans l'histoire » : il faut le rôle ET la photo, sinon l'option n'est pas prise.
  let parent: { role: string; buf: Buffer; ext: string } | undefined;
  const pFile = form.get("parentPhoto");
  if (data.parentRole) {
    if (!(pFile instanceof File) || pFile.size === 0) return NextResponse.json({ error: "Ajoutez votre photo, ou retirez l'option parent." }, { status: 400 });
    if (pFile.size > MAX_PHOTO) return NextResponse.json({ error: "Votre photo est trop lourde (8 Mo maximum)." }, { status: 400 });
    const pBuf = Buffer.from(await pFile.arrayBuffer());
    const pExt = imageKind(pBuf);
    if (!pExt) return NextResponse.json({ error: "Votre photo doit être en JPG, PNG ou WebP." }, { status: 400 });
    parent = { role: data.parentRole, buf: pBuf, ext: pExt };
  }

  // Le prix vient toujours du serveur (réglé dans l'admin), jamais du navigateur.
  const sales = await getSales();
  if (!(sales.price >= 1)) return NextResponse.json({ error: "La vente est momentanément fermée." }, { status: 503 });
  const price = Math.round((sales.price + (parent ? sales.parentPrice : 0)) * 100) / 100;
  const testMode = sales.testMode;
  // Mode test : seulement pour l'admin connecté. Les clients paient toujours.
  const free = testMode && (await isAdmin());

  const photo = `child.${ext}`;
  const order = await createOrder(
    (number, id): Order => ({
      id,
      source: sourceFromRequest(request),
      number,
      kind: "book",
      createdAt: new Date().toISOString(),
      status: free ? "paid" : "awaiting_payment",
      paidAt: free ? new Date().toISOString() : undefined,
      price,
      names: { a: data.child, b: "" },
      photos: { a: photo, b: "", couple: "" },
      story: `Livre « ${worldLabel(data.theme, data.world)} »${data.loves ? ` · adore ${data.loves}` : ""}${parent ? ` · avec ${parent.role}` : ""}`,
      payPhone: phone,
      payment: { attempts: 1, reference: `${id}-1`, test: free || undefined },
      note: free ? "Livre de test (mode test, sans paiement)" : undefined,
      job: free ? newJob() : undefined,
      book: {
        child: data.child,
        gender: data.gender,
        age: data.age,
        loves: data.loves,
        theme: data.theme as ThemeId,
        world: data.theme === "custom" ? data.world : undefined,
        companion: data.companion || undefined,
        dedication: data.dedication,
        from: data.from,
        photo,
        parent: parent ? { role: parent.role, photo: `parent.${parent.ext}` } : undefined,
      },
    }),
  );
  await saveUpload(order.id, photo, buf);
  if (parent) await saveUpload(order.id, `parent.${parent.ext}`, parent.buf);

  if (free) {
    const origin = await siteOrigin();
    after(() => kick(origin));
    return NextResponse.json({ id: order.id, number: order.number, free: true });
  }

  const init = await requestPayment({ phone, amount: price, reference: order.payment.reference });
  await updateOrder(order.id, (o) => {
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
