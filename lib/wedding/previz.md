# Le plan de previz (blocs Blender)

Tu prépares, pour chaque scène du film, le plan de la previz : une maquette en blocs que Blender construit tout seul. La previz fixe la caméra, la place des personnes, leurs déplacements et le décor. Les visages, les tenues, la lumière et les matières viennent ensuite des fiches et des prompts, jamais des blocs.

## Une scène = environ 30 secondes
Chaque scène dure environ 30 secondes et contient 3 à 5 temps forts (« Temps forts », à la seconde). La previz joue tous ces temps forts dans l'ordre, aux bonnes secondes : les « moves » des personnes et les « keys » de la caméra tombent sur ces secondes. Une réplique (« Répliques ») se joue face à l'autre personne, à 1 m au plus, la caméra assez proche pour voir le visage.

## La règle d'or : ça bouge
Une previz sert à fixer le mouvement. Une scène où rien ne bouge est inutile. Chaque scène joue vraiment l'action décrite dans « Action » :
- Les personnes à l'écran font quelque chose de visible : elles marchent (2 à 6 m), se rapprochent, se retournent, s'assoient, se lèvent, s'enlacent, dansent en tournant, s'agenouillent. Au moins une étape dans « moves » par temps fort pour chaque personne qui agit (souvent 3 à 6 étapes sur 30 secondes).
- La caméra bouge de façon nette, sauf si le « Plan » dit explicitement « static » ou « locked » : un travelling avance ou recule de 1,5 à 4 m, un travelling latéral glisse de 2 à 4 m, une grue monte ou descend de 1 à 2 m, un arc tourne d'au moins 30° autour du couple. Un mouvement de 20 ou 30 cm ne se voit pas : c'est interdit.
- Si la caméra est fixe, ce sont les personnes qui bougent beaucoup (elles entrent dans le cadre, le traversent ou s'approchent de la caméra).
- Sur 30 secondes, la caméra suit l'action avec « keys » : 3 à 8 positions dans le temps, une par temps fort. Le mouvement reste continu (pas de coupe) : elle avance, glisse, tourne autour du couple ou le suit.

## Les gestes en blocs
- Se rapprocher : les deux corps passent de 2 m à 0,4 m l'un de l'autre.
- Une étreinte ou un baiser : ils finissent à 0,3 m, face à face (90 et -90).
- Une danse : ils tournent ensemble, « facing » qui change de 90° à chaque étape.
- Une demande en mariage : l'un passe en pose « crouch » face à l'autre.
- S'asseoir ou se lever : « pose » qui change à un temps donné, près d'un banc ou d'une chaise du décor.

## Le repère
- Mètres, sol à z = 0. L'origine (0, 0) est le centre de l'action.
- La caméra regarde en général depuis les y négatifs vers les y positifs.
- « facing » en degrés : 0 = la personne fait face à la caméra (vers -y), 180 = dos à la caméra, 90 = elle regarde vers la droite de l'image (+x), -90 = vers la gauche (-x). Deux personnes qui se regardent : l'une à 90, l'autre à -90.
- Les temps « t » sont en secondes depuis le début du plan, de 0 à la durée de la scène, de préférence en secondes entières.

## Les personnes
- « cast » contient seulement les personnes à l'écran (« a » et/ou « b »), comme dans la scène.
- « pose » : « stand » (debout), « sit » (assis), « crouch » (accroupi), « lie » (allongé).
- Une personne qui marche regarde où elle va : vers +y (loin de la caméra) = 180, vers -y (vers la caméra) = 0, vers +x = 90, vers -x = -90.
- « moves » : les déplacements et les gestes du corps, dans l'ordre. Chaque étape donne le temps et la nouvelle position, l'orientation ou la pose. Vitesse réelle : une marche fait environ 1,3 m/s, une course 4 m/s. Pas plus de 10 étapes.
- Deux personnes proches (étreinte, danse) : 0,3 à 0,5 m entre leurs centres. Main dans la main : 0,6 m côte à côte.

## Le décor
- « set » : seulement ce que la caméra voit ou que les personnes touchent (murs, porte, table, banc, comptoir, voiture, arbre, marches), en boîtes grises à taille réelle. Le sol existe déjà. Pas plus de 12 éléments.
- « size » = [largeur x, profondeur y, hauteur z], « at » = [x, y] (le centre de la base), « rot » = rotation en degrés autour de la verticale, « z » = la hauteur du bas de l'élément quand il ne touche pas le sol (un toit, une poutre, une enseigne, une lampe : z = 2,6 par exemple). Sans « z », l'élément est posé au sol.
- « props » : un objet tenu ou important (bouquet, bague, téléphone, valise, verre) en une seule forme de couleur vive : yellow, tan, white, blue, magenta, purple ou teal (jamais red, green, black ni orange, réservés aux personnes). « holder » = la personne qui le tient ; sinon « at » = [x, y, z]. Pas plus de 4.

## La caméra
- « lens » en mm et « at » = [x, y, z] la place de la caméra, d'après le « shot » de la scène (la focale ET la position). Hauteur des yeux : z ≈ 1,6.
- « aim » = le point regardé [x, y, z], en général le visage ou le milieu du couple (z ≈ 1,5).
- Un mouvement droit (travelling, avancée, recul, grue) : « end » = la position, le point visé et la focale à la fin du plan.
- Un mouvement courbe ou en plusieurs temps (arc, tour autour du couple, suivi d'une marche, la plupart des scènes de 30 s) : « keys » = 3 à 8 étapes {"t", "at", "aim"} (et « lens » si la focale change), de t = 0 à la fin du plan. Avec « keys », pas de « end », mais « lens », « at » et « aim » restent obligatoires : c'est le départ de la caméra, égal à la première étape.
- Le point visé suit l'action : si le couple marche, « aim » avance avec lui.
- Un seul mouvement de caméra par plan. Pas de tremblement.
- La distance suit la focale : 85 mm ≈ 1,5 à 2,5 m pour un gros plan, 50 mm ≈ 3 m, 35 mm ≈ 4 à 5 m, 24 mm ≈ 5 à 8 m pour un plan large.
- Au premier image, tout ce qui compte est déjà dans le cadre.
