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
  /** Les temps forts de la scène (anglais), à la seconde : une scène dure environ 30 s. */
  beats?: { t: number; text: string }[];
  /** Les répliques dites à l'écran : la voix off se tait, la personne parle, puis la voix off reprend. */
  lines?: { who: "a" | "b"; t: number; text: string; after: string; tone?: string }[];
  /** Le plan de la previz en blocs : Blender le construit tout seul. */
  previz?: Previz;
};

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];
export type PrevizPose = "stand" | "sit" | "crouch" | "lie";

/** Une maquette en blocs : mètres, sol à z = 0, temps en secondes. */
export type Previz = {
  set: { name: string; size: Vec3; at: Vec2; rot?: number; z?: number }[];
  cast: { who: "a" | "b"; at: Vec2; facing: number; pose?: PrevizPose; moves?: { t: number; at?: Vec2; facing?: number; pose?: PrevizPose }[] }[];
  props?: { name: string; colour: string; size: Vec3; holder?: "a" | "b"; at?: Vec3 }[];
  camera: { lens: number; at: Vec3; aim: Vec3; end?: { at: Vec3; aim?: Vec3; lens?: number }; keys?: { t: number; at: Vec3; aim?: Vec3; lens?: number }[] };
};

export type WeddingScript = {
  title: string;
  logline: string; // l'histoire en une phrase, en français
  style: string; // la bible visuelle, en anglais
  /** La palette du film (couleurs nommées + étalonnage, en anglais), imposée à toutes les scènes. Absente : scénarios d'avant. */
  palette?: string;
  people: { a: string; b: string }; // apparence et tenues, en anglais
  scenes: WeddingScene[];
  music: string; // ambiance musicale conseillée
  /** Le générique de fin : les remerciements du couple, à l'écran après la dernière scène. */
  credits?: string;
};

export type WeddingStage = "queued" | "read" | "script" | "pictures" | "done" | "failed";

/** Le travail préparé automatiquement après le paiement d'une vidéo. */
export type WeddingJob = {
  stage: WeddingStage;
  reading?: WeddingReading;
  script?: WeddingScript;
  /** Scènes supprimées depuis le studio, avec leur place : on peut les remettre. */
  removed?: { at: string; index: number; scene: WeddingScene }[];
  /** Fiches des personnes, faites uniquement à partir de leurs photos. */
  sheets: { a?: Picture; b?: Picture; couple?: Picture };
  /** Portrait de face de chaque personne, fait d'abord depuis sa photo : la fiche part de ce visage. */
  faces?: { a?: Picture; b?: Picture };
  /** Variantes demandées depuis le studio, par image (« fa », « a », « p1 »…) : on en choisit une, elle remplace l'image. */
  variants?: Record<string, Picture[]>;
  /** Plan de previz écrit pour toutes les scènes (ou la raison de l'échec). */
  previzAt?: string;
  previzError?: string;
  /** Décors des lieux, sans personne. */
  places?: Record<string, Picture>;
  log: { at: string; node: WeddingStage | "sheets"; msg: string; level?: "info" | "warn" | "error" }[];
  error?: string;
  lease?: string;
  startedAt: string;
  updatedAt: string;
  doneAt?: string;
};
