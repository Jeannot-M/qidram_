// Les valeurs à changer facilement : prix, délai, conditions.

export const BRAND = "Qidram";

/** Numéro WhatsApp, réglé dans .env.local (NEXT_PUBLIC_WHATSAPP). Vide = pas de bouton sur l'accueil. */
export const WHATSAPP = (process.env.NEXT_PUBLIC_WHATSAPP ?? "").replace(/\D/g, "");

/** Délai annoncé au client (à confirmer). */
export const DELIVERY = "24 à 48 heures";

/** Le client choisit sa durée. Changez les prix ici, ils suivent partout. */
export const MIN_SECONDS = 60;
export const MAX_SECONDS = 300;
export const BASE_PRICE = 15; // USD pour la première minute
export const STEP_SECONDS = 30;
export const STEP_PRICE = 5; // USD par tranche en plus

export const priceFor = (seconds: number) => BASE_PRICE + ((seconds - MIN_SECONDS) / STEP_SECONDS) * STEP_PRICE;

/** À quoi s'attendre à chaque palier. Une ligne par tranche de 30 secondes, de 1 à 5 minutes. */
export const MOMENTS: Record<number, { title: string; text: string }> = {
  60: { title: "L’essentiel", text: "Votre rencontre, en quelques belles images." },
  90: { title: "Votre rencontre", text: "Le lieu, le premier regard, les premiers mots." },
  120: { title: "Notre conseil", text: "La rencontre, puis vos plus beaux souvenirs." },
  150: { title: "Votre amour qui grandit", text: "On prend le temps de raconter la suite." },
  180: { title: "Toute l’histoire", text: "Du premier jour jusqu’à aujourd’hui." },
  210: { title: "Les petits détails", text: "Ces moments que vous seuls connaissez." },
  240: { title: "Un vrai petit film", text: "De grandes scènes, à regarder en famille." },
  270: { title: "Un film complet", text: "Chaque étape de votre amour a sa scène." },
  300: { title: "Le grand film", text: "Votre histoire, sans rien laisser de côté." },
};

/** 60 → « 1 min », 90 → « 1 min 30 ». */
export function lengthLabel(seconds: number): string {
  const min = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (!min) return `${rest} secondes`;
  return rest ? `${min} min ${rest}` : `${min} min`;
}

/** Anciens packs : seulement pour afficher les commandes passées avant la durée libre. */
export type OldPlan = "express" | "histoire" | "premium";
const OLD_PLANS: Record<OldPlan, string> = { express: "30 secondes", histoire: "1 min 30", premium: "3 min" };

export const orderLength = (o: { seconds?: number; plan?: OldPlan }) =>
  o.seconds ? lengthLabel(o.seconds) : o.plan ? OLD_PLANS[o.plan] : "";

export const STORY_MIN = 40;
export const STORY_MAX = 3000;
/** Le dossier complet d'une commande de film (toutes les réponses étiquetées) : assez large pour ne jamais couper la fin. */
export const DOSSIER_MAX = 9000;

/** Conditions affichées avant l'envoi. Texte provisoire, à faire relire. */
export const CONDITIONS = [
  "La vidéo est créée avec l'aide de l'intelligence artificielle : les visages peuvent différer légèrement de la réalité.",
  "Vous confirmez que les personnes sur les photos sont d'accord. Pas de photos d'enfants, pas de contenu choquant.",
  "Vos photos et votre histoire servent uniquement à créer votre vidéo et ne sont pas publiées sans votre accord.",
  `Après le paiement, vous êtes placé dans la file d'attente. Délai habituel : ${DELIVERY}.`,
  "Si nous ne pouvons pas créer votre vidéo, vous êtes remboursé.",
];

/**
 * Vos vidéos d'exemple. Tant que la liste est vide, rien ne s'affiche.
 * Pour ajouter une vidéo :
 *   1. mettez la vidéo (verticale, MP4, légère) et une image dans public/exemples/
 *   2. ajoutez une ligne ici, par exemple :
 *      { title: "Prénom et Prénom", video: "/exemples/film1.mp4", poster: "/exemples/film1.jpg", quote: "Leur avis" },
 * Uniquement de vrais clients, avec leur accord. `quote` est facultatif.
 */
export type Example = { title: string; video: string; poster: string; quote?: string };
export const EXAMPLES: Example[] = [];

/** Le format du film, choisi par le couple selon l'endroit où il sera montré. */
export const VIDEO_FORMATS = {
  "16:9": { label: "Horizontal 16:9", where: "Horizontal", hint: "L’image est large, comme un écran de télévision." },
  "9:16": { label: "Vertical 9:16", where: "Vertical", hint: "L’image est haute, comme l’écran d’un téléphone." },
  "1:1": { label: "Carré 1:1", where: "Carré", hint: "L’image est aussi large que haute." },
} as const;
export type VideoFormat = keyof typeof VIDEO_FORMATS;
export const isVideoFormat = (v: unknown): v is VideoFormat => typeof v === "string" && v in VIDEO_FORMATS;
