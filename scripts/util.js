export const MODULE_ID = "carrousel-combat";

const SYSTEM_THEMES = { dnd5e: "fantasy", CoC7: "annees20" };

const isVideo = (src) => /\.(webm|mp4|m4v)$/i.test(src ?? "");

/** Thème effectif : le réglage, ou celui du système en mode automatique. */
export function resolveTheme() {
  const t = game.settings.get(MODULE_ID, "theme");
  if (t !== "auto") return t;
  return SYSTEM_THEMES[game.system.id] ?? "sombre";
}

/** Applique le thème (et la couleur d'accent éventuelle du monde) à un élément. */
export function applyTheme(el) {
  el.dataset.ccTheme = resolveTheme();
  const accent = String(game.settings.get(MODULE_ID, "accentColor") ?? "").trim();
  if (/^#[0-9a-f]{6}$/i.test(accent)) {
    const r = parseInt(accent.slice(1, 3), 16);
    const g = parseInt(accent.slice(3, 5), 16);
    const b = parseInt(accent.slice(5, 7), 16);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    el.style.setProperty("--cc-accent", accent);
    el.style.setProperty("--cc-on-accent", lum > 0.55 ? "#111111" : "#ffffff");
  } else {
    el.style.removeProperty("--cc-accent");
    el.style.removeProperty("--cc-on-accent");
  }
}

/** Nom affiché d'un combattant, en respectant « masquer les noms des ennemis ». */
export function displayName(combatant) {
  const friendly = combatant.token?.disposition === CONST.TOKEN_DISPOSITIONS.FRIENDLY;
  const show =
    game.user.isGM ||
    combatant.isOwner ||
    friendly ||
    !game.settings.get(MODULE_ID, "hideNames");
  return show ? combatant.name : game.i18n.localize("CARROUSEL.unknown");
}

/** Image à afficher pour un combattant (jamais une vidéo). */
export function portraitOf(combatant) {
  const mode = game.settings.get(MODULE_ID, "portrait");
  let img = combatant.actor?.img ?? combatant.img;
  if (mode === "token") {
    const tex = combatant.token?.texture?.src;
    if (tex && !isVideo(tex)) img = tex;
  }
  if (!img || isVideo(img)) {
    img = combatant.img && !isVideo(combatant.img) ? combatant.img : "icons/svg/mystery-man.svg";
  }
  return img;
}
