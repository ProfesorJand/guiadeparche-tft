/**
 * Importador de builds desde MetaTFT (Data Explorer -> pestaña Builds).
 *
 * El servidor (api.guiadeparche.com/tft/metatft_builds.php) consulta MetaTFT y devuelve
 * el Top N por tipo de ítem; acá se traducen los ítems a los apiNames de Guiadeparche y
 * se vuelcan en `bestBuild` de la composición:
 *   - Normales                          -> Item BIS (apiNameItemsBisDelCampeon)
 *   - Radiantes + Artefactos + Emblemas -> Special BIS (apiNameItemsSpecialBisDelCampeon)
 *     (desde ahí se auto-completan los "Objetos Extra" de la composición)
 * Las estadísticas quedan guardadas en `bestBuild[i].metaTFT` (solo en la composición).
 */
import { buildComboKey } from '@utils/tftItemClassifier';

export const urlMetaTFTBuilds = 'https://api.guiadeparche.com/tft/metatft_builds.php';

export const METATFT_DEFAULTS = {
  minCount: 30,
  days: 3,
  minRank: 'PLATINUM',
  top: 5,
};

export const METATFT_RANK_OPTIONS = [
  { value: 'IRON', label: 'Iron+' },
  { value: 'BRONZE', label: 'Bronze+' },
  { value: 'SILVER', label: 'Silver+' },
  { value: 'GOLD', label: 'Gold+' },
  { value: 'PLATINUM', label: 'Platinum+' },
  { value: 'EMERALD', label: 'Emerald+' },
  { value: 'DIAMOND', label: 'Diamond+' },
  { value: 'MASTER', label: 'Master+' },
];

export const METATFT_CATEGORIES = [
  { key: 'normales', label: 'Normales' },
  { key: 'radiantes', label: 'Radiantes' },
  { key: 'artefactos', label: 'Artefactos' },
  { key: 'emblemas', label: 'Emblemas' },
];

export const isMetaTFTExplorerUrl = (url = '') =>
  /^https?:\/\/(www\.)?metatft\.com\/explorer/i.test(String(url).trim());

const alnum = (s = '') => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Correcciones manuales: ítem de MetaTFT -> apiName de Guiadeparche.
 * Usalo cuando el panel muestre un ítem en "⚠ Ítems de MetaTFT sin equivalente".
 * Ejemplo: 'TFT_Emblem_CHANGEME': 'DA_19_EmblemProdigy',
 */
export const METATFT_ITEM_ALIASES = {
};

/**
 * Traduce un apiName de ítem de MetaTFT al apiName usado en Guiadeparche.
 * Devuelve { apiName, matched }.
 */
export const mapMetaItemToLocal = (metaApi, allItems = [], setNumber = '', info = null) => {
  const raw = String(metaApi || '').trim();
  if (!raw) return { apiName: '', matched: false };

  // 0. Corrección manual
  if (METATFT_ITEM_ALIASES[raw]) return { apiName: METATFT_ITEM_ALIASES[raw], matched: true };

  const setKey = String(setNumber || '');
  const sameSet = (allItems || []).filter((i) => !setKey || !i?.tft_set || String(i.tft_set) === setKey);
  const pools = sameSet.length > 0 ? [sameSet, allItems || []] : [allItems || []];

  for (const pool of pools) {
    // 1. Igual
    const exact = pool.find((i) => i?.apiName === raw);
    if (exact) return { apiName: exact.apiName, matched: true };

    // 2. Emblemas: MetaTFT "DA_Arcanist19_Emblem" -> Guiadeparche "DA_19_EmblemArcanist"
    const emblem = raw.match(/^DA_(.+?)(\d+)_Emblem$/i);
    if (emblem) {
      const target = alnum(`DA_${emblem[2]}_Emblem${emblem[1]}`);
      const found = pool.find((i) => alnum(i?.apiName) === target);
      if (found) return { apiName: found.apiName, matched: true };
    }

    // 3. Igual ignorando mayúsculas y guiones bajos (ej. "_Radiant" vs "Radiant")
    const target = alnum(raw);
    const loose = pool.find((i) => alnum(i?.apiName) === target);
    if (loose) return { apiName: loose.apiName, matched: true };

    // 4. Emblemas con nombre provisorio en MetaTFT (ej. TFT_Emblem_CHANGEME): usar su rasgo asociado
    //    DA_Prodigy19 -> DA_19_EmblemProdigy
    const esEmblema = /emblem/i.test(raw) || /emblem/i.test(info?.name || '');
    if (esEmblema && Array.isArray(info?.traits)) {
      for (const trait of info.traits) {
        const t = String(trait || '').replace(/^(DA_|TFT\d*_)/i, '').replace(/\d+$/, '');
        if (!t) continue;
        const targetTrait = alnum(`DA_${setKey}_Emblem${t}`);
        const byTrait = pool.find((i) => alnum(i?.apiName) === targetTrait)
          || pool.find((i) => /emblem/i.test(i?.apiName || '') && alnum(i?.apiName).endsWith(alnum(t)));
        if (byTrait) return { apiName: byTrait.apiName, matched: true };
      }
    }
  }

  return { apiName: raw, matched: false };
};

/** Llama al endpoint del servidor */
export const fetchMetaTFTBuilds = async ({ url, champions, setNumber, minCount, days, minRank, top }, authHeaders = {}) => {
  const res = await fetch(urlMetaTFTBuilds, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders },
    body: JSON.stringify({
      url,
      champions,
      set_number: String(setNumber),
      min_count: Number(minCount) || METATFT_DEFAULTS.minCount,
      days: Number(days) || METATFT_DEFAULTS.days,
      min_rank: minRank || METATFT_DEFAULTS.minRank,
      top: Number(top) || METATFT_DEFAULTS.top,
      admin_email: authHeaders['X-Admin-Email'] || '',
    }),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.success) {
    const debug = data?.debug
      ? ` (email enviado: ${data.debug.email_recibido ? 'sí' : 'no'}, token enviado: ${data.debug.token_recibido ? 'sí' : 'no'})`
      : '';
    throw new Error((data?.message || `Error del servidor (HTTP ${res.status})`) + debug);
  }
  return data;
};

const toTriplet = (items = []) => [items[0] || '', items[1] || '', items[2] || ''];

/**
 * Aplica la respuesta del servidor sobre `bestBuild`.
 * Solo toca las filas cuyo campeón vino en la respuesta.
 * Devuelve { bestBuild, avisos, actualizados }.
 */
export const applyMetaTFTToBestBuild = (bestBuild = [], response, allItems = [], setNumber = '') => {
  const avisos = [...(response?.avisos || [])];
  const itemInfo = response?.itemInfo || {};
  const unmapped = new Map(); // metaApi -> nombre en MetaTFT
  let actualizados = 0;

  const mapBuild = (b, champUnmapped) => {
    const localItems = (b.items || []).map((metaApi, idx) => {
      const info = itemInfo[metaApi] || null;
      const { apiName, matched } = mapMetaItemToLocal(metaApi, allItems, setNumber, info);
      if (!matched) {
        const nombre = info?.name || b.itemNames?.[idx] || metaApi;
        unmapped.set(metaApi, nombre);
        champUnmapped.set(metaApi, nombre);
      }
      return apiName;
    });
    return {
      items: localItems,
      metaItems: b.items || [],
      itemNames: b.itemNames || [],
      avgPlace: b.avgPlace,
      placeChange: b.placeChange,
      top4Rate: b.top4Rate,
      winRate: b.winRate,
      frequency: b.frequency,
      frequencyPct: b.frequencyPct,
    };
  };

  const next = (bestBuild || []).map((row) => {
    const champ = row?.apiNameCampeon;
    const data = champ ? response?.champions?.[champ] : null;
    if (!data) return row;

    const champUnmapped = new Map();
    const builds = {};
    METATFT_CATEGORIES.forEach(({ key }) => {
      builds[key] = (data.categorias?.[key] || []).map((b) => mapBuild(b, champUnmapped));
    });

    const updated = { ...row };
    // Si la fila ya venía de una importación anterior, se reemplaza siempre (aunque quede vacía)
    // para no mezclar datos viejos con stats nuevas. Si era carga manual, se conserva.
    const veniaDeMetaTFT = !!row?.metaTFT;
    const minC = response.source?.minCount;

    if (builds.normales.length > 0) {
      updated.apiNameItemsBisDelCampeon = builds.normales.map((b) => toTriplet(b.items));
    } else if (veniaDeMetaTFT) {
      updated.apiNameItemsBisDelCampeon = [['', '', '']];
      avisos.push(`${champ}: ninguna build normal cumple Min Count ${minC}; se vació Item BIS.`);
    } else {
      avisos.push(`${champ}: ninguna build normal cumple Min Count ${minC}; se conservaron las BIS cargadas a mano.`);
    }

    const seen = new Set();
    const special = [];
    ['radiantes', 'artefactos', 'emblemas'].forEach((key) => {
      builds[key].forEach((b) => {
        const k = buildComboKey(b.items);
        if (!k || seen.has(k)) return;
        seen.add(k);
        special.push(toTriplet(b.items));
      });
    });
    if (special.length > 0) {
      updated.apiNameItemsSpecialBisDelCampeon = special;
    } else if (veniaDeMetaTFT) {
      updated.apiNameItemsSpecialBisDelCampeon = [['', '', '']];
      avisos.push(`${champ}: ninguna build de radiantes/artefactos/emblemas cumple Min Count ${minC}; se vació Special BIS.`);
    } else {
      avisos.push(`${champ}: ninguna build de radiantes/artefactos/emblemas cumple Min Count ${minC}; se conservaron las Special BIS cargadas a mano.`);
    }

    updated.metaTFT = {
      source: response.source,
      metaUnit: data.metaUnit,
      builds,
      // Ítems que no se pudieron traducir a tu catálogo (nombre de MetaTFT para identificarlos)
      sinEquivalente: [...champUnmapped].map(([metaApi, name]) => ({ metaApi, name })),
    };
    actualizados += 1;
    return updated;
  });

  if (unmapped.size > 0) {
    const lista = [...unmapped].map(([api, name]) => (name && name !== api ? `${api} ("${name}")` : api)).join(', ');
    avisos.push(`⚠ Ítems de MetaTFT sin equivalente en tu catálogo (quedaron con el nombre de MetaTFT; podés corregirlos en METATFT_ITEM_ALIASES de src/utils/metaTFTBuilds.js): ${lista}`);
  }

  return { bestBuild: next, avisos, actualizados };
};

/** Configuración guardada de la última importación (para precargar los inputs al editar) */
export const getStoredMetaTFTSource = (bestBuild = []) => {
  const row = (bestBuild || []).find((b) => b?.metaTFT?.source);
  return row?.metaTFT?.source || null;
};

/**
 * Busca el objeto de estadísticas de MetaTFT (`placeChange`, `frequency`, `frequencyPct`, etc.)
 * correspondiente a una combinación de ítems dentro de la fila `bestBuild` de un campeón.
 */
export const findBuildMetaStats = (buildRow, itemTriplet = []) => {
  const buildsByCat = buildRow?.metaTFT?.builds;
  if (!buildsByCat || !Array.isArray(itemTriplet)) return null;
  const targetKey = buildComboKey(itemTriplet);
  if (!targetKey) return null;

  for (const { key } of METATFT_CATEGORIES) {
    const list = buildsByCat[key];
    if (!Array.isArray(list)) continue;
    const found = list.find((b) => buildComboKey(b?.items || []) === targetKey);
    if (found) return found;
  }
  return null;
};

/**
 * Busca el `placeChange` de MetaTFT correspondiente a una combinación de ítems
 * dentro de la fila `bestBuild` de un campeón.
 */
export const findBuildPlaceChange = (buildRow, itemTriplet = []) => {
  const found = findBuildMetaStats(buildRow, itemTriplet);
  if (found && typeof found.placeChange === 'number' && !Number.isNaN(found.placeChange)) {
    return found.placeChange;
  }
  return null;
};

/** Formatea un valor numérico de Place Change con signo (+0.12, -0.24, 0.00) */
export const formatPlaceChange = (value) => {
  if (typeof value !== 'number' || Number.isNaN(value)) return '';
  return value > 0 ? `+${value.toFixed(2)}` : value.toFixed(2);
};
