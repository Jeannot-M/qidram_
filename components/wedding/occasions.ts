// Les occasions d'un film Qidram et les questions propres à chacune.
// Chaque occasion pose seulement ce qu'il faut pour écrire SON film : on ne raconte pas
// une dot comme une demande en mariage, ni un anniversaire comme un mariage.

import type { IconName } from "./icons";

export type Ctx = {
  a: string;
  b: string;
  ans: Record<string, string>;
};
type Text = string | ((c: Ctx) => string);

export type Option = {
  id: string;
  label: string;
  other?: boolean;
  how?: string;
  icon?: IconName;
  note?: string;
};

export type Question = {
  id: string;
  /** Comment la réponse apparaît dans le dossier envoyé au studio. */
  label: string;
  kind: "choice" | "text" | "short";
  title: Text;
  sub?: Text;
  options?: (c: Ctx) => Option[];
  placeholder?: Text;
  ideas?: string[];
  /** Nombre de caractères minimum ; 0 ou absent = question facultative. */
  min?: number;
  /** La question n'apparaît que si cette condition est vraie (ex. seulement pour une demande en mariage). */
  when?: (c: Ctx) => boolean;
};

export type Occasion = {
  id: string;
  label: string;
  hint: string;
  icon: IconName;
  questions: Question[];
};

export const read = (t: Text | undefined, c: Ctx) => (typeof t === "function" ? t(c) : (t ?? ""));

/** Où ils se sont croisés. Chaque lieu donne un exemple qui guide sans imposer. */
export const PLACES: Option[] = [
  {
    id: "universite",
    icon: "cap",
    label: "À l’université ou à l’école",
    how: "En 2019, dans l’amphi de droit. Elle cherchait une place, je lui ai gardé la mienne. Après le cours, je lui ai demandé ses notes…",
  },
  {
    id: "eglise",
    icon: "church",
    label: "À l’église",
    how: "À la chorale, un dimanche. Il chantait à côté de moi, un peu faux. On a ri, et après le culte il m’a raccompagnée…",
  },
  {
    id: "travail",
    icon: "case",
    label: "Au travail",
    how: "C’était mon premier jour au bureau. Il m’a montré la cantine. Le lendemain, il m’attendait avec deux cafés…",
  },
  {
    id: "amis",
    icon: "friends",
    label: "Par des amis",
    how: "Au mariage d’un ami, en 2020. On était assis à la même table. Elle a refusé de danser avec moi, puis elle est revenue…",
  },
  {
    id: "quartier",
    icon: "street",
    label: "Dans le quartier",
    how: "Dans notre avenue, à Bandal. Je passais devant chez elle chaque matin. Un jour, il a plu et je lui ai prêté mon parapluie…",
  },
  {
    id: "reseaux",
    icon: "chat",
    label: "Sur les réseaux",
    how: "Sur Facebook, en 2020. Il a commenté une de mes photos. On s’est écrit pendant trois mois avant de se voir…",
  },
  {
    id: "ailleurs",
    icon: "pin",
    label: "Ailleurs",
    other: true,
  },
];

const howFor = (c: Ctx) => PLACES.find((p) => p.id === c.ans.place)?.how ?? "Le jour, l’endroit, qui a parlé en premier… Racontez simplement.";

/** Celui ou celle qui reçoit le film, selon la réponse « qui offre ». Vide si le couple se l'offre. */
export const to = (c: Ctx) => (c.ans.giver === "a" ? c.b : c.ans.giver === "b" ? c.a : "");
/** « pour Dorcas » ou « pour vous deux ». */
const forWhom = (c: Ctx) => (to(c) ? `pour ${to(c)}` : "pour vous deux");

/** Le prénom de celui ou celle qui reçoit la déclaration. */
const them = (c: Ctx) => to(c) || c.b;
/** Vrai si l'intention choisie est celle-ci. */
const is = (intent: string) => (c: Ctx) => c.ans.intent === intent;

/** Qui offre le film : il change toutes les phrases adressées à l'autre. */
const giver = (both = true): Question => ({
  id: "giver",
  label: "Qui offre le film",
  kind: "choice",
  title: "Qui offre ce film ?",
  sub: "Pour savoir à qui il s’adresse.",
  options: (c) => [
    {
      id: "a",
      icon: "gift",
      label: `${c.a} l’offre à ${c.b}`,
    },
    {
      id: "b",
      icon: "gift",
      label: `${c.b} l’offre à ${c.a}`,
    },
    ...(both
      ? [
          {
            id: "both",
            icon: "couple" as const,
            label: "Nous nous l’offrons à deux",
          },
        ]
      : []),
  ],
});

/** Les deux questions de la rencontre, communes à presque toutes les occasions. */
const place: Question = {
  id: "place",
  label: "Où ils se sont rencontrés",
  kind: "choice",
  title: "Où vous êtes-vous rencontrés ?",
  sub: "Touchez la bonne réponse.",
  options: () => PLACES,
};
const meet = (min = 40): Question => ({
  id: "meet",
  label: "Leur rencontre",
  kind: "text",
  title: "Comment ça s’est passé ?",
  sub: "Racontez-nous tout : le jour, qui a parlé en premier, ce que vous avez dit et ressenti.",
  placeholder: howFor,
  min,
});

export const OCCASIONS: Occasion[] = [
  {
    id: "mariage",
    label: "Notre mariage",
    hint: "Le film projeté le jour J, devant vos invités.",
    icon: "rings",
    questions: [
      place,
      meet(),
      {
        id: "proposal",
        label: "La demande en mariage",
        kind: "text",
        title: "Et la demande en mariage ?",
        sub: "Où, comment, qui a pleuré… Elle aura sa scène dans le film.",
        placeholder: "Il m’a emmenée dîner au bord du fleuve. Au dessert, il s’est mis à genoux, et tout le restaurant a applaudi…",
        min: 20,
      },
      {
        id: "date",
        label: "Le mariage",
        kind: "short",
        title: "Quand et où a lieu le mariage ?",
        sub: "Nous l’écrirons à la fin du film.",
        placeholder: "Le 14 février 2027, à Kinshasa",
        min: 4,
      },
      {
        id: "ending",
        label: "Le mot de la fin pour les invités",
        kind: "short",
        title: "Un mot pour vos invités, à la fin du film ?",
        sub: "Il s’affichera sur la dernière image, devant toute la salle.",
        placeholder: "Merci d’être là pour nous aujourd’hui.",
        min: 3,
      },
    ],
  },
  {
    id: "dot",
    label: "Notre dot ou nos fiançailles",
    hint: "Pour la cérémonie, devant les deux familles.",
    icon: "families",
    questions: [
      place,
      meet(),
      {
        id: "sure",
        label: "Le jour où il/elle a su",
        kind: "text",
        title: "Quand avez-vous su que c’était la bonne personne ?",
        sub: "Un moment, une parole, un geste.",
        placeholder: "Quand j’étais malade, elle a traversé toute la ville sous la pluie pour m’apporter à manger…",
        min: 20,
      },
      {
        id: "families",
        label: "La rencontre des familles",
        kind: "text",
        title: "Comment vos familles se sont-elles rencontrées ?",
        sub: "La première visite, les présentations, un oncle qui a beaucoup parlé…",
        placeholder: "Le jour où je suis allé chez ses parents, son père ne m’a pas regardé pendant une heure. Puis sa mère a servi le pondu…",
        min: 20,
      },
      {
        id: "date",
        label: "La cérémonie",
        kind: "short",
        title: "Quand a lieu la cérémonie ?",
        sub: "Nous l’écrirons à la fin du film.",
        placeholder: "Le 6 décembre 2026, à Matadi",
        min: 4,
      },
      {
        id: "ending",
        label: "Le mot de la fin pour les familles",
        kind: "short",
        title: "Un mot pour vos familles, à la fin du film ?",
        sub: "Il s’affichera sur la dernière image : un merci, une bénédiction, une promesse.",
        placeholder: "Merci à nos deux familles de nous unir aujourd’hui.",
        min: 3,
      },
    ],
  },
  {
    id: "anniv-mariage",
    label: "Notre anniversaire de mariage",
    hint: "Pour fêter vos années ensemble.",
    icon: "toast",
    questions: [
      giver(),
      {
        id: "years",
        label: "Années de mariage",
        kind: "choice",
        title: "Combien d’années de mariage fêtez-vous ?",
        sub: "Le film s’ouvrira sur ce chiffre, en grand.",
        options: () => [
          {
            id: "1 an",
            label: "1 an",
          },
          {
            id: "5 ans",
            label: "5 ans",
          },
          {
            id: "10 ans",
            label: "10 ans",
          },
          {
            id: "15 ans",
            label: "15 ans",
          },
          {
            id: "20 ans",
            label: "20 ans",
          },
          {
            id: "25 ans",
            label: "25 ans",
          },
          {
            id: "autre",
            label: "Un autre nombre",
            other: true,
          },
        ],
      },
      {
        id: "wedding",
        label: "Le jour du mariage",
        kind: "text",
        title: "Racontez-nous le jour de votre mariage",
        sub: "Où c’était, qui était là, le moment qui vous a le plus marqués.",
        placeholder: "C’était à la paroisse Saint-Joseph, il pleuvait. Ma robe était trempée, mais il m’a dit que je n’avais jamais été aussi belle…",
        min: 40,
      },
      {
        id: "journey",
        label: "Ce qu’ils ont construit depuis",
        kind: "text",
        title: "Qu’avez-vous construit ensemble depuis ?",
        sub: "Les enfants, une maison, une épreuve traversée… Le film le racontera avec pudeur.",
        ideas: ["Nos enfants", "Notre maison", "Une épreuve traversée ensemble", "Un voyage"],
        placeholder: "Trois enfants, Grâce, Daniel et la petite Ruth. Les années difficiles à Lubumbashi, puis notre maison…",
        min: 20,
      },
      {
        ...place,
        title: "Et votre toute première rencontre, c’était où ?",
      },
      {
        ...meet(0),
        title: "Racontez-nous ce premier jour",
        sub: "En quelques mots, si vous voulez : le film commencera par là.",
      },
      {
        id: "ending",
        label: "Le message de la fin",
        kind: "short",
        title: (c) => (to(c) ? `Votre message pour ${to(c)}, à la fin du film ?` : "Votre message, à la fin du film ?"),
        sub: "Il s’affichera en grand sur la dernière image.",
        placeholder: "Dix ans, et je te choisirais encore.",
        min: 3,
      },
    ],
  },
  {
    id: "declaration",
    label: "Une déclaration ou une demande",
    hint: "Une surprise pour la personne que vous aimez.",
    icon: "letter",
    // Chaque intention a son propre fil : une demande raconte le couple et l'avenir,
    // un merci raconte ce que l'autre a fait, un pardon raconte ce qui s'est passé.
    questions: [
      giver(false),
      {
        id: "intent",
        label: "Ce que le film doit dire",
        kind: "choice",
        title: (c) => `Que voulez-vous dire à ${them(c)} ?`,
        sub: "Tout le film sera construit autour de ce message.",
        options: (c) => [
          {
            id: "amour",
            icon: "heart",
            label: "Lui déclarer mon amour",
          },
          {
            id: "demande",
            icon: "rings",
            label: `Demander ${them(c)} en mariage`,
          },
          {
            id: "merci",
            icon: "gift",
            label: "Lui dire merci",
          },
          {
            id: "pardon",
            icon: "letter",
            label: "Lui demander pardon",
          },
        ],
      },

      /* Déclarer son amour : comment on s'est connus, le moment où on l'a compris, ce qu'on aime. */
      {
        ...place,
        title: (c) => `Où avez-vous connu ${them(c)} ?`,
        when: is("amour"),
      },
      {
        ...meet(30),
        title: "Comment ça s’est passé ?",
        sub: "La première fois que vous vous êtes vus : le jour, l’endroit, ce qui vous a frappé.",
        when: is("amour"),
      },
      {
        id: "felt",
        label: "Le moment où il/elle a compris",
        kind: "text",
        title: "À quel moment avez-vous compris que vous l’aimiez ?",
        sub: "Un regard, une parole, un jour précis. Ce sera le cœur du film.",
        placeholder: "Le soir où elle m’a raccompagné jusqu’au taxi sous la pluie. Je me suis retourné, elle était encore là…",
        min: 30,
        when: is("amour"),
      },

      /* Demande en mariage : l'histoire du couple, le jour où on a su, l'avenir rêvé. */
      {
        ...place,
        when: is("demande"),
      },
      {
        ...meet(30),
        when: is("demande"),
      },
      {
        id: "sure",
        label: "Le jour où il/elle a su",
        kind: "text",
        title: (c) => `Quand avez-vous su que ${them(c)} était la bonne personne ?`,
        sub: "Un moment, une parole, un geste.",
        placeholder: "Quand j’étais malade, elle a traversé toute la ville pour m’apporter à manger…",
        min: 30,
        when: is("demande"),
      },
      {
        id: "future",
        label: "L’avenir rêvé ensemble",
        kind: "text",
        title: "De quel avenir rêvez-vous ensemble ?",
        sub: "Une maison, des enfants, un voyage… La fin du film s’ouvrira sur ce rêve.",
        placeholder: "Une maison avec un manguier dans la cour, et nos enfants qui courent autour…",
        min: 15,
        when: is("demande"),
      },

      /* Dire merci : pour quoi, un moment précis, depuis quand. */
      {
        id: "thanks",
        label: "Pourquoi il/elle dit merci",
        kind: "text",
        title: (c) => `Pour quoi voulez-vous dire merci à ${them(c)} ?`,
        sub: "Ce qu’elle ou il a fait pour vous, ce que vous lui devez.",
        placeholder: "Pour avoir tenu la maison pendant que je cherchais du travail, sans jamais se plaindre…",
        min: 30,
        when: is("merci"),
      },
      {
        id: "moment",
        label: "Un moment où il/elle a été là",
        kind: "text",
        title: (c) => `Un moment où ${them(c)} a été là pour vous ?`,
        sub: "Une scène précise : le film la montrera.",
        placeholder: "La nuit où mon père est parti, elle est restée assise à côté de moi jusqu’au matin…",
        min: 20,
        when: is("merci"),
      },
      {
        id: "since",
        label: "Ensemble depuis",
        kind: "short",
        title: "Depuis quand êtes-vous ensemble ?",
        sub: "Facultatif. Le film peut l’écrire au début.",
        placeholder: "Depuis 2018",
        when: is("merci"),
      },

      /* Demander pardon : ce qui s'est passé, ce qui va changer, un souvenir heureux à retrouver. */
      {
        id: "wrong",
        label: "Ce qui s’est passé",
        kind: "text",
        title: "Que s’est-il passé ?",
        sub: "Quelques mots suffisent. Le film n’en montrera rien de blessant, seulement le regret.",
        placeholder: "J’ai dit des mots durs le jour de son anniversaire, et je suis parti sans m’excuser…",
        min: 20,
        when: is("pardon"),
      },
      {
        id: "change",
        label: "Ce qui va changer",
        kind: "text",
        title: "Que voulez-vous lui promettre ?",
        sub: "Ce que vous avez compris, ce que vous allez changer.",
        placeholder: "Que je l’écouterai avant de répondre, et que je ne partirai plus sans parler…",
        min: 20,
        when: is("pardon"),
      },
      {
        id: "happy",
        label: "Un souvenir heureux à deux",
        kind: "text",
        title: "Un souvenir heureux que vous voulez lui rappeler ?",
        sub: "Le film y reviendra, pour montrer ce qui vous unit.",
        placeholder: "Notre premier voyage à Kisantu, quand on s’est perdus et qu’on a ri toute la journée…",
        when: is("pardon"),
      },

      /* Pour tous : ce qu'on aime chez l'autre, la dernière phrase, où le film sera montré. */
      {
        id: "love",
        label: "Ce qu’il/elle aime chez l’autre",
        kind: "text",
        title: (c) => `Qu’aimez-vous le plus chez ${them(c)} ?`,
        sub: "Ses gestes, ses manies, ce qu’elle ou il fait pour les autres. Ce sont ces détails qui touchent.",
        placeholder: "Sa façon de rire en fermant les yeux, et comment elle prend soin de sa petite sœur…",
        min: 30,
        when: (c) => c.ans.intent === "amour" || c.ans.intent === "demande",
      },
      {
        id: "ending",
        label: "La phrase de la fin",
        kind: "short",
        title: "La phrase qui terminera le film",
        sub: (c) => (c.ans.intent === "demande" ? "Ce sera le dernier plan, écrit en grand : votre demande." : "Ce sera le dernier plan, écrit en grand."),
        placeholder: (c) =>
          c.ans.intent === "demande"
            ? `${them(c)}, veux-tu m’épouser ?`
            : c.ans.intent === "pardon"
              ? "Pardonne-moi. Je t’aime."
              : c.ans.intent === "merci"
                ? "Merci d’être toi. Merci d’être là."
                : "Je t’aime, aujourd’hui et pour toujours.",
        min: 3,
      },
      {
        id: "reveal",
        label: "Où le film sera montré",
        kind: "short",
        title: (c) => `Où montrerez-vous ce film à ${them(c)} ?`,
        sub: "Pour bien choisir l’ambiance. Nous ne dirons rien à personne.",
        placeholder: (c) => (c.ans.intent === "demande" ? "Au restaurant, juste avant de sortir la bague…" : "À la maison, un soir, rien que nous deux…"),
      },
    ],
  },
  {
    id: "anniversaire",
    label: "Un anniversaire de naissance",
    hint: "Un cadeau pour l’anniversaire de l’un de vous.",
    icon: "cake",
    questions: [
      {
        id: "who",
        label: "C’est l’anniversaire de",
        kind: "choice",
        title: "C’est l’anniversaire de qui ?",
        options: (c) => [
          {
            id: c.b,
            label: c.b,
          },
          {
            id: c.a,
            label: c.a,
          },
        ],
      },
      {
        id: "age",
        label: "Âge fêté",
        kind: "short",
        title: (c) => `Quel âge va avoir ${c.ans.who || c.b} ?`,
        sub: "Facultatif.",
        placeholder: "30 ans",
      },
      place,
      meet(),
      {
        id: "love",
        label: "Ce qui le/la rend unique",
        kind: "text",
        title: (c) => `Qu’est-ce qui rend ${c.ans.who || c.b} unique ?`,
        sub: "Ses qualités, ses habitudes, ce qui vous fait sourire.",
        placeholder: "Il chante faux sous la douche, il n’oublie jamais l’anniversaire de personne…",
        min: 30,
      },
      {
        id: "ending",
        label: "Le message d’anniversaire",
        kind: "short",
        title: (c) => `Votre message pour ${c.ans.who || c.b}`,
        sub: "Il terminera le film.",
        placeholder: "Joyeux anniversaire, mon amour.",
        min: 3,
      },
    ],
  },
  {
    id: "histoire",
    label: "Simplement notre histoire",
    hint: "Un souvenir à garder, ou à partager.",
    icon: "book",
    questions: [
      giver(),
      place,
      meet(),
      {
        id: "memory",
        label: "Un moment inoubliable",
        kind: "text",
        title: "Un moment que vous n’oublierez jamais ?",
        sub: "Il aura sa propre scène dans le film.",
        placeholder: "Le jour où il a demandé ma main, devant toute la famille…",
        min: 30,
      },
      {
        id: "ending",
        label: "Le message de la fin",
        kind: "short",
        title: (c) => `Une phrase pour finir le film, ${forWhom(c)} ?`,
        sub: "Elle s’affichera en grand sur la dernière image. Une promesse, un merci, un rêve pour la suite…",
        placeholder: "Et ce n’est que le début.",
        min: 3,
      },
    ],
  },
];

/** Le ton du film, choisi par le client. Peu de choix, chacun bien distinct. */
/** Le rendu : on se voit vraiment (réaliste), ou en personnages animés. Le moteur suit ce choix partout. */
export const RENDERS: (Option & {
  icon: IconName;
  note: string;
  engine: "realistic" | "animated";
})[] = [
  {
    id: "realiste",
    engine: "realistic",
    icon: "camera",
    label: "Réaliste",
    note: "Comme une vraie vidéo : vous vous voyez vraiment, avec vos vrais visages.",
  },
  {
    id: "anime",
    engine: "animated",
    icon: "wand",
    label: "Animé",
    note: "Comme un film d’animation : vous devenez les personnages, toujours reconnaissables.",
  },
];

export const STYLES: (Option & {
  icon: IconName;
  note: string;
})[] = [
  {
    id: "cinema",
    icon: "clap",
    label: "Cinématographique",
    note: "Grands plans, musique ample, comme au cinéma.",
  },
  {
    id: "romantique",
    icon: "heart",
    label: "Romantique",
    note: "Lumière douce, tendresse, regards.",
  },
  {
    id: "nostalgique",
    icon: "dusk",
    label: "Nostalgique",
    note: "Souvenirs, couleurs chaudes, émotion.",
  },
  {
    id: "joyeux",
    icon: "confetti",
    label: "Joyeux",
    note: "Rythme vif, couleurs, sourires et fête.",
  },
];

/** Les remerciements du générique : à l'africaine, on remercie à la fin. Facultatif, pour toutes les occasions. */
export const CREDITS: Question = {
  id: "credits",
  label: "Remerciements à la fin du film",
  kind: "text",
  title: "Des personnes à remercier à la fin du film ?",
  sub: "Facultatif. Leurs noms s’afficheront au générique, après la dernière image, comme à la fin d’un vrai film.",
  placeholder: "Merci à nos parents, à Maman Thérèse et Papa Jean, à la famille Mukendi, et à Patrick qui nous a présentés.",
};

/** Les questions à poser pour cette occasion, selon les réponses déjà données. Les remerciements viennent toujours en dernier. */
export function shown(occasion: Occasion | undefined, c: Ctx): Question[] {
  if (!occasion) return [];
  return [...occasion.questions, CREDITS].filter((q) => !q.when || q.when(c));
}

/** L'année en cours, pour calculer l'âge de chacun le jour de la rencontre. */
const thisYear = () => new Date().getFullYear();

/** Leurs âges aujourd'hui et le jour de la rencontre, en une ligne lisible par le studio. */
export function agesLine(c: Ctx): string {
  const ageA = Number(c.ans.age_a);
  const ageB = Number(c.ans.age_b);
  const met = Number(c.ans.met);
  if (!ageA || !ageB) return "";
  const now = `Âges aujourd’hui : ${c.a} a ${ageA} ans, ${c.b} a ${ageB} ans.`;
  if (!met) return now;
  const gap = thisYear() - met;
  const then = `Rencontre en ${met}, il y a ${gap} an${gap > 1 ? "s" : ""} : ${c.a} avait environ ${Math.max(1, ageA - gap)} ans, ${c.b} environ ${Math.max(1, ageB - gap)} ans.`;
  return `${now} ${then}`;
}

/** La réponse lisible d'une question (le libellé d'un choix, ou le texte « autre »). */
export function answerText(q: Question, c: Ctx): string {
  const v = (c.ans[q.id] ?? "").trim();
  if (q.kind !== "choice" || !v) return v;
  const opt = q.options?.(c).find((o) => o.id === v);
  if (opt?.other) return (c.ans[`${q.id}_other`] ?? "").trim();
  return opt?.label ?? v;
}

/** Le dossier écrit que le studio reçoit : l'occasion d'abord, puis chaque réponse étiquetée. */
export function storyFor(occasion: Occasion | undefined, c: Ctx): string {
  if (!occasion) return "";
  const lines = [`Occasion du film : ${occasion.label}. ${occasion.hint}`];
  const render = RENDERS.find((x) => x.id === c.ans.render);
  if (render) lines.push(`Rendu du film : ${render.label}. ${render.note}`);
  const style = STYLES.find((x) => x.id === c.ans.style);
  if (style) lines.push(`Style du film : ${style.label}. ${style.note}`);
  const ages = agesLine(c);
  if (ages) lines.push(ages);
  for (const q of shown(occasion, c)) {
    const v = answerText(q, c);
    if (v) lines.push(`${q.label} : ${v}`);
  }
  return lines.join("\n\n");
}
