import type { ThemeId, WorldId } from "./types";

/** Prix du livre PDF, en dollars. */
export const BOOK_PRICE = 10;

/** Nombre de scènes illustrées dans l'histoire. */
export const SCENES = 10;

/** Format : carré 21 × 21 cm, le format classique des albums jeunesse. */
export const PAGE_MM = 210;
export const PAGE_PT = (PAGE_MM / 25.4) * 72; // 595,3 points

/** Couverture + page de garde + 10 doubles pages + « Fin » + 4e de couverture. */
export const TOTAL_PAGES = 2 + SCENES * 2 + 2;

/** Âges proposés en grille ; au-delà, le parent écrit l'âge. */
export const AGE_MIN = 1;
export const AGE_GRID = 11;
export const AGE_MAX = 99;

export type Theme = {
  id: ThemeId;
  title: string; // pour le parent
  line: string; // une phrase pour le parent
  world: string; // pour l'agent, en anglais
  sky: [number, number, number]; // couleurs des illustrations d'exemple
  ground: [number, number, number];
};

export const THEMES: (Theme & { id: WorldId })[] = [
  {
    id: "foret",
    title: "La forêt qui chante",
    line: "Des arbres qui murmurent et des animaux qui parlent.",
    world: "an enchanted tropical forest with giant friendly trees, glowing flowers, talking animals and fireflies",
    sky: [0.84, 0.94, 0.86],
    ground: [0.35, 0.62, 0.38],
  },
  {
    id: "etoiles",
    title: "Le voyage dans les étoiles",
    line: "Une fusée, des planètes rondes et la Lune pour amie.",
    world: "a gentle journey through space in a small round rocket, colourful planets, a smiling moon and soft stars",
    sky: [0.17, 0.2, 0.42],
    ground: [0.55, 0.45, 0.78],
  },
  {
    id: "ocean",
    title: "Le secret de l’océan",
    line: "Sous la mer, des poissons de toutes les couleurs.",
    world: "a sunlit underwater world with coral gardens, kind sea turtles, colourful fish and a hidden shell palace",
    sky: [0.72, 0.9, 0.96],
    ground: [0.2, 0.55, 0.7],
  },
  {
    id: "savane",
    title: "La grande savane",
    line: "Lions, girafes et éléphants, sous le soleil d’Afrique.",
    world: "the African savanna at golden hour with friendly lions, giraffes, elephants and baobab trees",
    sky: [1, 0.88, 0.66],
    ground: [0.85, 0.65, 0.33],
  },
  {
    id: "dinosaures",
    title: "La vallée des dinosaures",
    line: "De gentils géants, des volcans et des œufs mystérieux.",
    world: "a lush valley of gentle friendly dinosaurs, ferns, a calm distant volcano and big mysterious eggs",
    sky: [0.86, 0.94, 0.8],
    ground: [0.5, 0.66, 0.3],
  },
  {
    id: "fleuve",
    title: "Le fleuve magique",
    line: "En pirogue sur le grand fleuve, jusqu’à l’île aux merveilles.",
    world: "a magical journey by wooden pirogue on the great Congo River, lush green banks, playful river creatures and an island of wonders",
    sky: [0.98, 0.84, 0.7],
    ground: [0.24, 0.5, 0.45],
  },
];

const CUSTOM: Theme = {
  id: "custom",
  title: "Un univers imaginé",
  line: "L’idée du parent.",
  world: "a magical world imagined by the child's parent",
  sky: [0.93, 0.9, 0.98],
  ground: [0.62, 0.52, 0.8],
};

const SURPRISE: Theme = {
  id: "surprise",
  title: "Une surprise",
  line: "L’agent choisit l’univers.",
  world: "a magical world chosen by the author to fit the child",
  sky: [0.98, 0.9, 0.93],
  ground: [0.75, 0.45, 0.6],
};

export const themeOf = (id: string): Theme =>
  THEMES.find((t) => t.id === id) ?? (id === "custom" ? CUSTOM : id === "surprise" ? SURPRISE : THEMES[0]);

/** Le nom de l'univers à montrer au parent. */
export const worldLabel = (theme: string, world?: string) =>
  theme === "custom" && world ? world : theme === "surprise" ? "Surprise" : themeOf(theme).title;

/** Ce que le parent peut glisser comme passion, pour l'aider à démarrer. */
export const LOVES_IDEAS = ["les animaux", "danser", "le foot", "dessiner", "les princesses", "les voitures", "chanter", "les dinosaures"];

/** Les modèles de couverture. Chaque livre reçoit le sien, pour que deux livres ne se ressemblent pas. */
export const COVER_STYLES = ["affiche", "cadre", "arche", "medaillon", "bandeau"] as const;
export type CoverStyle = (typeof COVER_STYLES)[number];

/** Le même livre garde toujours le même modèle (choisi à partir du titre et du prénom). */
export function coverStyleOf(title: string, child: string): CoverStyle {
  let h = 7;
  for (const ch of `${title}|${child}`) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COVER_STYLES[h % COVER_STYLES.length];
}

/** Ce que le dessinateur doit prévoir pour chaque modèle de couverture. */
export const COVER_FRAMING: Record<CoverStyle, string> = {
  affiche: "Keep the lower third calm and simple (soft ground, water or path) because the title is printed there; the hero stands in the upper two thirds.",
  bandeau: "Keep the top third calm open sky because a title band covers it; the hero is in the lower two thirds.",
  cadre: "The hero is large and centred, the whole scene fits inside the frame, no empty space reserved.",
  arche: "Tall centred composition: the hero in the middle, framed by trees or arches, the scene reads well inside an arch shape.",
  medaillon: "Close, warm, centred portrait-like composition: the hero's face and upper body in the centre, the world around in a soft circle.",
};
