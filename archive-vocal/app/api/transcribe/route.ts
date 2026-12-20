import { NextResponse } from "next/server";
import { AMORCE_WEBM, sansAmorce } from "@/lib/amorce";
import { audioKind, MAX_VOICE_BYTES } from "@/lib/audio";
import { STORY_MAX } from "@/lib/config";
import { webmToOggChunks } from "@/lib/opus";
import { rateLimiter } from "@/lib/rate-limit";

/**
 * Transforme un vocal en texte avec DeepSeek (https://api-docs.deepseek.com/guides/asr).
 * Réglage dans .env.local : DEEPSEEK_API_KEY. Vide = pas de transcription.
 * En cas d'échec, le client garde son vocal : la commande n'est jamais bloquée.
 */
const KEY = process.env.DEEPSEEK_API_KEY;
const BASE = process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com";

async function transcribe(ogg: Buffer): Promise<string> {
  const body = new FormData();
  body.set("file", new File([new Uint8Array(ogg)], "voice.ogg", { type: "audio/ogg" }));
  const res = await fetch(`${BASE}/v1/tools/asr`, {
    method: "POST",
    headers: { Authorization: `Bearer ${KEY}` },
    body,
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error(`DeepSeek a répondu ${res.status}`);
  return ((await res.json()) as { text?: string }).text?.trim() ?? "";
}

// Lettres qui ne s'écrivent ni en français ni en lingala : chinois, japonais, coréen, arabe, russe…
const foreign = (t: string) => /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(t);

/** Part de mots communs entre deux lectures du même vocal (1 = identiques). */
function agreement(a: string, b: string): number {
  const words = (t: string) => new Set(t.toLowerCase().match(/\p{L}+/gu) ?? []);
  const [x, y] = [words(a), words(b)];
  const common = [...x].filter((w) => y.has(w)).length;
  return common / Math.max(x.size, y.size, 1);
}

const tooMany = rateLimiter(15);

export async function POST(request: Request) {
  if (!KEY) return NextResponse.json({ error: "off" }, { status: 501 });
  if (tooMany(request)) return NextResponse.json({ error: "limit" }, { status: 429 });

  let audio: FormDataEntryValue | null;
  try {
    audio = (await request.formData()).get("voice");
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  if (!(audio instanceof File) || audio.size === 0 || audio.size > MAX_VOICE_BYTES) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const buf = Buffer.from(await audio.arrayBuffer());
  const ext = audioKind(buf);
  if (!ext) return NextResponse.json({ error: "invalid" }, { status: 400 });

  // Seul le WebM est converti (Android, Chrome, iPhone récents). Sinon, le vocal est gardé tel quel.
  if (ext !== "webm") return NextResponse.json({ error: "format" }, { status: 415 });

  try {
    const chunks = webmToOggChunks(buf, AMORCE_WEBM);
    if (chunks.length > 5) return NextResponse.json({ error: "invalid" }, { status: 400 });
    const parts = await Promise.all(
      chunks.map(async (c) => {
        const [plain, primed] = await Promise.all([transcribe(c.plain), transcribe(c.primed)]);
        return { plain, text: sansAmorce(primed) };
      }),
    );
    const text = parts.map((p) => p.text).filter(Boolean).join(" ");
    if (!text || foreign(text)) return NextResponse.json({ error: "unclear" }, { status: 422 });
    // Deux lectures qui ne se ressemblent pas : le son est mauvais, le texte peut être inventé.
    const unsure = parts.some((p) => agreement(p.plain, p.text) < 0.7);
    return NextResponse.json({ text: text.slice(0, STORY_MAX), unsure });
  } catch (e) {
    console.error("Transcription échouée :", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "failed" }, { status: 502 });
  }
}
