import type { WeddingJob, WeddingScene } from "./types";

/** Ce qui reconnaît une scène même si son numéro a changé. */
export const sceneKey = (s: Pick<WeddingScene, "narration" | "video">) => `${s.narration}\n${s.video}`;

export type SceneChange = { ok: true; at: string; index: number } | { ok: false; reason: string };

const busy = (j: WeddingJob) => !["done", "failed"].includes(j.stage);
const BUSY = "Le film est encore en préparation. Attendez qu’il soit prêt.";

/** Retire une scène du film et la garde de côté. `key` évite de retirer une autre scène si le film a changé entre-temps. */
export function removeScene(j: WeddingJob, index: number, key: string, at = new Date().toISOString()): SceneChange {
  const scenes = j.script?.scenes;
  if (!scenes) return { ok: false, reason: "Ce film n’a pas encore de scénario." };
  if (busy(j)) return { ok: false, reason: BUSY };
  const scene = scenes[index];
  if (!scene || sceneKey(scene) !== key) return { ok: false, reason: "Le film a changé entre-temps. Vérifiez la scène, puis recommencez." };
  if (scenes.length === 1) return { ok: false, reason: "C’est la dernière scène : un film en garde au moins une." };
  scenes.splice(index, 1);
  j.removed = [...(j.removed ?? []), { at, index, scene }];
  j.log.push({ at, node: "script", msg: `Scène ${index + 1} supprimée. Il reste ${scenes.length} scène${scenes.length > 1 ? "s" : ""}.`, level: "info" });
  return { ok: true, at, index };
}

/** Remet une scène supprimée à sa place (ou à la fin si le film est devenu plus court). */
export function restoreScene(j: WeddingJob, at: string): SceneChange {
  const scenes = j.script?.scenes;
  const back = j.removed?.find((r) => r.at === at);
  if (!scenes || !back) return { ok: false, reason: "Cette scène a déjà été remise." };
  if (busy(j)) return { ok: false, reason: BUSY };
  const index = Math.min(back.index, scenes.length);
  scenes.splice(index, 0, back.scene);
  j.removed = j.removed!.filter((r) => r !== back);
  j.log.push({ at: new Date().toISOString(), node: "script", msg: `Scène ${index + 1} remise dans le film.`, level: "info" });
  return { ok: true, at, index };
}
