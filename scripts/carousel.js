import { getVitals, getPips, setHp } from "./adapters.js";
import { MODULE_ID, applyTheme, displayName, portraitOf } from "./util.js";
import { scheduleSheet, hideSheet } from "./sheet.js";
import { LogApp } from "./log.js";
import { COC7_STATES, addStatus, coc7StateOn, statusChoices, toggleCoc7State } from "./states.js";

export { MODULE_ID };

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;

const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

export class CarrouselCombat extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "carrousel-combat",
    tag: "div",
    classes: ["carrousel-combat", "cc-themed"],
    window: { frame: false, positioned: false },
    actions: {
      focus: CarrouselCombat.onFocus,
      prevTurn: CarrouselCombat.onPrevTurn,
      nextTurn: CarrouselCombat.onNextTurn,
      pass: CarrouselCombat.onPass,
      startCombat: CarrouselCombat.onStartCombat,
      endCombat: CarrouselCombat.onEndCombat,
      rollAll: CarrouselCombat.onRollAll,
      rollNPC: CarrouselCombat.onRollNPC,
      rollMine: CarrouselCombat.onRollMine,
      deathSave: CarrouselCombat.onDeathSave,
      rollInit: CarrouselCombat.onRollInit,
      toggleCollapse: CarrouselCombat.onToggleCollapse,
      toggleCompact: CarrouselCombat.onToggleCompact,
      zoom: CarrouselCombat.onZoom,
      zoomReset: CarrouselCombat.onZoomReset,
      togglePip: CarrouselCombat.onTogglePip,
      playNow: CarrouselCombat.onPlayNow,
      editInit: CarrouselCombat.onEditInit,
      editHp: CarrouselCombat.onEditHp,
      toggleDefeated: CarrouselCombat.onToggleDefeated,
      toggleHidden: CarrouselCombat.onToggleHidden,
      removeCombatant: CarrouselCombat.onRemoveCombatant,
      openLog: CarrouselCombat.onOpenLog
    }
  };

  static PARTS = {
    main: { template: `modules/${MODULE_ID}/templates/carousel.hbs` }
  };

  _collapsed = false;
  _scroll = 0;
  _menu = null;
  _pos = undefined; // position personnalisée { left, top } en pixels, ou null
  _onResize = null;
  _hpCache = new Map(); // PV (+ PV temporaires) vus au dernier rendu, par combattant
  _lastActiveId = null;
  _tick = null; // intervalle du chronomètre de tour
  _turnStart = Date.now();
  _lastTick = null;
  _timeoutFired = false;

  /* --------------------------- Synchronisation --------------------------- */

  async sync() {
    const wanted =
      game.settings.get(MODULE_ID, "enabled") &&
      game.settings.get(MODULE_ID, "visible") &&
      game.combat;
    if (!wanted) {
      if (this.rendered) await this.close();
      return;
    }
    await this.render({ force: true });
  }

  async close(options) {
    this._closeMenu();
    this._stopTimer();
    if (this._onResize) {
      window.removeEventListener("resize", this._onResize);
      this._onResize = null;
    }
    return super.close(options);
  }

  async _onFirstRender(context, options) {
    await super._onFirstRender?.(context, options);
    this._onResize = () => { if (this.element) this._applyPlacement(this.element); };
    window.addEventListener("resize", this._onResize);
  }

  /* ----------------------- Position (déplaçable) ----------------------- */

  _getPos() {
    if (this._pos === undefined) {
      const saved = game.settings.get(MODULE_ID, "placement");
      this._pos = Number.isFinite(saved?.left) && Number.isFinite(saved?.top)
        ? { left: saved.left, top: saved.top }
        : null;
    }
    return this._pos;
  }

  /** Applique la position personnalisée, ou revient à l'ancrage haut / bas par défaut. */
  _applyPlacement(el) {
    const pos = this._getPos();
    if (!pos) {
      for (const prop of ["left", "top", "bottom", "transform", "max-width"]) el.style.removeProperty(prop);
      el.removeAttribute("data-moved");
      return;
    }
    const left = Math.max(0, Math.min(pos.left, window.innerWidth - 90));
    const top = Math.max(0, Math.min(pos.top, window.innerHeight - 40));
    el.dataset.moved = "true";
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    el.style.bottom = "auto";
    el.style.transform = "none";
    el.style.maxWidth = `${Math.max(320, window.innerWidth - left - 12)}px`;
  }

  /** Glisser l'en-tête pour déplacer le carrousel ; double-clic pour le replacer. */
  _bindDrag(el, head) {
    head.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0 || ev.target.closest("button")) return;
      ev.preventDefault();
      const rect = el.getBoundingClientRect();
      const dx = ev.clientX - rect.left;
      const dy = ev.clientY - rect.top;
      head.setPointerCapture(ev.pointerId);

      const move = (e) => {
        this._pos = {
          left: Math.max(0, Math.min(e.clientX - dx, window.innerWidth - 90)),
          top: Math.max(0, Math.min(e.clientY - dy, window.innerHeight - 40))
        };
        this._applyPlacement(el);
      };
      const up = async () => {
        head.removeEventListener("pointermove", move);
        head.removeEventListener("pointerup", up);
        head.removeEventListener("pointercancel", up);
        try { await game.settings.set(MODULE_ID, "placement", this._pos ?? {}); } catch (err) { /* mémorisation facultative */ }
      };
      head.addEventListener("pointermove", move);
      head.addEventListener("pointerup", up);
      head.addEventListener("pointercancel", up);
    });

    head.addEventListener("dblclick", async (ev) => {
      if (ev.target.closest("button")) return;
      this._pos = null;
      this._applyPlacement(el);
      await game.settings.set(MODULE_ID, "placement", {});
    });
  }

  /** Ce joueur peut-il voir les PV et l'état de ce combattant ? (réglage « vitals ») */
  static canSeeVitals(c) {
    if (game.user.isGM) return true;
    const mode = game.settings.get(MODULE_ID, "vitals");
    const owner = c.isOwner;
    const friendly = (c.token?.disposition ?? 0) === CONST.TOKEN_DISPOSITIONS.FRIENDLY;
    return mode === "all" || (mode === "owned" && owner) || (mode === "friendly" && (owner || friendly));
  }

  static onOpenLog() {
    LogApp.show();
  }

  /* ------------------------------ Données ------------------------------ */

  async _prepareContext() {
    const combat = game.combat;
    if (!combat) return { active: false };

    const isGM = game.user.isGM;
    const vitalsMode = game.settings.get(MODULE_ID, "vitals");
    const rotate = game.settings.get(MODULE_ID, "rotate");
    const FRIENDLY = CONST.TOKEN_DISPOSITIONS.FRIENDLY;

    const turns = combat.turns.map((c, index) => ({ c, index }));
    const visibleTurns = isGM ? turns : turns.filter(({ c }) => c.visible);

    let ordered = visibleTurns;
    if (rotate && combat.started && Number.isInteger(combat.turn)) {
      const pivot = visibleTurns.findIndex(({ index }) => index >= combat.turn);
      if (pivot > 0) ordered = [...visibleTurns.slice(pivot), ...visibleTurns.slice(0, pivot)];
    }

    const cards = ordered.map(({ c, index }) => {
      const disp = c.token?.disposition ?? CONST.TOKEN_DISPOSITIONS.NEUTRAL;
      const friendly = disp === FRIENDLY;
      const owner = c.isOwner;
      const dispClass = friendly ? "friendly" : disp === 0 ? "neutral" : "hostile";

      const showVitals = CarrouselCombat.canSeeVitals(c);

      // Effets actifs, avec le nombre de rounds restants quand un compte à rebours existe.
      let effects = [];
      if (showVitals && c.actor) {
        const timers = c.getFlag(MODULE_ID, "timers") ?? [];
        effects = [...c.actor.effects]
          .filter((e) => !e.disabled && !e.isSuppressed && e.img)
          .slice(0, 5)
          .map((e) => ({
            img: e.img,
            name: e.name,
            left: timers.find((timer) => e.statuses?.has?.(timer.id))?.left ?? null
          }));
      }

      const isActive = combat.started && index === combat.turn;
      const acted = combat.started && index < combat.turn;
      const held = !!c.getFlag(MODULE_ID, "held");
      const canToggle = isGM || owner;
      const vitals = showVitals ? getVitals(c) : null;

      // Variation de PV depuis le dernier rendu (uniquement si ce joueur voit les PV).
      let hpDelta = 0;
      if (vitals?.hp) {
        const total = vitals.hp.value + (vitals.hp.temp || 0);
        const previous = this._hpCache.get(c.id);
        if (previous !== undefined && previous !== total) hpDelta = total - previous;
        this._hpCache.set(c.id, total);
      }
      const targeted = !!c.token?.object?.isTargeted;

      // Icônes d'état à gauche de la carte : surprise, concentration, états graves CoC7.
      const states = [];
      if (c.getFlag(MODULE_ID, "surprised") && combat.round <= 1) {
        states.push({ icon: "fa-solid fa-triangle-exclamation", label: t("CARROUSEL.states.surprised") });
      }
      if (showVitals) {
        if (vitals?.concentrating) states.push({ icon: "fa-solid fa-hat-wizard", label: t("CARROUSEL.states.concentration") });
        if (game.system.id === "CoC7" && c.actor) {
          for (const s of COC7_STATES) {
            if (coc7StateOn(c.actor, s.key)) states.push({ icon: `fa-solid ${s.icon}`, label: t(s.label) });
          }
        }
      }
      // Rappel de jet de concentration quand un lanceur concentré encaisse des dégâts.
      const concDC = vitals?.concentrating && hpDelta < 0 ? Math.max(10, Math.floor(-hpDelta / 2)) : 0;

      // Mystère sur les ennemis : initiative masquée, voire silhouette « ??? » jusqu'à leur premier tour.
      const mysteryMode = game.settings.get(MODULE_ID, "enemyMystery");
      const foe = !isGM && !friendly && !owner && disp !== 0;
      const revealed = isActive || acted || combat.round > 1 || c.isDefeated;
      const maskInit = foe && mysteryMode !== "off" && !revealed;
      const mystery = foe && mysteryMode === "mask" && !revealed;

      const classes = [
        dispClass,
        mystery ? "mystery" : "",
        isActive ? "active" : "",
        acted ? "acted" : "",
        c.isDefeated ? "defeated" : "",
        c.hidden ? "is-hidden" : "",
        held ? "held" : "",
        targeted ? "targeted" : "",
        owner ? "owned" : ""
      ].filter(Boolean).join(" ");

      return {
        id: c.id,
        isGM,
        started: combat.started,
        active: !!isActive,
        next: false,
        held,
        targeted,
        hpDelta,
        states,
        concDC,
        canDeathSave: canToggle && !!vitals?.death,
        name: mystery ? "???" : displayName(c),
        img: portraitOf(c),
        maskInit,
        hasInit: c.initiative !== null && c.initiative !== undefined,
        initiative: c.initiative === null || c.initiative === undefined ? null : Math.round(c.initiative * 100) / 100,
        classes,
        hidden: c.hidden,
        defeated: c.isDefeated,
        vitals,
        canEditHp: isGM && !!vitals?.hp,
        effects,
        pips: showVitals && combat.started ? getPips(c).map((p) => ({ ...p, canToggle })) : [],
        canRoll: owner && (c.initiative === null || c.initiative === undefined) && !c.isDefeated
      };
    });

    // Pastille « Prochain » : le combattant qui joue juste après l'actif.
    const activeIdx = cards.findIndex((card) => card.active);
    if (activeIdx >= 0 && cards.length > 1) {
      const nextCard = cards[(activeIdx + 1) % cards.length];
      nextCard.next = true;
      nextCard.classes += " next";
    }

    // Initiatives encore à lancer (pour les boutons « Tout lancer » / « Lancer mon initiative »).
    const unrolled = combat.combatants.filter((c) => (c.initiative === null || c.initiative === undefined) && !c.isDefeated);
    const gmUnrolled = isGM && unrolled.length > 0;
    const gmNpcUnrolled = isGM && unrolled.some((c) => c.isNPC);
    const gmPcUnrolled = isGM && unrolled.some((c) => !c.isNPC);
    const myUnrolled = !isGM && unrolled.some((c) => c.isOwner);

    const myTurn = !isGM && combat.started && !!combat.combatant?.isOwner;
    const advanceMode = game.settings.get(MODULE_ID, "playerAdvance");

    return {
      active: true,
      isGM,
      round: combat.round,
      started: combat.started,
      collapsed: this._collapsed,
      compact: game.settings.get(MODULE_ID, "compact"),
      timerSeconds: combat.started ? Number(game.settings.get(MODULE_ID, "turnTimer")) || 0 : 0,
      zoomPct: Math.round(game.settings.get(MODULE_ID, "zoom") * 100),
      cards,
      activeName: cards.find((card) => card.active)?.name ?? "",
      activeId: cards.find((card) => card.active)?.id ?? null,
      gmUnrolled,
      gmNpcUnrolled,
      gmPcUnrolled,
      myUnrolled,
      myTurn,
      canPass: !isGM && combat.started && (myTurn || advanceMode === "any")
    };
  }

  /* ------------------------------ Rendu ------------------------------ */

  async _onRender(context, options) {
    await super._onRender?.(context, options);
    const el = this.element;
    applyTheme(el);
    el.dataset.position = game.settings.get(MODULE_ID, "position");
    el.dataset.size = game.settings.get(MODULE_ID, "compact") ? "ribbon" : game.settings.get(MODULE_ID, "size");
    el.classList.toggle("collapsed", this._collapsed);
    el.classList.toggle("cc-stream", game.settings.get(MODULE_ID, "streamMode"));
    this._applyPlacement(el);

    const head = el.querySelector(".cc-head");
    if (head) this._bindDrag(el, head);

    this._startTimer(el.querySelector(".cc-timebar"));

    const track = el.querySelector(".cc-track");
    if (!track) return;

    track.style.zoom = String(game.settings.get(MODULE_ID, "zoom"));
    track.scrollLeft = this._scroll;
    track.addEventListener("scroll", () => { this._scroll = track.scrollLeft; }, { passive: true });
    track.addEventListener("wheel", (ev) => {
      // Ctrl + molette : agrandir / réduire les portraits.
      if (ev.ctrlKey) {
        ev.preventDefault();
        CarrouselCombat.setZoom(game.settings.get(MODULE_ID, "zoom") + (ev.deltaY < 0 ? 0.1 : -0.1));
        return;
      }
      // Molette seule : défilement horizontal.
      if (Math.abs(ev.deltaY) > Math.abs(ev.deltaX)) {
        track.scrollLeft += ev.deltaY;
        ev.preventDefault();
      }
    }, { passive: false });

    hideSheet();
    const hoverSheet = game.settings.get(MODULE_ID, "hoverSheet") && !game.settings.get(MODULE_ID, "streamMode");
    for (const card of el.querySelectorAll(".cc-card")) {
      card.addEventListener("dblclick", (ev) => this._openSheet(ev, card));
      card.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        this._openMenu(ev, card.dataset.combatantId);
      });
      card.addEventListener("mouseenter", () => {
        this._hover(card.dataset.combatantId, true);
        const c = this._combatant(card.dataset.combatantId);
        if (c && hoverSheet && !card.classList.contains("mystery") && CarrouselCombat.canSeeVitals(c)) scheduleSheet(card, c);
      });
      card.addEventListener("mouseleave", () => {
        this._hover(card.dataset.combatantId, false);
        hideSheet();
      });
    }

    // Secousse + flash + chiffre flottant quand des PV changent.
    if (game.settings.get(MODULE_ID, "hitFx")) {
      for (const card of context.cards ?? []) {
        if (card.hpDelta) this._playHit(el, card);
      }
    }

    // Ramène la carte du combattant actif dans la vue à chaque changement de tour.
    const activeId = context.activeId ?? null;
    if (activeId && activeId !== this._lastActiveId && game.settings.get(MODULE_ID, "autoScroll")) {
      el.querySelector(`.cc-card[data-combatant-id="${activeId}"]`)
        ?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
    this._lastActiveId = activeId;
  }

  _playHit(el, card) {
    const node = el.querySelector(`.cc-card[data-combatant-id="${card.id}"]`);
    if (!node) return;
    const heal = card.hpDelta > 0;
    node.classList.add(heal ? "cc-heal" : "cc-hit");
    const number = document.createElement("div");
    number.className = `cc-float ${heal ? "heal" : "dmg"}`;
    number.textContent = heal ? `+${card.hpDelta}` : `${card.hpDelta}`;
    node.append(number);

    // Lanceur concentré qui encaisse des dégâts : rappel du jet de Constitution.
    let note = null;
    if (card.concDC) {
      note = document.createElement("div");
      note.className = "cc-float-note";
      note.textContent = t("CARROUSEL.states.concentrationDC", { dc: card.concDC });
      node.append(note);
    }

    setTimeout(() => {
      node.classList.remove("cc-heal", "cc-hit");
      number.remove();
    }, 1300);
    if (note) setTimeout(() => note.remove(), 3200);
  }

  /* --------------------------- Chronomètre de tour --------------------------- */

  /** Appelé sur tous les clients à chaque changement de tour ou de round. */
  markTurnStart() {
    this._turnStart = Date.now();
    this._lastTick = null;
    this._timeoutFired = false;
  }

  _stopTimer() {
    if (this._tick) clearInterval(this._tick);
    this._tick = null;
  }

  _startTimer(bar) {
    this._stopTimer();
    if (!bar) return;
    this._updateTimer(bar);
    this._tick = setInterval(() => this._updateTimer(bar), 1000); // 1 fois par seconde : la barre glisse en CSS
  }

  _updateTimer(bar) {
    const total = Number(bar.dataset.total) || 0;
    if (!total || !bar.isConnected) return;
    const now = Date.now();
    // Le temps ne s'écoule pas quand le jeu est en pause.
    if (game.paused && this._lastTick) this._turnStart += now - this._lastTick;
    this._lastTick = now;

    const left = Math.max(0, total - (now - this._turnStart) / 1000);
    bar.querySelector(".cc-timefill").style.width = `${(left / total) * 100}%`;
    bar.querySelector(".cc-timetext").textContent = left > 0 ? `${Math.ceil(left)} s` : t("CARROUSEL.timeOver");
    bar.classList.toggle("low", left > 0 && left <= 10);
    bar.classList.toggle("over", left <= 0);

    if (left <= 0 && !this._timeoutFired) {
      this._timeoutFired = true;
      if (
        game.user.isGM &&
        game.users.activeGM?.isSelf &&
        game.settings.get(MODULE_ID, "timerAutoPass") &&
        game.combat?.started
      ) {
        CarrouselCombat.onNextTurn();
      }
    }
  }

  _combatant(id) {
    return game.combat?.combatants.get(id) ?? null;
  }

  _openSheet(ev, card) {
    if (ev.target.closest(".cc-tools, .cc-init, .cc-pips, .cc-hp[data-action]")) return;
    ev.preventDefault();
    try {
      const actor = this._combatant(card.dataset.combatantId)?.actor;
      if (actor?.testUserPermission(game.user, "OBSERVER")) actor.sheet.render({ force: true });
    } catch (err) {
      console.error("carrousel-combat | ouverture de la fiche impossible", err);
      ui.notifications.warn(t("CARROUSEL.errorSheet"));
    }
  }

  _hover(id, on) {
    try {
      const token = this._combatant(id)?.token?.object;
      if (!token || !token.isVisible) return;
      if (on) token._onHoverIn(new MouseEvent("mouseenter"), { hoverOutOthers: true });
      else token._onHoverOut(new MouseEvent("mouseleave"));
    } catch (err) {
      // Survol purement cosmétique : on ignore silencieusement.
    }
  }

  /* --------------------------- Menu clic droit --------------------------- */

  _openMenu(ev, id) {
    this._closeMenu();
    hideSheet();
    const combat = game.combat;
    const c = combat?.combatants.get(id);
    if (!c) return;

    const isGM = game.user.isGM;
    const owner = c.isOwner;
    const isActive = combat.started && combat.combatant?.id === id;
    const held = !!c.getFlag(MODULE_ID, "held");
    const hasHp = !!getVitals(c)?.hp;
    const items = [];

    if (c.actor?.testUserPermission(game.user, "OBSERVER")) {
      items.push({ icon: "fa-id-card", label: "CARROUSEL.menu.sheet", fn: () => c.actor.sheet.render({ force: true }) });
    }
    if (isGM || owner) {
      items.push({ icon: "fa-hourglass-half", label: held ? "CARROUSEL.menu.unhold" : "CARROUSEL.menu.hold", fn: () => CarrouselCombat.doHold(c) });
      if (isActive) items.push({ icon: "fa-person-walking-arrow-right", label: "CARROUSEL.menu.delay", fn: () => CarrouselCombat.doDelay(c) });
    }
    if ((isGM || owner) && c.actor) {
      items.push({ sep: true });
      items.push({ icon: "fa-circle-plus", label: "CARROUSEL.menu.addState", fn: () => CarrouselCombat.doAddState(c) });
      // États graves de L'Appel de Cthulhu (blessure grave, inconscient, mourant, à terre).
      if (game.system.id === "CoC7" && foundry.utils.getProperty(c.actor, "system.status") !== undefined) {
        for (const s of COC7_STATES) {
          items.push({ icon: s.icon, label: s.label, fn: () => toggleCoc7State(c.actor, s.key) });
        }
      }
    }
    if (isGM && c.actor) {
      items.push({ icon: "fa-music", label: "CARROUSEL.menu.jingle", fn: () => CarrouselCombat.doJingle(c) });
    }
    if (isGM) {
      items.push({
        icon: "fa-triangle-exclamation",
        label: c.getFlag(MODULE_ID, "surprised") ? "CARROUSEL.menu.unsurprise" : "CARROUSEL.menu.surprise",
        fn: () => CarrouselCombat.doSurprise(c)
      });
    }
    if (isGM) {
      items.push({ sep: true });
      if (combat.started) items.push({ icon: isActive ? "fa-forward-step" : "fa-play", label: isActive ? "CARROUSEL.tools.pass" : "CARROUSEL.tools.playNow", fn: () => CarrouselCombat.doPlayNow(c) });
      items.push({ icon: "fa-dice-d20", label: "CARROUSEL.tools.reroll", fn: () => game.combat?.rollInitiative([c.id]) });
      items.push({ icon: "fa-pen", label: "CARROUSEL.tools.editInit", fn: () => CarrouselCombat.doEditInit(c) });
      if (hasHp) items.push({ icon: "fa-heart-pulse", label: "CARROUSEL.tools.editHp", fn: () => CarrouselCombat.doEditHp(c) });
      items.push({ icon: "fa-skull", label: "CARROUSEL.tools.defeated", fn: () => CarrouselCombat.doDefeated(c) });
      items.push({ icon: "fa-eye-slash", label: "CARROUSEL.tools.hidden", fn: () => CarrouselCombat.doHidden(c) });
      items.push({ sep: true });
      items.push({ icon: "fa-xmark", label: "CARROUSEL.tools.remove", fn: () => CarrouselCombat.doRemove(c) });
    }
    if (!items.length) return;

    const menu = document.createElement("nav");
    menu.className = "cc-menu cc-themed";
    applyTheme(menu);
    for (const item of items) {
      if (item.sep) { menu.append(document.createElement("hr")); continue; }
      const button = document.createElement("button");
      button.type = "button";
      const icon = document.createElement("i");
      icon.className = `fa-solid ${item.icon}`;
      const label = document.createElement("span");
      label.textContent = t(item.label);
      button.append(icon, label);
      button.addEventListener("click", async () => {
        this._closeMenu();
        try { await item.fn(); } catch (err) { CarrouselCombat._fail(err); }
      });
      menu.append(button);
    }
    document.body.append(menu);

    const rect = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(4, Math.min(ev.clientX, window.innerWidth - rect.width - 8))}px`;
    menu.style.top = `${Math.max(4, Math.min(ev.clientY, window.innerHeight - rect.height - 8))}px`;

    const onDown = (e) => { if (!menu.contains(e.target)) this._closeMenu(); };
    const onKey = (e) => { if (e.key === "Escape") this._closeMenu(); };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    this._menu = {
      cleanup: () => {
        menu.remove();
        document.removeEventListener("pointerdown", onDown, true);
        document.removeEventListener("keydown", onKey, true);
      }
    };
  }

  _closeMenu() {
    if (!this._menu) return;
    this._menu.cleanup();
    this._menu = null;
  }

  /* ------------------------------ Actions ------------------------------ */

  static async onFocus(event, target) {
    try {
      const id = target.closest("[data-combatant-id]")?.dataset.combatantId;
      const token = game.combat?.combatants.get(id)?.token?.object;
      if (!token) return;
      // Maj + clic : cibler / décibler le jeton (comme la touche T de Foundry).
      if (event.shiftKey) {
        if (token.isVisible || game.user.isGM) token.setTarget(!token.isTargeted, { releaseOthers: false });
        return;
      }
      if (token.isOwner) token.control({ releaseOthers: true });
      if (token.isVisible || game.user.isGM) {
        canvas.animatePan({ x: token.center.x, y: token.center.y, duration: 250 });
      }
    } catch (err) {
      console.error("carrousel-combat | focus impossible", err);
    }
  }

  static async onPrevTurn() {
    try { await game.combat?.previousTurn(); } catch (err) { CarrouselCombat._fail(err); }
  }

  static async onNextTurn() {
    try { await game.combat?.nextTurn(); } catch (err) { CarrouselCombat._fail(err); }
  }

  /**
   * Passer au joueur suivant.
   * - MJ ou propriétaire du combattant actif : action directe.
   * - Autre joueur (réglage « tout le monde ») : demande relayée au MJ par socket,
   *   car Foundry n'autorise pas un joueur à modifier le combat d'un autre.
   */
  static async onPass() {
    try {
      const combat = game.combat;
      if (!combat?.started) return;
      if (game.user.isGM || combat.combatant?.isOwner) {
        await combat.nextTurn();
        return;
      }
      if (game.settings.get(MODULE_ID, "playerAdvance") !== "any") return;
      if (!game.users.activeGM) {
        ui.notifications.warn(t("CARROUSEL.noGM"));
        return;
      }
      game.socket.emit(`module.${MODULE_ID}`, {
        action: "nextTurn",
        combatId: combat.id,
        round: combat.round,
        turn: combat.turn,
        userId: game.user.id
      });
    } catch (err) { CarrouselCombat._fail(err); }
  }

  static async onStartCombat() {
    try { await game.combat?.startCombat(); } catch (err) { CarrouselCombat._fail(err); }
  }

  /** MJ : lance l'initiative de tous les combattants qui n'en ont pas encore. */
  static async onRollAll() {
    if (!game.user.isGM) return;
    try { await game.combat?.rollAll(); } catch (err) { CarrouselCombat._fail(err); }
  }

  /** MJ : lance l'initiative des seuls PNJ qui n'en ont pas encore. */
  static async onRollNPC() {
    if (!game.user.isGM) return;
    try { await game.combat?.rollNPC(); } catch (err) { CarrouselCombat._fail(err); }
  }

  /** Joueur : lance l'initiative de tous ses personnages qui n'en ont pas encore. */
  static async onRollMine() {
    try {
      const combat = game.combat;
      if (!combat) return;
      const ids = combat.combatants
        .filter((c) => c.isOwner && (c.initiative === null || c.initiative === undefined) && !c.isDefeated)
        .map((c) => c.id);
      if (ids.length) await combat.rollInitiative(ids);
    } catch (err) { CarrouselCombat._fail(err); }
  }

  /** Terminer le combat (MJ) : Foundry demande lui-même confirmation, puis supprime le combat. */
  static async onEndCombat() {
    if (!game.user.isGM) return;
    try { await game.combat?.endCombat(); } catch (err) { CarrouselCombat._fail(err); }
  }

  static async onRollInit(event, target) {
    event.stopPropagation();
    try {
      const id = target.closest("[data-combatant-id]")?.dataset.combatantId;
      if (id) await game.combat?.rollInitiative([id]);
    } catch (err) { CarrouselCombat._fail(err); }
  }

  static onToggleCollapse() {
    this._collapsed = !this._collapsed;
    this.render({ force: true });
  }

  static async onToggleCompact() {
    await game.settings.set(MODULE_ID, "compact", !game.settings.get(MODULE_ID, "compact"));
  }

  /** Taille des cartes et portraits : de 50 % à 200 %, par pas de 10 %. */
  static async setZoom(value) {
    const zoom = Math.round(Math.max(0.5, Math.min(2, value)) * 10) / 10;
    if (zoom !== game.settings.get(MODULE_ID, "zoom")) await game.settings.set(MODULE_ID, "zoom", zoom);
  }

  static async onZoom(event, target) {
    const dir = Number(target.dataset.dir) || 0;
    await CarrouselCombat.setZoom(game.settings.get(MODULE_ID, "zoom") + dir * 0.1);
  }

  static async onZoomReset() {
    await CarrouselCombat.setZoom(1);
  }

  /** Pastille d'action : le MJ (toutes) ou le propriétaire (la sienne). */
  static async onTogglePip(event, target) {
    event.stopPropagation();
    try {
      const id = target.closest("[data-combatant-id]")?.dataset.combatantId;
      const c = game.combat?.combatants.get(id);
      const pip = target.dataset.pip;
      if (!c || !pip || !(game.user.isGM || c.isOwner)) return;
      const used = new Set(c.getFlag(MODULE_ID, "used") ?? []);
      if (used.has(pip)) used.delete(pip);
      else used.add(pip);
      await c.setFlag(MODULE_ID, "used", [...used]);
    } catch (err) { CarrouselCombat._fail(err); }
  }

  /* ------------------- Outils du MJ (réservés au MJ) ------------------- */

  /** Retrouve le combattant d'un bouton ; renvoie null si l'utilisateur n'est pas MJ. */
  static _gmTarget(target) {
    if (!game.user.isGM) return null;
    const id = target.closest("[data-combatant-id]")?.dataset.combatantId;
    return game.combat?.combatants.get(id) ?? null;
  }

  static async _run(fn) {
    try { await fn(); } catch (err) { CarrouselCombat._fail(err); }
  }

  static async onPlayNow(event, target) {
    event.stopPropagation();
    const c = CarrouselCombat._gmTarget(target);
    if (c) await CarrouselCombat._run(() => CarrouselCombat.doPlayNow(c));
  }

  static async onEditInit(event, target) {
    event.stopPropagation();
    const c = CarrouselCombat._gmTarget(target);
    if (c) await CarrouselCombat._run(() => CarrouselCombat.doEditInit(c));
  }

  static async onEditHp(event, target) {
    event.stopPropagation();
    const c = CarrouselCombat._gmTarget(target);
    if (c) await CarrouselCombat._run(() => CarrouselCombat.doEditHp(c));
  }

  static async onToggleDefeated(event, target) {
    event.stopPropagation();
    const c = CarrouselCombat._gmTarget(target);
    if (c) await CarrouselCombat._run(() => CarrouselCombat.doDefeated(c));
  }

  static async onToggleHidden(event, target) {
    event.stopPropagation();
    const c = CarrouselCombat._gmTarget(target);
    if (c) await CarrouselCombat._run(() => CarrouselCombat.doHidden(c));
  }

  static async onRemoveCombatant(event, target) {
    event.stopPropagation();
    const c = CarrouselCombat._gmTarget(target);
    if (c) await CarrouselCombat._run(() => CarrouselCombat.doRemove(c));
  }

  /* --- Opérations sur un combattant (partagées par les boutons et le menu) --- */

  /** Donne la main à ce combattant (ou passe son tour s'il joue déjà). */
  static async doPlayNow(c) {
    const combat = game.combat;
    if (!combat?.started) return;
    const index = combat.turns.findIndex((turn) => turn.id === c.id);
    if (index === -1) return;
    if (index === combat.turn) await combat.nextTurn();
    else await combat.update({ turn: index });
  }

  static async doEditInit(c) {
    const current = c.initiative;
    const value = await DialogV2.prompt({
      window: { title: t("CARROUSEL.tools.initTitle", { name: c.name }) },
      content: `<div class="form-group"><input type="number" name="init" step="any" value="${Number.isFinite(current) ? current : ""}" autofocus></div>`,
      ok: { label: "OK", callback: (ev, button) => button.form.elements.init.valueAsNumber },
      rejectClose: false
    });
    if (Number.isFinite(value)) await c.update({ initiative: value });
  }

  /** Modifier les PV : « -5 » dégâts, « +3 » soins, « 20 » valeur exacte. */
  static async doEditHp(c) {
    const vit = getVitals(c);
    if (!vit?.hp) return;
    const raw = await DialogV2.prompt({
      window: { title: t("CARROUSEL.tools.hpTitle", { name: c.name }) },
      content: `<p class="hint">${t("CARROUSEL.tools.hpHint")}</p><div class="form-group"><input type="text" name="v" placeholder="-5, +3, 20" autocomplete="off" autofocus></div>`,
      ok: { label: "OK", callback: (ev, button) => button.form.elements.v.value },
      rejectClose: false
    });
    if (!raw) return;
    const s = String(raw).trim().replace(",", ".");
    let next;
    if (/^[+-]\d+(\.\d+)?$/.test(s)) next = vit.hp.value + Number(s);
    else if (/^=?\d+(\.\d+)?$/.test(s)) next = Number(s.replace("=", ""));
    else {
      ui.notifications.warn(t("CARROUSEL.tools.hpInvalid"));
      return;
    }
    next = Math.max(0, Math.min(vit.hp.max, Math.round(next)));
    await setHp(c, next);
  }

  static async doDefeated(c) {
    const defeated = !c.isDefeated;
    await c.update({ defeated });
    const statusId = CONFIG.specialStatusEffects?.DEFEATED;
    if (statusId && c.actor?.toggleStatusEffect) {
      await c.actor.toggleStatusEffect(statusId, { overlay: true, active: defeated });
    }
  }

  static async doHidden(c) {
    await c.update({ hidden: !c.hidden });
  }

  static async doRemove(c) {
    const ok = await DialogV2.confirm({
      window: { title: t("CARROUSEL.tools.remove") },
      content: `<p>${t("CARROUSEL.tools.confirmRemove", { name: foundry.utils.escapeHTML(c.name) })}</p>`,
      rejectClose: false
    });
    if (ok) await c.delete();
  }

  /** Jet de sauvegarde contre la mort (D&D 5e), depuis la carte d'un personnage à 0 PV. */
  static async onDeathSave(event, target) {
    event.stopPropagation();
    try {
      const id = target.closest("[data-combatant-id]")?.dataset.combatantId;
      const c = game.combat?.combatants.get(id);
      if (!c?.actor || !(game.user.isGM || c.isOwner)) return;
      await c.actor.rollDeathSave();
    } catch (err) { CarrouselCombat._fail(err); }
  }

  /** Choisir un état et une durée en rounds (0 = sans durée). */
  static async doAddState(c) {
    const choices = statusChoices();
    if (!choices.length) return;
    const options = choices
      .map((s) => `<option value="${foundry.utils.escapeHTML(s.id)}">${foundry.utils.escapeHTML(s.name)}</option>`)
      .join("");
    const result = await DialogV2.prompt({
      window: { title: t("CARROUSEL.states.dialogTitle", { name: c.name }) },
      content: `
        <div class="form-group"><label>${t("CARROUSEL.states.status")}</label><select name="status">${options}</select></div>
        <div class="form-group"><label>${t("CARROUSEL.states.rounds")}</label><input type="number" name="rounds" min="0" step="1" value="1"></div>
        <p class="hint">${t("CARROUSEL.states.dialogHint")}</p>`,
      ok: {
        label: "OK",
        callback: (ev, button) => ({
          status: button.form.elements.status.value,
          rounds: Math.max(0, Math.floor(Number(button.form.elements.rounds.value) || 0))
        })
      },
      rejectClose: false
    });
    if (result?.status) await addStatus(c, result.status, result.rounds);
  }

  /** Surpris : le combattant saute son tour du premier round (géré par le MJ connecté). */
  static async doSurprise(c) {
    if (c.getFlag(MODULE_ID, "surprised")) await c.unsetFlag(MODULE_ID, "surprised");
    else await c.setFlag(MODULE_ID, "surprised", true);
  }

  /** Jingle personnel : son joué à chaque début de tour de ce personnage (mémorisé sur l'acteur). */
  static async doJingle(c) {
    const actor = c.actor;
    if (!actor) return;
    const current = actor.getFlag(MODULE_ID, "jingle") ?? "";
    const FP = foundry.applications?.apps?.FilePicker?.implementation ?? FilePicker;
    const picker = new FP({
      type: "audio",
      current,
      callback: (path) => actor.setFlag(MODULE_ID, "jingle", path)
    });
    picker.render(true);
    if (current) {
      const clear = await foundry.applications.api.DialogV2.confirm({
        window: { title: t("CARROUSEL.menu.jingle") },
        content: `<p>${foundry.utils.escapeHTML(current)}</p>`,
        yes: { label: t("CARROUSEL.menu.jingleRemove") },
        no: { label: t("CARROUSEL.menu.jingleKeep") },
        rejectClose: false
      });
      if (clear) { picker.close(); await actor.unsetFlag(MODULE_ID, "jingle"); }
    }
  }

  /** Mettre en attente : simple marqueur (levé quand le combattant joue). */
  static async doHold(c) {
    if (c.getFlag(MODULE_ID, "held")) await c.unsetFlag(MODULE_ID, "held");
    else await c.setFlag(MODULE_ID, "held", true);
  }

  /** Retarder : le combattant actif passe juste derrière le suivant dans l'initiative. */
  static async doDelay(c) {
    const combat = game.combat;
    if (!combat?.started) return;
    const index = combat.turns.findIndex((turn) => turn.id === c.id);
    const next = combat.turns[index + 1];
    if (!next || next.initiative === null || next.initiative === undefined) {
      ui.notifications.warn(t("CARROUSEL.menu.delayImpossible"));
      return;
    }
    await c.update({ initiative: next.initiative - 0.01 });
    const nextIndex = combat.turns.findIndex((turn) => turn.id === next.id);
    if (nextIndex !== -1) await combat.update({ turn: nextIndex });
  }

  static _fail(err) {
    console.error("carrousel-combat |", err);
    ui.notifications.error(t("CARROUSEL.errorAction"));
  }
}
