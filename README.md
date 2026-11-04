<p align="center"><img src="images/banniere.png" alt="Carrousel de Combat — l'initiative en cartes, avec un thème pour chaque monde" width="100%"></p>

# Carrousel de Combat

Un carrousel de cartes pour suivre l'initiative dans **Foundry VTT** (v13 / v14). Une carte par combattant, un thème qui s'adapte au monde, et tout ce qu'il faut sous la main pendant un combat : PV, actions, états, jets contre la mort, chronomètre, journal…

Conçu pour passer d'un monde **D&D 5e** à un monde **L'Appel de Cthulhu 7e** sans rien reconfigurer : le thème et les informations affichées suivent le système du monde.

<p align="center"><img src="images/apercu-fantasy.png" alt="Le carrousel dans un monde D&D 5e, thème Fantasy cuir et or" width="100%"></p>
<p align="center"><img src="images/apercu-coc.png" alt="Le carrousel dans un monde L'Appel de Cthulhu, thème Années 20" width="100%"></p>

> Les captures de ce dépôt sont des illustrations produites avec le vrai code et les vrais styles du module ; les personnages et leurs portraits sont fictifs.

## Installer

Dans Foundry : *Modules complémentaires* › *Installer un module* › coller le lien du **manifeste** :

```
https://github.com/magisterphamtom/carrousel-combat/releases/latest/download/module.json
```

Compatible Foundry **v13 et v14**. Systèmes pris en charge en détail : **D&D 5e** et **L'Appel de Cthulhu 7e** ; tout autre système fonctionne avec la barre 1 du jeton (et on peut [ajouter un système](#ajouter-un-système)).

## Ce que ça fait

### Suivre le combat d'un coup d'œil

- **Une carte par combattant** : portrait, nom, initiative, barre de PV, statistiques du système, effets actifs.
- **Le combattant actif saute aux yeux** : carte agrandie, halo qui pulse, ruban « À jouer », et une pastille « Prochain » sur le suivant. Quand c'est le tour d'un joueur, son cadre s'illumine et « À toi de jouer ! » clignote.
- **Annonce du tour** : bandeau au centre de l'écran et son, réglables par joueur. Le carrousel ramène la carte active dans la vue, et la caméra peut suivre le jeton.
- **Initiative à lancer** : tant qu'un personnage n'a pas lancé son initiative, un gros dé pulse sur son portrait, qui flashe en rouge. Boutons « Tout lancer » et « Lancer mon initiative » en tête.
- **Pastilles d'actions** (action, bonus, réaction en D&D ; action, esquive / riposte en CoC7), remises à zéro au début du tour.
- **Dégâts et soins** : la carte tremble et flashe en rouge (en vert pour un soin), avec le chiffre qui s'envole.
- **Déplaçable, zoomable, compact** : on glisse l'en-tête où l'on veut, loupe − / + ou Ctrl + molette (50 % à 200 %), mode ruban pour les gros combats.

### Des thèmes pour chaque monde

Le thème est un réglage de **monde** (« Automatique » : Fantasy pour D&D, Années 20 pour CoC7).

<p align="center"><img src="images/themes.png" alt="Six des quinze thèmes : Fantasy, Parchemin, Arcane, Années 20, Montagnes Hallucinées, Néon urbain" width="100%"></p>

| Univers | Thèmes |
|---|---|
| D&D 5e (fantasy) | Fantasy cuir et or · Parchemin · Sylvestre · Donjon de pierre · Arcane · Infernal |
| L'Appel de Cthulhu, historique | Années 20 (Art Déco) · New York années 20 · Montagnes Hallucinées |
| L'Appel de Cthulhu, contemporain | Enquête moderne · Dossier classifié · Néon urbain · Verre dépoli · Dossier de police |
| Neutres | Sombre · Minimal |

Une couleur d'accent personnalisée (`#rrggbb`) remplace celle du thème.

### Les utiles à la table

<p align="center"><img src="images/etats-chrono.png" alt="Jets contre la mort, états avec durée, concentration, surprise, chronomètre de tour et ennemis cachés" width="100%"></p>

- **États avec durée** : clic droit › « Ajouter un état… », on choisit l'état et un nombre de rounds. Le compteur s'affiche sur l'icône et l'état se retire tout seul au début du tour du combattant.
- **D&D 5e** : à 0 PV, les **jets contre la mort** s'affichent sur la carte (3 réussites, 3 échecs) avec un bouton pour lancer le jet ; une icône marque la **concentration**, avec un rappel « jet de CON DD x » quand le lanceur encaisse des dégâts.
- **L'Appel de Cthulhu** : icônes d'**états graves** sur la carte (blessure grave, inconscient, mourant, à terre), basculables au clic droit.
- **Round de surprise** : un combattant surpris saute son tour au premier round (le MJ connecté passe la main automatiquement).
- **Chronomètre de tour** (facultatif) : une barre se vide à chaque tour, passe au rouge dans les 10 dernières secondes, s'arrête quand le jeu est en pause, et peut passer le tour toute seule.

### Mini-fiche et journal de combat

<p align="center"><img src="images/fiche-journal.png" alt="La mini-fiche au survol d'une carte et le journal de combat du MJ" width="100%"></p>

- **Mini-fiche au survol** : l'essentiel d'un personnage sans ouvrir sa feuille (CA, initiative, vitesse, sauvegardes en D&D 5e ; SAN, PM, Chance, caractéristiques en CoC7). Elle respecte la visibilité des PV : un joueur ne voit pas la fiche d'un ennemi.
- **Journal de combat** (MJ) : dégâts, soins, états, tours et rounds, enregistrés dans le combat.
- **Token Action HUD** : au début d'un tour, le jeton est sélectionné et le HUD d'actions s'ouvre dessus.

### Pour le stream

- **Jingle par personnage** : clic droit › « Jingle de ce personnage… », un son joué à chaque début de tour.
- **Mystère sur les ennemis** : initiative (ou même identité) cachée aux joueurs jusqu'au premier tour de l'ennemi.
- **Vue spectateur** : réglage local, affichage en lecture seule avec annonce agrandie, pensé pour un compte « Stream » capturé dans OBS.

### Le MJ garde la main sur tout

Au survol d'une carte (invisible pour les joueurs) : passer le tour ou donner la main à n'importe qui, lancer / relancer l'initiative, corriger l'initiative d'un clic, mettre KO, masquer aux joueurs, retirer du combat. **PV d'un clic** : cliquer sur la barre, puis `-5` (dégâts), `+3` (soins) ou `20` (valeur exacte). Bouton **Terminer** pour clore le combat.

Côté joueurs : « Joueur suivant » / « Fin du tour ». Le MJ choisit si tout joueur peut passer la main ou seulement le joueur actif.

## Raccourcis (modifiables)

| Action | Touches |
|---|---|
| Tour suivant / fin du tour | pavé num. `+` ou Alt + N |
| Tour précédent (MJ) | pavé num. `-` ou Alt + P |
| Afficher / masquer | Alt + pavé num. 0 |

Ces touches sont les mêmes en AZERTY et en QWERTY. Maj + clic sur une carte cible le jeton ; un clic simple le sélectionne et recentre la vue.

## Systèmes pris en charge

| Système | PV | Informations affichées |
|---|---|---|
| D&D 5e (`dnd5e`) | `system.attributes.hp` | CA, jets contre la mort, concentration |
| L'Appel de Cthulhu 7e (`CoC7`) | `system.attribs.hp` | SAN, PM, états graves |
| Autres | Barre 1 du jeton | — |

### Ajouter un système

Depuis un autre module ou une macro, au chargement :

```js
game.modules.get("carrousel-combat").api.registerAdapter("monsysteme", (actor) => ({
  hp: { value: actor.system.pv.value, max: actor.system.pv.max },
  stats: [{ icon: "fa-solid fa-shield", label: "Armure", value: actor.system.armure }]
}));
```

### Créer son propre thème

Dans `styles/carousel.css`, copier un bloc `.cc-themed[data-cc-theme="…"]` et changer les variables `--cc-*` (couleurs, police, bordures, coins). Ajouter ensuite le nom dans `scripts/main.js` (réglage `theme`) et dans `lang/*.json`.

## Réglages

- **Joueurs** (personnels) : activer, position, taille des cartes, zoom, effets de dégâts, annonce du tour et son, suivi de la caméra, sélection du jeton du tour, mini-fiche, vue spectateur.
- **MJ** (monde) : thème, couleur d'accent, chronomètre de tour, qui peut passer au suivant, visibilité des PV, mystère sur les ennemis, masquer les noms des ennemis.

## Transparence

Les idées, la conception, les choix et les tests sont ceux de **magisterphamtom** ; le code est écrit avec l'assistance de l'IA **Claude** (Anthropic).

Une question, un bug ? Ouvrez une *issue* sur ce dépôt.

## Licence

MIT.
