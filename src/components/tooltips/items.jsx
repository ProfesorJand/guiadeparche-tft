import { SanitizedComponent, replaceVariables } from "./functions.jsx";
import style from "./tooltips.module.css";
import { dataTFTAllItems } from "@stores/dataTFT.js";
import { getLocalTftImage } from "@utils/images.js";
import {
  isBasicComponentItem,
  CRAFTABLE_BASE_STATS_FALLBACK,
  getEmblemBaseStatsFromComposition,
  SUPPORT_ITEM_DESCRIPTIONS_ES,
} from "@utils/itemStatsFallback.js";
import { useStore } from "@nanostores/react";

const normalizeCompApi = (api = "") =>
  String(api).replace(/^DA_Component_/i, "TFT_Item_").toLowerCase();

const normalizeName = (s = "") =>
  String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

const parseEffectsObj = (rawEffects) => {
  if (!rawEffects) return null;
  if (typeof rawEffects === "object") return rawEffects;
  if (typeof rawEffects === "string") {
    try {
      const parsed = JSON.parse(rawEffects);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
};

const formatPercentStat = (val, isDecimalThreshold = 3) => {
  const num = Number(val);
  if (!Number.isFinite(num) || num === 0) return null;
  const pct = Math.abs(num) <= isDecimalThreshold ? Math.round(num * 100) : Math.round(num);
  return pct !== 0 ? `${pct}%` : null;
};

const formatFlatStat = (val) => {
  const num = Number(val);
  if (!Number.isFinite(num) || num === 0) return null;
  const rounded = Math.round(num);
  return rounded !== 0 ? `${rounded}` : null;
};

// Mapeo a los íconos oficiales extraídos de FModel (UI_Shared/Content/Textures/Icons)
const STAT_ICON_MAP = {
  health: "/tft/assets/stats/T_Icon_Health.png",
  ad: "/tft/assets/stats/T_Icon_Attack_Damage.png",
  ap: "/tft/assets/stats/T_Icon_Ability_Power.png",
  as: "/tft/assets/stats/T_Icon_Attack_Speed.png",
  armor: "/tft/assets/stats/T_Icon_Armor.png",
  mr: "/tft/assets/stats/T_Icon_Magic_Resist.png",
  mana: "/tft/assets/stats/T_Icon_Mana.png",
  manaRegen: "/tft/assets/stats/T_Icon_Mana_Regen.png",
  crit: "/tft/assets/stats/T_Icon_Crit_Chance.png",
  omnivamp: "/tft/assets/stats/T_Icon_Omnivamp.png",
  amp: "/tft/assets/stats/T_Icon_Damage_Amp.png",
};

// Extrae las bonificaciones base de estadísticas del objeto `effects`
const extractItemBaseStats = (rawEffects) => {
  const fx = parseEffectsObj(rawEffects);
  if (!fx) return [];

  const stats = [];

  const healthVal = formatFlatStat(fx.Health);
  if (healthVal) stats.push({ key: "health", label: "Vida", value: healthVal, color: "#4ade80" });

  const adVal = formatPercentStat(fx.AD, 3);
  if (adVal) stats.push({ key: "ad", label: "Daño de Ataque", value: adVal, color: "#fb923c" });

  const apVal = formatPercentStat(fx.AP, 0.99);
  if (apVal) stats.push({ key: "ap", label: "Poder de Habilidad", value: apVal, color: "#38bdf8" });

  const asVal = formatPercentStat(fx.AS, 0.99);
  if (asVal) stats.push({ key: "as", label: "Velocidad de Ataque", value: asVal, color: "#facc15" });

  const armorVal = formatFlatStat(fx.Armor);
  if (armorVal) stats.push({ key: "armor", label: "Armadura", value: armorVal, color: "#fbbf24" });

  const mrVal = formatFlatStat(fx.MagicResist);
  if (mrVal) stats.push({ key: "mr", label: "Resistencia Mágica", value: mrVal, color: "#c084fc" });

  const manaVal = formatFlatStat(fx.Mana);
  if (manaVal) stats.push({ key: "mana", label: "Maná", value: manaVal, color: "#60a5fa" });

  const manaRegenVal = formatFlatStat(fx.ManaRegen);
  if (manaRegenVal) stats.push({ key: "manaRegen", label: "Regeneración de Maná", value: manaRegenVal, color: "#38b6ff" });

  const critVal = formatPercentStat(fx.CritChance, 0.99);
  if (critVal) stats.push({ key: "crit", label: "Prob. de Crítico", value: critVal, color: "#f87171" });

  const rawOmni = fx.StatOmnivamp ?? fx.Omnivamp;
  const omniVal = formatPercentStat(rawOmni, 2);
  if (omniVal) stats.push({ key: "omnivamp", label: "Omnivampirismo", value: omniVal, color: "#fb7185" });

  const rawAmp =
    fx["{1543aa48}"] !== undefined
      ? fx["{1543aa48}"]
      : fx.DamageAmp !== undefined && Number(fx.DamageAmp) <= 1
        ? fx.DamageAmp
        : null;
  const ampVal = formatPercentStat(rawAmp, 1);
  if (ampVal) stats.push({ key: "amp", label: "Amplificación de Daño", value: ampVal, color: "#f97316" });

  const rawDur = fx["{cd951938}"] ?? fx.BaseDurability ?? fx.Durability;
  const durVal = formatPercentStat(rawDur, 1);
  if (durVal) stats.push({ key: "durability", label: "Durabilidad", value: durVal, color: "#93c5fd" });

  const rangeVal = formatFlatStat(fx.HexRangeIncrease);
  if (rangeVal) stats.push({ key: "range", label: "Alcance", value: `+${rangeVal}`, color: "#e2e8f0" });

  return stats;
};

const renderStatIcon = (key, color, label) => {
  const iconUrl = STAT_ICON_MAP[key];
  if (iconUrl) {
    return (
      <span
        className={style.itemStatMaskIcon}
        style={{
          backgroundColor: color,
          WebkitMaskImage: `url(${iconUrl})`,
          maskImage: `url(${iconUrl})`,
        }}
        aria-label={label}
      />
    );
  }

  if (key === "durability") {
    return (
      <svg viewBox="0 0 16 16" width="14" height="14" fill={color} aria-hidden="true">
        <path d="M2 2h4v2H4v2H2V2zm8 0h4v4h-2V4h-2V2zM2 10h2v2h2v2H2v-4zm10 0h2v4h-4v-2h2v-2zM5 5h6v6H5V5zm1.8 1.8v2.4h2.4V6.8H6.8z" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 16 16" width="13" height="13" fill={color} aria-hidden="true">
      <circle cx="8" cy="8" r="4" />
    </svg>
  );
};

const TooltipItem = ({
  apiName = "",
  desc_item = null,
  desc = null,
  desc_item_EN = null,
  effects,
  name,
  nombre,
  name_EN,
  icon,
  composition,
  compositionItems = null,
  tft_set = null,
}) => {
  const $dataTFTAllItems = useStore(dataTFTAllItems);
  const displayName = name || nombre || name_EN || "";
  const iconVersion = tft_set ? String(tft_set) : undefined;

  let parsedEffects = parseEffectsObj(effects);
  const hasOwnEffects = parsedEffects && Object.keys(parsedEffects).length > 0;

  // Si el ítem viene de FModel (DA_*) con effects vacío, buscamos su par con effects o el respaldo estático
  if (!hasOwnEffects) {
    const normDisplay = normalizeName(displayName);
    const normEn = normalizeName(name_EN);
    const siblingWithEffects = ($dataTFTAllItems || []).find((cand) => {
      if (!cand || cand.apiName === apiName) return false;
      const candFx = parseEffectsObj(cand.effects);
      if (!candFx || Object.keys(candFx).length === 0) return false;
      return (
        (normDisplay && normalizeName(cand.name || cand.nombre) === normDisplay) ||
        (normEn && normalizeName(cand.name_EN) === normEn)
      );
    });
    if (siblingWithEffects) {
      parsedEffects = parseEffectsObj(siblingWithEffects.effects);
    } else if (CRAFTABLE_BASE_STATS_FALLBACK[apiName]) {
      parsedEffects = CRAFTABLE_BASE_STATS_FALLBACK[apiName];
    }
  }

  // Componentes básicos ya muestran su bonificación en la descripción; omitimos duplicarla arriba
  const isBasicComp = isBasicComponentItem(apiName);
  const isEmblem = String(apiName || "").toLowerCase().includes("emblem");

  let baseStats = isBasicComp ? [] : extractItemBaseStats(parsedEffects);
  if (!isBasicComp && isEmblem && baseStats.length === 0) {
    baseStats = extractItemBaseStats(getEmblemBaseStatsFromComposition(composition));
  }

  // Descripción del ítem (con respaldo en español para ítems Support que vienen vacíos en el JSON)
  const finalDesc =
    desc_item ||
    desc ||
    desc_item_EN ||
    SUPPORT_ITEM_DESCRIPTIONS_ES[apiName] ||
    "";

  return (
    <div className={style.tooltipContent}>
      <div className={style.tooltipHeader}>
        <div className={style.tooltipImageContainer}>
          <img className={style.tooltipImage} src={getLocalTftImage(icon, "items", iconVersion)} alt={displayName} />
        </div>
        {composition?.length > 0 && (
          <div className={style.compositionItemContainer}>
            {composition.map((item, i) => {
              const compObj =
                (Array.isArray(compositionItems) ? compositionItems[i] : null) ||
                $dataTFTAllItems.find(
                  (data) =>
                    data.apiName === item ||
                    normalizeCompApi(data.apiName) === normalizeCompApi(item)
                );
              return (
                <img
                  key={i}
                  className={style.tooltipImage}
                  src={getLocalTftImage(compObj?.icon, "items", iconVersion)}
                  alt={compObj?.name || item}
                />
              );
            })}
          </div>
        )}
      </div>

      <div className={style.tooltipDataContainer}>
        <div className={style.tooltipTitle}>{displayName}</div>
        {name_EN && name_EN.toLowerCase() !== displayName.toLowerCase() && (
          <div className={style.tooltipSubtitle}>{name_EN}</div>
        )}

        {baseStats.length > 0 && (
          <div className={style.itemBaseStatsRow}>
            {baseStats.map((st) => (
              <span
                key={st.key}
                className={style.itemBaseStatPill}
                title={st.label}
              >
                <span className={style.itemBaseStatVal}>{st.value}</span>
                {renderStatIcon(st.key, st.color, st.label)}
              </span>
            ))}
          </div>
        )}

        {finalDesc && (
          <SanitizedComponent
            htmlContent={replaceVariables(finalDesc, parsedEffects)}
          />
        )}
      </div>
    </div>
  );
};

export default TooltipItem;
