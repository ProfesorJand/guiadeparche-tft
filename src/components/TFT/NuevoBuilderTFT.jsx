import React, { useState } from "react";
import style from "../main/Admin/css/Builder.module.css";
import { useStore } from "@nanostores/react";
import { dataTFTChampions, initialTFT_SET, dataTFTAllItems, dataTFTTraits, findTraitsStyles, versionTFT, setNumberLatest, setNumberPBE } from "@stores/dataTFT";
import { getLocalTftImage } from "@utils/images";
import { composicionTFT as datosCompos, actualizarComposicionTFT } from "@stores/tft/dataFormularioCrear.js";
import { traitsColors } from "@functions/campeonestft.js";
import ContextMenuBuilderNew, { OCEANSONG_INSTRUMENTS } from "./ContextMenuBuilderNew.jsx";
import { isChampionUnlockable } from "@utils/unlockableChampions.js";

import ImgItem from "./ImgItem.jsx";
const championsColor = [
  "var(--color-hex-cost-default)",
  "var(--color-hex-cost-1)",
  "var(--color-hex-cost-2)",
  "var(--color-hex-cost-3)",
  "var(--color-hex-cost-4)",
  "var(--color-hex-cost-5)",
  "var(--color-hex-cost-6)",
  "var(--color-hex-cost-7)",
  "var(--color-hex-cost-7)",
  "var(--color-hex-cost-7)",
  "var(--color-hex-cost-7)",
  "var(--color-hex-cost-11)",
];

const BARD_HORN_ITEM = {
  apiName: "DA_19_BardHornOfTheTraveler",
  name: "Bard's Horn of the Traveler",
  icon: "tft19_bard_horn_of_the_traveler.png",
  composition: [],
  incompatibleTraits: [],
  tft_set: "19",
};

const GUFENG_SCROLL_APIS = new Set([
  "DA_Heavenscale19_DangerousItem",
  "DA_Heavenscale19_HeavenlyPrayer",
]);

const canEquipSpecialItemOnBoardChamp = (itemApi, boardChamp) => {
  if (!itemApi || !boardChamp?.apiName) return { ok: true };
  if (itemApi === BARD_HORN_ITEM.apiName) {
    if (String(boardChamp.apiName).toLowerCase() !== "tft19_bard") {
      return { ok: false, reason: "Bard's Horn of the Traveler solo se puede equipar en Bard." };
    }
    return { ok: true };
  }
  if (GUFENG_SCROLL_APIS.has(itemApi)) {
    const hasGuFengTrait =
      (boardChamp.traits || []).some(
        (t) => t?.apiName === "DA_Heavenscale19" || String(t?.name || "").toLowerCase() === "gu feng"
      ) ||
      (boardChamp.items || []).some(
        (it) => it?.traitExtra?.apiName === "DA_Heavenscale19"
      );
    if (!hasGuFengTrait) {
      return { ok: false, reason: "Este pergamino solo se puede equipar en campeones con el rasgo Gu Feng." };
    }
    return { ok: true };
  }
  return { ok: true };
};

const NuevoBuilderTFT = ({ posicionIndex, customTablero, readOnly = false, hideTraits = false }) => {
  const [activeMenu, setActiveMenu] = useState(null);
  const [isMounted, setIsMounted] = React.useState(false);
  React.useEffect(() => { setIsMounted(true); }, []);
  const currentVersion = useStore(versionTFT);
  const versionNumber = currentVersion === "latest" ? setNumberLatest : setNumberPBE;

  const globalChampions = useStore(dataTFTChampions) || [];
  const globalItems = useStore(dataTFTAllItems) || [];
  const globalTraits = useStore(dataTFTTraits) || [];
  const globalComposicion = useStore(datosCompos);

  const safeGlobalChampions = isMounted ? globalChampions : [];
  const safeGlobalItems = isMounted ? globalItems : [];
  const safeGlobalTraits = isMounted ? globalTraits : [];

  const tableroArray = customTablero || globalComposicion.posicionamiento?.[posicionIndex]?.tablero || [];

  const boardData = {};
  tableroArray.forEach(champ => {
    if (!champ) return;
    const hexIndex = champ.fila * 10 + champ.col;

    const isEspinaNegra = champ.sinergiaExtraMissFortune === "Espina Negra";
    const isOceansongInstrument = Boolean(champ.oceansongInstrument);
    const isSet19Aatrox = champ?.apiNameCampeon === "tft19_aatrox";
    const champData = safeGlobalChampions.find(c => c.apiName === champ?.apiNameCampeon) || (isSet19Aatrox ? {
      apiName: "tft19_aatrox",
      name: "Aatrox",
      tileIcon: "tft19_aatrox_square.png",
      cost: 0,
      traits: [],
    } : null);
    
    if (!champData && !isEspinaNegra && !isOceansongInstrument) return;

    let itemsData = [];
    if (champData) {
      itemsData = (champ.apiNameItemsDelCampeon || []).map(apiNameItem => {
        if (!apiNameItem) return null;
        const itemData =
          safeGlobalItems.find(i => i.apiName === apiNameItem) ||
          (apiNameItem === BARD_HORN_ITEM.apiName ? BARD_HORN_ITEM : null);
        if (!itemData) return null;

        let traitExtra = null;
        if (itemData.incompatibleTraits && itemData.incompatibleTraits.length > 0) {
          traitExtra = safeGlobalTraits.find((t) => t.apiName === itemData.incompatibleTraits[0]);
        }

        return {
          apiName: itemData.apiName || itemData.name,
          imagen: itemData.icon.startsWith("http") ? itemData.icon.toLowerCase().replace(".tex", ".png") : getLocalTftImage(itemData.icon, itemData.apiName?.includes('Augment') ? 'augments/choiceui' : 'items', versionNumber),
          traitExtra
        };
      }).filter(Boolean);
    }

    let resolvedTraits = [];
    if (champData) {
      resolvedTraits = (champData.traits || []).map(traitName => {
        const traitObj = safeGlobalTraits.find(t => t.name === traitName || t.apiName === traitName);
        if (traitObj) {
          const { effects, desc, ...rest } = traitObj;
          return rest;
        }
        return { apiName: traitName, name: traitName, icon: "hex-default.webp" }; // fallback
      }).filter(Boolean);

      // Si tiene sinergiaExtra (Miss Fortune)
      if (champ.sinergiaExtraMissFortune && champ.sinergiaExtraMissFortune !== "Espina Negra") {
        resolvedTraits = resolvedTraits.filter(t => !t.apiName.toLowerCase().includes("undetermined") && !(t.icon && t.icon.toLowerCase().includes("undetermined")));
        const extraTraitObj = safeGlobalTraits.find(t => t.apiName === champ.sinergiaExtraMissFortune || t.name === champ.sinergiaExtraMissFortune);
        if (extraTraitObj) {
          const { effects, desc, ...restExtra } = extraTraitObj;
          resolvedTraits.push(restExtra);
        }
      }

      // Si tiene sinergias extra (Khazix)
      if (champ.sinergiasExtraKhazix && Array.isArray(champ.sinergiasExtraKhazix)) {
        champ.sinergiasExtraKhazix.forEach(khazixTrait => {
          const extraTraitObj = safeGlobalTraits.find(t => t.apiName === khazixTrait || t.name === khazixTrait);
          if (extraTraitObj) {
            const { effects, desc, ...restExtra } = extraTraitObj;
            resolvedTraits.push(restExtra);
          }
        });
      }
    }

    boardData[hexIndex] = {
      apiName: champData ? champData.apiName : null,
      nombre: champData ? champData.name : null,
      imagen: champData ? (champData.tileIcon.includes("http") ? champData.tileIcon.toLowerCase().replace(".tex", ".png") : getLocalTftImage(champData.tileIcon, 'champions/tileIcon', versionNumber)) : null,
      coste: champData ? champData.cost : 0,
      traits: resolvedTraits,
      items: itemsData,
      estrellas: champ.estrella || 1,
      extraSynergy: champ.sinergiaExtraMissFortune || null,
      extraSynergyKhazix: champ.sinergiasExtraKhazix || [],
      isRiftbeast: champ.isRiftbeast || false,
      heartsteelSelector: champ.heartsteelSelector || "",
      oceansongInstrument: champ.oceansongInstrument || "",
      isUnlockable: isChampionUnlockable(champData),
      hexagono: hexIndex
    };
  });

  // Constante para campeones que aplican x2 en su sinergia
  // Formato: { "apiName_del_campeon": ["apiName_de_la_sinergia"] }
  const doubleTraitChampions = {
    "tft18_lux_coven": ["DA_18_Coven"],
    "tft18_lux_inferno":["DA_18_Inferno"],
    "tft18_lux_blackthorn":["DA_18_Blackthorn"],
    "tft18_lux_blossom":["DA_18_Blossom"],
    "tft18_lux_elderwood":["DA_18_Elderwood"],
    "tft18_lux_fae":["DA_18_Fae"],
    "tft18_lux_lunar":["DA_18_Lunar"],
    "tft18_lux_primal":["DA_Primal18"],
    "tft18_lux_solar":["DA_18_Solar"],
    "tft18_elderdragon":["DA_Riftbeast18"],
  };

  // Sinergias especiales que suman el nivel de estrellas de cada campeón (o portador de emblema) en lugar de +1 por unidad
  const starCountedTraits = new Set([
    "DA_KDA19",
  ]);

  const synergiesCount = {};
  const processedChampionTraits = new Set();
  const maxStarsByStarTrait = {};
  
  Object.values(boardData).forEach((champion) => {
    if (!champion.apiName) return; // Skip empty hexes like Espina Negra
    const champStars = Math.max(1, Number(champion.estrellas) || 1);
    const collectedTraits = new Set();
    champion.traits.forEach((trait) => {
      collectedTraits.add(trait.apiName);
      
      const uniqueKey = `${champion.apiName}_${trait.apiName}`;
      if (starCountedTraits.has(trait.apiName)) {
        // Para rasgos basados en estrellas (ej. K/DA Set 19), conservar el mayor nivel de estrellas por campeón único
        const prevStars = maxStarsByStarTrait[uniqueKey] || 0;
        if (champStars > prevStars) {
          const diff = champStars - prevStars;
          maxStarsByStarTrait[uniqueKey] = champStars;
          const currentCount = synergiesCount[trait.apiName]?.count || 0;
          synergiesCount[trait.apiName] = { count: currentCount + diff, icon: trait.icon };
        }
      } else if (!processedChampionTraits.has(uniqueKey)) {
        processedChampionTraits.add(uniqueKey);
        
        // Verifica si el campeón tiene la sinergia marcada como x2 en la constante
        const isDouble = doubleTraitChampions[champion.apiName]?.includes(trait.apiName);
        const countToAdd = isDouble ? 2 : 1;

        const currentCount = synergiesCount[trait.apiName]?.count || 0;
        synergiesCount[trait.apiName] = { count: currentCount + countToAdd, icon: trait.icon };
      }
    });
    if (champion.items) {
      champion.items.forEach((item) => {
        if (item.traitExtra && !collectedTraits.has(item.traitExtra.apiName)) {
          collectedTraits.add(item.traitExtra.apiName);
          const traitApi = item.traitExtra.apiName;
          const addCount = starCountedTraits.has(traitApi) ? champStars : 1;
          const currentCount = synergiesCount[traitApi]?.count || 0;
          synergiesCount[traitApi] = { count: currentCount + addCount, icon: item.traitExtra.icon };
        }
      });
    }
  });

  const updateTablero = (newBoard) => {
    if (readOnly) return;
    const newTablero = Object.entries(newBoard).map(([hex, champ]) => {
      const hexNum = parseInt(hex);
      return {
        fila: Math.floor(hexNum / 10),
        col: hexNum % 10,
        apiNameCampeon: champ.apiName,
        apiNameItemsDelCampeon: champ.items.map(i => i.apiName),
        estrella: champ.estrellas || 1,
        sinergiaExtraMissFortune: champ.extraSynergy || "",
        sinergiasExtraKhazix: champ.extraSynergyKhazix || [],
        isRiftbeast: champ.isRiftbeast || false,
        heartsteelSelector: champ.heartsteelSelector || "",
        oceansongInstrument: champ.oceansongInstrument || ""
      };
    });

    actualizarComposicionTFT(prev => {
      const newPos = [...(prev.posicionamiento || [])];
      newPos[posicionIndex] = { ...newPos[posicionIndex], tablero: newTablero };
      return { ...prev, posicionamiento: newPos };
    });
  };

  const handleDrop = (e, hexIndex) => {
    e.preventDefault();
    const dataCampeonRaw = e.dataTransfer.getData("campeon");
    const dataItemRaw = e.dataTransfer.getData("item");
    const itemMoveRaw = e.dataTransfer.getData("itemMove");
    const fromHexIndexItem = e.dataTransfer.getData("fromHexIndexItem");
    const fromItemIndex = e.dataTransfer.getData("fromItemIndex");
    const fromHexIndex = e.dataTransfer.getData("hexIndex");
    const isFromBoard = fromHexIndex !== "" && fromHexIndex !== null && fromHexIndex !== undefined;

    const newBoard = { ...boardData };

    if (itemMoveRaw) {
      const itemMove = JSON.parse(itemMoveRaw);
      if (newBoard[hexIndex] && newBoard[hexIndex].items.length < 3) {
        if (fromHexIndexItem !== hexIndex.toString()) {
          const checkMove = canEquipSpecialItemOnBoardChamp(itemMove.apiName, newBoard[hexIndex]);
          if (!checkMove.ok) {
            alert(checkMove.reason);
            return;
          }
          newBoard[fromHexIndexItem].items.splice(fromItemIndex, 1);
          newBoard[hexIndex].items.push(itemMove);
          updateTablero(newBoard);
        }
      } else if (!newBoard[hexIndex]) {
        newBoard[fromHexIndexItem].items.splice(fromItemIndex, 1);
        updateTablero(newBoard);
      }
      return;
    }

    if (dataItemRaw) {
      const item = JSON.parse(dataItemRaw);
      if (newBoard[hexIndex] && newBoard[hexIndex].items.length < 3) {
        const checkDrop = canEquipSpecialItemOnBoardChamp(item.apiName || item.name, newBoard[hexIndex]);
        if (!checkDrop.ok) {
          alert(checkDrop.reason);
          return;
        }
        const itemImageUrl = item.icon.startsWith("http")
          ? item.icon.replace(".tex", ".png").toLowerCase()
          : getLocalTftImage(item.icon, item.apiName?.includes('Augment') ? 'augments/choiceui' : 'items', versionNumber);

        let traitExtra = null;
        if (item.incompatibleTraits && item.incompatibleTraits.length > 0) {
          traitExtra = globalTraits.find((t) => t.apiName === item.incompatibleTraits[0]);
        }

        newBoard[hexIndex] = {
          ...newBoard[hexIndex],
          items: [...newBoard[hexIndex].items, {
            apiName: item.apiName || item.name,
            imagen: itemImageUrl,
            traitExtra
          }]
        };
        updateTablero(newBoard);
      }
      return;
    }

    if (dataCampeonRaw) {
      const campeon = JSON.parse(dataCampeonRaw);
      const isOccupied = !!newBoard[hexIndex];
      const targetChampion = newBoard[hexIndex];

      const newChampionData = {
        apiName: campeon.apiName,
        nombre: campeon.nombre || campeon.name,
        imagen: campeon.img || campeon.icon,
        coste: campeon.coste || campeon.cost || 0,
        traits: (campeon.traits || campeon.sinergia || []).filter(Boolean).map(trait => {
          const { effects, desc, ...rest } = trait;
          return rest;
        }),
        items: [],
        estrellas: 1,
        hexagono: hexIndex,
        extraSynergy: targetChampion?.extraSynergy === "Espina Negra" ? "Espina Negra" : null,
        extraSynergyKhazix: [],
        isRiftbeast: false,
        heartsteelSelector: "",
        oceansongInstrument: ""
      };

      if (isFromBoard) {
        if (fromHexIndex === hexIndex.toString()) return;

        const sourceChampion = newBoard[fromHexIndex];

        if (isOccupied) {
          newBoard[hexIndex] = { ...sourceChampion, hexagono: hexIndex };
          newBoard[fromHexIndex] = { ...targetChampion, hexagono: fromHexIndex };
        } else {
          newBoard[hexIndex] = { ...sourceChampion, hexagono: hexIndex };
          delete newBoard[fromHexIndex];
        }
      } else {
        if (isOccupied) {
          alert("El hexágono ya está ocupado. No puedes colocar un campeón aquí desde afuera.");
          return;
        }

        newBoard[hexIndex] = newChampionData;
      }

      updateTablero(newBoard);
    }
  };

  const handleDragStartChampion = (e, hexIndex, campeon) => {
    e.stopPropagation();
    e.dataTransfer.setData("campeon", JSON.stringify(campeon));
    e.dataTransfer.setData("hexIndex", hexIndex);
  };

  const handleDragEndChampion = (e, hexIndex) => {
    e.stopPropagation();
    const dropTarget = document.elementFromPoint(e.clientX, e.clientY);
    if (!dropTarget || !dropTarget.closest(`.${style.containerPoligon}`)) {
      const newBoard = { ...boardData };
      delete newBoard[hexIndex];
      updateTablero(newBoard);
    }
  };

  const handleDragStartItem = (e, hexIndex, itemIndex, item) => {
    e.stopPropagation();
    e.dataTransfer.setData("itemMove", JSON.stringify(item));
    e.dataTransfer.setData("fromHexIndexItem", hexIndex);
    e.dataTransfer.setData("fromItemIndex", itemIndex);
  };

  const handleDragEndItem = (e, fromHexIndex, itemIndex) => {
    e.stopPropagation();
    const dropTarget = document.elementFromPoint(e.clientX, e.clientY);
    if (!dropTarget || !dropTarget.closest(`.${style.containerPoligon}`)) {
      const newBoard = { ...boardData };
      if (newBoard[fromHexIndex] && newBoard[fromHexIndex].items[itemIndex]) {
        newBoard[fromHexIndex].items.splice(itemIndex, 1);
        updateTablero(newBoard);
      }
    }
  };

  const handleContextMenu = (e, hexIndex) => {
    e.preventDefault();
    e.stopPropagation();
    setActiveMenu(activeMenu === hexIndex ? null : hexIndex);
  };

  const handleRemoveItem = (hexIndex, itemIndex) => {
    const newBoard = { ...boardData };
    newBoard[hexIndex].items.splice(itemIndex, 1);
    updateTablero(newBoard);
  };

  function findClosestTraitInfo(traitType, traitLevel) {
    const dynamicStyles = findTraitsStyles(traitType);
    if (Object.keys(dynamicStyles).length > 0) {
      const thresholds = Object.keys(dynamicStyles).map(Number).sort((a, b) => b - a);
      for (const threshold of thresholds) {
        if (traitLevel >= threshold) {
          return { image: dynamicStyles[threshold], threshold };
        }
      }
    }

    let normalizedType = traitType;
    if (normalizedType === "BlackRose") normalizedType = "Black Rose";
    if (normalizedType === "FormSwapper") normalizedType = "Form Swapper";
    if (normalizedType === "HighRoller") normalizedType = "High Roller";
    if (normalizedType === "JunkerKing") normalizedType = "Junker King";
    if (normalizedType === "PitFighter") normalizedType = "Pit Fighter";

    if (traitsColors[normalizedType]) {
      const traitLevels = Object.keys(traitsColors[normalizedType]).map(Number).sort((a, b) => a - b);
      for (let i = traitLevels.length - 1; i >= 0; i--) {
        if (traitLevel >= traitLevels[i]) {
          return { image: traitsColors[normalizedType][traitLevels[i]], threshold: traitLevels[i] };
        }
      }
    }
    return { image: "hex-default.webp", threshold: traitLevel };
  }

  function findClosestTraitImage(traitType, traitLevel) {
    return findClosestTraitInfo(traitType, traitLevel).image;
  }

  const renderHexagons = () => {
    const hexes = [];

    const rows = [
      [11, 12, 13, 14, 15, 16, 17],
      [21, 22, 23, 24, 25, 26, 27],
      [31, 32, 33, 34, 35, 36, 37],
      [41, 42, 43, 44, 45, 46, 47]
    ];

    rows.forEach((row, rowIndex) => {
      const hexRow = (
        <div key={`row-${rowIndex}`} className={style.hexRow}>
          {rowIndex % 2 !== 0 && <div className={style.halfPoligon}></div>}

          {row.map(hexIndex => {
            const champion = boardData[hexIndex];
            const oceansongInst =
              champion && !champion.apiName && champion.oceansongInstrument
                ? OCEANSONG_INSTRUMENTS.find((inst) => inst.key === champion.oceansongInstrument)
                : null;
            const hexColor =
              champion && champion.apiName
                ? championsColor[champion.coste] || championsColor[0]
                : oceansongInst
                  ? "var(--color-hex-cost-5)"
                  : championsColor[0];
            const isEspinaNegra = champion && champion.extraSynergy === "Espina Negra";

            return (
              <div
                key={hexIndex}
                className={style.containerPoligon}
                onDrop={readOnly ? undefined : (e) => handleDrop(e, hexIndex)}
                onDragOver={readOnly ? undefined : (e) => e.preventDefault()}
                onContextMenu={readOnly ? undefined : (e) => handleContextMenu(e, hexIndex)}
                onClick={
                  readOnly
                    ? undefined
                    : (e) => {
                        if (!champion || !champion.apiName) {
                          e.stopPropagation();
                          setActiveMenu(activeMenu === hexIndex ? null : hexIndex);
                        }
                      }
                }
                style={{ 
                  boxShadow: isEspinaNegra ? "0 0 15px 3px rgba(128, 0, 128, 0.8)" : "none", 
                  borderRadius: "50%",
                  cursor: !readOnly && (!champion || !champion.apiName) ? "pointer" : undefined,
                  transition: "box-shadow 0.3s ease" 
                }}
              >
                <div 
                  className={style.poligon} 
                  style={{ 
                    backgroundColor: hexColor,
                    backgroundImage: isEspinaNegra && (!champion || !champion.apiName) ? "radial-gradient(circle at center, #6b21a8 0%, #3b0764 40%, #000000 100%)" : "none",
                    boxShadow: isEspinaNegra && (!champion || !champion.apiName) ? "inset 0 0 20px rgba(168, 85, 247, 0.5)" : "none"
                  }}
                >
                  {isEspinaNegra && (!champion || !champion.apiName) && (
                    <div style={{
                      position: "absolute",
                      width: "100%",
                      height: "100%",
                      background: "conic-gradient(from 0deg, transparent 0%, rgba(168, 85, 247, 0.4) 25%, transparent 50%, rgba(168, 85, 247, 0.4) 75%, transparent 100%)",
                      animation: "spin 4s linear infinite",
                      borderRadius: "50%",
                      opacity: 0.7
                    }}></div>
                  )}
                </div>

                {oceansongInst && (
                  <div
                    className={style.oceansongInstrumentWrap}
                    title={`${oceansongInst.label} (Pop Playero)`}
                  >
                    <img
                      className={style.oceansongInstrumentImg}
                      src={oceansongInst.icon}
                      alt={oceansongInst.label}
                    />
                    <span className={style.nombreCampeon}>{oceansongInst.label}</span>
                  </div>
                )}

                {champion && champion.apiName && (
                  <div
                    draggable={!readOnly}
                    onDragStart={readOnly ? undefined : (e) => handleDragStartChampion(e, hexIndex, champion)}
                    onDragEnd={readOnly ? undefined : (e) => handleDragEndChampion(e, hexIndex)}
                    style={{ cursor: readOnly ? 'default' : 'grab' }}
                    className={`${style.containerImageChampion} ${champion.estrellas === 4 ? style.estrellas4 : champion.estrellas === 3 ? style.estrellas3 : champion.estrellas === 2 ? style.estrellas2 : champion.estrellas === 1 ? style.estrellas1 : ""}`}
                    onClick={(e) => {
                      if (readOnly) return;
                      e.stopPropagation();
                      setActiveMenu(activeMenu === hexIndex ? null : hexIndex);
                    }}
                  >
                    {champion.traits && champion.traits.length > 3 ? (
                      <>
                        <div className={`${style.containerSinergias} ${style.animateGroupA}`}>
                          {champion.traits.slice(0, 3).map((syn, idx) => {
                            const count = synergiesCount[syn.apiName]?.count || 1;
                            const traitSVG = findClosestTraitImage(syn.apiName.replace(" ", ""), count);
                            const iconUrl = syn.icon.startsWith("http")
                              ? syn.icon.toLowerCase().replace(".tex", ".png")
                              : getLocalTftImage(syn.icon, 'traits', versionNumber);

                            return (
                              <div key={`groupA-${idx}`} className={style.containerTrait}>
                                <img className={`${style.backgroundSinergia} ${syn.apiName.replace(" ", "")}`} src={`/hexagonos/${traitSVG}`} alt="hex" />
                                <img className={style.sinergia} src={iconUrl} alt={syn.name} />
                              </div>
                            );
                          })}
                        </div>
                        <div className={`${style.containerSinergias} ${style.animateGroupB}`}>
                          {champion.traits.slice(3, 6).map((syn, idx) => {
                            const count = synergiesCount[syn.apiName]?.count || 1;
                            const traitSVG = findClosestTraitImage(syn.apiName.replace(" ", ""), count);
                            const iconUrl = syn.icon.startsWith("http")
                              ? syn.icon.toLowerCase().replace(".tex", ".png")
                              : getLocalTftImage(syn.icon, 'traits', versionNumber);

                            return (
                              <div key={`groupB-${idx}`} className={style.containerTrait}>
                                <img className={`${style.backgroundSinergia} ${syn.apiName.replace(" ", "")}`} src={`/hexagonos/${traitSVG}`} alt="hex" />
                                <img className={style.sinergia} src={iconUrl} alt={syn.name} />
                              </div>
                            );
                          })}
                        </div>
                      </>
                    ) : (
                      <div className={style.containerSinergias}>
                        {champion.traits && champion.traits.map((syn, idx) => {
                          const count = synergiesCount[syn.apiName]?.count || 1;
                          const traitSVG = findClosestTraitImage(syn.apiName.replace(" ", ""), count);
                          const iconUrl = syn.icon.startsWith("http")
                            ? syn.icon.toLowerCase().replace(".tex", ".png")
                            : getLocalTftImage(syn.icon, 'traits', versionNumber);

                          return (
                            <div key={idx} className={style.containerTrait}>
                              <img className={`${style.backgroundSinergia} ${syn.apiName.replace(" ", "")}`} src={`/hexagonos/${traitSVG}`} alt="hex" />
                              <img className={style.sinergia} src={iconUrl} alt={syn.name} />
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <img className={style.imageCampeonBuilder} src={champion.imagen} alt={champion.nombre} />

                    {champion.isRiftbeast && (
                      <div 
                        className={style.containerTrait} 
                        style={{ 
                          position: 'absolute', 
                          left: '-10%', 
                          top: '50%', 
                          transform: 'translateY(-50%)', 
                          zIndex: 3, 
                          width: '35%' 
                        }}
                      >
                        <img className={`${style.backgroundSinergia} DA_Riftbeast18`} style={{width:"100%"}} src="/hexagonos/hex-prismatic.webp" alt="hex" />
                        <img className={style.sinergia} src="/tft/sets/18/traits/trait_icon_18_riftbeast.png" alt="Riftbeast" />
                      </div>
                    )}

                    {champion.heartsteelSelector && (
                      <div
                        className={style.heartsteelBuffBadge}
                        title={
                          champion.heartsteelSelector === "selector1"
                            ? "Heartsteel Bufo Naranja"
                            : "Heartsteel Bufo Azul"
                        }
                      >
                        <img
                          className={style.heartsteelBuffImg}
                          src={
                            champion.heartsteelSelector === "selector1"
                              ? "/tft/sets/19/traits/heartsteel_selector1.png"
                              : "/tft/sets/19/traits/heartsteel_selector2.png"
                          }
                          alt={
                            champion.heartsteelSelector === "selector1"
                              ? "Heartsteel Naranja"
                              : "Heartsteel Azul"
                          }
                        />
                      </div>
                    )}

                    {champion.isUnlockable && (
                      <div
                        className={style.unlockBuffBadge}
                        title="Campeón Desbloqueable (Unlock)"
                      >
                        <img
                          className={style.unlockBuffImg}
                          src="/tft/assets/unlock_badge.png"
                          alt="Desbloqueable"
                        />
                      </div>
                    )}

                    <span className={style.nombreCampeon}>{champion.nombre}</span>

                    <div className={style.containerItems}>
                      {champion.items.map((item, i) => (

                        <div
                          key={i}
                          draggable={!readOnly}
                          onDragStart={readOnly ? undefined : (e) => handleDragStartItem(e, hexIndex, i, item)}
                          onDragEnd={readOnly ? undefined : (e) => handleDragEndItem(e, hexIndex, i)}
                          className={style.containerItem}
                          style={{ cursor: readOnly ? 'default' : 'grab' }}
                          onContextMenu={(e) => { if (readOnly) return; e.preventDefault(); e.stopPropagation(); handleRemoveItem(hexIndex, i); }}
                        >
                          <ImgItem type="item" item={safeGlobalItems.find(({ apiName }) => apiName === item.apiName)} />
                        </div>
                      ))}
                    </div>

                  </div>
                )}

                {activeMenu === hexIndex && (
                  <ContextMenuBuilderNew
                    hexIndex={hexIndex}
                    boardData={boardData}
                    updateTablero={updateTablero}
                    setActiveMenu={setActiveMenu}
                  />
                )}
              </div>
            );
          })}

          {rowIndex % 2 === 0 && <div className={style.halfPoligon}></div>}
        </div>
      );
      hexes.push(hexRow);
    });

    return hexes;
  };

  const colorHex = {
    bronze: "#a16f44",
    silver: "#909090",
    gold: "gold",
    prismatic: { backgroundImage: "url(/hexagonos/hex-prismatic.webp)", backgroundSize: "125%", backgroundPosition: "center" },
    default: "grey"
  };

  function checkColor(hexColor) {
    if (!hexColor) return { backgroundColor: colorHex.default };
    if (hexColor === "hex-prismatic.webp") {
      return colorHex.prismatic;
    }
    const colorKey = hexColor.replace("hex-", "").replace(".webp", "");
    return { backgroundColor: colorHex[colorKey] || colorHex.default };
  }

  const renderTraits = () => {
    return (
      <div className={style.containerTraitsShow}>
        {Object.keys(synergiesCount).map((trait, idx) => {
          const count = synergiesCount[trait].count || 1;
          const { image: traitSVG, threshold } = findClosestTraitInfo(trait.replace(" ", ""), count);
          if (traitSVG === "hex-default.webp") return null;
          const iconUrl = synergiesCount[trait]?.icon?.startsWith("http")
            ? synergiesCount[trait]?.icon.toLowerCase().replace(".tex", ".png")
            : getLocalTftImage(synergiesCount[trait]?.icon, 'traits', versionNumber);

          return (
            <div key={idx} className={style.containerSinergiaHexShow} title={`${trait} (${count})`}>
              <span className={style.borderHexShow} style={checkColor(traitSVG)}></span>
              <img className={style.imgSinergiaShow} src={iconUrl} alt={trait} />
              <div className={style.infoSinergiaShow}>{threshold}</div>
            </div>
          )
        })}
      </div>
    );
  }

  return (
    <div className={style.containerBuilder} onClick={() => setActiveMenu(null)}>
      {!readOnly && !hideTraits && renderTraits()}
      {renderHexagons()}
    </div>
  );
};

export default NuevoBuilderTFT;

