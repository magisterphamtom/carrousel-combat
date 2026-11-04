import { CarrouselCombat, MODULE_ID } from "./carousel.js";
import { registerAdapter, registerPips } from "./adapters.js";
import { announceTurn, followTurn, selectTurnToken } from "./announce.js";
import { registerLogHooks } from "./log.js";
import { tickTimers } from "./states.js";

let carousel = null;
let refresh = () => {};

Hooks.once("init", () => {
  const rerender = () => refresh();

  game.settings.register(MODULE_ID, "enabled", {
    name: "CARROUSEL.settings.enabled.name",
    hint: "CARROUSEL.settings.enabled.hint",
    scope: "client", config: true, type: Boolean, default: true, onChange: rerender
  });

  game.settings.register(MODULE_ID, "visible", {
    scope: "client", config: false, type: Boolean, default: true
  });

  game.settings.register(MODULE_ID, "compact", {
    scope: "client", config: false, type: Boolean, default: false, onChange: rerender
  });

  game.settings.register(MODULE_ID, "zoom", {
    scope: "client", config: false, type: Number, default: 1, onChange: rerender
  });

  // Position personnalisée du carrousel (glisser l'en-tête), propre à chaque joueur.
  game.settings.register(MODULE_ID, "placement", {
    scope: "client", config: false, type: Object, default: {}
  });

  game.settings.register(MODULE_ID, "theme", {
    name: "CARROUSEL.settings.theme.name",
    hint: "CARROUSEL.settings.theme.hint",
    scope: "world", config: true, type: String, default: "auto",
    choices: {
      auto: "CARROUSEL.themes.auto",
      // D&D 5e — fantasy
      fantasy: "CARROUSEL.themes.fantasy",
      parchemin: "CARROUSEL.themes.parchemin",
      sylvestre: "CARROUSEL.themes.sylvestre",
      donjon: "CARROUSEL.themes.donjon",
      arcane: "CARROUSEL.themes.arcane",
      infernal: "CARROUSEL.themes.infernal",
      // L'Appel de Cthulhu — historiques
      annees20: "CARROUSEL.themes.annees20",
      newyork: "CARROUSEL.themes.newyork",
      montagnes: "CARROUSEL.themes.montagnes",
      // L'Appel de Cthulhu — contemporains
      moderne: "CARROUSEL.themes.moderne",
      classifie: "CARROUSEL.themes.classifie",
      neon: "CARROUSEL.themes.neon",
      verre: "CARROUSEL.themes.verre",
      dossier: "CARROUSEL.themes.dossier",
      // Neutres
      sombre: "CARROUSEL.themes.sombre",
      minimal: "CARROUSEL.themes.minimal"
    },
    onChange: rerender
  });

  game.settings.register(MODULE_ID, "accentColor", {
    name: "CARROUSEL.settings.accentColor.name",
    hint: "CARROUSEL.settings.accentColor.hint",
    scope: "world", config: true, type: String, default: "", onChange: rerender
  });

  game.settings.register(MODULE_ID, "position", {
    name: "CARROUSEL.settings.position.name",
    scope: "client", config: true, type: String, default: "top",
    choices: { top: "CARROUSEL.settings.position.top", bottom: "CARROUSEL.settings.position.bottom" },
    onChange: rerender
  });

  game.settings.register(MODULE_ID, "size", {
    name: "CARROUSEL.settings.size.name",
    scope: "client", config: true, type: String, default: "medium",
    choices: {
      small: "CARROUSEL.settings.size.small",
      medium: "CARROUSEL.settings.size.medium",
      large: "CARROUSEL.settings.size.large"
    },
    onChange: rerender
  });

  game.settings.register(MODULE_ID, "rotate", {
    name: "CARROUSEL.settings.rotate.name",
    hint: "CARROUSEL.settings.rotate.hint",
    scope: "client", config: true, type: Boolean, default: true, onChange: rerender
  });

  game.settings.register(MODULE_ID, "portrait", {
    name: "CARROUSEL.settings.portrait.name",
    scope: "client", config: true, type: String, default: "actor",
    choices: { actor: "CARROUSEL.settings.portrait.actor", token: "CARROUSEL.settings.portrait.token" },
    onChange: rerender
  });

  game.settings.register(MODULE_ID, "turnTimer", {
    name: "CARROUSEL.settings.turnTimer.name",
    hint: "CARROUSEL.settings.turnTimer.hint",
    scope: "world", config: true, type: Number, default: 0,
    range: { min: 0, max: 600, step: 5 },
    onChange: rerender
  });

  game.settings.register(MODULE_ID, "timerAutoPass", {
    name: "CARROUSEL.settings.timerAutoPass.name",
    hint: "CARROUSEL.settings.timerAutoPass.hint",
    scope: "world", config: true, type: Boolean, default: false
  });

  game.settings.register(MODULE_ID, "hitFx", {
    name: "CARROUSEL.settings.hitFx.name",
    hint: "CARROUSEL.settings.hitFx.hint",
    scope: "client", config: true, type: Boolean, default: true
  });

  game.settings.register(MODULE_ID, "autoScroll", {
    name: "CARROUSEL.settings.autoScroll.name",
    hint: "CARROUSEL.settings.autoScroll.hint",
    scope: "client", config: true, type: Boolean, default: true
  });

  game.settings.register(MODULE_ID, "cameraFollow", {
    name: "CARROUSEL.settings.cameraFollow.name",
    hint: "CARROUSEL.settings.cameraFollow.hint",
    scope: "client", config: true, type: String, default: "off",
    choices: {
      off: "CARROUSEL.settings.cameraFollow.off",
      mine: "CARROUSEL.settings.cameraFollow.mine",
      all: "CARROUSEL.settings.cameraFollow.all"
    }
  });

  game.settings.register(MODULE_ID, "announce", {
    name: "CARROUSEL.settings.announce.name",
    hint: "CARROUSEL.settings.announce.hint",
    scope: "client", config: true, type: String, default: "all",
    choices: {
      off: "CARROUSEL.settings.announce.off",
      mine: "CARROUSEL.settings.announce.mine",
      all: "CARROUSEL.settings.announce.all"
    }
  });

  game.settings.register(MODULE_ID, "sound", {
    name: "CARROUSEL.settings.sound.name",
    scope: "client", config: true, type: String, default: "mine",
    choices: {
      off: "CARROUSEL.settings.sound.off",
      mine: "CARROUSEL.settings.sound.mine",
      all: "CARROUSEL.settings.sound.all"
    }
  });

  game.settings.register(MODULE_ID, "soundPath", {
    name: "CARROUSEL.settings.soundPath.name",
    hint: "CARROUSEL.settings.soundPath.hint",
    scope: "client", config: true, type: String, default: "sounds/notify.wav", filePicker: "audio"
  });

  game.settings.register(MODULE_ID, "vitals", {
    name: "CARROUSEL.settings.vitals.name",
    hint: "CARROUSEL.settings.vitals.hint",
    scope: "world", config: true, type: String, default: "friendly",
    choices: {
      owned: "CARROUSEL.settings.vitals.owned",
      friendly: "CARROUSEL.settings.vitals.friendly",
      all: "CARROUSEL.settings.vitals.all",
      none: "CARROUSEL.settings.vitals.none"
    },
    onChange: rerender
  });

  game.settings.register(MODULE_ID, "playerAdvance", {
    name: "CARROUSEL.settings.playerAdvance.name",
    hint: "CARROUSEL.settings.playerAdvance.hint",
    scope: "world", config: true, type: String, default: "any",
    choices: {
      own: "CARROUSEL.settings.playerAdvance.own",
      any: "CARROUSEL.settings.playerAdvance.any"
    },
    onChange: rerender
  });

  game.settings.register(MODULE_ID, "streamMode", {
    name: "CARROUSEL.settings.streamMode.name",
    hint: "CARROUSEL.settings.streamMode.hint",
    scope: "client", config: true, type: Boolean, default: false, onChange: rerender
  });

  game.settings.register(MODULE_ID, "enemyMystery", {
    name: "CARROUSEL.settings.enemyMystery.name",
    hint: "CARROUSEL.settings.enemyMystery.hint",
    scope: "world", config: true, type: String, default: "off",
    choices: {
      off: "CARROUSEL.settings.enemyMystery.off",
      init: "CARROUSEL.settings.enemyMystery.init",
      mask: "CARROUSEL.settings.enemyMystery.mask"
    },
    onChange: rerender
  });

  game.settings.register(MODULE_ID, "hoverSheet", {
    name: "CARROUSEL.settings.hoverSheet.name",
    hint: "CARROUSEL.settings.hoverSheet.hint",
    scope: "client", config: true, type: Boolean, default: true
  });

  game.settings.register(MODULE_ID, "autoSelect", {
    name: "CARROUSEL.settings.autoSelect.name",
    hint: "CARROUSEL.settings.autoSelect.hint",
    scope: "client", config: true, type: String, default: "mine",
    choices: {
      off: "CARROUSEL.settings.autoSelect.off",
      mine: "CARROUSEL.settings.autoSelect.mine",
      all: "CARROUSEL.settings.autoSelect.all"
    }
  });

  game.settings.register(MODULE_ID, "hideNames", {
    name: "CARROUSEL.settings.hideNames.name",
    hint: "CARROUSEL.settings.hideNames.hint",
    scope: "world", config: true, type: Boolean, default: false, onChange: rerender
  });

  game.keybindings.register(MODULE_ID, "toggle", {
    name: "CARROUSEL.keybinding.toggle",
    // Pavé numérique : la rangée de chiffres est prise par la barre de macros.
    editable: [{ key: "Numpad0", modifiers: ["Alt"] }],
    onDown: async () => {
      const current = game.settings.get(MODULE_ID, "visible");
      await game.settings.set(MODULE_ID, "visible", !current);
      refresh();
      return true;
    }
  });

  // Raccourcis de tour. Pavé numérique et lettres N / P : identiques en AZERTY et en QWERTY.
  game.keybindings.register(MODULE_ID, "nextTurn", {
    name: "CARROUSEL.keybinding.next",
    editable: [{ key: "NumpadAdd" }, { key: "KeyN", modifiers: ["Alt"] }],
    onDown: async () => {
      if (!game.combat?.started) return false;
      await CarrouselCombat.onPass();
      return true;
    }
  });

  game.keybindings.register(MODULE_ID, "prevTurn", {
    name: "CARROUSEL.keybinding.prev",
    editable: [{ key: "NumpadSubtract" }, { key: "KeyP", modifiers: ["Alt"] }],
    restricted: true,
    onDown: async () => {
      if (!game.combat?.started) return false;
      await CarrouselCombat.onPrevTurn();
      return true;
    }
  });

  const module = game.modules.get(MODULE_ID);
  if (module) module.api = { registerAdapter, registerPips, refresh: () => refresh() };
});

Hooks.once("ready", () => {
  carousel = new CarrouselCombat();
  refresh = foundry.utils.debounce(() => carousel?.sync(), 60);

  const events = [
    "createCombat", "updateCombat", "deleteCombat",
    "createCombatant", "updateCombatant", "deleteCombatant",
    "updateActor", "updateToken",
    "createActiveEffect", "updateActiveEffect", "deleteActiveEffect",
    "canvasReady"
  ];
  for (const hook of events) Hooks.on(hook, () => refresh());

  // Annonce (bandeau / son) à chaque changement de tour ou de round.
  Hooks.on("updateCombat", (combat, changed) => {
    if ("turn" in changed || "round" in changed) carousel?.markTurnStart();
    announceTurn(combat, changed);
    followTurn(combat, changed);
    selectTurnToken(combat, changed);
  });

  registerLogHooks();

  // Cibler / décibler un jeton met à jour le repère sur sa carte.
  Hooks.on("targetToken", () => refresh());

  // Début du tour d'un combattant : remise à zéro de ses pastilles d'actions
  // et fin de son « attente ». Un seul client (le MJ actif) s'en charge.
  Hooks.on("updateCombat", async (combat, changed) => {
    try {
      if (!game.users.activeGM?.isSelf) return;
      if (!("turn" in changed) && !("round" in changed)) return;
      const combatant = combat.combatant;
      if (!combat.started || !combatant) return;
      if ((combatant.getFlag(MODULE_ID, "used") ?? []).length) await combatant.setFlag(MODULE_ID, "used", []);
      if (combatant.getFlag(MODULE_ID, "held")) await combatant.unsetFlag(MODULE_ID, "held");

      // Durée des états : un tour de moins pour ce combattant, retrait des états arrivés à zéro.
      await tickTimers(combatant);

      // Fin du round de surprise : plus personne n'est surpris à partir du round 2.
      if ("round" in changed && combat.round > 1) {
        for (const c of combat.combatants) {
          if (c.getFlag(MODULE_ID, "surprised")) await c.unsetFlag(MODULE_ID, "surprised");
        }
      }

      // Un combattant surpris saute son tour au premier round.
      if (combat.round <= 1 && combatant.getFlag(MODULE_ID, "surprised")) {
        const turn = combat.turn;
        await new Promise((resolve) => setTimeout(resolve, 900));
        if (combat.started && combat.turn === turn && combat.combatant?.id === combatant.id) {
          await combat.nextTurn();
        }
      }
    } catch (err) {
      console.warn("carrousel-combat | mise à jour du tour impossible", err);
    }
  });

  // Relais MJ : un joueur demande de passer au joueur suivant.
  game.socket.on(`module.${MODULE_ID}`, async (data) => {
    try {
      if (data?.action !== "nextTurn") return;
      if (!game.users.activeGM?.isSelf) return; // un seul MJ exécute la demande
      if (game.settings.get(MODULE_ID, "playerAdvance") !== "any") return;
      if (!game.users.get(data.userId)?.active) return;

      const combat = game.combats.get(data.combatId);
      if (!combat?.started) return;
      // Ignore les demandes périmées (double clic, tour déjà passé).
      if (combat.round !== data.round || combat.turn !== data.turn) return;
      await combat.nextTurn();
    } catch (err) {
      console.error("carrousel-combat | relais du passage de tour en erreur", err);
    }
  });

  refresh();
});
