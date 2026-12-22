/** Livre pour enfant : ce que le parent choisit, et le travail du moteur. */

export type WorldId = "foret" | "etoiles" | "ocean" | "savane" | "dinosaures" | "fleuve";
/** Un monde de la liste, « custom » (idée du parent) ou « surprise » (l'agent choisit). */
export type ThemeId = WorldId | "custom" | "surprise";

/** Les réponses du parent. */
export type BookSpec = {
  child: string; // prénom
  gender: "fille" | "garcon";
  age: number; // 2 à 10
  loves: string; // « les dinosaures et danser »
  theme: ThemeId;
  world?: string; // l'univers imaginé par le parent, quand theme = « custom »
  companion?: string; // « son doudou lapin », « son grand frère Joël »
  dedication: string;
  from: string; // « Papa et Maman »
  photo: string; // nom du fichier de la photo de l'enfant
  /** Option payante : un parent entre dans l'histoire avec l'enfant. */
  parent?: { role: string; photo: string };
};

/** Une page de l'histoire écrite par l'agent. */
export type StoryPage = {
  text: string;
  scene: string;
  /** Petit dessin détouré posé à côté du texte (en anglais). */
  spot?: string;
  /** Le parent (option payante) apparaît sur cette image. */
  parent?: boolean;
};

export type Story = {
  title: string;
  hero: string; // apparence du héros, en anglais, pour les illustrations
  cover: string; // scène de couverture, en anglais
  pages: StoryPage[]; // 10 pages
  end: string; // dernière phrase, page « Fin »
  /** Apparence du parent (option payante), en anglais. */
  parent?: string;
};

/** Une image à fabriquer (personnage, couverture ou page). */
export type Picture = {
  task?: string; // tâche chez le fournisseur d'images
  file?: string; // fichier enregistré une fois prêt
  tries: number;
  error?: string;
  sentAt?: string;
  /** Petit dessin abandonné après plusieurs essais (le livre continue sans). */
  skipped?: boolean;
};

/** Les étapes du moteur, dans l'ordre. Ce sont aussi les nœuds du studio. */
export type Stage = "queued" | "guard" | "story" | "hero" | "pictures" | "layout" | "done" | "failed" | "blocked";

export type JobLog = { at: string; node: Stage; msg: string; level?: "info" | "warn" | "error" };

export type BookJob = {
  stage: Stage;
  demo: boolean; // sans clés : histoire et images d'exemple
  story?: Story;
  hero?: Picture;
  /** Fiche personnage du parent (option payante). */
  parentHero?: Picture;
  pictures: Record<string, Picture>; // "cover", "p01" ... "p12"
  pdf?: string;
  log: JobLog[];
  error?: string;
  lease?: string; // date jusqu'à laquelle un passage du moteur travaille dessus
  startedAt: string;
  updatedAt: string;
  doneAt?: string;
};
