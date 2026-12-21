//dataTFT.js
import { deepMap, atom, task } from "nanostores";
import { useStore } from "@nanostores/react";
import { getLocalTftImage } from "../utils/images.js";
import { cachedFetch } from "../utils/cachedFetch.js";
import { TEAM_PLANNER_CODES_SET_19 } from "../utils/teamPlannerCodesSet19.js";
//import metaCompsTFTPBE from "../utils/metaCompsTFTPBE.json";
import { constantesTFTLocal } from "../utils/constantesTFT.js";
const token = import.meta.env.PUBLIC_TOKEN_META;

const initialStateDataTFT = {};
const initialStateDataTFTItems = [];
const initialStateDataTFTSetData = [];
const initialStateDataTFTSets = [];
const initialStateDataTFTChampions = [];
// 👇 ÚNICA constante que debes cambiar para elegir la versión por defecto al entrar ("latest" o "pbe")
const initialStateVersion = "latest";
const initialStateTeamPlannerCode = [];
export const initialTFT_SET = (typeof window !== 'undefined' && window.INITIAL_TFT_VERSION) ? window.INITIAL_TFT_VERSION : initialStateVersion;

export const setNumberPBE = "19"; // Cambiar a "19" cuando se active Prismatic Tour en el selector
export const setMutatorPBE = "TFTSet19"; // Cambiar a "TFTSet19" para el Set 19
export const setNumberLatest = "19";
export const setMutatorLatest = "TFTSet19";
export const nameOfSet = {
  "pbe": "Prismatic Tour", // Set 19: "Prismatic Tour"
  "latest": "Prismatic Tour"
}

const orderedBaseItems = [
  'TFT_Item_BFSword',           // 0
  'TFT_Item_RecurveBow',        // 1
  'TFT_Item_NeedlesslyLargeRod',// 2
  'TFT_Item_TearOfTheGoddess',  // 3
  'TFT_Item_ChainVest',         // 4
  'TFT_Item_NegatronCloak',     // 5
  'TFT_Item_GiantsBelt',        // 6
  'TFT_Item_SparringGloves',    // 7
  'TFT_Item_Spatula',           // 8
  'TFT_Item_FryingPan'          // 9
];

export const apiGPTFT = `https://api.guiadeparche.com/tft/`;
export const urlVersionTFT = "https://ddragon.leagueoflegends.com/api/versions.json";
export const crearCompoMetaPHP = `${apiGPTFT}crearCompoMeta.php`;
export const crearCompoMetaPHPTest = `${apiGPTFT}crearCompoMetaTest.php`;
export const uploadImageWebpPHP = `${apiGPTFT}uploadImageWebp.php`;
export const tierListChampionItemJSON = `${apiGPTFT}tierListChampionItem.json`;
export const crearTierListChampionItemPHP = `${apiGPTFT}crearTierListChampionItem.php`;
export const augmentsTierListJSON = `${apiGPTFT}augmentsTierList.json`
export const crearAugmentsTierListPHP = `${apiGPTFT}crearAugmentsTierList.php`
export const tierListItemJSON = `${apiGPTFT}tierListItem.json`;
export const crearTierListItemPHP = `${apiGPTFT}crearTierListItem.php`;
export const constantesJSON = `${apiGPTFT}constantes.php`;
export const constantesPHP = `${apiGPTFT}constantes.php`;
export const urlComposiciones = `${apiGPTFT}composiciones/`;
export const metaTFTComposicionesJSON = `${apiGPTFT}metaTFTComposiciones.json`;
export const composMetaJSON = `${apiGPTFT}composicionesBD.php`;
export const composMetaPBEJSON = `${apiGPTFT}composicionesBD.php`;
export const composMetaPBETestJSON = `${apiGPTFT}composicionesBD.php`;
export const composTest = atom({})

export const fixChampionTypos = (data) => {
  if (!data) return data;
  let dataStr = JSON.stringify(data);
  // Reemplazo global y seguro de los errores tipográficos en la base de datos
  // dataStr = dataStr.replace(/"tft18_exreal"/g, '"tft18_ezreal"');
  // dataStr = dataStr.replace(/"tft18_fiddlestick"/g, '"tft18_fiddlesticks"');
  return JSON.parse(dataStr);
};

let fetchingComposPromise = null;

export const composMetaPBETest = async () => {
  if (fetchingComposPromise) {
    return fetchingComposPromise;
  }

  fetchingComposPromise = fetch(composMetaPBETestJSON, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    cache: "no-cache"
  })
    .then(response => response.json())
    .then(COMPOSTEST => {
      COMPOSTEST = fixChampionTypos(COMPOSTEST);
      if (COMPOSTEST.status === "success" && Array.isArray(COMPOSTEST.data)) {
        const grouped = {};
        COMPOSTEST.data.forEach(compo => {
          if (compo.ocultar) return;
          const tier = compo.tier || "B";
          if (!grouped[tier]) grouped[tier] = [];
          grouped[tier].push(compo);
        });
        COMPOSTEST = grouped;
      }
      composTest.set(COMPOSTEST);
      fetchingComposPromise = null;
      return COMPOSTEST;
    })
    .catch(error => {
      console.error('Error:', error);
      fetchingComposPromise = null;
    });

  return fetchingComposPromise;
}

export const assets3Estrellas = `${apiGPTFT}3-estrellas.webp`;

export const dataTFT = deepMap(initialStateDataTFT)
export const dataTFTAllItems = atom(initialStateDataTFTItems);
export const dataTFTItemsBySetMap = atom({});
export const dataTFTAllAugments = atom([]);
export const dataTFTAugmentsBySet = atom({});
export const dataDBTFTAumentos = atom({});
export const dataDBTFTAumentosError = atom(null);
export const dataTFTSetData = atom(initialStateDataTFTSetData);
export const dataTFTChampions = atom(initialStateDataTFTChampions);
export const dataTFTTraits = atom([]);
export const dataTFTItemsBySet = atom([]);
export const versionTFT = atom(initialTFT_SET);
export const teamPlannerCode = atom(initialStateTeamPlannerCode);
export const TFT_SET = atom(initialTFT_SET);
export const numberOfVersionTFT = atom("15.23.1");
export const constantesTFT = atom(constantesTFTLocal);
export const dataTFTLastUpdate = atom(null);
export const metaCompsTFT = atom(null);
export const metaCompsTFTAdmin = atom(null);

export const compActiveId = atom(null);

export const activeComp = ({ id }) => {
  compActiveId.set(id);
}

export const checkIfCompUrlAlreadyExist = async ({ url, titulo }) => {
  const urlSEO = metaCompsTFT.get().filter((comp) => (comp.urlSEO === url && comp.titulo !== titulo));
  if (urlSEO.length > 0) {
    let mensaje = "";
    urlSEO.forEach((comp) => {
      mensaje += "ya existe la url: " + url + " en la compo de: " + comp.titulo + " \n";
    })
    if (confirm(mensaje + "¿Deseas reemplazarla?")) {
      for (const comp of urlSEO) {
        let validUrl = false;
        let cleanNewUrl = "";
        while (!validUrl) {
          const newUrl = prompt(`Introduce la nueva URL para la composición "${comp.titulo}":`, comp.urlSEO);
          if (!newUrl) {
            alert("Operación cancelada. No se modificó la composición existente.");
            return false;
          }

          cleanNewUrl = newUrl.trim().replace(/ /g, "-");
          if (cleanNewUrl === url) {
            alert("La nueva URL no puede ser idéntica a la que intentas reemplazar.");
            continue;
          }

          const otherCompConflict = metaCompsTFT.get().find((otherComp) => otherComp.urlSEO === cleanNewUrl && otherComp.id !== comp.id);
          if (otherCompConflict) {
            alert(`La URL "${cleanNewUrl}" ya está en uso por la composición "${otherCompConflict.titulo}". Por favor, introduce una URL diferente.`);
            continue;
          }

          validUrl = true;
        }

        const updatedComp = { ...comp, urlSEO: cleanNewUrl };
        const token = import.meta.env.PUBLIC_TOKEN_META;

        try {
          const response = await fetch(crearCompoMetaPHP, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(updatedComp),
          });
          const data = await response.json();
          if (data.status === 'success') {
            alert(`La composición "${comp.titulo}" ha sido actualizada con la nueva URL: ${cleanNewUrl}`);
          } else {
            alert(`Error al guardar la composición "${comp.titulo}": ${data.message}`);
            return false;
          }
        } catch (error) {
          console.error('Error al guardar compo reemplazada:', error);
          alert(`Error de red al guardar la composición "${comp.titulo}".`);
          return false;
        }
      }

      // Recargar datos para refrescar la interfaz de usuario
      try {
        const { loadCompsMeta } = await import("src/stores/menuFiltradoAdmin.js");
        await loadCompsMeta();
      } catch (err) {
        console.error("Error al recargar menuFiltradoAdmin:", err);
      }
      await fetchAndSortComps(versionTFT.get() === "pbe" ? composMetaPBEJSON : composMetaJSON);

      return true;
    } else {
      return false
    }
  } else {
    alert(`la url: ${url} esta disponible`)
    return false
  }
}

export const urlDragon = () => {
  return `https://raw.communitydragon.org/${versionTFT.get()}/game/`
}


// Helper con timeout corto para detectar rápido bloqueos de ISP/WAF hacia api.guiadeparche.com
const fetchJsonWithTimeout = async (url, timeoutMs = 5500) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} al consultar ${url}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
};

// Respaldo estático alojado en el mismo dominio (guiadeparche.com/tft/data/setXX_es_MX.json)
// para que usuarios cuyos ISPs (ej. Telecentro) bloqueen api.guiadeparche.com sigan viendo todo
const fetchLocalSetFallback = async (targetSet) => {
  if (typeof window === "undefined") return null;
  const fallbackUrl = `/tft/data/set${targetSet}_es_MX.json`;
  const res = await fetch(fallbackUrl);
  if (!res.ok) return null;
  const raw = await res.json();
  return raw?.data ? raw : { data: raw };
};

// version: latest / pbe ---- idioma: en / es --- pais: mx /es /gb /us
export const loadDataTFTFromAPI = ({ version = versionTFT.get(), idioma = "es", pais = "ar" } = {}) => {
  return new Promise((resolve) => {
    task(async () => {
      // Determinamos el número de set según si la versión es "pbe", "latest" o un número directo
      let targetSet = setNumberLatest;
      if (version === "pbe") {
        targetSet = setNumberPBE;
      } else if (version === "latest") {
        targetSet = setNumberLatest;
      } else if (!isNaN(version)) {
        targetSet = String(version);
      }

      try {
        // Usamos el endpoint PHP propio con timeout para no colgar la UI si un ISP bloquea la API
        const urlAPI = `https://api.guiadeparche.com/tft/getDataTFT.php?set=${targetSet}`;
        const data = await fetchJsonWithTimeout(urlAPI, 5500);
        
        // Evitar race condition: solo actualizar si la versión no ha cambiado mientras hacíamos el fetch
        if (version === versionTFT.get()) {
          await updateDataTFT(data, targetSet);
        }
        await loadConstantes();
      } catch (e) {
        console.warn(`Fetch del backend PHP fallido para Set ${targetSet}. Usando respaldo del mismo dominio...`, e);
        try {
          const localFallback = await fetchLocalSetFallback(targetSet);
          if (localFallback && version === versionTFT.get()) {
            await updateDataTFT(localFallback, targetSet);
          } else {
            const { default: cdragonData } = await import("../data/cdragonData.json");
            await updateDataTFT(cdragonData, targetSet);
          }
          await loadConstantes().catch(() => {});
        } catch (fallbackError) {
          console.error("El fallback local también falló:", fallbackError);
        }
      }
      resolve();
    });
  });
}

export const loadDataDBTFTAumentos = async (version = versionTFT.get()) => {
  try {
    let targetSet = setNumberLatest;
    if (version === "pbe") {
      targetSet = setNumberPBE;
    } else if (version === "latest") {
      targetSet = setNumberLatest;
    } else if (!isNaN(version)) {
      targetSet = String(version);
    }
    const url = `https://api.guiadeparche.com/tft/get-aumentos-categorias.php?set=${targetSet}`;
    const response = await fetch(url);
    const result = await response.json();
    if (result.status === "success" && result.data) {
      dataDBTFTAumentosError.set(null);
      dataDBTFTAumentos.set(result.data);
    } else {
      // Limpiar estado previo para evitar arrastrar categorías de otro set cuando falta la tabla/columnas del set nuevo
      dataDBTFTAumentos.set({});
      dataDBTFTAumentosError.set(result.message || `No se pudieron cargar las categorías del Set ${targetSet}`);
    }
  } catch(e) {
    console.error("Error fetching dataDBTFTAumentos", e);
    dataDBTFTAumentos.set({});
    dataDBTFTAumentosError.set(e?.message || "Error de conexión al cargar categorías de aumentos");
  }
}

export const getMetadataVersionTFTBySet = async (set = TFT_SET.get()) => {
  try {
    const urlDragon = `https://raw.communitydragon.org/${set}/content-metadata.json`;
    const response = await fetch(urlDragon);
    const data = await response.json();
    const [v1, v2, ...rest] = data.version.split(".");
    const version = v1.concat(".", v2);
    return version;
  } catch (e) {
    console.error("Error getting metadata version:", e);
    throw e;
  }
}

export const apiNameOfCraftableItems = atom([]);
export const apiNameOfCraftableItemsPBE = atom([]);

const findCraftableItem = (b1, b2, compositionMap, setNumber) => {
  const sortedBases = [b1, b2].sort();
  const key = sortedBases.join('+');
  const candidates = compositionMap[key] || [];

  if (candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0].apiName;

  // Para emblemas (soporta formatos TFT18_ITEM_..., DA_18_Emblem..., DA_19_Emblem...)
  const exactEmblem = candidates.find(c => {
    const up = (c.apiName || '').toUpperCase();
    return (
      up.includes(`TFT${setNumber}_ITEM_`) ||
      up.includes(`DA_${setNumber}_EMBLEM`) ||
      up.includes(`DA_${setNumber}_`)
    );
  });
  if (exactEmblem) return exactEmblem.apiName;

  const bySet = candidates.find(c => String(c.tft_set) === String(setNumber));
  if (bySet) return bySet.apiName;

  return candidates[0].apiName;
};

const generateCraftableList = (allItems, setItemNames, setNumber) => {
  // Pre-index items by composition for O(1) lookup
  const compositionMap = {};
  allItems.forEach(item => {
    if (!setItemNames.includes(item.apiName)) return;
    if (!item.composition || item.composition.length !== 2) return;

    // Normalizar DA_Component_ a TFT_Item_ para que haga match con orderedBaseItems
    const normalizedComp = item.composition.map(c => c.replace("DA_Component_", "TFT_Item_"));
    const sortedComp = [...normalizedComp].sort();
    const key = sortedComp.join('+');
    if (!compositionMap[key]) compositionMap[key] = [];
    compositionMap[key].push(item);
  });

  const list = [];
  for (let i = 0; i < orderedBaseItems.length; i++) {
    for (let j = 0; j < orderedBaseItems.length; j++) {
      list.push(findCraftableItem(orderedBaseItems[i], orderedBaseItems[j], compositionMap, setNumber));
    }
  }
  return list;
};

export const updateDataTFT = async (data, targetSetOverride = null) => {
  // Soporte para la nueva estructura de la BD (data.data) o la vieja (CommunityDragon fallback)
  const isFromDB = !!data.data;
  const payload = isFromDB ? data.data : data;
  const activeSetNumber = String(
    targetSetOverride || (versionTFT.get() === "pbe" ? setNumberPBE : setNumberLatest)
  );

  const items = payload.items || [];
  const rawAugments = payload.aumentos || []; // Nuevo para los aumentos
  const augments = rawAugments.map((a) => ({
    ...a,
    tft_set: String(a.tft_set || activeSetNumber),
  }));
  const champions = isFromDB ? payload.champions : payload.sets?.[versionTFT.get() === "pbe" ? setNumberPBE : setNumberLatest]?.champions;
  const traits = isFromDB ? payload.traits : payload.sets?.[versionTFT.get() === "pbe" ? setNumberPBE : setNumberLatest]?.traits;
  dataTFT.set(payload);

  let allItems = items;
  if (!allItems || allItems.length === 0) {
    allItems = [];
    if (!isFromDB && payload.setData && Array.isArray(payload.setData)) {
      payload.setData.forEach(set => {
        if (set.items) {
          allItems.push(...set.items);
        }
      });
    }
  }
  const taggedItems = (allItems || []).map((i) => ({
    ...i,
    ...(i?.apiName === "TFT5_Item_RedemptionRadiant" ? { icon: "tft5_item_redemptionradiant.png" } : {}),
    tft_set: String(i.tft_set || activeSetNumber),
  }));

  // Guardar ítems separados estrictamente por set (evita mezclar emblemas entre Set 18 y Set 19)
  dataTFTItemsBySetMap.set({
    ...(dataTFTItemsBySetMap.get() || {}),
    [activeSetNumber]: taggedItems,
  });

  const existingItems = dataTFTAllItems.get() || [];
  const incomingItemNames = new Set(taggedItems.map((i) => i.apiName));
  const preservedItems = existingItems.filter((ei) => !incomingItemNames.has(ei.apiName));
  const mergedItems = [...preservedItems, ...taggedItems];
  dataTFTAllItems.set(mergedItems);

  // Guardar aumentos estrictamente separados por set para los paneles de Admin y formularios
  dataTFTAugmentsBySet.set({
    ...(dataTFTAugmentsBySet.get() || {}),
    [activeSetNumber]: augments,
  });

  // Mantener caché global combinada para mostrar composiciones históricas sin romper lookups
  const existingAugments = dataTFTAllAugments.get() || [];
  const incomingApiNames = new Set(augments.map((a) => a.apiName));
  const preservedAugments = existingAugments.filter((ea) => !incomingApiNames.has(ea.apiName));
  const mergedAugments = [...preservedAugments, ...augments];
  dataTFTAllAugments.set(mergedAugments);

  const allItemNames = mergedItems.map(i => i.apiName);

  // Generar items crafteables directamente con todos los items
  // ignorando el filtro por set (ya que la DB de este backend es específica del set)
  const listLatest = generateCraftableList(mergedItems, allItemNames, setNumberLatest);
  apiNameOfCraftableItems.set(listLatest);

  const listPBE = generateCraftableList(mergedItems, allItemNames, setNumberPBE);
  apiNameOfCraftableItemsPBE.set(listPBE);

  // Guardar items por set
  dataTFTItemsBySet.set(mergedItems);
  dataTFTSetData.set(payload.setData || []);

  const allChampionsRaw = (champions ? [...champions] : []).map((c) => ({
    ...c,
    tft_set: String(c.tft_set || activeSetNumber),
  }));
  
  const existingChampions = dataTFTChampions.get() || [];
  const incomingChampNames = new Set(allChampionsRaw.map((c) => c.apiName));
  const preservedChampions = existingChampions.filter((ec) => !incomingChampNames.has(ec.apiName));
  const mergedChampions = [...preservedChampions, ...allChampionsRaw];

  dataTFTChampions.set(mergedChampions.sort(
    (a, b) => {
      const nameA = (a.name || "").toUpperCase();
      const nameB = (b.name || "").toUpperCase();

      if (nameA < nameB) {
        return -1;
      }
      if (nameA > nameB) {
        return 1;
      }
      return 0;
    })
  );
  
  const taggedTraits = (traits || []).map((t) => ({
    ...t,
    tft_set: String(t.tft_set || activeSetNumber),
  }));
  const existingTraits = dataTFTTraits.get() || [];
  const incomingTraitNames = new Set(taggedTraits.map((t) => t.apiName));
  const preservedTraits = existingTraits.filter((et) => !incomingTraitNames.has(et.apiName));
  const mergedTraits = [...preservedTraits, ...taggedTraits];
  dataTFTTraits.set(mergedTraits);
};

// Carga bajo demanda de datos de un set específico sin alterar versionTFT global
const pendingSetLoads = {};
export const ensureSetDataLoaded = async (setNumber) => {
  const targetSet = String(setNumber || "");
  if (!targetSet) return;

  // Si ya tenemos ítems y campeones etiquetados de este set en caché, no repetir fetch
  const cachedItems = dataTFTItemsBySetMap.get()?.[targetSet];
  const hasChampsForSet = (dataTFTChampions.get() || []).some(
    (c) => String(c.tft_set) === targetSet
  );
  if (cachedItems && cachedItems.length > 0 && hasChampsForSet) {
    return;
  }

  if (pendingSetLoads[targetSet]) {
    return pendingSetLoads[targetSet];
  }

  pendingSetLoads[targetSet] = (async () => {
    try {
      const urlAPI = `https://api.guiadeparche.com/tft/getDataTFT.php?set=${targetSet}`;
      const data = await fetchJsonWithTimeout(urlAPI, 5500);
      await updateDataTFT(data, targetSet);
    } catch (err) {
      console.warn(`No se pudo cargar data adicional desde API para Set ${targetSet}, intentando respaldo local...`, err);
      try {
        const localFallback = await fetchLocalSetFallback(targetSet);
        if (localFallback) {
          await updateDataTFT(localFallback, targetSet);
        }
      } catch (fallbackErr) {
        console.warn(`Respaldo local tampoco disponible para Set ${targetSet}:`, fallbackErr);
      }
    } finally {
      delete pendingSetLoads[targetSet];
    }
  })();

  return pendingSetLoads[targetSet];
};

export const swapVersionTFT = (data) => {
  versionTFT.set(data);
  loadDataTFTFromAPI({ version: data });
}

export const getTeamPlannerCodeAPI = async () => {
  try {
    const url = `https://raw.communitydragon.org/${versionTFT.get()}/plugins/rcp-be-lol-game-data/global/default/v1/tftchampions-teamplanner.json`;
    const response = await fetch(url);
    const data = await response.json();

    const setKey = versionTFT.get() === "pbe" ? setMutatorPBE : setMutatorLatest;
    const championsData = data?.[setKey] || [];
    

    const formattedData = Object.values(championsData)
      .reduce((acc, { character_id, display_name, team_planner_code }) => {
        if (team_planner_code === undefined || team_planner_code === null) return acc;
        
        const hexCode = team_planner_code.toString(16).padStart(3, '0');
        acc[character_id] = hexCode;
        if (character_id) {
           acc[character_id.toLowerCase()] = hexCode;
        }

        // Crear mapeos adicionales basados en el nombre porque Riot usa "DA_18_Ahri" / "DA_Ahri19" y nosotros "TFT18_Ahri" / "tft19_ahri"
        if (display_name) {
          let cleanName = display_name.replace(/[^a-zA-Z0-9]/g, '');
          
          acc[`TFT19_${cleanName}`] = hexCode;
          acc[`TFT18_${cleanName}`] = hexCode;
          acc[`TFT17_${cleanName}`] = hexCode;
          acc[`tft19_${cleanName.toLowerCase()}`] = hexCode;
          acc[`tft18_${cleanName.toLowerCase()}`] = hexCode;
          acc[`tft17_${cleanName.toLowerCase()}`] = hexCode;
          
          // Casos especiales comunes
          if (cleanName === "NunuWillump") {
            acc[`TFT19_Nunu`] = hexCode;
            acc[`TFT18_Nunu`] = hexCode;
            acc[`TFT17_Nunu`] = hexCode;
            acc[`tft19_nunu`] = hexCode;
            acc[`tft18_nunu`] = hexCode;
            acc[`tft17_nunu`] = hexCode;
          }
          if (cleanName === "DrMundo") {
            acc[`TFT19_DrMundo`] = hexCode;
            acc[`TFT18_DrMundo`] = hexCode;
            acc[`TFT17_DrMundo`] = hexCode;
            acc[`TFT19_Mundo`] = hexCode;
            acc[`TFT18_Mundo`] = hexCode;
            acc[`TFT17_Mundo`] = hexCode;
            acc[`tft19_drmundo`] = hexCode;
            acc[`tft19_mundo`] = hexCode;
            acc[`tft18_drmundo`] = hexCode;
            acc[`tft18_mundo`] = hexCode;
          }
          if (cleanName === "RekSai") {
             acc[`TFT19_Reksai`] = hexCode;
             acc[`TFT18_Reksai`] = hexCode;
             acc[`TFT17_Reksai`] = hexCode;
             acc[`tft19_reksai`] = hexCode;
             acc[`tft18_reksai`] = hexCode;
             acc[`tft17_reksai`] = hexCode;
          }
        }
        
        // Mapeo extra limpiando el character_id (ej: DA_18_Sentry -> Sentry, DA_Ahri19 -> Ahri)
        if (character_id && character_id.startsWith("DA_")) {
          let cleanId = character_id.replace(/^DA_/i, '').replace(/18|19/g, '').replace(/_AP$/i, '').replace(/^_/, '');
          acc[`TFT19_${cleanId}`] = hexCode;
          acc[`tft19_${cleanId.toLowerCase()}`] = hexCode;
          acc[`TFT18_${cleanId}`] = hexCode;
          acc[`tft18_${cleanId.toLowerCase()}`] = hexCode;
        }
        return acc;
      }, {});

    // Fusionar códigos oficiales del Set 19 extraídos de FModel (no depende de CommunityDragon)
    const mergedCodes = {
      ...formattedData,
      ...TEAM_PLANNER_CODES_SET_19,
    };
    teamPlannerCode.set(mergedCodes);
  } catch (e) {
    console.error("Error getting team planner code from API:", e);
    teamPlannerCode.set({
      ...(teamPlannerCode.get() || {}),
      ...TEAM_PLANNER_CODES_SET_19,
    });
  }
};

export const EXCLUDED_API_NAMES = [
  "TFT17_Summon",
  "TFT15_ShenSword",
  "TFT18_Arbol",
  "TFT18_Vitalflor",
  "tft19_aatrox",
  "tft19_chogath",
];

export const buildTeamPlannerCode = (championsArray) => {
  // Filtramos hexágonos vacíos / instrumentos / campeones excluidos y extraemos los apiNames válidos
  const filteredApiNames = (championsArray || [])
    .map(c => c?.apiName)
    .filter(apiName => Boolean(apiName) && !EXCLUDED_API_NAMES.includes(apiName));

  // Eliminamos duplicados
  const uniqueApiNames = [...new Set(filteredApiNames)];
  
  // Obtenemos los datos completos de los campeones para poder ordenar
  const allChamps = dataTFTChampions.get() || [];
  
  // Ordenar por coste y luego alfabéticamente
  uniqueApiNames.sort((apiA, apiB) => {
    const champA = allChamps.find(c => c.apiName === apiA) || { cost: 0, name: apiA };
    const champB = allChamps.find(c => c.apiName === apiB) || { cost: 0, name: apiB };
    
    // 1. Ordenar por costo (ascendente)
    if (champA.cost !== champB.cost) {
      return (champA.cost || 0) - (champB.cost || 0);
    }
    
    // 2. Si tienen el mismo costo, ordenar alfabéticamente
    const nameA = (champA.name || "").toLowerCase();
    const nameB = (champB.name || "").toLowerCase();
    
    if (nameA < nameB) return -1;
    if (nameA > nameB) return 1;
    return 0;
  });

  // Obtenemos el diccionario actual de códigos de campeones (de la store + respaldo Set 19 de FModel)
  const codeDict = teamPlannerCode.get() || {}; 

  
  // La versión actual de los códigos del Team Planner es "02" (3 caracteres hexadecimales por slot)
  let code = "02"; 
  
  // El código solo soporta hasta 10 campeones
  const maxChampions = Math.min(uniqueApiNames.length, 10);
  
  for (let i = 0; i < maxChampions; i++) {
    const apiName = uniqueApiNames[i];
    
    // Normalizar sufijos específicos como tft18_lux_coven o tft18_lux_aquelarre a tft18_lux
    let searchApiName = apiName;
    if (searchApiName.toLowerCase().startsWith("tft18_lux_")) {
      searchApiName = "tft18_lux";
    }

    const lowerKey = searchApiName.toLowerCase();
    const champHexCode =
      codeDict[searchApiName] ||
      codeDict[lowerKey] ||
      TEAM_PLANNER_CODES_SET_19[lowerKey];
    
    // Si existe el código lo añadimos, si no "000" para no corromper el string
    if (champHexCode) {
      code += champHexCode;
    } else {
      code += "000";
    }
  }
  
  // Rellenamos los huecos restantes con "000" hasta tener 10 slots ocupados
  const emptySlots = 10 - maxChampions;
  if (emptySlots > 0) {
    code += "000".repeat(emptySlots);
  }
  
  // Detectar el setMutator según los campeones de la compo (evita desajustes si la store está en otra versión)
  const isSet19Comp = uniqueApiNames.some((n) => n.toLowerCase().startsWith("tft19_"));
  const isSet18Comp = uniqueApiNames.some((n) => n.toLowerCase().startsWith("tft18_"));
  const setMutator = isSet19Comp
    ? "TFTSet19"
    : isSet18Comp
      ? "TFTSet18"
      : (versionTFT.get() === "pbe" ? setMutatorPBE : setMutatorLatest);
  code += setMutator;
  
  return code;
};

if (typeof window !== 'undefined') {
  versionTFT.subscribe((version) => {
    loadDataTFTFromAPI({ version: version })
    getTeamPlannerCodeAPI(); // Llamar automáticamente cuando cambia la versión
    loadDataDBTFTAumentos(version);
  });
}

const updateVersionNumberTFT = async () => {
  try {
    const resp = await fetch(urlVersionTFT);
    const versions = await resp.json();
    const latest = versions[0];
    numberOfVersionTFT.set(latest);
  } catch (e) {
    console.error("Error updating version number:", e);
    throw e;
  }
}

// NOTA PARA EL FUTURO:
// Si quieres volver a requerir la descarga por red en lugar de usar constantes locales,
// puedes remover constantesTFTLocal del fallback o quitar este try-catch.
export const loadConstantes = async () => {
  try {
    const response = await fetch(constantesJSON, { cache: "reload" });
    const data = await response.json();
    constantesTFT.set(data || constantesTFTLocal);
  } catch (e) {
    console.error("Error loading constantes, using local fallback:", e);
    constantesTFT.set(constantesTFTLocal);
  }
}

// La llamada inicial redundante a loadDataTFTFromAPI fue eliminada
// porque versionTFT.subscribe (arriba) ya dispara la primera llamada automáticamente al inicializarse.

export const apiNamesCrafteableItems = () => {
  return versionTFT.get() === "pbe" ? apiNameOfCraftableItemsPBE.get() : apiNameOfCraftableItems.get();
}

export const AllCraftableItems = (todosLosItems) => {
  const apiNames = apiNamesCrafteableItems();
  if (!todosLosItems.length) return [];
  const retornando = apiNames.map(apiName => {
    const item = todosLosItems.find(i => i.apiName === apiName);
    if (!item) return null;

    const combine = item.composition?.map(comp => orderedBaseItems.indexOf(comp)) || [];

    return {
      ...item,
      combine,
      icon: getLocalTftImage(item.icon, 'items')
    };
  }).filter(Boolean);
  return retornando
};

export const AllBasicItems = (dataTFTAllItems) => {
  const dataOfBasicItems = orderedBaseItems
    .map(apiName => {
      const item = dataTFTAllItems.find(item => item.apiName === apiName);
      if (!item) return null;

      return {
        ...item,
        icon: getLocalTftImage(item.icon, 'items')
      };
    })
    .filter(Boolean); // elimina los que no encontró
  return dataOfBasicItems;
}

export const addRestCompsFetch = async (url) => {
  try {
    const response = await fetch(
      url,
      { cache: "no-cache" }
    );
    let data = await response.json();
    data = fixChampionTypos(data);

    let dataPublic = {};
    let dataAdmin = {};

    if (data.status === "success" && Array.isArray(data.data)) {
      data.data.forEach(compo => {
        const tier = compo.tier || "B";
        
        if (!dataAdmin[tier]) dataAdmin[tier] = [];
        dataAdmin[tier].push(compo);

        if (!compo.ocultar) {
          if (!dataPublic[tier]) dataPublic[tier] = [];
          dataPublic[tier].push(compo);
        }
      });
    }

    const hierarchy = ["S", "A", "B", "C", "D", "MEME"];
    const allSortedPublic = [];
    const allSortedAdmin = [];

    hierarchy.forEach(tier => {
      if (dataPublic[tier]) {
        const tierComps = [...dataPublic[tier]].sort((a, b) => (a.posicion || 0) - (b.posicion || 0));
        allSortedPublic.push(...tierComps);
      }
      if (dataAdmin[tier]) {
        const tierCompsAdmin = [...dataAdmin[tier]].sort((a, b) => (a.posicion || 0) - (b.posicion || 0));
        allSortedAdmin.push(...tierCompsAdmin);
      }
    });

    const currentStatePublic = metaCompsTFT.get() || [];
    const restosPublic = allSortedPublic.filter(comp => !currentStatePublic.some(sComp => sComp.id === comp.id));
    metaCompsTFT.set([...currentStatePublic, ...restosPublic]);
    
    const currentStateAdmin = metaCompsTFTAdmin.get() || [];
    const restosAdmin = allSortedAdmin.filter(comp => !currentStateAdmin.some(sComp => sComp.id === comp.id));
    metaCompsTFTAdmin.set([...currentStateAdmin, ...restosAdmin]);
    
  } catch (error) {
    console.error(error);
  }
}

// SEO: Fetch Compositions Server-Side for Schema and initial render
export const fetchAndSortComps = async (url) => {
  try {
    const response = await fetch(
      url,
      { cache: "no-cache" }
    );
    let data = await response.json();
    data = fixChampionTypos(data);

    let dataPublic = {};
    let dataAdmin = {};

    if (data.status === "success" && Array.isArray(data.data)) {
      data.data.forEach(compo => {
        const tier = compo.tier || "B";
        
        if (!dataAdmin[tier]) dataAdmin[tier] = [];
        dataAdmin[tier].push(compo);

        if (!compo.ocultar) {
          if (!dataPublic[tier]) dataPublic[tier] = [];
          dataPublic[tier].push(compo);
        }
      });
    }

    const hierarchy = ["S", "A", "B", "C", "D", "MEME"];
    const allSortedPublic = [];
    const allSortedAdmin = [];

    hierarchy.forEach(tier => {
      if (dataPublic[tier]) {
        const tierComps = [...dataPublic[tier]].sort((a, b) => (a.posicion || 0) - (b.posicion || 0));
        allSortedPublic.push(...tierComps);
      }
      if (dataAdmin[tier]) {
        const tierCompsAdmin = [...dataAdmin[tier]].sort((a, b) => (a.posicion || 0) - (b.posicion || 0));
        allSortedAdmin.push(...tierCompsAdmin);
      }
    });
    
    const lastModified = response.headers.get('Last-Modified');
    if (lastModified) {
      //transformar a dia/mes/año string, string dia = 1, mes = 0
      const date = new Date(lastModified);
      const dia = date.getDate();
      const mes = date.getMonth() + 1;
      const año = date.getFullYear();
      dataTFTLastUpdate.set(`${dia}/${mes}/${año}`);
    }
    
    metaCompsTFT.set(allSortedPublic);
    metaCompsTFTAdmin.set(allSortedAdmin);
    
    await composMetaPBETest();
    return allSortedPublic;
  } catch (e) {
    console.error(`Error fetching from ${url}:`, e);
    throw e;
  }
}

export const addConstantesTFT = async ({ key, value }) => {
  const response = await fetch(constantesPHP,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ key, value }),
    }
  );
  const res = await response.json();
  constantesTFT.set(res.data);
}

export const abreviarNombres = (nombre) => {
  const nombresParaAbreviar = [
    {
      nombre: "The Mighty Mech",
      abreviacion: "TMM"
    },
    {
      nombre: "Tahm Kench",
      abreviacion: "TK",
    },
    {
      nombre: "Mordekaiser",
      abreviacion: "Mordekaiser",
    },
    {
      nombre: "Nunu & Willump",
      abreviacion: "Nunu"
    },
    {
      nombre: "Twisted Fate",
      abreviacion: "TF",
    },
    {
      nombre: "Master Yi",
      abreviacion: "Yi"
    }, {
      nombre: "Lissandra",
      abreviacion: "Liss",
    },
    {
      nombre: "Cho'Gath",
      abreviacion: "Cho"
    },
    {
      nombre: "Mordekaiser",
      abreviacion: "Morde",
    }

  ]
  if (nombresParaAbreviar.some(campeon => campeon.nombre === nombre)) {
    return nombresParaAbreviar.find(campeon => campeon.nombre === nombre).abreviacion;
  }
  return nombre;
}

export const BASIC_ITEMS = [
  {
    nombre: "BF Sword",
    apiName: "TFT_Item_BFSword",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/bf_sword.png",
  },
  {
    nombre: "Recurve Bow",
    apiName: "TFT_Item_RecurveBow",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/recurve_bow.png",
  },
  {
    nombre: "Needlessly Large Rod",
    apiName: "TFT_Item_NeedlesslyLargeRod",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/needlessly_large_rod.png",
  },
  {
    nombre: "Tear of the Goddess",
    apiName: "TFT_Item_TearOfTheGoddess",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/tear_of_the_goddess.png",
  },
  {
    nombre: "Chain Vest",
    apiName: "TFT_Item_ChainVest",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/chain_vest.png",
  },
  {
    nombre: "Negatron Cloak",
    apiName: "TFT_Item_NegatronCloak",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/negatron_cloak.png",
  },
  {
    nombre: "Gaints Belt",
    apiName: "TFT_Item_GiantsBelt",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/gaints_belt.png",
  },
  {
    nombre: "Sparring Gloves",
    apiName: "TFT_Item_SparringGloves",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/sparring_gloves.png",
  },
  {
    nombre: "Spatula",
    apiName: "TFT_Item_Spatula",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/spatula.png",
  },
  {
    nombre: "Frying Pan",
    apiName: "TFT_Item_FryingPan",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/standard/frying_pan.png",
  },
]

export const CRAFTEABLE_ITEMS = [
  {
    nombre: "Deathblade",
    apiName: "death_blade",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/death_blade.png",
    sinergia: "",
    combine: [0, 0]
  },
  {
    nombre: "Giant Slayer",
    apiName: "giant_slayer",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/giant_slayer.png",
    sinergia: "",
    combine: [0, 1]
  },
  {
    nombre: "Hextech Gunblade",
    apiName: "hextech_gunblade",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/hextech_gunblade.png",
    sinergia: "",
    combine: [0, 2]
  },
  {
    nombre: "Spear of Shojin",
    apiName: "spear_of_shojin",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/spear_of_shojin.png",
    sinergia: "",
    combine: [0, 3]
  },
  {
    nombre: "Edge of Night",
    apiName: "edge_of_night",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/edge_of_night_xl.png",
    sinergia: "",
    combine: [0, 4]
  },
  {
    nombre: "Bloodthirster",
    apiName: "bloodthirster",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/bloodthirster.png",
    sinergia: "",
    combine: [0, 5]
  },
  {
    nombre: "Sterak's Gage",
    apiName: "steraks_gage",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/steraksgage_xl.png",
    sinergia: "",
    combine: [0, 6]
  },
  {
    nombre: "Infinity Edge",
    apiName: "infinity_edge",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/infinity_edge.png",
    sinergia: "",
    combine: [0, 7]
  },
  {
    nombre: "Conqueror Emblem",
    apiName: "TFT13_Item_WarbandEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/set13/tft_set13_emblem_conqueror.png",
    sinergia: "Conqueror",
    combine: [0, 8]
  },
  {
    nombre: "Artillerist Emblem",
    apiName: "TFT13_Item_DemolitionistEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/set13/tft_set13_emblem_artillerist.png",
    sinergia: "Artillerist",
    combine: [0, 9]
  },
  {
    nombre: "Red Buff",
    apiName: "red_buff",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/redbuff.png",
    sinergia: "",
    combine: [1, 1]
  },
  {
    nombre: "Guinsoo's Rageblade",
    apiName: "guinsoos_rageblade",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/guinsoos_rageblade.png",
    sinergia: "",
    combine: [1, 2]
  },
  {
    nombre: "Statikk Shiv",
    apiName: "statikk_shiv",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/statikk_shiv.png",
    sinergia: "",
    combine: [1, 3]
  },
  {
    nombre: "Titan's Resolve",
    apiName: "titans_resolve",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/titans_resolve.png",
    sinergia: "",
    combine: [1, 4]
  },
  {
    nombre: "Runaan's Hurricane",
    apiName: "runaans_hurricane",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/runaans_hurricane.png",
    sinergia: "",
    combine: [1, 5]
  },
  {
    nombre: "Nashor's Tooth",
    apiName: "nashors_tooth",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/nashorstooth_xl.png",
    sinergia: "",
    combine: [1, 6]
  },
  {
    nombre: "Last Whisper",
    apiName: "last_whisper",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/last_whisper.png",
    sinergia: "",
    combine: [1, 7]
  },
  {
    nombre: "Rebel Emblem",
    apiName: "TFT13_Item_RebelEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/set13/tft_set13_emblem_rebel.png",
    sinergia: "Rebel",
    combine: [1, 8]
  },
  {
    nombre: "Quickstriker Emblem",
    apiName: "TFT13_Item_ChallengerEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/set13/tft_set13_emblem_quickstriker.png",
    sinergia: "Quickstriker",
    combine: [1, 9]
  },
  {
    nombre: "Rabadon's Deathcap",
    apiName: "rabadons_deathcap",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/rabadons_deathcap.png",
    sinergia: "",
    combine: [2, 2]
  },
  {
    nombre: "Archangel's Staff",
    apiName: "archangel_staff",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/archangel_staff.png",
    sinergia: "",
    combine: [2, 3]
  },
  {
    nombre: "Crownguard",
    apiName: "crownguard",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/crownguard.png",
    sinergia: "",
    combine: [2, 4]
  },
  {
    nombre: "Ionic Spark",
    apiName: "ionic_spark",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/ionic_spark.png",
    sinergia: "",
    combine: [2, 5]
  },
  {
    nombre: "Morellonomicon",
    apiName: "morellonomicon",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/morellonomicon.png",
    sinergia: "",
    combine: [2, 6]
  },
  {
    nombre: "Jeweled Guantlet",
    apiName: "jeweled_guantlet",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/jeweled_guantlet.png",
    sinergia: "",
    combine: [2, 7]
  },
  {
    nombre: "Black Rose Emblem",
    apiName: "TFT13_Item_CabalEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/set13/tft_set13_emblem_cabal.png",
    sinergia: "BlackRose",
    combine: [2, 8]
  },
  {
    nombre: "Sorcerer Emblem",
    apiName: "TFT13_Item_SorcererEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/set13/tft_set13_emblem_sorcerer.png",
    sinergia: "Sorcerer",
    combine: [2, 9]
  },
  {
    nombre: "Blue Buff",
    apiName: "blue_buff",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/blue_buff.png",
    sinergia: "",
    combine: [3, 3]
  },
  {
    nombre: "Protector's Vow",
    apiName: "protectors_vow",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/winters_approach.png",
    sinergia: "",
    combine: [3, 4]
  },
  {
    nombre: "Adaptive Helm",
    apiName: "adaptive_helm",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/adaptive_helm.png",
    sinergia: "",
    combine: [3, 5]
  },
  {
    nombre: "Redemption",
    apiName: "redemption",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/redemption.png",
    sinergia: "",
    combine: [3, 6]
  },
  {
    nombre: "Hand of Justice",
    apiName: "hand_of_justice",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/hand_of_justice.png",
    sinergia: "",
    combine: [3, 7]
  },
  {
    nombre: "Family Emblem",
    apiName: "TFT13_Item_FamilyEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/set13/tft_set13_emblem_family.png",
    sinergia: "Family",
    combine: [3, 8]
  },
  {
    nombre: "Visionary Emblem",
    apiName: "TFT13_Item_InvokerEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/set13/tft_set13_emblem_visionary.png",
    sinergia: "Visionary",
    combine: [3, 9]
  },
  {
    nombre: "Bramble Vest",
    apiName: "bramble_vest",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/bramble_vest.png",
    sinergia: "",
    combine: [4, 4]
  },
  {
    nombre: "Gargoyle Stoneplate",
    apiName: "gargoyle_stoneplate",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/gargoyle_stoneplate.png",
    sinergia: "",
    combine: [4, 5]
  },
  {
    nombre: "Sunfire Cape",
    apiName: "sunfire_cape",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/sunfire_cape.png",
    sinergia: "",
    combine: [4, 6]
  },
  {
    nombre: "Steadfast Heart",
    apiName: "steadfast_heart",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/behemoth.png",
    sinergia: "",
    combine: [4, 7]
  },
  {
    nombre: "Enforcer Emblem",
    apiName: "TFT13_Item_SquadEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/set13/tft_set13_emblem_enforcer.png",
    sinergia: "Enforcer",
    combine: [4, 8]
  },
  {
    nombre: "Sentinel Emblem",
    apiName: "TFT13_Item_TitanEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/set13/tft_set13_emblem_sentinel.png",
    sinergia: "Sentinel",
    combine: [4, 9]
  },
  {
    nombre: "Dragons Claw",
    apiName: "dragons_claw",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/dragons_claw.png",
    sinergia: "",
    combine: [5, 5]
  },
  {
    nombre: "Evenshroud",
    apiName: "evenshroud",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/support_t4_lunar.png",
    sinergia: "",
    combine: [5, 6]
  },
  {
    nombre: "Quicksilver",
    apiName: "quicksilver",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/quicksilver.png",
    sinergia: "",
    combine: [5, 7]
  },
  {
    nombre: "Automata Emblem",
    apiName: "TFT13_Item_AutomataEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/set13/tft_set13_emblem_automata.png",
    sinergia: "Automata",
    combine: [5, 8]
  },
  {
    nombre: "Pit Fighter Emblem",
    apiName: "TFT13_Item_PitFighterEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/set13/tft_set13_emblem_pitfighter.png",
    sinergia: "PitFighter",
    combine: [5, 9]
  },
  {
    nombre: "Warmog's Armor",
    apiName: "warmogs_armor",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/warmogs_xl.png",
    sinergia: "",
    combine: [6, 6]
  },
  {
    nombre: "Guardbreaker",
    apiName: "guardbreaker",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/stridebreaker_xl.png",
    sinergia: "",
    combine: [6, 7]
  },
  {
    nombre: "Experiment Emblem",
    apiName: "TFT13_Item_ExperimentEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/set13/tft_set13_emblem_experiment.png",
    sinergia: "Experiment",
    combine: [6, 8]
  },
  {
    nombre: "Bruiser Emblem",
    apiName: "TFT13_Item_BruiserEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/set13/tft_set13_emblem_bruiser.png",
    sinergia: "Bruiser",
    combine: [6, 9]
  },
  {
    nombre: "Thieve's Gloves",
    apiName: "thieves_gloves",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/thieves_gloves.png",
    sinergia: "",
    combine: [7, 7]
  },
  {
    nombre: "Firelight Emblem",
    apiName: "TFT13_Item_HoverboardEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/set13/tft_set13_emblem_firelight.png",
    sinergia: "Firelight",
    combine: [7, 8]
  },
  {
    nombre: "Ambusher Emblem",
    apiName: "TFT13_Item_AmbusherEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/set13/tft_set13_emblem_ambusher.png",
    sinergia: "Ambusher",
    combine: [7, 9]
  },
  {
    nombre: "Tactician's Crown",
    apiName: "tacticians_crown",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/standard/tacticians_crown.png",
    sinergia: "Witchcraft",
    combine: [8, 8]
  },
  {
    nombre: "Tacticians Ring",
    apiName: "TFT_Item_TacticiansRing",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/standard/tacticians_ring.png",
    sinergia: "TacticiansRing",
    combine: [8, 9]
  },
  {
    nombre: "Tacticians Scepter",
    apiName: "TFT_Item_TacticiansScepter",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/standard/tacticians_scepter.png",
    sinergia: "TacticiansScepter",
    combine: [9, 9]
  },
]

const PBE_ITEMS_CRAFTEABLES = [
  {
    nombre: "Strategist Emblem",
    apiName: "TFT14_Item_ControllerEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/Set14/TFT14_Emblem_Strategist.TFT_Set14.png".toLowerCase(),
    sinergia: "TFT14_Controller",
    combine: [0, 8]
  },
  {
    nombre: "Marksman Emblem",
    apiName: "TFT14_Item_MarksmanEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/set14/tft14_emblem_marksman.tft_set14.png",
    sinergia: "TFT14_Marksman",
    combine: [0, 9]
  },
  {
    nombre: "Divinicorp Emblem",
    apiName: "TFT14_Item_DivinicorpEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/Set14/TFT14_Emblem_Divinicorp.TFT_Set14.png".toLowerCase(),
    sinergia: "TFT14_Divinicorp",
    combine: [1, 8]
  },
  {
    nombre: "Rapidfire Emblem",
    apiName: "TFT14_Item_SwiftEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/Set14/TFT14_Emblem_Rapidfire.TFT_Set14.png".toLowerCase(),
    sinergia: "TFT14_Swift",
    combine: [1, 9]
  },
  {
    nombre: "Street Demon Emblem",
    apiName: "TFT14_Item_StreetDemonEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/Set14/TFT14_Emblem_StreetDemon.TFT_Set14.png".toLowerCase(),
    sinergia: "TFT14_StreetDemon",
    combine: [2, 8]
  },
  {
    nombre: "Techie Emblem",
    apiName: "TFT14_Item_TechieEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/Set14/TFT14_Emblem_Techie.TFT_Set14.png".toLowerCase(),
    sinergia: "TFT14_Techie",
    combine: [2, 9]
  },
  {
    nombre: "Anima Squad Emblem",
    apiName: "TFT14_Item_DarkWebEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/Set14/TFT14_Emblem_AnimaSquad.TFT_Set14.png".toLowerCase(),
    sinergia: "TFT14_AnimaSquad",
    combine: [3, 8]
  },
  {
    nombre: "Dynamo Emblem",
    apiName: "TFT14_Item_ThirstyEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/Set14/TFT14_Emblem_Dynamo.TFT_Set14.png".toLowerCase(),
    sinergia: "TFT14_Thirsty",
    combine: [3, 9]
  },
  {
    nombre: "BoomBot Emblem",
    apiName: "TFT14_Item_BallistekEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/Set14/TFT14_Emblem_BoomBots.TFT_Set14.png".toLowerCase(),
    sinergia: "TFT14_BallisTek",
    combine: [4, 8]
  },
  {
    nombre: "Bastion Emblem",
    apiName: "TFT14_Item_ArmorcladEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/Set14/TFT14_Emblem_Bastion.TFT_Set14.png".toLowerCase(),
    sinergia: "TFT14_Armorclad",
    combine: [4, 9]
  },
  {
    nombre: "Syndicate Emblem",
    apiName: "TFT14_Item_MobEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/Set14/TFT14_Emblem_Syndicate.TFT_Set14.png".toLowerCase(),
    sinergia: "TFT14_Mob",
    combine: [5, 8]
  },
  {
    nombre: "Slayer Emblem",
    apiName: "TFT14_Item_StrongEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/Set14/TFT14_Emblem_Slayer.TFT_Set14.png".toLowerCase(),
    sinergia: "TFT14_Strong",
    combine: [5, 9]
  },
  {
    nombre: "Golden Ox Emblem",
    apiName: "TFT14_Item_ImmortalEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/Set14/TFT14_Emblem_GoldenOx.TFT_Set14.png".toLowerCase(),
    sinergia: "TFT14_Immortal",
    combine: [6, 8]
  },
  {
    nombre: "Bruiser Emblem",
    apiName: "TFT14_Item_BruiserEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/Set14/TFT14_Emblem_Bruiser.TFT_Set14.png".toLowerCase(),
    sinergia: "TFT14_Bruiser",
    combine: [6, 9]
  },
  {
    nombre: "Exotech Emblem",
    apiName: "TFT14_Item_EdgeRunnerEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/Set14/TFT14_Emblem_Exotech.TFT_Set14.png".toLowerCase(),
    sinergia: "TFT14_EdgeRunner",
    combine: [7, 8]
  },
  {
    nombre: "Executioner Emblem",
    apiName: "TFT14_Item_CutterEmblemItem",
    img: "https://raw.communitydragon.org/pbe/game/assets/maps/particles/tft/item_icons/traits/spatula/Set14/TFT14_Emblem_Executioner.TFT_Set14.png".toLowerCase(),
    sinergia: "TFT14_Cutter",
    combine: [7, 9]
  }
]

export const ITEMS_CRAFTEABLES_PBE = CRAFTEABLE_ITEMS.map(item => {
  const replacement = PBE_ITEMS_CRAFTEABLES.find(pbeItem =>
    JSON.stringify(pbeItem.combine) === JSON.stringify(item.combine)
  );
  return replacement ? replacement : item;
});


export const OTROS_ITEMS = [
  {
    nombre: "Queenguard's Armor",
    apiName: "TFT12_Item_Faerie_Armor",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/tft12/tft12_faeriequeenguardarmor.tft_set12.png",
  },
  {
    nombre: "Faerie Queen's Crown",
    apiName: "TFT12_Item_Faerie_QueensCrown",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/tft12/tft12_faeriecrown.tft_set12.png"
  },
  {
    apiName: "TFT12_Item_Faerie_QueensCrownRadiant",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/tft12/tft12_faeriecrown_radiant.tft_set12.png",
    nombre: "Corona del Monarca Eterno"
  },
  {
    apiName: "TFT12_Item_Faerie_ArmorRadiant",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/tft12/tft12_faeriequeenguardarmor_radiant.tft_set12.png",
    nombre: "Armadura de Devoción Eterna"
  },
]

export const ARTEFACTOS = [
  {
    nombre: "Spirit Visage",
    name: "Spirit Visage",
    apiName: "TFT4_Item_OrnnAnimaVisage",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft4_item_ornnanimavisage.tft_set13.png",
  },
  {
    nombre: "Blighting Jewel",
    name: "Blighting Jewel",
    apiName: "TFT_Item_Artifact_BlightingJewel",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_artifact_blightingjewel.tft_set13.png",
  },
  {
    nombre: "Corrupt Vampiric Scepter",
    name: "Corrupt Vampiric Scepter",
    apiName: "TFT_Item_Artifact_CursedVampiricScepter",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_artifact_cursedvampiricscepter.tft_set13.png",
  },
  {
    nombre: "Death's Defiance",
    name: "Death's Defiance",
    apiName: "TFT4_Item_OrnnDeathsDefiance",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft4_item_ornndeathsdefiance.tft_set13.png",
  },
  {
    nombre: "Deathfire Grasp",
    name: "Deathfire Grasp",
    apiName: "TFT9_Item_OrnnDeathfireGrasp",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft9_item_ornndeathfiregrasp.tft_set13.png",
  },
  {
    nombre: "Eternal Winter",
    name: "Eternal Winter",
    apiName: "TFT4_Item_OrnnEternalWinter",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft4_item_ornneternalwinter.tft_set13.png",
  },
  {
    nombre: "Fishbones",
    name: "Fishbones",
    apiName: "TFT_Item_Artifact_Fishbones",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_artifact_fishbones.tft_set13.png",
  },
  {
    nombre: "Forbidden Idol",
    name: "Forbidden Idol",
    apiName: "TFT_Item_Artifact_ForbiddenIdol",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_artifact_forbiddenidol.tft_set13.png",
  },
  {
    nombre: "Gambler's Blade",
    name: "Gambler's Blade",
    apiName: "TFT7_Item_ShimmerscaleGamblersBlade",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft7_item_shimmerscalegamblersblade.tft_set13.png",
  },
  {
    nombre: "Gold Collector",
    name: "Gold Collector",
    apiName: "TFT4_Item_OrnnTheCollector",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft4_item_ornnthecollector.tft_set13.png",
  },
  {
    nombre: "Horizon Focus",
    name: "Horizon Focus",
    apiName: "TFT_Item_Artifact_HorizonFocus",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft9_item_ornnhorizonfocus.tft_set13.png",
  },
  {
    nombre: "Hullcrusher",
    name: "Hullcrusher",
    apiName: "TFT9_Item_OrnnHullbreaker",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/ornn_items/tft9_ornnitem_hullbreaker.png", //
  },
  {
    nombre: "Infinity Force",
    name: "Infinity Force",
    apiName: "TFT4_Item_OrnnInfinityForce",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft4_item_ornninfinityforce.tft_set13.png",
  },
  {
    nombre: "Innervating Locket",
    name: "Innervating Locket",
    apiName: "TFT_Item_Artifact_InnervatingLocket",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_artifact_innervatinglocket.tft_set13.png",
  },
  {
    nombre: "Lich Bane",
    name: "Lich Bane",
    apiName: "TFT_Item_Artifact_LichBane",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/ornn_items/tft_item_artifact_lichbane.png",
  },
  {
    nombre: "Lightshield Crest",
    name: "Lightshield Crest",
    apiName: "TFT_Item_Artifact_LightshieldCrest",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_artifact_lightshieldcrest.tft_set13.png",
  },
  {
    nombre: "Luden's Tempest",
    name: "Luden's Tempest",
    apiName: "TFT_Item_Artifact_LudensTempest",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_artifact_ludenstempest.tft_set13.png",
  },
  {
    nombre: "Manazane",
    name: "Manazane",
    apiName: "TFT4_Item_OrnnMuramana",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft4_item_ornnmuramana.tft_set13.png",
  },
  {
    nombre: "Mittens",
    name: "Mittens",
    apiName: "TFT_Item_Artifact_Mittens",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_artifact_mittens.tft_set13.png",
  },
  {
    nombre: "Mogul's Mail",
    name: "Mogul's Mail",
    apiName: "TFT7_Item_ShimmerscaleMogulsMail",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft7_item_shimmerscalemogulsmail.tft_set13.png",
  },
  {
    nombre: "Prowler's Claw",
    name: "Prowler's Claw",
    apiName: "TFT_Item_Artifact_ProwlersClaw",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_artifact_prowlersclaw.tft_set13.png",
  },
  {
    nombre: "Rapid Firecannon",
    name: "Rapid Firecannon",
    apiName: "TFT_Item_Artifact_RapidFirecannon",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_artifact_rapidfirecannon.tft_set13.png",
  },
  {
    nombre: "Seeker's Armguard",
    name: "Seeker's Armguard",
    apiName: "TFT_Item_Artifact_SeekersArmguard",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_artifact_seekersarmguard.tft_set13.png",
  },
  {
    nombre: "Silvermere Dawn",
    name: "Silvermere Dawn",
    apiName: "TFT_Item_Artifact_SilvermereDawn",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_artifact_silvermeredawn.tft_set13.png",
  },
  {
    nombre: "Spectral Cutlass",
    name: "Spectral Cutlass",
    apiName: "TFT_Item_Artifact_SpectralCutlass",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_artifact_spectralcutlass.tft_set13.png",
  },
  {
    nombre: "Suspicious Trench Coat",
    name: "Suspicious Trench Coat",
    apiName: "TFT_Item_Artifact_SuspiciousTrenchCoat",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_artifact_suspicioustrenchcoat.tft_set13.png",
  },
  {
    nombre: "Talisman Of Ascension",
    name: "Talisman Of Ascension",
    apiName: "TFT_Item_Artifact_TalismanOfAscension",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_artifact_talismanofascension.tft_set13.png",
  },
  {
    nombre: "Trickster's Glass",
    name: "Trickster's Glass",
    apiName: "TFT9_Item_OrnnTrickstersGlass",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft9_item_ornntrickstersglass.tft_set13.png",
  },
  {
    nombre: "Unending Despair",
    name: "Unending Despair",
    apiName: "TFT_Item_Artifact_UnendingDespair",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_artifact_unendingdespair.tft_set13.png",
  },
  {
    nombre: "Wit's End",
    name: "Wit's End",
    apiName: "TFT_Item_Artifact_WitsEnd",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_artifact_witsend.tft_set13.png",
  },
  {
    nombre: "Zhonya's Paradox",
    name: "Zhonya's Paradox",
    apiName: "TFT4_Item_OrnnZhonyasParadox",
    img: "https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft4_item_ornnzhonyasparadox.tft_set13.png",
  },
]

export const RADIANTS_ITEMS = []

export const findTraitsStyles = (apiName) => {
  const traits = dataTFTTraits.get();
  const trait = traits.find((trait) => trait.apiName === apiName);
  if (!trait || !trait.effects) return {};

  const styleMapping = {
    1: "hex-bronze.webp",
    2: "hex-bronze.webp",
    3: "hex-silver.webp",
    4: "hex-gold.webp", // En el set actual 4 es Oro
    5: "hex-gold.webp",
    6: "hex-prismatic.webp", // En el set actual 6 es Prismático
    7: "hex-prismatic.webp",
  };

  const traitStyles = {};
  trait.effects.forEach((effect) => {
    traitStyles[effect.minUnits] = styleMapping[effect.style] || "hex-default.webp";
  });

  return traitStyles;
};
