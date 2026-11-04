import { MODULE_ID, applyTheme, displayName, portraitOf } from "./util.js";

/**
 * Annonce de changement de tour : bandeau au centre de l'écran et/ou son.
 * Appelé sur chaque client par le hook updateCombat ; chacun décide selon ses réglages.
 */
export function announceTurn(combat, changed) {
  try {
    if (!combat.started || combat.id !== game.combat?.id) return;
    if (!("turn" in changed) && !("round" in changed)) return;

    const combatant = combat.combatant;
    if (!combatant) return;
    if (!game.user.isGM && !combatant.visible) return;
    // Un combattant surpris saute son tour du premier round : pas d'annonce.
    if (combat.round <= 1 && combatant.getFlag(MODULE_ID, "surprised")) return;

    const mine = !game.user.isGM && combatant.isOwner;
    const banner = game.settings.get(MODULE_ID, "announce");
    const sound = game.settings.get(MODULE_ID, "sound");

    if (banner === "all" || (banner === "mine" && mine)) showBanner(combatant, mine);
    if (sound === "all" || (sound === "mine" && mine)) playSound(combatant.actor?.getFlag(MODULE_ID, "jingle"));
  } catch (err) {
    console.warn("carrousel-combat | annonce du tour impossible", err);
  }
}

/**
 * La caméra de la scène suit le jeton qui commence son tour (réglage « cameraFollow »).
 */
export function followTurn(combat, changed) {
  try {
    const mode = game.settings.get(MODULE_ID, "cameraFollow");
    if (mode === "off") return;
    if (!combat.started || combat.id !== game.combat?.id) return;
    if (!("turn" in changed) && !("round" in changed)) return;
    if (!canvas?.ready || combat.scene?.id !== canvas.scene?.id) return;

    const combatant = combat.combatant;
    const token = combatant?.token?.object;
    if (!token) return;
    if (mode === "mine" && (game.user.isGM || !combatant.isOwner)) return;
    if (!token.isVisible && !game.user.isGM) return;

    canvas.animatePan({ x: token.center.x, y: token.center.y, duration: 500 });
  } catch (err) {
    console.warn("carrousel-combat | suivi caméra impossible", err);
  }
}

/**
 * Sélectionne le jeton qui commence son tour : Token Action HUD (ou tout autre HUD d'actions)
 * s'ouvre alors directement sur ses actions.
 */
export function selectTurnToken(combat, changed) {
  try {
    const mode = game.settings.get(MODULE_ID, "autoSelect");
    if (mode === "off") return;
    if (!combat.started || combat.id !== game.combat?.id) return;
    if (!("turn" in changed) && !("round" in changed)) return;
    if (!canvas?.ready || combat.scene?.id !== canvas.scene?.id) return;

    const combatant = combat.combatant;
    const token = combatant?.token?.object;
    if (!token) return;
    if (combat.round <= 1 && combatant.getFlag(MODULE_ID, "surprised")) return;
    if (mode === "mine" && (game.user.isGM || !combatant.isOwner)) return;
    if (mode === "all" && !game.user.isGM && !combatant.isOwner) return;
    if (!token.isVisible && !game.user.isGM) return;

    token.control({ releaseOthers: true });
  } catch (err) {
    console.warn("carrousel-combat | sélection du jeton impossible", err);
  }
}

function showBanner(combatant, mine) {
  document.querySelector(".cc-banner")?.remove();

  const banner = document.createElement("div");
  banner.className = "cc-banner cc-themed" + (game.settings.get(MODULE_ID, "streamMode") ? " cc-stream-banner" : "");
  applyTheme(banner);

  const portrait = document.createElement("div");
  portrait.className = "cc-banner-portrait";
  portrait.style.backgroundImage = `url("${portraitOf(combatant)}")`;

  const text = document.createElement("div");
  text.className = "cc-banner-text";
  const small = document.createElement("small");
  small.textContent = game.i18n.localize(mine ? "CARROUSEL.yourTurn" : "CARROUSEL.turnOf");
  const name = document.createElement("strong");
  name.textContent = displayName(combatant);
  text.append(small, name);

  banner.append(portrait, text);
  document.body.append(banner);
  setTimeout(() => banner.remove(), 2400);
}

function playSound(jingle) {
  const src = jingle || game.settings.get(MODULE_ID, "soundPath") || "sounds/notify.wav";
  foundry.audio.AudioHelper.play({ src, volume: jingle ? 0.8 : 0.6, autoplay: true, loop: false }, false);
}
