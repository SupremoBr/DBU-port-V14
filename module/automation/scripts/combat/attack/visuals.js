import { getAttackVisualSettings } from "../../visual-config.js";
import { dbuEsc } from "./common.js";

const DBU_GIF_CONFIG = {
  enabled: true,
  maxHeight: 240,
  objectFit: "cover"
};

// Fallback para golpes antigos sem VISUAL: / MACRO: na descrição.
const ATTACK_VISUAL_FALLBACK = {
  "Kamehameha": "Visual Kamehameha",
  "Galick Gun": "Visual Galick Gun",
  "Death Beam": "Visual Death Beam",
  "Ki Blast": "Visual Ki Blast",
  "Punch": "Visual Punch",
  "Final Flash": "Visual Final Flash",
  "Explosive Wave": "Visual Explosive Wave"
};

function dbuDescriptionToText(description) {
  const raw = String(description || "");
  if (!raw) return "";

  try {
    const element = document.createElement("div");
    element.innerHTML = raw;
    return element.innerText || element.textContent || raw;
  } catch {
    return raw;
  }
}

function dbuReadDescription(obj) {
  if (!obj) return "";

  const candidates = [
    obj.description,
    obj.desc,
    obj.notes,
    obj.flavor,
    obj.text,
    obj.system?.description,
    obj.system?.desc,
    obj.system?.notes,
    obj.system?.details?.description
  ];

  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) return candidate;
  }

  return "";
}

function dbuGetSourceDescription(actor, source) {
  let description = dbuReadDescription(source);
  if (description) return description;

  const key = String(source?.key || "");

  // Attack Reference: ref_0, ref_1...
  if (key.startsWith("ref_")) {
    const index = Number(key.substring(4));
    if (Number.isInteger(index)) {
      const ref = actor.system.attackRefs?.[index];
      description = dbuReadDescription(ref);
      if (description) return description;
    }
  }

  // Signature Technique: tech_ID
  if (key.startsWith("tech_")) {
    const techId = key.substring(5);
    const tech = (actor.system.signatureTechniques || []).find(entry =>
      String(entry.id ?? entry._id ?? "") === techId
    );
    description = dbuReadDescription(tech);
    if (description) return description;
  }

  // Fallback pelo nome.
  const sourceName = String(source?.name || "").trim().toLowerCase();
  if (!sourceName) return "";

  const attackRef = (actor.system.attackRefs || []).find(entry =>
    String(entry?.name || "").trim().toLowerCase() === sourceName
  );
  description = dbuReadDescription(attackRef);
  if (description) return description;

  const technique = (actor.system.signatureTechniques || []).find(entry =>
    String(entry?.name || "").trim().toLowerCase() === sourceName
  );

  return dbuReadDescription(technique);
}

// GIF / VISUAL NA DESCRIÇÃO

function dbuValidateHttpUrl(value) {
  if (!value) return "";

  let url = String(value).trim();
  const markdown = url.match(/\((https?:\/\/[^)\s]+)\)/i);
  if (markdown?.[1]) url = markdown[1];
  else {
    const direct = url.match(/https?:\/\/[^\s<>"')\]]+/i);
    if (direct?.[0]) url = direct[0];
  }

  url = url.replace(/[.,;]+$/, "");

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    return parsed.href;
  } catch {
    return "";
  }
}

function dbuExtractGif(description) {
  if (!DBU_GIF_CONFIG.enabled) return "";

  const raw = String(description || "");
  if (!raw) return "";

  const htmlLink = raw.match(
    /GIF\s*:\s*(?:<[^>]+>\s*)*<a[^>]+href=["'](https?:\/\/[^"']+)["']/i
  );
  if (htmlLink?.[1]) {
    const result = dbuValidateHttpUrl(htmlLink[1]);
    if (result) return result;
  }

  const text = dbuDescriptionToText(raw);

  const markdown = text.match(
    /GIF\s*:\s*\[[^\]]*?\]\((https?:\/\/[^\s)]+)\)/i
  );
  if (markdown?.[1]) {
    const result = dbuValidateHttpUrl(markdown[1]);
    if (result) return result;
  }

  const direct = text.match(/GIF\s*:\s*(https?:\/\/[^\s<>"']+)/i);
  if (direct?.[1]) return dbuValidateHttpUrl(direct[1]);

  return "";
}

function dbuExtractVisualMacroName(description) {
  const text = dbuDescriptionToText(description);
  if (!text) return "";

  const match = text.match(/(?:^|\n)\s*(?:VISUAL|MACRO)\s*:\s*([^\n\r]+)/i);
  if (!match?.[1]) return "";

  return String(match[1])
    .trim()
    .replace(/^['"]|['"]$/g, "")
    .trim();
}

function dbuGetVisualMacroName(actor, source) {
  const description = dbuGetSourceDescription(actor, source);
  const fromDescription = dbuExtractVisualMacroName(description);
  if (fromDescription) return fromDescription;

  const wanted = String(source?.name || "").trim().toLowerCase();
  for (const [attackName, macroName] of Object.entries(ATTACK_VISUAL_FALLBACK)) {
    if (attackName.trim().toLowerCase() === wanted) return macroName;
  }

  return "";
}

export function dbuAttackGifHTML(gifUrl) {
  if (!gifUrl) return "";

  return `
    <div class="dbu-attack-gif" style="margin:8px 0 10px;overflow:hidden;border-radius:6px;line-height:0;">
      <img
        src="${dbuEsc(gifUrl)}"
        alt="Attack animation"
        loading="lazy"
        style="display:block;width:100%;max-height:${DBU_GIF_CONFIG.maxHeight}px;object-fit:${DBU_GIF_CONFIG.objectFit};border:0;"
      >
    </div>
  `;
}

export async function dbuRunVisual(actor, attackerToken, targetTokens, source, attackData, visualMacroName) {
  if (!visualMacroName) return;

  const macro = game.macros.getName(visualMacroName);
  if (!macro) {
    console.warn(`DBU | Macro visual não encontrada: ${visualMacroName}`);
    ui.notifications.warn(`Macro visual não encontrada: ${visualMacroName}`);
    return;
  }

  const targets = Array.from(targetTokens || []);
  const firstTarget = targets[0] || null;

  try {
    await macro.execute({
      actor,
      token: attackerToken,
      attacker: actor,
      attackerToken,
      target: firstTarget,
      targetToken: firstTarget,
      targets,
      attack: source,
      source,
      attackData,
      attackAction: "attack",
      action: "attack",
      isAreaAttack: targets.length > 1
    });
  } catch (error) {
    console.error(`DBU | Erro na macro visual ${visualMacroName}:`, error);
    ui.notifications.error(`Erro executando visual: ${visualMacroName}`);
  }
}

export function attackVisuals(actor, source) {
  const description = dbuGetSourceDescription(actor, source);
  const visualSettings = getAttackVisualSettings(actor, source.key);

  let gif = dbuExtractGif(description);
  if (visualSettings?.gifMode === "custom") gif = visualSettings.gif || "";
  else if (visualSettings?.gifMode === "none") gif = "";

  let visual = dbuExtractVisualMacroName(description) || dbuGetVisualMacroName(actor, source);
  if (visualSettings?.visualMode === "custom") visual = visualSettings.visualMacro || "";
  else if (visualSettings?.visualMode === "none") visual = "";
  return { description, gif, visual };
}
