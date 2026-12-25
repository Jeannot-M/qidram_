import "server-only";
import { promises as fs } from "fs";
import path from "path";
import { askJson } from "../book/writer";
import { updateOrder } from "../store";
import type { Order } from "../types";
import { sceneKey } from "./scenes";
import { readPlans } from "./previz-plan";

/** Le plan de previz : pour chaque scène, la maquette en blocs que Blender construit tout seul. */

async function rules() {
  return fs.readFile(path.join(process.cwd(), "lib/wedding/previz.md"), "utf8");
}

/** Écrit le plan de previz de toutes les scènes et l'enregistre. Renvoie le nombre de scènes planifiées. */
export async function planPreviz(o: Order): Promise<{ ok: true; scenes: number } | { ok: false; reason: string }> {
  const s = o.wedding?.script;
  const places = o.wedding?.reading?.places ?? [];
  if (!s) return { ok: false, reason: "Pas encore de scénario." };
  const system = [
    "Tu es l'assistant réalisateur des films Qidram : tu prépares la previz en blocs de chaque scène, pour Blender. Tu suis exactement ces règles. Avant de répondre, vérifie chaque scène : si ni les personnes ni la caméra ne bougent de plus d'un mètre, refais-la.",
    await rules(),
    `Réponds uniquement en JSON, sous cette forme :
{"scenes": [{"scene": 1, "previz": {"set": [{"name": "bench", "size": [1.8, 0.5, 0.45], "at": [0, 0.6], "rot": 0}, {"name": "porch roof", "size": [5, 2, 0.2], "at": [0, 1.5], "z": 2.6}], "cast": [{"who": "a", "at": [-0.4, 0], "facing": 90, "pose": "stand", "moves": [{"t": 3, "at": [-0.2, 0]}]}], "props": [{"name": "bouquet", "colour": "magenta", "size": [0.25, 0.25, 0.35], "holder": "b"}], "camera": {"lens": 50, "at": [0, -5, 1.6], "aim": [0, 0, 1.5], "end": {"at": [0, -2.5, 1.6]}}}}]}
Pour un arc ou une scène de 30 s, remplace "end" par "keys", et garde toujours "lens", "at" et "aim" (le départ de la caméra) : "camera": {"lens": 35, "at": [-3, -3, 1.6], "aim": [0, 0, 1.5], "keys": [{"t": 0, "at": [-3, -3, 1.6], "aim": [0, 0, 1.5]}, {"t": 4, "at": [0, -4.2, 1.6]}, {"t": 8, "at": [3, -3, 1.6]}]}.
Une entrée par scène, dans l'ordre, avec son numéro. Aucun texte avant ou après le JSON.`,
  ].join("\n\n");
  const user = [
    `Format du film : ${o.format ?? "16:9"}`,
    `Lieux :\n${places.map((p) => `${p.id} · ${p.name} : ${p.look}`).join("\n")}`,
    `Scènes :\n${s.scenes
      .map(
        (sc, i) =>
          `${i + 1}. ${sc.seconds} s · lieu ${sc.place} · à l'écran : ${sc.cast.join(", ") || "personne"}\nPlan : ${sc.shot}` +
          (sc.beats?.length ? `\nTemps forts : ${sc.beats.map((b) => `${b.t} s : ${b.text}`).join(" · ")}` : "") +
          (sc.lines?.length ? `\nRépliques : ${sc.lines.map((l) => `${l.t} s, ${l.who} dit « ${l.text} »`).join(" · ")}` : "") +
          `\nAction : ${sc.video}`,
      )
      .join("\n\n")}`,
  ].join("\n\n");

  const res = await askJson(system, user);
  if (!res.ok) return { ok: false, reason: res.reason };
  const { good, why } = readPlans(res.data);
  if (!good.length) return { ok: false, reason: `Plan de previz illisible${why ? ` (${why})` : ""}.` };
  const byScene = new Map(good.map((x) => [x.scene, x.previz]));
  // Une scène a pu être supprimée pendant l’écriture : on retrouve chaque scène par son texte, pas par son numéro.
  const asked = o.wedding!.script!.scenes.map(sceneKey);
  let count = 0;
  await updateOrder(o.id, (x) => {
    const sc = x.wedding?.script?.scenes;
    if (!sc) return;
    count = 0;
    sc.forEach((scene, i) => {
      const key = sceneKey(scene);
      const p = byScene.get((asked[i] === key ? i : asked.indexOf(key)) + 1);
      if (!p) return;
      // Seules les personnes de la scène restent dans la maquette.
      scene.previz = { ...p, cast: p.cast.filter((c) => scene.cast.includes(c.who)) };
      count++;
    });
    x.wedding!.previzAt = new Date().toISOString();
    x.wedding!.previzError = count ? undefined : "Aucune scène planifiée.";
  });
  return count ? { ok: true, scenes: count } : { ok: false, reason: "Aucune scène planifiée." };
}
