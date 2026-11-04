import { MODULE_ID, applyTheme } from "./util.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

const MAX_ENTRIES = 300;
const HP_PATHS = { dnd5e: "system.attributes.hp.value", CoC7: "system.attribs.hp.value" };

/* ------------------------------- Stockage ------------------------------- */
/* Le journal est un drapeau du combat, écrit uniquement par le MJ actif. */

let queue = Promise.resolve();
const isLogger = () => !!game.users.activeGM?.isSelf;

export function getLog(combat) {
  return combat?.getFlag(MODULE_ID, "log") ?? [];
}

function push(combat, entry) {
  if (!combat?.started || !isLogger()) return;
  const stamped = { ...entry, r: combat.round, ts: Date.now() };
  queue = queue.then(async () => {
    try {
      const log = [...getLog(combat), stamped].slice(-MAX_ENTRIES);
      await combat.setFlag(MODULE_ID, "log", log);
    } catch (err) {
      console.warn("carrousel-combat | journal : écriture impossible", err);
    }
  });
}

export async function clearLog(combat) {
  if (combat) await combat.unsetFlag(MODULE_ID, "log");
}

/* ------------------------------- Écoute ------------------------------- */

function combatantsOfActor(actor) {
  const combat = game.combat;
  if (!combat?.started) return [];
  return combat.combatants.filter((c) => c.actorId === actor.id && c.token?.actorLink !== false);
}

function logHp(c, oldHp, newHp) {
  const delta = Number(newHp) - Number(oldHp);
  if (!Number.isFinite(delta) || delta === 0) return;
  push(game.combat, { k: delta < 0 ? "dmg" : "heal", n: c.name, v: Math.abs(delta) });
}

export function registerLogHooks() {
  // Points de vie : l'ancienne valeur est notée avant la mise à jour (chez celui qui la fait).
  Hooks.on("preUpdateActor", (actor, changes, options) => {
    const path = HP_PATHS[game.system.id];
    if (path && foundry.utils.hasProperty(changes, path)) options.ccHp = foundry.utils.getProperty(actor, path);
  });
  Hooks.on("updateActor", (actor, changes, options) => {
    if (!isLogger() || options?.ccHp === undefined || actor.isToken) return;
    const path = HP_PATHS[game.system.id];
    const now = foundry.utils.getProperty(actor, path);
    for (const c of combatantsOfActor(actor)) logHp(c, options.ccHp, now);
  });
  // Jetons non liés : les PV passent par le « delta » du jeton.
  Hooks.on("preUpdateToken", (token, changes, options) => {
    const path = HP_PATHS[game.system.id];
    if (path && token.actor && foundry.utils.hasProperty(changes, `delta.${path}`)) {
      options.ccHp = foundry.utils.getProperty(token.actor, path);
    }
  });
  Hooks.on("updateToken", (token, changes, options) => {
    if (!isLogger() || options?.ccHp === undefined || !token.actor) return;
    const c = game.combat?.combatants.find((x) => x.tokenId === token.id);
    if (!c) return;
    logHp(c, options.ccHp, foundry.utils.getProperty(token.actor, HP_PATHS[game.system.id]));
  });

  // Tours et rounds.
  Hooks.on("updateCombat", (combat, changed) => {
    if (!isLogger() || !combat.started) return;
    if ("round" in changed && combat.round > 0) push(combat, { k: "round" });
    if (("turn" in changed || "round" in changed) && combat.combatant) push(combat, { k: "turn", n: combat.combatant.name });
  });

  // Défaite d'un combattant.
  Hooks.on("updateCombatant", (c, changed) => {
    if (!isLogger() || !("defeated" in changed)) return;
    push(c.combat, { k: changed.defeated ? "defeat" : "revive", n: c.name });
  });

  // États (effets avec statut) gagnés ou perdus.
  const stateHook = (kind) => (effect) => {
    if (!isLogger() || !effect.statuses?.size) return;
    const actor = effect.parent;
    if (!actor || actor.documentName !== "Actor") return;
    const c = combatantsOfActor(actor)[0] ?? game.combat?.combatants.find((x) => x.actor === actor);
    if (c) push(game.combat, { k: kind, n: c.name, s: effect.name });
  };
  Hooks.on("createActiveEffect", stateHook("on"));
  Hooks.on("deleteActiveEffect", stateHook("off"));

  // Fenêtre ouverte : rafraîchir quand le journal change.
  const redraw = foundry.utils.debounce(() => { if (LogApp.instance?.rendered) LogApp.instance.render(); }, 150);
  Hooks.on("updateCombat", redraw);
  Hooks.on("deleteCombat", redraw);
}

/* ------------------------------ Fenêtre ------------------------------ */

const ICONS = {
  dmg: "fa-heart-crack", heal: "fa-heart-pulse", turn: "fa-forward-step", round: "fa-flag",
  defeat: "fa-skull", revive: "fa-heart", on: "fa-circle-plus", off: "fa-circle-minus"
};

function describe(e) {
  const d = { name: e.n ?? "", n: e.v ?? "", status: e.s ?? "" };
  return t(`CARROUSEL.log.${e.k}`, d);
}

export class LogApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static instance = null;

  static DEFAULT_OPTIONS = {
    id: "carrousel-combat-log",
    classes: ["carrousel-combat-log", "cc-themed"],
    window: { title: "CARROUSEL.log.title", icon: "fa-solid fa-scroll", resizable: true },
    position: { width: 380, height: 520 },
    actions: { clearLog: LogApp.onClear }
  };

  static PARTS = {
    main: { template: `modules/${MODULE_ID}/templates/log.hbs` }
  };

  static show() {
    LogApp.instance ??= new LogApp();
    LogApp.instance.render({ force: true });
  }

  async _prepareContext() {
    const combat = game.combat;
    const entries = getLog(combat);
    const groups = [];
    for (const e of [...entries].reverse()) {
      let g = groups.find((x) => x.round === e.r);
      if (!g) { g = { round: e.r, items: [] }; groups.push(g); }
      g.items.push({
        icon: ICONS[e.k] ?? "fa-circle",
        cls: e.k,
        text: describe(e),
        time: new Date(e.ts).toLocaleTimeString(game.i18n.lang, { hour: "2-digit", minute: "2-digit" })
      });
    }
    return { hasCombat: !!combat, empty: !entries.length, groups };
  }

  async _onRender(context, options) {
    await super._onRender?.(context, options);
    applyTheme(this.element);
  }

  static async onClear() {
    await clearLog(game.combat);
  }
}
