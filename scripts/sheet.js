import { MODULE_ID, applyTheme, displayName, portraitOf } from "./util.js";
import { getVitals } from "./adapters.js";

/**
 * Mini-fiche au survol d'une carte : l'essentiel d'un personnage (CA, PV, jets de sauvegarde…)
 * sans ouvrir sa feuille. Les données viennent du système de jeu ; tout ce qui manque est ignoré.
 */

const t = (key) => game.i18n.localize(key);
const get = (obj, path) => foundry.utils.getProperty(obj, path);
const ok = (v) => v !== undefined && v !== null && v !== "" && !Number.isNaN(v);
const signed = (n) => (Number(n) >= 0 ? `+${n}` : `${n}`);

let timer = null;
let tip = null;

/** Sections { title?, rows: [{ label, value }] } selon le système de jeu. */
function sections(c) {
  const actor = c.actor;
  const out = [];
  if (!actor) return out;

  if (game.system.id === "dnd5e") {
    const attr = actor.system?.attributes ?? {};
    const main = [];
    const ac = get(attr, "ac.value");
    if (ok(ac)) main.push({ label: "CA", value: ac });
    const init = get(attr, "init.total") ?? get(attr, "init.mod");
    if (ok(init)) main.push({ label: t("CARROUSEL.sheet.init"), value: signed(init) });
    const walk = get(attr, "movement.walk");
    if (ok(walk) && walk) main.push({ label: t("CARROUSEL.sheet.speed"), value: `${walk} ${get(attr, "movement.units") ?? ""}`.trim() });
    const dc = get(attr, "spell.dc") ?? get(attr, "spelldc");
    if (ok(dc) && dc) main.push({ label: t("CARROUSEL.sheet.spellDC"), value: dc });
    const prc = get(actor.system, "skills.prc.passive");
    if (ok(prc)) main.push({ label: t("CARROUSEL.sheet.passivePerception"), value: prc });
    if (main.length) out.push({ rows: main });

    const saves = [];
    for (const [key, ab] of Object.entries(actor.system?.abilities ?? {})) {
      const raw = ab?.save?.value ?? ab?.save;
      if (!ok(raw) || typeof raw === "object") continue;
      const label = CONFIG.DND5E?.abilities?.[key]?.abbreviation ?? key.toUpperCase();
      saves.push({ label: String(label).toUpperCase(), value: signed(raw) });
    }
    if (saves.length) out.push({ title: t("CARROUSEL.sheet.saves"), rows: saves, grid: true });
    return out;
  }

  if (game.system.id === "CoC7") {
    const a = actor.system?.attribs ?? {};
    const rows = [];
    const add = (label, path, fmt) => {
      const v = get(a, path);
      if (ok(v)) rows.push({ label, value: fmt ? fmt(v) : v });
    };
    add("SAN", "san.value", (v) => (ok(a.san?.max) ? `${v}/${a.san.max}` : v));
    add("PM", "mp.value", (v) => (ok(a.mp?.max) ? `${v}/${a.mp.max}` : v));
    add(t("CARROUSEL.sheet.luck"), "lck.value");
    add("MOV", "mov.value");
    add(t("CARROUSEL.sheet.build"), "build.value");
    add(t("CARROUSEL.sheet.db"), "db.value");
    if (rows.length) out.push({ rows });

    const chars = [];
    for (const [key, ch] of Object.entries(actor.system?.characteristics ?? {})) {
      const v = typeof ch === "object" ? ch?.value : ch;
      if (ok(v) && typeof v !== "object") chars.push({ label: key.toUpperCase(), value: v });
    }
    if (chars.length) out.push({ title: t("CARROUSEL.sheet.characteristics"), rows: chars, grid: true });
    return out;
  }

  // Système inconnu : on affiche ce que l'adaptateur sait lire.
  const vit = getVitals(c);
  if (vit?.stats?.length) out.push({ rows: vit.stats.map((s) => ({ label: s.label, value: s.value })) });
  return out;
}

function build(c) {
  const el = document.createElement("aside");
  el.className = "cc-sheet cc-themed";
  applyTheme(el);

  const head = document.createElement("header");
  const pic = document.createElement("div");
  pic.className = "cc-sheet-pic";
  pic.style.backgroundImage = `url("${portraitOf(c)}")`;
  const title = document.createElement("strong");
  title.textContent = displayName(c);
  head.append(pic, title);
  el.append(head);

  const vit = getVitals(c);
  if (vit?.hp) {
    const hp = document.createElement("div");
    hp.className = `cc-sheet-hp ${vit.level}`;
    const bar = document.createElement("span");
    bar.style.width = `${vit.pct}%`;
    const txt = document.createElement("em");
    txt.textContent = `${t("CARROUSEL.sheet.hp")} ${vit.hp.value}/${vit.hp.max}${vit.hp.temp ? ` (+${vit.hp.temp})` : ""}`;
    hp.append(bar, txt);
    el.append(hp);
  }

  for (const sec of sections(c)) {
    const block = document.createElement("section");
    if (sec.title) {
      const h = document.createElement("h4");
      h.textContent = sec.title;
      block.append(h);
    }
    const list = document.createElement("div");
    list.className = sec.grid ? "cc-sheet-grid" : "cc-sheet-rows";
    for (const row of sec.rows) {
      const cell = document.createElement("div");
      const label = document.createElement("span");
      label.textContent = row.label;
      const value = document.createElement("b");
      value.textContent = row.value;
      cell.append(label, value);
      list.append(cell);
    }
    block.append(list);
    el.append(block);
  }

  const effects = c.actor ? [...c.actor.effects].filter((e) => !e.disabled && !e.isSuppressed).map((e) => e.name) : [];
  if (effects.length) {
    const fx = document.createElement("p");
    fx.className = "cc-sheet-fx";
    fx.textContent = effects.slice(0, 8).join(" · ");
    el.append(fx);
  }
  return el;
}

function show(card, c) {
  hideSheet();
  tip = build(c);
  document.body.append(tip);
  const r = card.getBoundingClientRect();
  const w = tip.offsetWidth;
  const h = tip.offsetHeight;
  const left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
  let top = r.bottom + 8;
  if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 8);
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
}

export function scheduleSheet(card, c) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    try { show(card, c); } catch (err) { console.warn("carrousel-combat | mini-fiche impossible", err); }
  }, 450);
}

export function hideSheet() {
  clearTimeout(timer);
  tip?.remove();
  tip = null;
}
