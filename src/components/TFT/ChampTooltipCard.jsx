import React from "react";
import { useStore } from "@nanostores/react";
import {
  dataTFTTraits,
  dataTFTAllItems,
  versionTFT,
  setNumberLatest,
  setNumberPBE,
} from "@stores/dataTFT";
import { getLocalTftImage } from "@utils/images";
import { getChampionUnlockInfo } from "@utils/unlockableChampions.js";
import { getTraitDisplayName } from "@components/main/Admin/TraitsList";
import style from "./css/ChampTooltipCard.module.css";

const resolveChampSplashImg = (champ, versionNumber) => {
  const src = champ?.icon || champ?.squareIcon || champ?.tileIcon || "";
  if (!src) return "";
  if (src.startsWith("http") || src.startsWith("/")) {
    return src.toLowerCase().replace(".tex", ".png");
  }
  const folder = champ?.icon ? "champions/icon" : "champions/tileIcon";
  return getLocalTftImage(src, folder, versionNumber);
};

const resolveAbilityImg = (champ, versionNumber) => {
  const src = champ?.ability_icon || champ?.ability?.icon || "";
  if (!src) return "";
  if (src.startsWith("http") || src.startsWith("/")) return src;
  return getLocalTftImage(src, "champions/habilidad", versionNumber);
};

const resolveItemImg = (item, versionNumber) => {
  if (!item?.icon) return "";
  return item.icon.startsWith("http")
    ? item.icon.toLowerCase().replace(".tex", ".png")
    : getLocalTftImage(
        item.icon,
        item.apiName?.includes("Augment") ? "augments/choiceui" : "items",
        versionNumber
      );
};

const resolveTraitImg = (trait, versionNumber) => {
  if (!trait?.icon) return "";
  return trait.icon.startsWith("http")
    ? trait.icon.toLowerCase().replace(".tex", ".png")
    : getLocalTftImage(trait.icon, "traits", versionNumber);
};

const cleanTftRichText = (raw = "") =>
  String(raw || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/%i:scaleAP%/gi, "⚡")
    .replace(/%i:scaleAD%/gi, "⚔️")
    .replace(/%i:scaleAS%/gi, "🏹")
    .replace(/%i:scaleHealth%/gi, "💚")
    .replace(/%i:scaleArmor%/gi, "🛡️")
    .replace(/%i:scaleMR%/gi, "🔮")
    .replace(/%i:scaleMana%/gi, "💧")
    .replace(/%i:scaleCrit%/gi, "🎯")
    .replace(/%i:[^%]+%/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/@[^@]+@/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const ChampTooltipCard = ({
  champion,
  allTraits: propTraits = null,
  allItems: propItems = null,
  versionNumber: propVersion = null,
}) => {
  const storeTraits = useStore(dataTFTTraits);
  const storeItems = useStore(dataTFTAllItems);
  const activeVersion = useStore(versionTFT);

  if (!champion) return null;

  const allTraits = Array.isArray(propTraits) && propTraits.length > 0 ? propTraits : storeTraits || [];
  const allItems = Array.isArray(propItems) && propItems.length > 0 ? propItems : storeItems || [];
  const versionNumber = String(
    propVersion ||
      champion.tft_set ||
      (activeVersion === "pbe" ? setNumberPBE : setNumberLatest)
  );

  const splashUrl = resolveChampSplashImg(champion, versionNumber);
  const abilIcon = resolveAbilityImg(champion, versionNumber);
  const abilName = champion.ability?.name || champion.ability_name || "";
  const abilDesc = cleanTftRichText(champion.ability?.desc || champion.ability_desc || "");
  const rangeVal = champion.stats?.range ?? champion.range ?? null;
  const manaMax = champion.stats?.mana ?? champion.mana ?? null;
  const manaInit = champion.stats?.initialMana ?? champion.initialMana ?? null;
  const unlockInfo = getChampionUnlockInfo(champion);

  const champTraitsResolved = (champion.traits || [])
    .map((tName) => {
      const tr = allTraits.find((x) => x.apiName === tName || x.name === tName);
      return tr
        ? { name: getTraitDisplayName(tr), icon: resolveTraitImg(tr, versionNumber) }
        : { name: tName, icon: "" };
    })
    .filter(Boolean);

  const recItemsResolved = (champion.recommendedItems || [])
    .slice(0, 8)
    .map((api) => allItems.find((i) => i.apiName === api))
    .filter(Boolean);

  return (
    <div className={style.ttChampCard}>
      <div className={style.ttChampTopBar}>
        <strong>{champion.name}</strong>
        <span className={style.ttChampCostPill}>{champion.cost} 🪙</span>
      </div>

      <div className={style.ttChampSplashWrap}>
        {splashUrl && (
          <img src={splashUrl} alt={champion.name} className={style.ttChampSplash} />
        )}
        <div className={style.ttChampSplashOverlay}>
          {champTraitsResolved.map((tr, i) => (
            <div key={i} className={style.ttChampTraitLine}>
              {tr.icon && <img src={tr.icon} alt={tr.name} />}
              <span>{tr.name}</span>
            </div>
          ))}
        </div>
      </div>

      {unlockInfo?.isUnlockable && unlockInfo.description && (
        <div className={style.ttChampUnlockBox}>
          <div className={style.ttChampUnlockTitle}>🔓 Cómo desbloquear</div>
          <div className={style.ttChampUnlockDesc}>{unlockInfo.description}</div>
        </div>
      )}

      {(champion.role || rangeVal != null) && (
        <div className={style.ttChampRoleRow}>
          {champion.role && <span className={style.ttChampRolePill}>{champion.role}</span>}
          {rangeVal != null && <span className={style.ttChampRange}>↗ {rangeVal}</span>}
        </div>
      )}

      {(abilName || abilDesc) && (
        <div className={style.ttChampAbilityBox}>
          <div className={style.ttChampAbilityHeader}>
            <div className={style.ttChampAbilityTitle}>
              {abilIcon && <img src={abilIcon} alt={abilName} />}
              <strong>{abilName}</strong>
            </div>
            {manaMax != null && (
              <span className={style.ttChampMana}>
                💧 {manaInit != null ? `${manaInit}/` : ""}
                {manaMax}
              </span>
            )}
          </div>
          {abilDesc && <div className={style.ttChampAbilityDesc}>{abilDesc}</div>}
        </div>
      )}

      {recItemsResolved.length > 0 && (
        <div className={style.ttChampItemsRow}>
          {recItemsResolved.map((it) => (
            <img key={it.apiName} src={resolveItemImg(it, versionNumber)} alt={it.name} />
          ))}
        </div>
      )}
    </div>
  );
};

export default ChampTooltipCard;
