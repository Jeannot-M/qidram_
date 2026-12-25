import { z } from "zod";
import type { Previz } from "./types";

/** La lecture du plan de previz écrit par l'IA : tolérante, pour qu'un oubli ne bloque pas tout le film. */

const num = z.coerce.number().finite();
const v2 = z.array(num).min(2).transform((a) => [a[0], a[1]] as [number, number]);
const v3 = z.array(num).min(3).transform((a) => [a[0], a[1], a[2]] as [number, number, number]);
const pose = z.enum(["stand", "sit", "crouch", "lie"]).catch("stand");
/** Une liste tolérante : les éléments invalides sont ignorés, et on garde au plus `max` éléments. */
const list = <T extends z.ZodTypeAny>(item: T, max: number) =>
  z.preprocess(
    (v) => (Array.isArray(v) ? v.filter((x) => item.safeParse(x).success).slice(0, max) : []),
    z.array(item),
  );
const opt = <T extends z.ZodTypeAny>(t: T) => z.preprocess((v) => (v === null ? undefined : v), t.optional());

const lens = z.coerce.number().finite().transform((n) => Math.min(200, Math.max(10, n)));
const previzSchema = z.object({
  set: list(z.object({ name: z.string().min(1).transform((x) => x.slice(0, 40)), size: v3, at: v2, rot: opt(num), z: opt(num) }), 12),
  cast: list(
    z.object({
      who: z.enum(["a", "b"]),
      at: v2,
      facing: num.catch(0),
      pose: opt(pose),
      moves: list(z.object({ t: num.min(0), at: opt(v2), facing: opt(num), pose: opt(pose) }), 10),
    }),
    2,
  ),
  props: list(
    z.object({ name: z.string().min(1).transform((x) => x.slice(0, 40)), colour: z.string().catch("yellow"), size: v3, holder: opt(z.enum(["a", "b"]).catch(undefined as never)), at: opt(v3) }),
    4,
  ),
  camera: z.object({
    lens,
    at: v3,
    aim: v3,
    end: opt(z.object({ at: v3, aim: opt(v3), lens: opt(lens) })),
    keys: list(z.object({ t: num.min(0), at: v3, aim: opt(v3), lens: opt(lens) }), 8),
  }),
});

type Loose = Record<string, unknown>;
const obj = (v: unknown): Loose => (v && typeof v === "object" && !Array.isArray(v) ? (v as Loose) : {});
const rows = (v: unknown): Loose[] => (Array.isArray(v) ? v.map(obj) : []);
/** La première valeur qui est vraiment une position, dans l'ordre des candidats. */
const point = <T,>(shape: z.ZodType<T>, ...from: unknown[]): T | undefined => {
  for (const v of from) {
    const r = shape.safeParse(v);
    if (r.success) return r.data;
  }
};

/**
 * Complète ce que l'IA a rangé ailleurs. Sur une scène de 30 s, elle met souvent le départ de la caméra
 * (ou d'une personne) seulement dans la première étape du trajet : on le reprend de là.
 */
function complete(raw: unknown): Loose {
  const p = obj(raw);
  const cast = rows(p.cast).map((c): Loose => ({ ...c, at: point(v2, c.at, ...rows(c.moves).map((m) => m.at)) }));
  const cam = obj(p.camera);
  const keys = rows(cam.keys);
  const end = obj(cam.end);
  const spots = cast.flatMap((c) => (c.at ? [c.at as [number, number]] : []));
  const mid = (i: 0 | 1) => (spots.length ? spots.reduce((n, x) => n + x[i], 0) / spots.length : 0);
  const mm = [cam.lens, ...keys.map((k) => k.lens), end.lens].map((n) => lens.safeParse(n ?? undefined)).find((r) => r.success)?.data ?? 35;
  const aim = point(v3, cam.aim, ...keys.map((k) => k.aim), end.aim) ?? [mid(0), mid(1), 1.5];
  // Dernier recours : face à l'action, à la distance qui convient à la focale (50 mm ≈ 3 m, 35 mm ≈ 4,5 m).
  const at = point(v3, cam.at, ...keys.map((k) => k.at)) ?? [aim[0], aim[1] - Math.min(8, Math.max(1.8, 155 / mm)), 1.6];
  return { ...p, cast, camera: { ...cam, lens: mm, at, aim } };
}

const entry = z.object({ scene: z.coerce.number().int().min(1), previz: z.preprocess(complete, previzSchema) });

/** Lit la réponse de l'IA. Chaque scène est lue à part : une scène mal écrite n'empêche pas les autres. */
export function readPlans(data: unknown): { good: { scene: number; previz: Previz }[]; why?: string } {
  const raw = (data as { scenes?: unknown } | undefined)?.scenes;
  const read = Array.isArray(raw) ? raw.map((x) => entry.safeParse(x)) : [];
  const issue = read.find((r) => !r.success)?.error?.issues[0];
  return {
    good: read.flatMap((r) => (r.success ? [{ scene: r.data.scene, previz: r.data.previz as Previz }] : [])),
    why: issue && `${issue.path.join(".")} : ${issue.message}`,
  };
}
