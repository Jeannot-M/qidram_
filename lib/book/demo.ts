import { themeOf } from "./config";
import type { BookSpec, Story } from "./types";

/**
 * Histoire d'exemple, écrite sans IA. Sert quand la clé DeepSeek manque (essais en local)
 * et pour vérifier toute la chaîne sans rien payer.
 */
export function demoStory(spec: BookSpec): Story {
  const n = spec.child;
  const il = spec.gender === "fille" ? "elle" : "il";
  const Il = spec.gender === "fille" ? "Elle" : "Il";
  const ami = spec.companion?.trim();
  const avec = ami ? ` avec ${ami}` : "";
  const t = themeOf(spec.theme);
  const lieu: Record<string, string> = {
    foret: "la forêt qui chante",
    etoiles: "le ciel plein d’étoiles",
    ocean: "le fond de l’océan",
    savane: "la grande savane",
    dinosaures: "la vallée des dinosaures",
    fleuve: "le fleuve magique",
  };
  const where = lieu[t.id] ?? (spec.theme === "custom" && spec.world ? spec.world.charAt(0).toLowerCase() + spec.world.slice(1) : "un monde enchanté");
  const loves = spec.loves?.trim() || "les belles histoires";
  const texts = [
    `Ce matin-là, ${n} pensait à ${loves}.\nMême en mangeant son pain, même en enfilant ses sandales.`,
    `Sur le rebord de la fenêtre, une petite lumière dorée clignotait.\n« Tu viens ? » semblait-elle dire.`,
    `${n} la suivit${avec}, pas à pas, jusqu’à ${where}.\nL’air sentait la pluie et les fleurs.`,
    `Un drôle de petit oiseau sautillait sur une branche.\n« Moi, c’est Pépin. Et toi ? »`,
    `Pépin montra le chemin. Tout était plus grand, plus vert, plus chantant qu’à la maison.`,
    `Mais Pépin baissa la tête.\n« Mon nid est tombé. Je ne sais plus où il est. »`,
    `${n} chercha sous les feuilles. Rien.\nDerrière les pierres. Rien non plus.\n« Oh là là… »`,
    `Alors ${n} eut une idée, grâce à ${loves}.\n« Attends, Pépin. Je sais comment faire ! »`,
    `Et ça marcha. Le nid était là, tout rond, tout chaud.\nPépin chanta si fort que les arbres rirent.`,
    `Le soir, ${n} rentra à la maison, une plume dorée dans la main.\n${Il} s’endormit en souriant.`,
  ];
  return {
    title: `${n} et ${where}`,
    hero: `a ${spec.age}-year-old ${spec.gender === "fille" ? "girl" : "boy"} in a bright yellow outfit`,
    cover: `${n} smiling in ${t.world}`,
    pages: texts.map((text, i) => ({ text, scene: `${t.world}, moment ${i + 1}` })),
    end: `Et toi, ${n}, quelle sera ta prochaine aventure ?`,
  };
}
