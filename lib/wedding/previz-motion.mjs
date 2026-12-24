/**
 * Ce que la previz Blender (mcp/previz-blender.mjs) et le lecteur 3D du studio partagent :
 * les couleurs et tailles des personnes, et la garantie que la scène bouge vraiment.
 */

/** Couleur du « bonnet » de chaque personne, pour les distinguer dans la cast map. */
export const CAPS = { a: "orange", b: "teal" };

/** Taille de chaque personne, en mètres. */
export const HEIGHTS = { a: 1.78, b: 1.66 };

/** @param {number[]} a @param {number[]} b */
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], (a[2] ?? 0) - (b[2] ?? 0));

/**
 * Garantit que la scène bouge vraiment : une previz immobile ne sert à rien.
 * Caméra qui bouge de moins de 1,2 m (et plan non « fixe ») : on ajoute un arc ou une avancée nette.
 * Plan fixe et personnes presque immobiles : elles se rapprochent l'une de l'autre, ou de la caméra.
 */
/**
 * @param {import("./types").Previz} previz
 * @param {string | undefined} shot
 * @param {number} seconds
 * @returns {{ previz: import("./types").Previz, notes: string[] }}
 */
export function withMotion(previz, shot, seconds) {
  const p = structuredClone(previz);
  const cam = p.camera;
  const path = [cam.at, ...(cam.keys?.length ? cam.keys.map((k) => k.at) : cam.end ? [cam.end.at] : [])];
  let travel = 0;
  for (let i = 1; i < path.length; i++) travel += dist(path[i - 1], path[i]);
  const still = /\b(static|locked|fixed|still|tripod)\b/i.test(shot ?? "");
  const notes = [];
  if (travel < 1.2 && !still) {
    const aim = cam.aim;
    const [dx, dy] = [cam.at[0] - aim[0], cam.at[1] - aim[1]];
    const r = Math.max(Math.hypot(dx, dy), 1.5);
    if (/\b(arc|orbit|around|circl|revolv|turn)/i.test(shot ?? "")) {
      const a0 = Math.atan2(dy, dx);
      const sweep = (45 * Math.PI) / 180;
      cam.keys = [0, 0.5, 1].map((u) => ({
        t: +(u * seconds).toFixed(2),
        at: [aim[0] + r * Math.cos(a0 - sweep / 2 + u * sweep), aim[1] + r * Math.sin(a0 - sweep / 2 + u * sweep), cam.at[2]],
        aim,
      }));
      delete cam.end;
      notes.push("arc de caméra de 45° ajouté");
    } else {
      // Avancée vers le point visé : 40 % de la distance, au moins 1,5 m, sans passer sous 1,2 m du sujet.
      const step = Math.min(Math.max(r * 0.4, 1.5), r - 1.2);
      if (step > 0.5) {
        const k = step / r;
        cam.end = { at: [cam.at[0] - dx * k, cam.at[1] - dy * k, cam.at[2]], aim: cam.end?.aim ?? aim, lens: cam.end?.lens ?? cam.lens };
        delete cam.keys;
        notes.push(`avancée de caméra de ${step.toFixed(1)} m ajoutée`);
      }
    }
  }
  const moved = (c) => (c.moves ?? []).reduce((m, mv) => (mv.at ? Math.max(m, dist(mv.at, c.at)) : m), 0);
  if (still && p.cast.length && p.cast.every((c) => moved(c) < 0.5)) {
    const t = Math.max(2, Math.round(seconds * 0.7));
    if (p.cast.length === 2 && dist(p.cast[0].at, p.cast[1].at) > 1) {
      const [a, b] = p.cast;
      const mid = [(a.at[0] + b.at[0]) / 2, (a.at[1] + b.at[1]) / 2];
      for (const c of p.cast) {
        const d = dist(c.at, mid);
        c.moves = [...(c.moves ?? []), { t, at: [mid[0] + ((c.at[0] - mid[0]) * 0.25) / Math.max(d, 0.01), mid[1] + ((c.at[1] - mid[1]) * 0.25) / Math.max(d, 0.01)] }];
      }
      notes.push("les deux personnes se rapprochent");
    } else {
      for (const c of p.cast) c.moves = [...(c.moves ?? []), { t, at: [c.at[0], c.at[1] - 1.5], facing: 0 }];
      notes.push("les personnes avancent vers la caméra");
    }
  }
  return { previz: p, notes };
}
