import { MODULE_ID } from "./util.js";

/**
 * Adaptateurs par système : ils disent au carrousel où lire les points de vie,
 * les statistiques et les « pastilles d'actions » de chaque carte.
 *
 * registerAdapter(systemId, (actor, combatant) => ({
 *   hp: { value, max, temp? } | null,
 *   hpPath: "system....value",          // chemin pour modifier les PV (clic MJ sur la barre)
 *   stats: [{ icon, label, value }]
 * }))
 *
 * registerPips(systemId, [{ id, icon, label }])   // économie d'actions (remise à zéro au début de son tour)
 *
 * Depuis un autre module :
 *   game.modules.get("carrousel-combat").api.registerAdapter(...)
 */

const adapters = new Map();
const pipDefs = new Map();

export function registerAdapter(systemId, fn) {
  adapters.set(systemId, fn);
}

export function registerPips(systemId, defs) {
  pipDefs.set(systemId, defs);
}

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);

/* ------------------------------ D&D 5e ------------------------------ */
registerAdapter("dnd5e", (actor) => {
  const attr = actor?.system?.attributes;
  if (!attr) return null;
  const hp = attr.hp ? { value: num(attr.hp.value), max: num(attr.hp.effectiveMax ?? attr.hp.max), temp: num(attr.hp.temp) || 0 } : null;
  const stats = [];
  const ca = num(attr.ac?.value);
  if (ca !== null) stats.push({ icon: "fa-solid fa-shield-halved", label: "CA", value: ca });

  // Jets contre la mort : seulement pour un personnage à 0 PV.
  let death = null;
  if (actor.type === "character" && hp && hp.value !== null && hp.value <= 0) {
    death = { success: num(attr.death?.success) || 0, failure: num(attr.death?.failure) || 0 };
  }
  const concentrating = !!actor.statuses?.has?.("concentrating");
  return { hp, hpPath: "system.attributes.hp.value", stats, death, concentrating };
});

registerPips("dnd5e", [
  { id: "action", icon: "fa-solid fa-hand-fist", label: "CARROUSEL.pips.action" },
  { id: "bonus", icon: "fa-solid fa-bolt", label: "CARROUSEL.pips.bonus" },
  { id: "reaction", icon: "fa-solid fa-rotate-left", label: "CARROUSEL.pips.reaction" }
]);

/* ---------------------- L'Appel de Cthulhu 7e (CoC7) ---------------------- */
registerAdapter("CoC7", (actor) => {
  const a = actor?.system?.attribs;
  if (!a) return null;
  const hp = a.hp ? { value: num(a.hp.value), max: num(a.hp.max), temp: 0 } : null;
  const stats = [];
  const san = num(a.san?.value);
  if (san !== null) stats.push({ icon: "fa-solid fa-brain", label: "SAN", value: san });
  const mp = num(a.mp?.value);
  if (mp !== null) stats.push({ icon: "fa-solid fa-wand-sparkles", label: "PM", value: mp });
  return { hp, hpPath: "system.attribs.hp.value", stats };
});

registerPips("CoC7", [
  { id: "action", icon: "fa-solid fa-hand-fist", label: "CARROUSEL.pips.action" },
  { id: "reaction", icon: "fa-solid fa-shield-halved", label: "CARROUSEL.pips.cocReaction" }
]);

/* --------------------------- Repli générique --------------------------- */
function barFallback(combatant) {
  try {
    const bar = combatant.token?.getBarAttribute?.("bar1");
    if (bar?.type === "bar" && bar.max > 0) {
      return { hp: { value: bar.value, max: bar.max, temp: 0 }, barAttr: bar.attribute, stats: [] };
    }
  } catch (err) {
    console.warn("carrousel-combat | lecture de la barre 1 impossible", err);
  }
  return null;
}

export function getVitals(combatant) {
  const actor = combatant.actor;
  let res = null;
  try {
    res = adapters.get(game.system.id)?.(actor, combatant) ?? null;
  } catch (err) {
    console.warn(`carrousel-combat | adaptateur "${game.system.id}" en erreur`, err);
  }
  if (!res || (!res.hp && !res.stats?.length)) res = barFallback(combatant) ?? res;
  if (!res) return null;

  const hp = res.hp && res.hp.max > 0 ? res.hp : null;
  let pct = 0;
  let level = "high";
  if (hp) {
    pct = Math.max(0, Math.min(100, Math.round((hp.value / hp.max) * 100)));
    level = pct <= 25 ? "low" : pct <= 60 ? "mid" : "high";
  }
  const pips = (n) => Array.from({ length: 3 }, (_, i) => i < n);
  const death = res.death
    ? { ...res.death, successPips: pips(res.death.success), failurePips: pips(res.death.failure) }
    : null;
  return {
    hp, pct, level,
    hpPath: res.hpPath ?? null,
    barAttr: res.barAttr ?? null,
    stats: res.stats ?? [],
    death,
    concentrating: !!res.concentrating
  };
}

/** Écrit les PV d'un combattant (valeur absolue). */
export async function setHp(combatant, value) {
  const actor = combatant.actor;
  if (!actor) return;
  const vit = getVitals(combatant);
  if (vit?.hpPath) await actor.update({ [vit.hpPath]: value });
  else if (vit?.barAttr) await actor.modifyTokenAttribute(vit.barAttr, value, false, true);
}

/** Pastilles d'actions d'un combattant, avec leur état « utilisée ». */
export function getPips(combatant) {
  const defs = pipDefs.get(game.system.id) ?? [];
  if (!defs.length) return [];
  const used = new Set(combatant.getFlag(MODULE_ID, "used") ?? []);
  return defs.map((d) => ({ ...d, used: used.has(d.id) }));
}
