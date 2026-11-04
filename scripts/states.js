import { MODULE_ID } from "./util.js";

/* ---------------------------------------------------------------------------
   États (conditions) avec durée en rounds, et états graves de L'Appel de Cthulhu.
   Les durées sont stockées dans le flag « timers » du combattant :
   [{ id: "prone", left: 3 }]. Elles diminuent au début du tour du combattant
   (voir tickTimers, exécuté par le MJ connecté).
--------------------------------------------------------------------------- */

/** États graves CoC7 : clé dans system.status.<clé>.value, icône Font Awesome, libellé. */
export const COC7_STATES = [
  { key: "criticalWounds", icon: "fa-heart-crack", label: "CARROUSEL.states.criticalWounds" },
  { key: "unconscious", icon: "fa-bed", label: "CARROUSEL.states.unconscious" },
  { key: "dying", icon: "fa-heart-pulse", label: "CARROUSEL.states.dying" },
  { key: "prone", icon: "fa-person-falling", label: "CARROUSEL.states.prone" }
];

export function coc7StateOn(actor, key) {
  return !!foundry.utils.getProperty(actor, `system.status.${key}.value`) || !!actor?.statuses?.has?.(key);
}

/** Bascule un état grave CoC7 (donnée du système si elle existe, sinon statut Foundry). */
export async function toggleCoc7State(actor, key) {
  const path = `system.status.${key}.value`;
  const current = foundry.utils.getProperty(actor, path);
  if (current === undefined) {
    await actor.toggleStatusEffect?.(key);
    return;
  }
  await actor.update({ [path]: !current });
}

/** Liste des états disponibles (ceux que Foundry et le système déclarent), triés par nom. */
export function statusChoices() {
  return (CONFIG.statusEffects ?? [])
    .filter((s) => s.id && (s.name || s.label))
    .map((s) => ({ id: s.id, name: game.i18n.localize(s.name ?? s.label) }))
    .sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));
}

export function statusName(id) {
  const status = (CONFIG.statusEffects ?? []).find((s) => s.id === id);
  return status ? game.i18n.localize(status.name ?? status.label ?? id) : id;
}

export function getTimers(combatant) {
  return combatant.getFlag(MODULE_ID, "timers") ?? [];
}

/** Applique un état au personnage ; rounds > 0 ajoute un compte à rebours. */
export async function addStatus(combatant, statusId, rounds) {
  const actor = combatant.actor;
  if (!actor) return;
  if (!actor.statuses?.has(statusId)) await actor.toggleStatusEffect(statusId, { active: true });
  const timers = getTimers(combatant).filter((t) => t.id !== statusId);
  if (rounds > 0) timers.push({ id: statusId, left: rounds });
  await combatant.setFlag(MODULE_ID, "timers", timers);
}

/**
 * Au début du tour d'un combattant : fait avancer ses comptes à rebours et retire
 * les états arrivés à zéro. À n'exécuter que sur le client du MJ actif.
 */
export async function tickTimers(combatant) {
  const timers = getTimers(combatant);
  if (!timers.length) return;
  const remaining = [];
  for (const timer of timers) {
    if (!combatant.actor?.statuses?.has(timer.id)) continue; // retiré à la main : on l'oublie
    const left = timer.left - 1;
    if (left <= 0) {
      await combatant.actor.toggleStatusEffect(timer.id, { active: false });
      ui.notifications.info(game.i18n.format("CARROUSEL.states.ended", { name: combatant.name, status: statusName(timer.id) }));
    } else {
      remaining.push({ id: timer.id, left });
    }
  }
  await combatant.setFlag(MODULE_ID, "timers", remaining);
}
