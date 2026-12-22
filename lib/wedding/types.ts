import type { Picture } from "../book/types";

/** Un lieu de leur histoire, dessiné vide (sans personne) pour servir de décor. */
export type WeddingPlace = {
  id: string; // "p1", "p2"…
  name: string; // en français : « Le marché de la Liberté »
  look: string; // en anglais : description visuelle précise du décor
  time: string; // en anglais : moment et lumière (« late afternoon golden light »)
};

/** Ce que le lecteur a compris de leur histoire, avant d'écrire. */
export type WeddingReading = {
  summary: string; // en français
  moments: { title: string; detail: string }[]; // les moments clés, dans l'ordre
  tone: string; // l'émotion du film
  details: string[]; // les petits détails vrais à garder (objets, mots, habitudes)
  places: WeddingPlace[];
};

/** Une scène du film : la voix off et tout ce qu'il faut pour la fabriquer. */
export type WeddingScene = {
  narration: string; // voix off, en français
  seconds: number; // durée du plan
  place: string; // identifiant du lieu
  shot: string; // cadrage et mouvement de caméra (anglais)
  image: string; // prompt de l'image clé (anglais)
  video: string; // prompt vidéo (anglais)
  cast: ("a" | "b")[]; // qui est à l'écran
};

export type WeddingScript = {
  title: string;
  logline: string; // l'histoire en une phrase, en français
  style: string; // la bible visuelle, en anglais
  people: { a: string; b: string }; // apparence et tenues, en anglais
  scenes: WeddingScene[];
  music: string; // ambiance musicale conseillée
};

export type WeddingStage = "queued" | "read" | "script" | "pictures" | "done" | "failed";

/** Le travail préparé automatiquement après le paiement d'une vidéo. */
export type WeddingJob = {
  stage: WeddingStage;
  reading?: WeddingReading;
  script?: WeddingScript;
  /** Fiches des personnes, faites uniquement à partir de leurs photos. */
  sheets: { a?: Picture; b?: Picture; couple?: Picture };
  /** Décors des lieux, sans personne. */
  places?: Record<string, Picture>;
  log: { at: string; node: WeddingStage | "sheets"; msg: string; level?: "info" | "warn" | "error" }[];
  error?: string;
  lease?: string;
  startedAt: string;
  updatedAt: string;
  doneAt?: string;
};
