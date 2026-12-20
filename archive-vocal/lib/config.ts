// Les valeurs à changer facilement : prix, délai, conditions.

export const BRAND = "Melostudio";

/** Délai annoncé au client (à confirmer). */
export const DELIVERY = "3 à 5 jours";

export type PlanId = "express" | "histoire" | "premium";

export type Plan = {
  id: PlanId;
  name: string;
  price: number;
  length: string;
  pitch: string;
  badge?: string;
  perks: string[];
};

export const PLANS: Plan[] = [
  {
    id: "express",
    name: "Express",
    price: 15,
    length: "30 secondes",
    pitch: "L’essentiel de votre amour, prêt à partager en statut.",
    perks: [
      "Scènes animées à partir de vos 2 photos",
      "Musique douce et vos prénoms mis en scène",
      "Format vertical HD prêt pour WhatsApp",
    ],
  },
  {
    id: "histoire",
    name: "Histoire",
    price: 30,
    length: "90 secondes",
    badge: "Recommandé",
    pitch: "Revivez votre rencontre, du premier regard jusqu’à aujourd’hui.",
    perks: [
      "Votre histoire racontée dans vos propres mots",
      "Plusieurs scènes riches avec ambiance musicale",
      "Idéal pour une surprise, une dot ou un anniversaire",
    ],
  },
  {
    id: "premium",
    name: "Premium",
    price: 50,
    length: "Jusqu’à 3 min",
    badge: "Mini-film",
    pitch: "Votre vrai court-métrage romantique, rempli de détails.",
    perks: [
      "Récit complet avec tous vos souvenirs marquants",
      "Message final dédié à votre partenaire",
      "Passage prioritaire dans la file d’attente",
    ],
  },
];

export const STORY_MIN = 40;
export const STORY_MAX = 3000;

/** Durée du vocal, en secondes. */
export const VOICE_MIN_SECONDS = 5;
export const VOICE_MAX_SECONDS = 5 * 60;

/** Conditions affichées avant l'envoi. Texte provisoire, à faire relire. */
export const CONDITIONS = [
  "La vidéo est créée avec l'aide de l'intelligence artificielle : les visages peuvent différer légèrement de la réalité.",
  "Vous confirmez que les personnes sur les photos sont d'accord. Pas de photos d'enfants, pas de contenu choquant.",
  "Vos photos, votre voix et votre histoire servent uniquement à créer votre vidéo et ne sont pas publiées sans votre accord. Le vocal peut être transcrit par un service automatique.",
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
