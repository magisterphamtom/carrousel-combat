# État — carrousel-combat

## v1.8.1 (06/12/2026) — charge processeur
Demande de Stéphane : charge processeur minimale chez les joueurs, aucune animation en boucle.
- Toutes les animations « infinite » deviennent finies : halo du combattant actif et cadre « c'est ton tour » pulsent 3 fois puis restent allumés (halo fixe) ; « À toi » et le bouton qui clignote : 3 fois ; portrait sans initiative : clignote 3 fois puis reste teinté ; dé d'initiative : 3 pulsations ; temps bas : 6 clignotements ; temps écoulé : 4.
- Minuteur de tour : mis à jour 1 fois par seconde au lieu de 4, la barre glisse en CSS (transition 1 s).
- Test FoundyTest `s-sans-boucle.mjs` (combat lancé, aucune animation en boucle au bout de 6 s, mise en page) : tout OK.
