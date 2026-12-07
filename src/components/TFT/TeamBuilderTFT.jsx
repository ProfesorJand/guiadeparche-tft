import React, { useEffect, useMemo, useState } from "react";
import { useStore } from "@nanostores/react";
import {
  dataTFTChampions,
  dataTFTAllItems,
  dataTFTItemsBySetMap,
  dataTFTTraits,
  versionTFT,
  setNumberLatest,
  setNumberPBE,
  loadDataTFTFromAPI,
  AllCraftableItems,
  AllBasicItems,
  findTraitsStyles,
  buildTeamPlannerCode,
} from "@stores/dataTFT";
import {
  composicionTFT,
  actualizarComposicionTFT,
  reiniciarComposicionTFT,
} from "@stores/tft/dataFormularioCrear.js";
import { getLocalTftImage } from "@utils/images";
import { isChampionUnlockable } from "@utils/unlockableChampions.js";
import { getTraitDisplayName } from "@components/main/Admin/TraitsList";
import NuevoBuilderTFT from "@components/TFT/NuevoBuilderTFT.jsx";
import Tooltip from "@components/tooltips";
import style from "./css/TeamBuilderTFT.module.css";

const CHAMP_SORT_TABS = [
  { key: "cost", label: "Coste" },
  { key: "name", label: "Nombre" },
  { key: "unlock", label: "Desbloqueables" },
  { key: "trait", label: "Rasgo" },
];

const ITEM_TABS = [
  { key: "craftable", label: "Crafteables" },
  { key: "radiant", label: "Radiantes" },
  { key: "artifact", label: "Artefactos" },
  { key: "emblem", label: "Emblemas" },
  { key: "support", label: "Supports" },
  { key: "other", label: "Otros" },
];

const BARD_HORN_ITEM = {
  apiName: "DA_19_BardHornOfTheTraveler",
  name: "Bard's Horn of the Traveler",
  desc: "Objeto único de Bard. Solo puede equiparse en Bard.",
  icon: "tft19_bard_horn_of_the_traveler.png",
  composition: [],
  incompatibleTraits: [],
  tft_set: "19",
};

const GUFENG_SCROLL_ITEMS_FALLBACK = [
  {
    apiName: "DA_Heavenscale19_DangerousItem",
    name: "Pergamino de la Bestia",
    icon: "tft19_heavenscale_beastscroll.png",
    composition: [],
    incompatibleTraits: [],
    tft_set: "19",
  },
  {
    apiName: "DA_Heavenscale19_HeavenlyPrayer",
    name: "Pergamino de Plegaria Celestial",
    icon: "tft19_heavenscale_heavenlyscroll.png",
    composition: [],
    incompatibleTraits: [],
    tft_set: "19",
  },
];

const GUFENG_SCROLL_APIS = new Set(GUFENG_SCROLL_ITEMS_FALLBACK.map((i) => i.apiName));

const RADIANT_MATRIX_APIS = [
  ["TFT5_Item_DeathbladeRadiant","TFT5_Item_GiantSlayerRadiant","TFT5_Item_HextechGunbladeRadiant","TFT5_Item_SpearOfShojinRadiant","TFT5_Item_GuardianAngelRadiant","TFT5_Item_BloodthirsterRadiant","TFT5_Item_SteraksGageRadiant","TFT5_Item_InfinityEdgeRadiant"],
  ["TFT5_Item_GiantSlayerRadiant","TFT5_Item_RapidFirecannonRadiant","TFT5_Item_GuinsoosRagebladeRadiant","TFT5_Item_StatikkShivRadiant","TFT5_Item_TitansResolveRadiant","TFT5_Item_RunaansHurricaneRadiant","TFT5_Item_LeviathanRadiant","TFT5_Item_LastWhisperRadiant"],
  ["TFT5_Item_HextechGunbladeRadiant","TFT5_Item_GuinsoosRagebladeRadiant","TFT5_Item_RabadonsDeathcapRadiant","TFT5_Item_ArchangelsStaffRadiant","TFT5_Item_CrownguardRadiant","TFT5_Item_IonicSparkRadiant","TFT5_Item_MorellonomiconRadiant","TFT5_Item_JeweledGauntletRadiant"],
  ["TFT5_Item_SpearOfShojinRadiant","TFT5_Item_StatikkShivRadiant","TFT5_Item_ArchangelsStaffRadiant","TFT5_Item_BlueBuffRadiant","TFT5_Item_FrozenHeartRadiant","TFT5_Item_AdaptiveHelmRadiant","TFT5_Item_RedemptionRadiant","TFT5_Item_HandOfJusticeRadiant"],
  ["TFT5_Item_GuardianAngelRadiant","TFT5_Item_TitansResolveRadiant","TFT5_Item_CrownguardRadiant","TFT5_Item_FrozenHeartRadiant","TFT5_Item_BrambleVestRadiant","TFT5_Item_GargoyleStoneplateRadiant","TFT5_Item_SunfireCapeRadiant","TFT5_Item_NightHarvesterRadiant"],
  ["TFT5_Item_BloodthirsterRadiant","TFT5_Item_RunaansHurricaneRadiant","TFT5_Item_IonicSparkRadiant","TFT5_Item_AdaptiveHelmRadiant","TFT5_Item_GargoyleStoneplateRadiant","TFT5_Item_DragonsClawRadiant","TFT5_Item_SpectralGauntletRadiant","TFT5_Item_QuicksilverRadiant"],
  ["TFT5_Item_SteraksGageRadiant","TFT5_Item_LeviathanRadiant","TFT5_Item_MorellonomiconRadiant","TFT5_Item_RedemptionRadiant","TFT5_Item_SunfireCapeRadiant","TFT5_Item_SpectralGauntletRadiant","TFT5_Item_WarmogsArmorRadiant","TFT5_Item_TrapClawRadiant"],
  ["TFT5_Item_InfinityEdgeRadiant","TFT5_Item_LastWhisperRadiant","TFT5_Item_JeweledGauntletRadiant","TFT5_Item_HandOfJusticeRadiant","TFT5_Item_NightHarvesterRadiant","TFT5_Item_QuicksilverRadiant","TFT5_Item_TrapClawRadiant","TFT5_Item_ThiefsGlovesRadiant"],
];

const CURATED_ARTIFACT_APIS = [
  "TFT_Item_Artifact_AegisOfDawn",
  "TFT_Item_Artifact_AegisOfDusk",
  "TFT_Item_Artifact_HellfireHatchet",
  "TFT_Item_Artifact_CappaJuice",
  "TFT_Item_Artifact_Dawncore",
  "TFT_Item_Artifact_EternalPact",
  "TFT_Item_Artifact_VoidGauntlet",
  "TFT_Item_Artifact_TheIndomitable",
  "TFT_Item_Artifact_NavoriFlickerblades",
  "TFT_Item_Artifact_StatikkShiv",
  "TFT_Item_Artifact_TitanicHydra",
  "TFT_Item_Artifact_BlightingJewel",
  "TFT4_Item_OrnnDeathsDefiance",
  "TFT_Item_Artifact_Fishbones",
  "TFT_Item_Artifact_ForbiddenIdol",
  "TFT7_Item_ShimmerscaleGamblersBlade",
  "TFT4_Item_OrnnTheCollector",
  "DA_Artifact_HorizonFocus",
  "TFT9_Item_OrnnHullbreaker",
  "TFT4_Item_OrnnInfinityForce",
  "TFT_Item_Artifact_LichBane",
  "TFT_Item_Artifact_LightshieldCrest",
  "TFT_Item_Artifact_LudensTempest",
  "TFT4_Item_OrnnMuramana",
  "TFT_Item_Artifact_Mittens",
  "TFT7_Item_ShimmerscaleMogulsMail",
  "TFT_Item_Artifact_RapidFirecannon",
  "TFT_Item_Artifact_SeekersArmguard",
  "TFT_Item_Artifact_SilvermereDawn",
  "TFT_Item_Artifact_TalismanOfAscension",
  "TFT_Item_Artifact_WitsEnd",
  "TFT4_Item_OrnnZhonyasParadox",
];

const CURATED_SUPPORT_APIS = [
  "TFT_Item_BansheesVeil",
  "TFT_Item_AegisOfTheLegion",
  "TFT_Item_Chalice",
  "TFT_Item_SupportKnightsVow",
  "TFT_Item_LocketOfTheIronSolari",
  "TFT_Item_Moonstone",
  "TFT7_Item_ShimmerscaleHeartOfGold",
  "TFT4_Item_OrnnObsidianCleaver",
  "TFT4_Item_OrnnRanduinsSanctum",
  "TFT_Item_Shroud",
  "TFT_Item_Spite",
  "TFT_Item_EternalFlame",
  "TFT_Item_UnstableTreasureChest",
  "TFT_Item_RadiantVirtue",
  "TFT_Item_ZekesHerald",
  "TFT_Item_Zephyr",
  "TFT5_Item_ZzRotPortalRadiant",
];

// Orden visual de hexágonos (1-indexed: fila 1..4, col 1..7, igual que NuevoBuilderTFT)
const ALL_HEX_COORDS = [];
for (let fila = 1; fila <= 4; fila++) {
  for (let col = 1; col <= 7; col++) {
    ALL_HEX_COORDS.push({ fila, col, hexIndex: fila * 10 + col });
  }
}

const STAR_MULTIPLIER = { 1: 1, 2: 3, 3: 9, 4: 27 };

const getTierRank = (svgName = "") => {
  if (svgName.includes("prismatic")) return 4;
  if (svgName.includes("gold")) return 3;
  if (svgName.includes("silver")) return 2;
  if (svgName.includes("bronze")) return 1;
  return 0;
};

const getHexBgStyle = (svgName = "", isUnique = false) => {
  if (isUnique) {
    return {
      background: "linear-gradient(145deg, #ea580c 0%, #9a3412 100%)",
    };
  }
  if (svgName.includes("prismatic")) {
    return {
      backgroundImage: "url(/hexagonos/hex-prismatic.webp)",
      backgroundSize: "130%",
      backgroundPosition: "center",
    };
  }
  if (svgName.includes("gold")) return { backgroundColor: "#e6b800" };
  if (svgName.includes("silver")) return { backgroundColor: "#94a3b8" };
  if (svgName.includes("bronze")) return { backgroundColor: "#a16f44" };
  return { backgroundColor: "#334155" };
};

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

const resolveChampImg = (champ, versionNumber) => {
  if (!champ?.tileIcon) return "";
  return champ.tileIcon.includes("http")
    ? champ.tileIcon.toLowerCase().replace(".tex", ".png")
    : getLocalTftImage(champ.tileIcon, "champions/tileIcon", versionNumber);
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

// ============================================================================
// Codificación ultra-compacta v3 (hash determinístico de 3 caracteres Base62, sin MySQL)
// Formato: ?b=3.{hex1char}{champHash3}[*{stars}][.{itemHash3}{itemHash3}...][!{extras}]-...
// Ejemplo: ?b=3.0k4M*3.8pQ2xZ!C-4b7N*2.1aB
// ============================================================================
const BASE62 = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

const hash3 = (str = "") => {
  const s = String(str || "");
  if (!s) return "";
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const n = (h >>> 0) % 238328; // 62^3
  return (
    BASE62[Math.floor(n / 3844)] +
    BASE62[Math.floor((n % 3844) / 62)] +
    BASE62[n % 62]
  );
};

const EXTRA_CODE_TO_TRAIT = {
  B1: "DA_Heartsteel19",
  B2: "DA_IonicSpark19",
  B3: "DA_KDA19",
  B4: "DA_Pentakill19",
  B5: "DA_TrueDamage19",
};
const TRAIT_TO_EXTRA_CODE = Object.fromEntries(
  Object.entries(EXTRA_CODE_TO_TRAIT).map(([k, v]) => [v, k])
);

const OCEANSONG_TO_CODE = {
  bongos: "O1",
  maracas: "O2",
  panflute: "O3",
  rainstick: "O4",
  steeldrum: "O5",
  ukelele: "O6",
};
const CODE_TO_OCEANSONG = Object.fromEntries(
  Object.entries(OCEANSONG_TO_CODE).map(([k, v]) => [v, k])
);

const encodeBoardToParam = (tablero = []) => {
  const entries = (tablero || [])
    .filter((cell) => cell && (cell.apiNameCampeon || cell.oceansongInstrument || cell.sinergiaExtraMissFortune))
    .map((cell) => {
      const fila = Math.max(1, Math.min(4, Number(cell.fila || 1)));
      const col = Math.max(1, Math.min(7, Number(cell.col || 1)));
      const hexChar = ((fila - 1) * 7 + (col - 1)).toString(36); // 1 carácter (0..r)
      const champTok = cell.apiNameCampeon ? hash3(cell.apiNameCampeon) : "";
      const stars = Math.max(1, Math.min(4, Number(cell.estrella || cell.estrellas || 1)));
      const starPart = stars > 1 ? `*${stars}` : "";

      const itemHashes = Array.isArray(cell.apiNameItemsDelCampeon)
        ? cell.apiNameItemsDelCampeon.filter(Boolean).slice(0, 3).map((api) => hash3(api))
        : [];
      const itemsPart = itemHashes.length > 0 ? `.${itemHashes.join("")}` : "";

      const extras = [];
      if (Array.isArray(cell.sinergiasExtraKhazix)) {
        cell.sinergiasExtraKhazix.forEach((tr) => {
          if (tr === "DA_Collab19") extras.push("C");
          else if (tr) extras.push(`K:${tr}`);
        });
      }
      if (cell.sinergiaExtraMissFortune) {
        extras.push(TRAIT_TO_EXTRA_CODE[cell.sinergiaExtraMissFortune] || `E:${cell.sinergiaExtraMissFortune}`);
      }
      if (cell.heartsteelSelector === "selector1") extras.push("H1");
      else if (cell.heartsteelSelector === "selector2") extras.push("H2");
      if (cell.oceansongInstrument) {
        extras.push(OCEANSONG_TO_CODE[cell.oceansongInstrument] || `O:${cell.oceansongInstrument}`);
      }
      const extraPart = extras.length > 0 ? `!${extras.join(",")}` : "";

      return `${hexChar}${champTok}${starPart}${itemsPart}${extraPart}`;
    });

  if (entries.length === 0) return "";
  return `3.${entries.join("-")}`;
};

const decodeBoardFromParam = (param = "", champLookup = [], itemLookup = []) => {
  if (!param) return null;
  const raw = String(param).trim();

  // Formato v3 (hash de 3 caracteres por campeón e ítem)
  if (raw.startsWith("3.")) {
    try {
      const champByHash = new Map();
      champByHash.set(hash3("tft19_aatrox"), "tft19_aatrox");
      (champLookup || []).forEach((c) => {
        if (c?.apiName) champByHash.set(hash3(c.apiName), c.apiName);
      });

      const itemByHash = new Map();
      itemByHash.set(hash3(BARD_HORN_ITEM.apiName), BARD_HORN_ITEM.apiName);
      GUFENG_SCROLL_ITEMS_FALLBACK.forEach((it) => {
        itemByHash.set(hash3(it.apiName), it.apiName);
      });
      (itemLookup || []).forEach((it) => {
        if (it?.apiName) itemByHash.set(hash3(it.apiName), it.apiName);
      });

      const body = raw.slice(2);
      if (!body) return null;

      return body
        .split("-")
        .filter(Boolean)
        .map((chunk) => {
          let main = chunk;
          let extraRaw = "";
          const bangIdx = chunk.indexOf("!");
          if (bangIdx !== -1) {
            main = chunk.slice(0, bangIdx);
            extraRaw = chunk.slice(bangIdx + 1);
          }

          const dotIdx = main.indexOf(".");
          const head = dotIdx === -1 ? main : main.slice(0, dotIdx);
          const itemsStr = dotIdx === -1 ? "" : main.slice(dotIdx + 1);

          const hexIdx = parseInt(head[0], 36);
          if (Number.isNaN(hexIdx) || hexIdx < 0 || hexIdx >= 28) return null;
          const fila = Math.floor(hexIdx / 7) + 1;
          const col = (hexIdx % 7) + 1;

          const restHead = head.slice(1);
          const [champHash, starsStr] = restHead.split("*");
          const apiNameCampeon = champHash ? (champByHash.get(champHash) || "") : "";
          const stars = Math.max(1, Math.min(4, parseInt(starsStr || "1", 10) || 1));

          const apiNameItemsDelCampeon = [];
          for (let i = 0; i + 3 <= itemsStr.length && apiNameItemsDelCampeon.length < 3; i += 3) {
            const ih = itemsStr.slice(i, i + 3);
            const resolved = itemByHash.get(ih);
            if (resolved) apiNameItemsDelCampeon.push(resolved);
          }

          let sinergiaExtraMissFortune = "";
          let sinergiasExtraKhazix = [];
          let heartsteelSelector = "";
          let oceansongInstrument = "";

          if (extraRaw) {
            extraRaw.split(",").filter(Boolean).forEach((tok) => {
              if (tok === "C") sinergiasExtraKhazix.push("DA_Collab19");
              else if (tok === "H1") heartsteelSelector = "selector1";
              else if (tok === "H2") heartsteelSelector = "selector2";
              else if (EXTRA_CODE_TO_TRAIT[tok]) sinergiaExtraMissFortune = EXTRA_CODE_TO_TRAIT[tok];
              else if (CODE_TO_OCEANSONG[tok]) oceansongInstrument = CODE_TO_OCEANSONG[tok];
              else if (tok.startsWith("K:")) sinergiasExtraKhazix.push(tok.slice(2));
              else if (tok.startsWith("E:")) sinergiaExtraMissFortune = tok.slice(2);
              else if (tok.startsWith("O:")) oceansongInstrument = tok.slice(2);
            });
          }

          if (!apiNameCampeon && !oceansongInstrument && !sinergiaExtraMissFortune) return null;

          return {
            fila,
            col,
            apiNameCampeon,
            apiNameItemsDelCampeon,
            estrella: stars,
            estrellas: stars,
            sinergiaExtraMissFortune,
            sinergiasExtraKhazix,
            isRiftbeast: false,
            heartsteelSelector,
            oceansongInstrument,
          };
        })
        .filter(Boolean);
    } catch {
      return null;
    }
  }

  // Respaldo retrocompatible para enlaces v1 (base64 JSON)
  try {
    let b64 = raw.replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    const binary = atob(b64);
    const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json);
    if (!Array.isArray(parsed)) return null;

    return parsed
      .filter((item) => item && Number.isFinite(Number(item.f)) && Number.isFinite(Number(item.c)))
      .map((item) => ({
        fila: Number(item.f),
        col: Number(item.c),
        apiNameCampeon: item.a || "",
        apiNameItemsDelCampeon: Array.isArray(item.i) ? item.i.slice(0, 3) : [],
        estrella: Number(item.s || 1),
        estrellas: Number(item.s || 1),
        sinergiaExtraMissFortune: item.e || "",
        sinergiasExtraKhazix: Array.isArray(item.k) ? item.k : [],
        isRiftbeast: false,
        heartsteelSelector: item.h || "",
        oceansongInstrument: item.o || "",
      }));
  } catch {
    return null;
  }
};

const TeamBuilderTFT = ({
  initialChampions = [],
  initialItems = [],
  initialTraits = [],
}) => {
  const currentVersion = useStore(versionTFT);
  const versionNumber = currentVersion === "latest" ? setNumberLatest : setNumberPBE;
  const storeChampions = useStore(dataTFTChampions) || [];
  const storeItems = useStore(dataTFTAllItems) || [];
  const itemsBySetMap = useStore(dataTFTItemsBySetMap) || {};
  const storeTraits = useStore(dataTFTTraits) || [];
  const comp = useStore(composicionTFT);

  const allChampions = storeChampions.length > 0 ? storeChampions : initialChampions;
  const allItems = storeItems.length > 0 ? storeItems : initialItems;
  const allTraits = storeTraits.length > 0 ? storeTraits : initialTraits;

  const [champSearch, setChampSearch] = useState("");
  const [champSort, setChampSort] = useState("cost");
  const [itemTab, setItemTab] = useState("craftable");
  const [itemSearch, setItemSearch] = useState("");
  const [selectedComponent, setSelectedComponent] = useState("");
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [pendingUrlParam, setPendingUrlParam] = useState("");

  // Auto-scroll suave al arrastrar un campeón u objeto hacia arriba/abajo de la pantalla
  useEffect(() => {
    let rafId = null;
    let scrollVelocity = 0;

    const stepScroll = () => {
      if (scrollVelocity !== 0) {
        window.scrollBy(0, scrollVelocity);
        rafId = requestAnimationFrame(stepScroll);
      } else {
        rafId = null;
      }
    };

    const handleGlobalDragOver = (e) => {
      const marginTop = 140;
      const marginBottom = 110;
      const y = e.clientY;
      const vh = window.innerHeight;

      if (y < marginTop) {
        const ratio = (marginTop - y) / marginTop;
        scrollVelocity = -Math.max(8, Math.round(ratio * 24));
      } else if (y > vh - marginBottom) {
        const ratio = (y - (vh - marginBottom)) / marginBottom;
        scrollVelocity = Math.max(8, Math.round(ratio * 24));
      } else {
        scrollVelocity = 0;
      }

      if (scrollVelocity !== 0 && !rafId) {
        rafId = requestAnimationFrame(stepScroll);
      }
    };

    const stopScroll = () => {
      scrollVelocity = 0;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    window.addEventListener("dragover", handleGlobalDragOver);
    window.addEventListener("dragend", stopScroll);
    window.addEventListener("drop", stopScroll);
    return () => {
      stopScroll();
      window.removeEventListener("dragover", handleGlobalDragOver);
      window.removeEventListener("dragend", stopScroll);
      window.removeEventListener("drop", stopScroll);
    };
  }, []);

  // Hidratar nanostores al instante con los datos precargados del servidor (0ms)
  // y refrescar en segundo plano si aún no se cargó la API completa
  useEffect(() => {
    reiniciarComposicionTFT();
    const targetSet = String(versionNumber);
    if (dataTFTChampions.get().length === 0 && initialChampions.length > 0) {
      dataTFTChampions.set(initialChampions);
    }
    if (dataTFTAllItems.get().length === 0 && initialItems.length > 0) {
      dataTFTAllItems.set(initialItems);
      dataTFTItemsBySetMap.set({
        ...dataTFTItemsBySetMap.get(),
        [targetSet]: initialItems,
      });
    }
    if (dataTFTTraits.get().length === 0 && initialTraits.length > 0) {
      dataTFTTraits.set(initialTraits);
    }
    if (!storeChampions.length || !storeItems.length || !storeTraits.length) {
      loadDataTFTFromAPI({ version: currentVersion });
    }

    // Si la URL trae un builder compartido (?b=...), guardarlo para hidratarlo con el catálogo completo
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const encodedBoard = params.get("b");
      if (encodedBoard) {
        setPendingUrlParam(encodedBoard);
        const restoredTablero = decodeBoardFromParam(
          encodedBoard,
          allChampions,
          allItems
        );
        if (restoredTablero && restoredTablero.length > 0) {
          actualizarComposicionTFT({
            posicionamiento: [{ nombre: "Compo Builder", tablero: restoredTablero }],
          });
        }
      }
    }
  }, []);

  // Cuando termina de cargar el catálogo completo de la API (radiantes/artefactos),
  // re-hidrata el tablero compartido por URL una sola vez para asegurar todos los ítems
  useEffect(() => {
    if (!pendingUrlParam || storeChampions.length === 0 || storeItems.length === 0) return;
    const restoredTablero = decodeBoardFromParam(pendingUrlParam, storeChampions, storeItems);
    if (restoredTablero && restoredTablero.length > 0) {
      actualizarComposicionTFT({
        posicionamiento: [{ nombre: "Compo Builder", tablero: restoredTablero }],
      });
    }
    setPendingUrlParam("");
  }, [pendingUrlParam, storeChampions, storeItems]);

  const tablero = useMemo(() => {
    const raw = comp?.posicionamiento?.[0]?.tablero || [];
    return raw.filter((c) => c && (c.apiNameCampeon || c.oceansongInstrument || c.sinergiaExtraMissFortune));
  }, [comp?.posicionamiento]);

  // Filtrar campeones del set activo (excluir invocaciones/coste 0 no jugables)
  const setChampions = useMemo(() => {
    const targetSet = String(versionNumber);
    return (allChampions || [])
      .filter((c) => {
        if (!c?.apiName || !c?.tileIcon) return false;
        const cost = Number(c.cost || 0);
        if (cost <= 0 || cost > 10) return false;
        const apiLower = c.apiName.toLowerCase();
        const matchesSet =
          (c.tft_set && String(c.tft_set) === targetSet) ||
          apiLower.startsWith(`tft${targetSet}_`) ||
          apiLower.startsWith("da_");
        return matchesSet;
      })
      .sort((a, b) => (a.cost || 0) - (b.cost || 0) || (a.name || "").localeCompare(b.name || ""));
  }, [allChampions, versionNumber]);

  // Filtrar campeones según búsqueda y pestaña
  const filteredChampions = useMemo(() => {
    const q = champSearch.trim().toLowerCase();
    return setChampions.filter((c) => {
      if (champSort === "unlock" && !isChampionUnlockable(c)) return false;
      if (!q) return true;
      const inName = (c.name || "").toLowerCase().includes(q);
      const inTrait = (c.traits || []).some((t) => {
        const traitObj = allTraits.find((tr) => tr.name === t || tr.apiName === t);
        const displayName = traitObj ? getTraitDisplayName(traitObj) : t;
        return String(t).toLowerCase().includes(q) || String(displayName).toLowerCase().includes(q);
      });
      return inName || inTrait;
    });
  }, [setChampions, champSearch, champSort, allTraits]);

  // Agrupaciones de campeones para renderizado ordenado
  const championsByCost = useMemo(() => {
    const groups = new Map();
    filteredChampions.forEach((c) => {
      const cost = Number(c.cost || 1);
      const groupKey = cost >= 5 ? 5 : cost;
      if (!groups.has(groupKey)) groups.set(groupKey, []);
      groups.get(groupKey).push(c);
    });
    return Array.from(groups.entries()).sort((a, b) => a[0] - b[0]);
  }, [filteredChampions]);

  const championsByTrait = useMemo(() => {
    const groups = new Map();
    filteredChampions.forEach((c) => {
      (c.traits || []).forEach((tName) => {
        const traitObj = allTraits.find((tr) => tr.name === tName || tr.apiName === tName);
        const label = traitObj ? getTraitDisplayName(traitObj) : tName;
        if (!groups.has(label)) groups.set(label, { traitObj, champs: [] });
        groups.get(label).champs.push(c);
      });
    });
    return Array.from(groups.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [filteredChampions, allTraits]);

  const championsByName = useMemo(() => {
    return [...filteredChampions].sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  }, [filteredChampions]);

  // Ítems exclusivos del set activo + matrices exactas (Crafteables 10x10, Radiantes 8x8, Artefactos, Emblemas, Supports)
  const activeSetItems = useMemo(() => {
    const targetSet = String(versionNumber);
    if (Array.isArray(itemsBySetMap?.[targetSet]) && itemsBySetMap[targetSet].length > 0) {
      return itemsBySetMap[targetSet];
    }
    return (allItems || []).filter((item) => String(item?.tft_set || "") === targetSet);
  }, [itemsBySetMap, allItems, versionNumber]);

  const basicComponents = useMemo(() => {
    return (AllBasicItems(allItems) || []).filter((i) => i?.apiName && i?.icon);
  }, [allItems]);

  const craftableMatrix = useMemo(() => {
    return AllCraftableItems(allItems) || [];
  }, [allItems]);

  const radiantMatrix = useMemo(() => {
    return RADIANT_MATRIX_APIS.flatMap((row) =>
      row.map((api) => allItems.find((i) => i?.apiName === api) || null)
    );
  }, [allItems]);

  const curatedArtifacts = useMemo(() => {
    return CURATED_ARTIFACT_APIS
      .map((api) => allItems.find((i) => i?.apiName === api))
      .filter((i) => i && i.icon);
  }, [allItems]);

  const curatedSupports = useMemo(() => {
    return CURATED_SUPPORT_APIS
      .map((api) => allItems.find((i) => i?.apiName === api))
      .filter((i) => i && i.icon);
  }, [allItems]);

  const curatedOthers = useMemo(() => {
    const scrolls = GUFENG_SCROLL_ITEMS_FALLBACK.map(
      (fallback) => allItems.find((i) => i?.apiName === fallback.apiName) || fallback
    );
    return [BARD_HORN_ITEM, ...scrolls];
  }, [allItems]);

  const activeSetEmblems = useMemo(() => {
    const source = activeSetItems.length > 0 ? activeSetItems : allItems;
    const seen = new Set();
    return source
      .filter((item) => {
        if (!item?.apiName || !item?.icon) return false;
        const isEmb =
          item.apiName.includes("Emblem") ||
          (item.name && (item.name.toLowerCase().includes("emblem") || item.name.toLowerCase().includes("emblema")));
        if (!isEmb) return false;
        const key = String(item.name || item.apiName).trim().toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => {
        const aCraftable = Array.isArray(a.composition) && a.composition.length > 0 ? 1 : 0;
        const bCraftable = Array.isArray(b.composition) && b.composition.length > 0 ? 1 : 0;
        if (aCraftable !== bCraftable) return bCraftable - aCraftable;
        return (a.name || "").localeCompare(b.name || "");
      });
  }, [activeSetItems, allItems]);

  const normalizeComponentKey = (raw = "") =>
    String(raw)
      .trim()
      .toLowerCase()
      .replace(/^da_component_|^tft_item_|^da_/, "")
      .replace(/[^a-z0-9]/g, "");

  const itemMatchesFilter = (item) => {
    if (!item) return false;
    const q = itemSearch.trim().toLowerCase();
    if (q) {
      const okSearch =
        (item.name || "").toLowerCase().includes(q) ||
        (item.apiName || "").toLowerCase().includes(q);
      if (!okSearch) return false;
    }
    if (itemTab === "craftable" && selectedComponent) {
      const targetNorm = normalizeComponentKey(selectedComponent);
      const compList = Array.isArray(item.composition) ? item.composition : [];
      if (!compList.some((cApi) => normalizeComponentKey(cApi) === targetNorm)) return false;
    }
    return true;
  };

  const isFilteringItems = Boolean(itemSearch.trim() || (itemTab === "craftable" && selectedComponent));

  // Calcular sinergias activas e inactivas del tablero (para el panel izquierdo)
  const traitsSummary = useMemo(() => {
    const map = {};
    const seenChamps = new Set();

    tablero.forEach((cell) => {
      if (!cell?.apiNameCampeon) return;
      const champObj = allChampions.find((c) => c.apiName === cell.apiNameCampeon);
      if (!champObj) return;

      const champStars = Number(cell.estrella || cell.estrellas || 1);
      const alreadyCounted = seenChamps.has(cell.apiNameCampeon);
      seenChamps.add(cell.apiNameCampeon);

      if (!alreadyCounted) {
        const resolvedTraits = (champObj.traits || []).map((tName) => {
          return allTraits.find((tr) => tr.name === tName || tr.apiName === tName);
        }).filter(Boolean);

        // Sinergia extra (Miss Fortune / Sona)
        if (cell.sinergiaExtraMissFortune && cell.sinergiaExtraMissFortune !== "Espina Negra") {
          const extra = allTraits.find(
            (tr) => tr.apiName === cell.sinergiaExtraMissFortune || tr.name === cell.sinergiaExtraMissFortune
          );
          if (extra) resolvedTraits.push(extra);
        }

        // Sinergias extra (Kha'Zix / Collab)
        if (Array.isArray(cell.sinergiasExtraKhazix)) {
          cell.sinergiasExtraKhazix.forEach((kTrait) => {
            const extra = allTraits.find((tr) => tr.apiName === kTrait || tr.name === kTrait);
            if (extra) resolvedTraits.push(extra);
          });
        }

        resolvedTraits.forEach((traitObj) => {
          const api = traitObj.apiName;
          if (!api || api.toLowerCase().includes("undetermined")) return;
          if (!map[api]) {
            map[api] = { traitObj, count: 0 };
          }
          const inc = api === "DA_KDA19" ? champStars : 1;
          map[api].count += inc;
        });
      }

      // Emblemas equipados en el campeón (si es emblema K/DA suma las estrellas del campeón)
      (cell.apiNameItemsDelCampeon || []).forEach((itemApi) => {
        const itemObj = allItems.find((i) => i.apiName === itemApi);
        if (itemObj?.incompatibleTraits?.length > 0) {
          const traitObj = allTraits.find((tr) => tr.apiName === itemObj.incompatibleTraits[0]);
          if (traitObj?.apiName) {
            if (!map[traitObj.apiName]) {
              map[traitObj.apiName] = { traitObj, count: 0 };
            }
            const inc = traitObj.apiName === "DA_KDA19" ? champStars : 1;
            map[traitObj.apiName].count += inc;
          }
        }
      });
    });

    return Object.values(map)
      .map(({ traitObj, count }) => {
        const stylesMap = findTraitsStyles(traitObj.apiName.replace(" ", "")) || {};
        const breakpoints = Object.keys(stylesMap)
          .map(Number)
          .filter((n) => !Number.isNaN(n) && n > 0)
          .sort((a, b) => a - b);

        let activeSvg = "hex-default.webp";
        let activeThreshold = 0;
        for (let i = breakpoints.length - 1; i >= 0; i--) {
          if (count >= breakpoints[i]) {
            activeThreshold = breakpoints[i];
            activeSvg = stylesMap[breakpoints[i]];
            break;
          }
        }

        const isUnique = breakpoints.length === 1 && breakpoints[0] === 1 && activeThreshold > 0;
        const isPrismatic = !isUnique && activeSvg.includes("prismatic");
        const tierRank = isUnique ? 2.5 : getTierRank(activeSvg);

        const traitChamps = setChampions.filter((c) =>
          (c.traits || []).some((tn) => tn === traitObj.apiName || tn === traitObj.name)
        );
        const traitStylesMap = stylesMap;

        return {
          apiName: traitObj.apiName,
          name: getTraitDisplayName(traitObj),
          nameEn: traitObj.name_EN || "",
          desc: traitObj.desc_trait || traitObj.desc || "",
          icon: resolveTraitImg(traitObj, versionNumber),
          count,
          breakpoints,
          traitStylesMap,
          traitChamps,
          activeThreshold,
          activeSvg,
          isUnique,
          isPrismatic,
          tierRank,
        };
      })
      .sort((a, b) => b.tierRank - a.tierRank || b.count - a.count || a.name.localeCompare(b.name));
  }, [tablero, allChampions, allItems, allTraits, versionNumber]);

  // Regla Set 19: Aatrox (tft19_aatrox) aparece automáticamente al llegar a 4 Rock (DA_DemonVision19)
  // y desaparece automáticamente si hay menos de 4 Rock en el tablero.
  useEffect(() => {
    const rockEntry = traitsSummary.find((t) => t.apiName === "DA_DemonVision19");
    const rockCount = rockEntry?.count || 0;
    const hasAatrox = tablero.some((c) => c?.apiNameCampeon === "tft19_aatrox");

    if (rockCount >= 4 && !hasAatrox) {
      const occupied = new Set(tablero.map((c) => c.fila * 10 + c.col));
      const freeHex = ALL_HEX_COORDS.find((h) => !occupied.has(h.hexIndex));
      if (!freeHex) return;

      const currentPos = comp?.posicionamiento?.length
        ? [...comp.posicionamiento]
        : [{ nombre: "Compo Builder", tablero: [] }];

      const nextTablero = [
        ...tablero,
        {
          fila: freeHex.fila,
          col: freeHex.col,
          apiNameCampeon: "tft19_aatrox",
          apiNameItemsDelCampeon: [],
          estrella: 1,
          estrellas: 1,
          sinergiaExtraMissFortune: "",
          sinergiasExtraKhazix: [],
          isRiftbeast: false,
          heartsteelSelector: "",
          oceansongInstrument: "",
        },
      ];
      currentPos[0] = { ...(currentPos[0] || { nombre: "Compo Builder" }), tablero: nextTablero };
      actualizarComposicionTFT({ posicionamiento: currentPos });
    } else if (rockCount < 4 && hasAatrox) {
      const currentPos = comp?.posicionamiento?.length
        ? [...comp.posicionamiento]
        : [{ nombre: "Compo Builder", tablero: [] }];
      const nextTablero = tablero.filter((c) => c?.apiNameCampeon !== "tft19_aatrox");
      currentPos[0] = { ...(currentPos[0] || { nombre: "Compo Builder" }), tablero: nextTablero };
      actualizarComposicionTFT({ posicionamiento: currentPos });
    }
  }, [traitsSummary, tablero]);

  // Totales de unidades, oro y componentes necesarios
  const boardMetrics = useMemo(() => {
    let unitCount = 0;
    let totalGold = 0;
    const componentCounts = new Map();
    const specialEquipped = [];

    tablero.forEach((cell) => {
      if (!cell?.apiNameCampeon) return;
      const isAatroxSummon = cell.apiNameCampeon === "tft19_aatrox";
      const champObj = allChampions.find((c) => c.apiName === cell.apiNameCampeon);
      if (champObj && !isAatroxSummon) {
        unitCount += 1;
        const stars = Number(cell.estrella || cell.estrellas || 1);
        totalGold += Number(champObj.cost || 0) * (STAR_MULTIPLIER[stars] || 1);
      }

      (cell.apiNameItemsDelCampeon || []).forEach((itemApi) => {
        const itemObj = allItems.find((i) => i.apiName === itemApi);
        if (!itemObj) return;
        const comps = Array.isArray(itemObj.composition) ? itemObj.composition : [];
        if (comps.length > 0) {
          comps.forEach((cApi) => {
            componentCounts.set(cApi, (componentCounts.get(cApi) || 0) + 1);
          });
        } else {
          specialEquipped.push(itemObj);
        }
      });
    });

    const componentsList = Array.from(componentCounts.entries())
      .map(([apiName, count]) => ({
        item: allItems.find((i) => i.apiName === apiName),
        apiName,
        count,
      }))
      .filter((entry) => entry.item)
      .sort((a, b) => b.count - a.count);

    return { unitCount, totalGold, componentsList, specialEquipped };
  }, [tablero, allChampions, allItems]);

  // Drag start para campeón (formato exacto que consume NuevoBuilderTFT)
  const handleChampDragStart = (e, champ) => {
    const resolvedTraits = (champ.traits || [])
      .map((tName) => allTraits.find((tr) => tr.name === tName || tr.apiName === tName))
      .filter(Boolean);

    const payload = {
      apiName: champ.apiName,
      nombre: champ.name,
      name: champ.name,
      img: resolveChampImg(champ, versionNumber),
      icon: resolveChampImg(champ, versionNumber),
      coste: champ.cost || 1,
      cost: champ.cost || 1,
      traits: resolvedTraits,
    };
    e.dataTransfer.setData("campeon", JSON.stringify(payload));
  };

  // Clic en un campeón: colocarlo en el primer hexágono libre (caso único: Rakan coloca 3 copias)
  const handleChampClick = (champ) => {
    const isRakan = String(champ?.apiName || "").toLowerCase() === "tft19_rakan";
    const copiesToPlace = isRakan ? 3 : 1;

    const occupied = new Set(tablero.map((c) => c.fila * 10 + c.col));
    const freeHexes = ALL_HEX_COORDS.filter((h) => !occupied.has(h.hexIndex)).slice(0, copiesToPlace);
    if (freeHexes.length === 0) return;

    const currentPos = comp?.posicionamiento?.length
      ? [...comp.posicionamiento]
      : [{ nombre: "Compo Builder", tablero: [] }];

    const nuevos = freeHexes.map((freeHex) => ({
      fila: freeHex.fila,
      col: freeHex.col,
      apiNameCampeon: champ.apiName,
      apiNameItemsDelCampeon: [],
      estrella: 1,
      estrellas: 1,
      sinergiaExtraMissFortune: "",
      sinergiasExtraKhazix: [],
      isRiftbeast: false,
      heartsteelSelector: "",
      oceansongInstrument: "",
    }));

    const nextTablero = [
      ...(currentPos[0]?.tablero || []).filter((c) => c && (c.apiNameCampeon || c.oceansongInstrument || c.sinergiaExtraMissFortune)),
      ...nuevos,
    ];

    currentPos[0] = { ...(currentPos[0] || { nombre: "Compo Builder" }), tablero: nextTablero };
    actualizarComposicionTFT({ posicionamiento: currentPos });
  };

  // Drag start para objeto (formato exacto que consume NuevoBuilderTFT)
  const handleItemDragStart = (e, item) => {
    e.dataTransfer.setData("item", JSON.stringify(item));
  };

  // Clic en un objeto: equiparlo en el primer campeón compatible con menos de 3 objetos
  const handleItemClick = (item) => {
    const currentPos = comp?.posicionamiento?.length ? [...comp.posicionamiento] : [];
    const currentTablero = [...(currentPos[0]?.tablero || [])];

    const isEligible = (cell) => {
      if (!cell?.apiNameCampeon || (cell.apiNameItemsDelCampeon || []).length >= 3) return false;
      if (item.apiName === BARD_HORN_ITEM.apiName) {
        return String(cell.apiNameCampeon).toLowerCase() === "tft19_bard";
      }
      if (GUFENG_SCROLL_APIS.has(item.apiName)) {
        const champObj = allChampions.find((c) => c.apiName === cell.apiNameCampeon);
        const hasNativeGuFeng = (champObj?.traits || []).some((tName) => {
          const tr = allTraits.find((x) => x.name === tName || x.apiName === tName);
          return tr?.apiName === "DA_Heavenscale19" || String(tName).toLowerCase() === "gu feng";
        });
        const hasGuFengEmblem = (cell.apiNameItemsDelCampeon || []).some((itApi) => {
          const itObj = allItems.find((x) => x.apiName === itApi);
          return itObj?.incompatibleTraits?.[0] === "DA_Heavenscale19";
        });
        return hasNativeGuFeng || hasGuFengEmblem;
      }
      return true;
    };

    const targetIdx = currentTablero.findIndex(isEligible);
    if (targetIdx === -1) {
      if (item.apiName === BARD_HORN_ITEM.apiName) {
        alert("Bard's Horn of the Traveler solo se puede equipar en Bard.");
      } else if (GUFENG_SCROLL_APIS.has(item.apiName)) {
        alert("Este pergamino solo se puede equipar en campeones con el rasgo Gu Feng.");
      }
      return;
    }

    currentTablero[targetIdx] = {
      ...currentTablero[targetIdx],
      apiNameItemsDelCampeon: [
        ...(currentTablero[targetIdx].apiNameItemsDelCampeon || []),
        item.apiName,
      ],
    };
    currentPos[0] = { ...currentPos[0], tablero: currentTablero };
    actualizarComposicionTFT({ posicionamiento: currentPos });
  };

  const handleClearBoard = () => {
    const currentPos = comp?.posicionamiento?.length
      ? [...comp.posicionamiento]
      : [{ nombre: "Compo Builder", tablero: [] }];
    currentPos[0] = { ...currentPos[0], tablero: [] };
    actualizarComposicionTFT({ posicionamiento: currentPos, sinergias: [] });
    if (typeof window !== "undefined" && window.location.search) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  };

  const handleCopyBuilderLink = async () => {
    const latestTablero = composicionTFT.get()?.posicionamiento?.[0]?.tablero || tablero;
    const encoded = encodeBoardToParam(latestTablero);
    if (!encoded || typeof window === "undefined") return;
    const shareUrl = `${window.location.origin}${window.location.pathname}?b=${encoded}`;
    window.history.replaceState(null, "", shareUrl);
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch (err) {
      console.error("No se pudo copiar el enlace del builder:", err);
    }
  };

  const handleCopyTeamCode = async () => {
    const champApiNames = [
      ...new Set(
        tablero
          .map((c) => c.apiNameCampeon)
          .filter((api) => api && api !== "tft19_aatrox")
      ),
    ];
    if (champApiNames.length === 0) return;
    const code = buildTeamPlannerCode(champApiNames);
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2200);
    } catch (err) {
      console.error("No se pudo copiar el código del planificador:", err);
    }
  };

  const renderTraitTooltipContent = (t) => {
    const descClean = cleanTftRichText(t.desc);
    const boardChampSet = new Set(tablero.map((c) => c?.apiNameCampeon).filter(Boolean));
    const showEn = t.nameEn && t.nameEn.toLowerCase() !== t.name.toLowerCase();

    return (
      <div className={style.ttTraitCard}>
        <div className={style.ttTraitHeader}>
          <div className={style.ttTraitIconBox}>
            {t.icon && <img src={t.icon} alt={t.name} />}
          </div>
          <div className={style.ttTraitTitleWrap}>
            <div className={style.ttTraitTitleRow}>
              <strong>{t.name}</strong>
              {showEn && <span className={style.ttTraitEn}>({t.nameEn})</span>}
            </div>
            {t.breakpoints.length > 0 && (
              <div className={style.ttTraitBpRow}>
                {t.breakpoints.map((bp) => {
                  const svg = t.traitStylesMap?.[bp] || "";
                  const tierCls = t.isUnique
                    ? style.ttBpUnique
                    : svg.includes("prismatic")
                    ? style.ttBpPrismatic
                    : svg.includes("gold")
                    ? style.ttBpGold
                    : svg.includes("silver")
                    ? style.ttBpSilver
                    : style.ttBpBronze;
                  const isAct = bp === t.activeThreshold;
                  return (
                    <span
                      key={bp}
                      className={`${style.ttBpPill} ${tierCls} ${isAct ? style.ttBpCurrent : ""}`}
                    >
                      {bp}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {descClean && <div className={style.ttTraitDesc}>{descClean}</div>}

        {t.traitChamps && t.traitChamps.length > 0 && (
          <div className={style.ttTraitChampsGrid}>
            {t.traitChamps.map((c) => {
              const costCls = style[`costBorder${Math.min(5, Math.max(1, Number(c.cost || 1)))}`] || "";
              const onBoard = boardChampSet.has(c.apiName);
              return (
                <div
                  key={c.apiName}
                  className={`${style.ttTraitChampCard} ${costCls} ${onBoard ? style.ttTraitChampActive : ""}`}
                >
                  <img src={resolveChampImg(c, versionNumber)} alt={c.name} />
                  <span>{c.name}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const renderChampTooltipContent = (champ) => {
    const richChamp =
      initialChampions.find((c) => c.apiName === champ.apiName) || champ;
    const mergedChamp = {
      ...richChamp,
      ...champ,
      role: champ.role || richChamp.role || "",
      icon: champ.icon || richChamp.icon || "",
      stats: champ.stats || richChamp.stats || null,
      ability: champ.ability || richChamp.ability || null,
      recommendedItems:
        champ.recommendedItems?.length > 0
          ? champ.recommendedItems
          : richChamp.recommendedItems || [],
    };

    const splashUrl = resolveChampSplashImg(mergedChamp, versionNumber);
    const abilIcon = resolveAbilityImg(mergedChamp, versionNumber);
    const abilName = mergedChamp.ability?.name || mergedChamp.ability_name || "";
    const abilDesc = cleanTftRichText(mergedChamp.ability?.desc || mergedChamp.ability_desc || "");
    const rangeVal = mergedChamp.stats?.range;
    const manaMax = mergedChamp.stats?.mana;
    const manaInit = mergedChamp.stats?.initialMana;

    const champTraitsResolved = (mergedChamp.traits || [])
      .map((tName) => {
        const tr = allTraits.find((x) => x.apiName === tName || x.name === tName);
        return tr
          ? { name: getTraitDisplayName(tr), icon: resolveTraitImg(tr, versionNumber) }
          : { name: tName, icon: "" };
      })
      .filter(Boolean);

    const recItemsResolved = (mergedChamp.recommendedItems || [])
      .slice(0, 8)
      .map((api) => allItems.find((i) => i.apiName === api))
      .filter(Boolean);

    return (
      <div className={style.ttChampCard}>
        <div className={style.ttChampTopBar}>
          <strong>{mergedChamp.name}</strong>
          <span className={style.ttChampCostPill}>{mergedChamp.cost} 🪙</span>
        </div>

        <div className={style.ttChampSplashWrap}>
          {splashUrl && <img src={splashUrl} alt={mergedChamp.name} className={style.ttChampSplash} />}
          <div className={style.ttChampSplashOverlay}>
            {champTraitsResolved.map((tr, i) => (
              <div key={i} className={style.ttChampTraitLine}>
                {tr.icon && <img src={tr.icon} alt={tr.name} />}
                <span>{tr.name}</span>
              </div>
            ))}
          </div>
        </div>

        {(mergedChamp.role || rangeVal != null) && (
          <div className={style.ttChampRoleRow}>
            {mergedChamp.role && <span className={style.ttChampRolePill}>{mergedChamp.role}</span>}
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
                  💧 {manaInit != null ? `${manaInit}/` : ""}{manaMax}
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

  const renderChampTile = (champ) => {
    const imgUrl = resolveChampImg(champ, versionNumber);
    const unlockable = isChampionUnlockable(champ);
    const costClass = style[`costBorder${Math.min(5, Math.max(1, Number(champ.cost || 1)))}`] || "";

    return (
      <Tooltip key={champ.apiName} type="default" text={renderChampTooltipContent(champ)}>
        <div
          className={`${style.champTile} ${costClass}`}
          draggable
          onDragStart={(e) => handleChampDragStart(e, champ)}
          onClick={() => handleChampClick(champ)}
        >
          <img src={imgUrl} alt={champ.name} loading="lazy" />
          {unlockable && <span className={style.unlockBadge}>🔓</span>}
          <span className={style.champCostTag}>{champ.cost}</span>
          <span className={style.champNameOverlay}>{champ.name}</span>
        </div>
      </Tooltip>
    );
  };

  return (
    <div className={style.builderPage}>
      {/* Fila Superior: Sinergias | Tablero Hexagonal | Componentes */}
      <div className={style.topWorkspace}>
        {/* Panel Izquierdo: Sinergias */}
        <aside className={style.traitsPanel}>
          <div className={style.panelTitleRow}>
            <h3>Sinergias</h3>
          </div>

          <div className={style.traitsList}>
            {traitsSummary.length === 0 ? (
              <p className={style.emptyHint}>
                Arrastra campeones al tablero o haz clic en ellos para ver las sinergias activas.
              </p>
            ) : (
              traitsSummary.map((t) => (
                <Tooltip key={t.apiName} type="default" text={renderTraitTooltipContent(t)}>
                  <div
                    className={`${style.traitRow} ${t.tierRank === 0 ? style.traitInactive : ""}`}
                  >
                    <div className={style.traitHexBadge} style={getHexBgStyle(t.activeSvg, t.isUnique)}>
                      {t.icon && (
                        <img
                          src={t.icon}
                          alt={t.name}
                          className={t.isPrismatic ? style.traitIconDark : ""}
                        />
                      )}
                    </div>
                    <div className={style.traitMeta}>
                      <span className={style.traitName}>{t.name}</span>
                      {t.breakpoints.length > 0 && (
                        <div className={style.traitBreakpoints}>
                          {t.breakpoints.map((bp, i) => (
                            <React.Fragment key={bp}>
                              {i > 0 && <span className={style.bpSep}>/</span>}
                              <span className={bp === t.activeThreshold ? style.bpActive : ""}>
                                {bp}
                              </span>
                            </React.Fragment>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </Tooltip>
              ))
            )}
          </div>

          <div className={style.traitsFooter}>
            <span title="Campeones en el tablero">⚔️ {boardMetrics.unitCount}</span>
            <span title="Valor total en oro del tablero">🪙 {boardMetrics.totalGold}</span>
          </div>
        </aside>

        {/* Panel Central: Tablero Hexagonal */}
        <section className={style.boardSection}>
          <div className={style.boardToolbar}>
            <span className={style.boardTip}>
              💡 Arrastra campeones u objetos · Clic derecho en un campeón para estrellas y rasgos
            </span>
            <div className={style.boardActions}>
              <button
                type="button"
                className={style.btnShare}
                onClick={handleCopyBuilderLink}
                disabled={tablero.length === 0}
                title="Copia un enlace con tu tablero, estrellas, objetos y rasgos exactos"
              >
                {copiedLink ? "✅ ¡Link Copiado!" : "🔗 Copiar Builder"}
              </button>
              <button
                type="button"
                className={style.btnCode}
                onClick={handleCopyTeamCode}
                disabled={boardMetrics.unitCount === 0}
              >
                {copiedCode ? "✅ ¡Código Copiado!" : "📋 Copiar Código"}
              </button>
              <button
                type="button"
                className={style.btnClear}
                onClick={handleClearBoard}
                disabled={tablero.length === 0}
              >
                🗑️ Limpiar
              </button>
            </div>
          </div>

          <div className={style.boardCanvas}>
            <NuevoBuilderTFT posicionIndex={0} hideTraits={true} />
          </div>
        </section>

        {/* Panel Derecho: Componentes necesarios */}
        <aside className={style.componentsPanel}>
          <div className={style.panelTitleRow}>
            <h3>Componentes</h3>
          </div>
          {boardMetrics.componentsList.length === 0 && boardMetrics.specialEquipped.length === 0 ? (
            <p className={style.emptyHint}>
              Equipa objetos en tus campeones para calcular automáticamente los componentes necesarios.
            </p>
          ) : (
            <div className={style.componentsGrid}>
              {boardMetrics.componentsList.map(({ item, apiName, count }) => (
                <Tooltip key={apiName} type="item" item={item}>
                  <div className={style.componentChip}>
                    <img src={resolveItemImg(item, versionNumber)} alt={item.name} />
                    <span>×{count}</span>
                  </div>
                </Tooltip>
              ))}
              {boardMetrics.specialEquipped.map((item, idx) => (
                <Tooltip key={`${item.apiName}-${idx}`} type="item" item={item}>
                  <div className={style.componentChip}>
                    <img src={resolveItemImg(item, versionNumber)} alt={item.name} />
                    <span>★</span>
                  </div>
                </Tooltip>
              ))}
            </div>
          )}
        </aside>
      </div>

      {/* Fila Inferior: Selector de Campeones (Izq) + Selector de Objetos (Der) */}
      <div className={style.bottomSelectors}>
        {/* Campeones */}
        <section className={style.championsSelector}>
          <div className={style.selectorHeader}>
            <input
              type="text"
              className={style.searchInput}
              placeholder="🔍 Buscar campeón o rasgo..."
              value={champSearch}
              onChange={(e) => setChampSearch(e.target.value)}
            />
            <div className={style.tabsRow}>
              {CHAMP_SORT_TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  className={`${style.tabBtn} ${champSort === tab.key ? style.tabBtnActive : ""}`}
                  onClick={() => setChampSort(tab.key)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className={style.championsBody}>
            {champSort === "cost" &&
              championsByCost.map(([cost, list]) => (
                <div key={cost} className={`${style.costRow} ${style[`costRowBg${cost}`] || ""}`}>
                  {list.map(renderChampTile)}
                </div>
              ))}

            {champSort === "name" && (
              <div className={style.flatGrid}>{championsByName.map(renderChampTile)}</div>
            )}

            {champSort === "unlock" && (
              <div className={style.flatGrid}>
                {filteredChampions.length > 0 ? (
                  filteredChampions.map(renderChampTile)
                ) : (
                  <p className={style.emptyHint}>No hay campeones desbloqueables que coincidan.</p>
                )}
              </div>
            )}

            {champSort === "trait" &&
              championsByTrait.map(([traitLabel, { traitObj, champs }]) => (
                <div key={traitLabel} className={style.traitGroupRow}>
                  <div className={style.traitGroupHeader}>
                    {traitObj && (
                      <img src={resolveTraitImg(traitObj, versionNumber)} alt={traitLabel} />
                    )}
                    <span>{traitLabel}</span>
                  </div>
                  <div className={style.flatGrid}>{champs.map(renderChampTile)}</div>
                </div>
              ))}
          </div>
        </section>

        {/* Objetos */}
        <section className={style.itemsSelector}>
          <div className={style.itemTabsRow}>
            {ITEM_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={`${style.tabBtn} ${itemTab === tab.key ? style.tabBtnActive : ""}`}
                onClick={() => {
                  setItemTab(tab.key);
                  setSelectedComponent("");
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className={style.itemToolsRow}>
            <input
              type="text"
              className={style.searchInput}
              placeholder="🔍 Buscar objeto..."
              value={itemSearch}
              onChange={(e) => setItemSearch(e.target.value)}
            />
          </div>

          {itemTab === "craftable" && (
            <div className={style.matrix10}>
              {basicComponents.map((compItem, idx) => {
                const isActive = selectedComponent === compItem.apiName;
                return (
                  <Tooltip key={`comp-${compItem.apiName}-${idx}`} type="item" item={compItem}>
                    <button
                      type="button"
                      className={`${style.compHeaderBtn} ${isActive ? style.compHeaderBtnActive : ""}`}
                      onClick={() => setSelectedComponent(isActive ? "" : compItem.apiName)}
                      draggable
                      onDragStart={(e) => handleItemDragStart(e, compItem)}
                    >
                      <img src={resolveItemImg(compItem, versionNumber)} alt={compItem.name} />
                    </button>
                  </Tooltip>
                );
              })}

              {craftableMatrix.map((item, idx) => {
                if (!item) return <div key={`empty-${idx}`} className={style.itemTileEmpty} />;
                const matches = !isFilteringItems || itemMatchesFilter(item);
                return (
                  <Tooltip key={`craft-${item.apiName}-${idx}`} type="item" item={item}>
                    <div
                      className={`${style.itemTile} ${!matches ? style.itemTileDimmed : ""}`}
                      draggable
                      onDragStart={(e) => handleItemDragStart(e, item)}
                      onClick={() => handleItemClick(item)}
                    >
                      <img src={resolveItemImg(item, versionNumber)} alt={item.name} loading="lazy" />
                    </div>
                  </Tooltip>
                );
              })}
            </div>
          )}

          {itemTab === "radiant" && (
            <div className={style.matrix8}>
              {radiantMatrix.map((item, idx) => {
                if (!item) return <div key={`rad-empty-${idx}`} className={style.itemTileEmpty} />;
                const matches = !isFilteringItems || itemMatchesFilter(item);
                return (
                  <Tooltip key={`rad-${item.apiName}-${idx}`} type="item" item={item}>
                    <div
                      className={`${style.itemTile} ${!matches ? style.itemTileDimmed : ""}`}
                      draggable
                      onDragStart={(e) => handleItemDragStart(e, item)}
                      onClick={() => handleItemClick(item)}
                    >
                      <img src={resolveItemImg(item, versionNumber)} alt={item.name} loading="lazy" />
                    </div>
                  </Tooltip>
                );
              })}
            </div>
          )}

          {itemTab === "artifact" && (
            <div className={style.centeredItemsGrid}>
              {curatedArtifacts.filter(itemMatchesFilter).map((item) => (
                <Tooltip key={item.apiName} type="item" item={item}>
                  <div
                    className={style.itemTileCentered}
                    draggable
                    onDragStart={(e) => handleItemDragStart(e, item)}
                    onClick={() => handleItemClick(item)}
                  >
                    <img src={resolveItemImg(item, versionNumber)} alt={item.name} loading="lazy" />
                  </div>
                </Tooltip>
              ))}
            </div>
          )}

          {itemTab === "emblem" && (
            <div className={style.centeredItemsGrid}>
              {activeSetEmblems.filter(itemMatchesFilter).map((item) => (
                <Tooltip key={item.apiName} type="item" item={item}>
                  <div
                    className={style.itemTileCentered}
                    draggable
                    onDragStart={(e) => handleItemDragStart(e, item)}
                    onClick={() => handleItemClick(item)}
                  >
                    <img src={resolveItemImg(item, versionNumber)} alt={item.name} loading="lazy" />
                  </div>
                </Tooltip>
              ))}
            </div>
          )}

          {itemTab === "support" && (
            <div className={style.centeredItemsGrid}>
              {curatedSupports.filter(itemMatchesFilter).map((item) => (
                <Tooltip key={item.apiName} type="item" item={item}>
                  <div
                    className={style.itemTileCentered}
                    draggable
                    onDragStart={(e) => handleItemDragStart(e, item)}
                    onClick={() => handleItemClick(item)}
                  >
                    <img src={resolveItemImg(item, versionNumber)} alt={item.name} loading="lazy" />
                  </div>
                </Tooltip>
              ))}
            </div>
          )}

          {itemTab === "other" && (
            <div className={style.centeredItemsGrid}>
              {curatedOthers.filter(itemMatchesFilter).map((item) => (
                <Tooltip key={item.apiName} type="item" item={item}>
                  <div
                    className={style.itemTileCentered}
                    draggable
                    onDragStart={(e) => handleItemDragStart(e, item)}
                    onClick={() => handleItemClick(item)}
                  >
                    <img src={resolveItemImg(item, versionNumber)} alt={item.name} loading="lazy" />
                  </div>
                </Tooltip>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default TeamBuilderTFT;
