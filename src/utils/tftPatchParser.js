/**
 * Parser inteligente de notas de parche y hotfixes de TFT (ES / EN).
 * Convierte bloques de texto copiados de Riot (o traídos vía fetch_riot)
 * en cards agrupadas por entidad con detección automática de:
 *  - Categoría (campeon, rasgo, item, aumento, sistema)
 *  - Subtipo (habilidad, estadistica, rol, rango, descripcion, general)
 *  - Valores Antes → Después
 *  - Tendencia (buff, nerf, ajuste, nuevo, eliminado)
 */

const normalizeText = (str = "") =>
  String(str)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/\s+/g, " ")
    .trim();

// Métricas donde un número MAYOR empeora al campeón/objeto (ej. Maná Total, Costo, Enfriamiento)
const INVERTED_METRIC_REGEX =
  /\b(total mana|max mana|mana maximo|mana total|mana cost|costo de mana|coste de mana|cooldown|enfriamiento|cast time|tiempo de lanzamiento|delay|retraso|cost|costo|coste|oro)\b/i;

// Palabras clave para detectar cambios de Habilidad
const ABILITY_KEYWORDS_REGEX =
  /\b(ability|habilidad|spell|hechizo|passive|pasiva|active|activa|damage|dano|daño|shield|escudo|heal|curacion|curación|foxfire|strike|strikes|sword|swords|beam|missile|bolt|stun|aturd|burn|quemad|cast|lanzamiento|ap\b|ad\/ap|magic damage|true damage|physical damage|mana regen per)\b/i;

// Palabras clave para detectar cambios de Estadísticas base del campeón
const STAT_KEYWORDS_REGEX =
  /\b(total mana|max mana|starting mana|initial mana|mana inicial|mana maximo|mana total|mana\b|maná\b|health|vida|hp\b|attack damage|daño de ataque|\bad\b|attack speed|velocidad de ataque|\bas\b|armor|armadura|magic resist|resistencia magica|resistencia mágica|\bmr\b|range|alcance|rango de ataque)\b/i;

// Palabras clave para detectar cambios de Rol
const ROLE_KEYWORDS_REGEX = /\b(role|rol|arquetipo|archetype)\b/i;

// Palabras clave para detectar cambios de Rangos/Breakpoints en rasgos
const TRAIT_TIER_REGEX = /(\(\d+\)|stage\s*\d|fase\s*\d|\b\d+\/\d+\/\d+|\btier\b|\brango\b|\bpieza|\bbreakpoint)/i;

// Palabras clave cualitativas cuando no hay flecha numérica
const NERF_WORDS_REGEX = /\b(lowered|reduced|decreased|nerf|nerfed|reducid[oa]|disminuid[oa]|menor|menos|baj[oa]|debilitad[oa]|removed effect)\b/i;
const BUFF_WORDS_REGEX = /\b(increased|raised|buff|buffed|higher|more|aumentad[oa]|incrementad[oa]|mejorad[oa]|mayor|mas\b|más\b|subi[oó])\b/i;
const NEW_WORDS_REGEX = /\b(new\b|added\b|nuevo\b|nueva\b|agregad[oa]|añadid[oa]|introducid[oa])\b/i;
const REMOVED_WORDS_REGEX = /\b(removed\b|disabled\b|deleted\b|eliminad[oa]|deshabilitad[oa]|retirad[oa])\b/i;

/**
 * Extrae el promedio numérico de una expresión tipo "28/42 AP" o "185/280 AD/AP" o "50%"
 */
const extractNumericAverage = (valStr = "") => {
  const cleaned = String(valStr).replace(/,/g, ".");
  const nums = cleaned.match(/\d+(?:\.\d+)?/g);
  if (!nums || nums.length === 0) return null;
  const parsed = nums.map(Number).filter((n) => !Number.isNaN(n));
  if (parsed.length === 0) return null;
  return parsed.reduce((acc, n) => acc + n, 0) / parsed.length;
};

/**
 * Detecta si un cambio individual es buff, nerf, ajuste, nuevo o eliminado
 */
export const inferChangeType = (etiqueta = "", antes = "", despues = "") => {
  const fullText = `${etiqueta} ${antes} ${despues}`;

  if (!antes && NEW_WORDS_REGEX.test(fullText)) return "nuevo";
  if (!despues && REMOVED_WORDS_REGEX.test(fullText)) return "eliminado";
  if (REMOVED_WORDS_REGEX.test(despues || etiqueta) && !antes) return "eliminado";

  if (antes && despues) {
    const avgBefore = extractNumericAverage(antes);
    const avgAfter = extractNumericAverage(despues);
    if (avgBefore !== null && avgAfter !== null && avgBefore !== avgAfter) {
      const isInverted = INVERTED_METRIC_REGEX.test(etiqueta);
      // Caso especial "0/60 → 0/70" (Maná inicial/máximo): el segundo número es maná máximo (invertido)
      const isManaSlash =
        /\b(mana|maná)\b/i.test(etiqueta) &&
        !/regen|per|por|gain|ganancia/i.test(etiqueta);

      if (isInverted || isManaSlash) {
        return avgAfter > avgBefore ? "nerf" : "buff";
      }
      return avgAfter > avgBefore ? "buff" : "nerf";
    }
  }

  if (NERF_WORDS_REGEX.test(fullText) && !BUFF_WORDS_REGEX.test(fullText)) return "nerf";
  if (BUFF_WORDS_REGEX.test(fullText) && !NERF_WORDS_REGEX.test(fullText)) return "buff";
  return "ajuste";
};

/**
 * Calcula la tendencia global de una card a partir de todos sus cambios
 */
export const computeCardTrend = (cambios = []) => {
  if (!Array.isArray(cambios) || cambios.length === 0) return "ajuste";
  const types = new Set(cambios.map((c) => c.tipo_cambio || "ajuste"));
  if (types.size === 1) return [...types][0];
  if (types.has("nuevo") && !types.has("nerf") && !types.has("eliminado")) return "nuevo";
  if (types.has("eliminado") && !types.has("buff") && !types.has("nuevo")) return "eliminado";
  if (types.has("buff") && !types.has("nerf")) return "buff";
  if (types.has("nerf") && !types.has("buff")) return "nerf";
  return "ajuste";
};

/**
 * Determina el subtipo de un cambio según categoría y texto
 */
const inferSubtype = (categoria, etiqueta = "", rawDetail = "", entityObj = null) => {
  const combined = `${etiqueta} ${rawDetail}`;
  if (categoria === "campeon") {
    if (ROLE_KEYWORDS_REGEX.test(combined)) return "rol";
    const abilityName = entityObj?.ability_name || entityObj?.ability?.name || "";
    if (abilityName && normalizeText(combined).includes(normalizeText(abilityName))) {
      return "habilidad";
    }
    // Total Mana / Starting Mana / HP / AS / Armor / MR tienen prioridad como estadística
    if (STAT_KEYWORDS_REGEX.test(etiqueta) && !/\b(ability|habilidad|damage|daño|dano|regen per)\b/i.test(etiqueta)) {
      return "estadistica";
    }
    if (ABILITY_KEYWORDS_REGEX.test(combined)) return "habilidad";
    if (STAT_KEYWORDS_REGEX.test(combined)) return "estadistica";
    return "habilidad";
  }

  if (categoria === "rasgo") {
    if (TRAIT_TIER_REGEX.test(combined)) return "rango";
    return "descripcion";
  }

  if (categoria === "item") {
    if (STAT_KEYWORDS_REGEX.test(etiqueta)) return "estadistica";
    return "descripcion";
  }

  if (categoria === "aumento") {
    return "descripcion";
  }

  return "general";
};

const ITEM_PATCH_ALIASES = {
  "the collector": ["gold collector", "tft4_item_ornnthecollector", "da_artifact_goldcollector"],
  "collector": ["gold collector", "tft4_item_ornnthecollector", "da_artifact_goldcollector"],
};

const stripPatchQualifiers = (str = "") =>
  String(str)
    .replace(/\s*\((?:artifact|artefacto|radiant|radiante|support|soporte|emblem|emblema|ornn)\)\s*/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Busca un ítem en el catálogo aunque el nombre de la nota de parche traiga calificadores
 * como "(Artifact)" / "(Radiant)" o alias de Riot (ej. "The Collector" → "Gold Collector").
 */
export const findItemByPatchName = (items = [], api = "", rawName = "") => {
  if (!Array.isArray(items) || items.length === 0) return null;
  if (api) {
    const byApi = items.find((i) => i.apiName === api);
    if (byApi) return byApi;
  }

  const normFull = normalizeText(rawName);
  const normBase = normalizeText(stripPatchQualifiers(rawName));
  if (!normFull && !normBase) return null;

  const candidates = new Set([normFull, normBase].filter(Boolean));
  [normFull, normBase].forEach((k) => {
    (ITEM_PATCH_ALIASES[k] || []).forEach((alias) => candidates.add(normalizeText(alias)));
  });

  // 1. Coincidencia exacta por name / name_EN / apiName
  const exact = items.find((i) => {
    const n1 = normalizeText(i.name || "");
    const n2 = normalizeText(i.name_EN || i.name_en || "");
    const a1 = normalizeText(i.apiName || "");
    return candidates.has(n1) || candidates.has(n2) || candidates.has(a1);
  });
  if (exact) return exact;

  // 2. Coincidencia por sufijo alfanumérico del apiName (ej. "thecollector" en "TFT4_Item_OrnnTheCollector")
  const compactBase = normBase.replace(/[^a-z0-9]/g, "");
  if (compactBase.length >= 5) {
    const byApiSuffix = items.find((i) => {
      const compactApi = String(i.apiName || "").toLowerCase().replace(/[^a-z0-9]/g, "");
      return compactApi.endsWith(compactBase);
    });
    if (byApiSuffix) return byApiSuffix;
  }

  return null;
};

/**
 * Construye un índice de búsqueda ordenado por longitud de nombre descendente
 * para evitar falsos positivos (ej. "Akali (K/DA)" antes que "Akali").
 */
const buildEntityCatalog = ({ champions = [], traits = [], items = [], augments = [] }) => {
  const entries = [];
  const pushItem = (categoria, obj) => {
    if (!obj) return;
    const names = new Set();
    if (obj.name) names.add(obj.name);
    if (obj.name_EN) names.add(obj.name_EN);
    if (obj.name_en) names.add(obj.name_en);

    // Alias de notas de parche para artefactos (ej. "The Collector" / "The Collector (Artifact)")
    if (categoria === "item") {
      const apiLower = String(obj.apiName || "").toLowerCase();
      if (apiLower.includes("collector")) {
        names.add("The Collector");
        names.add("The Collector (Artifact)");
      }
    }

    // Alias corto sin paréntesis para campeones tipo "Akali (K/DA)"
    if (obj.name && obj.name.includes("(")) {
      const shortName = obj.name.split("(")[0].trim();
      if (shortName.length >= 3) names.add(shortName);
    }

    names.forEach((rawName) => {
      const norm = normalizeText(rawName);
      if (norm.length < 2) return;
      entries.push({
        norm,
        length: norm.length,
        categoria,
        apiName: obj.apiName || "",
        displayName: obj.name || rawName,
        raw: obj,
      });
    });
  };

  champions.forEach((c) => pushItem("campeon", c));
  traits.forEach((t) => pushItem("rasgo", t));
  items.forEach((i) => pushItem("item", i));
  augments.forEach((a) => pushItem("aumento", a));

  // Ordenar por longitud descendente; en empate priorizar campeon > rasgo > item > aumento
  const catPriority = { campeon: 4, rasgo: 3, item: 2, aumento: 1 };
  entries.sort((a, b) => {
    if (b.length !== a.length) return b.length - a.length;
    return (catPriority[b.categoria] || 0) - (catPriority[a.categoria] || 0);
  });

  return entries;
};

/**
 * Detecta cambios de sección en encabezados tipo "## Campeones" o "## Traits"
 */
const detectSectionCategory = (line = "") => {
  const norm = normalizeText(line);
  if (/\b(campeon|campeones|champion|champions|unidades|units)\b/.test(norm)) return "campeon";
  if (/\b(rasgo|rasgos|sinergia|sinergias|trait|traits)\b/.test(norm)) return "rasgo";
  if (/\b(objeto|objetos|item|items|artefacto|artefactos|radiante)\b/.test(norm)) return "item";
  if (/\b(aumento|aumentos|augment|augments)\b/.test(norm)) return "aumento";
  if (/\b(sistema|system|mecanica|portal|encuentro|bug|general)\b/.test(norm)) return "sistema";
  return null;
};

/**
 * Intenta emparejar el inicio de una línea contra el catálogo de entidades del set
 */
const matchEntityAtStart = (cleanLine, catalog, preferredCategory = null) => {
  const normLine = normalizeText(cleanLine);
  let bestMatch = null;

  for (const entry of catalog) {
    if (!normLine.startsWith(entry.norm)) continue;
    const nextChar = normLine.charAt(entry.norm.length);
    // Debe terminar en límite de palabra, espacio, dos puntos o guion
    if (nextChar && !/[\s:,\-–—(]/.test(nextChar)) continue;

    if (!bestMatch) {
      bestMatch = entry;
      if (!preferredCategory || entry.categoria === preferredCategory) break;
    } else if (
      preferredCategory &&
      entry.categoria === preferredCategory &&
      bestMatch.categoria !== preferredCategory &&
      entry.length >= bestMatch.length - 2
    ) {
      bestMatch = entry;
      break;
    }
  }

  if (!bestMatch) return null;

  // Recortar el nombre de la entidad al inicio de la línea original respetando acentos/apóstrofos
  const escapedTokens = bestMatch.norm
    .split(" ")
    .filter(Boolean)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const prefixRegex = new RegExp(`^${escapedTokens.join("[\\s'’`-]*")}\\s*[:\\-–—]?\\s*`, "i");
  let remainder = cleanLine.replace(prefixRegex, "").trim();

  // Fallback si por acentos el regex no recortó
  if (remainder === cleanLine) {
    const colonIdx = cleanLine.indexOf(":");
    if (colonIdx > 0 && colonIdx <= bestMatch.displayName.length + 5) {
      remainder = cleanLine.slice(colonIdx + 1).trim();
    } else {
      remainder = cleanLine.slice(bestMatch.displayName.length).replace(/^[\s:\-–—]+/, "").trim();
    }
  }

  return { entry: bestMatch, remainder };
};

/**
 * Parsea un bloque de texto de notas de parche en un arreglo de cards agrupadas.
 */
export const parsePatchNotesText = (
  rawText = "",
  { champions = [], traits = [], items = [], augments = [] } = {}
) => {
  if (!rawText || !rawText.trim()) return [];

  const catalog = buildEntityCatalog({ champions, traits, items, augments });
  const lines = rawText.split(/\r?\n/);

  const cardsMap = new Map();
  let currentSection = null;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // Detectar encabezados markdown o títulos de sección
    if (/^#{1,4}\s+/.test(trimmed)) {
      const secCat = detectSectionCategory(trimmed);
      if (secCat) currentSection = secCat;
      continue;
    }

    // Limpiar viñetas al inicio ("•", "-", "*", "·")
    const cleanLine = trimmed.replace(/^[\u2022•·\-*]+\s*/, "").trim();
    if (!cleanLine || cleanLine.length < 4) continue;

    // Ignorar párrafos narrativos largos sin dos puntos ni flecha
    const hasArrow = /(?:→|->|=>|>>>)/.test(cleanLine);
    const hasColon = cleanLine.includes(":");
    if (!hasArrow && !hasColon && cleanLine.length > 130) {
      const maybeSec = detectSectionCategory(cleanLine);
      if (maybeSec && cleanLine.length < 40) currentSection = maybeSec;
      continue;
    }

    // 1. Buscar coincidencia con entidad del catálogo
    const matched = matchEntityAtStart(cleanLine, catalog, currentSection);

    let categoria = currentSection || "sistema";
    let entidadApiName = "";
    let entidadNombre = "";
    let entityObj = null;
    let detailText = cleanLine;

    if (matched) {
      categoria = matched.entry.categoria;
      entidadApiName = matched.entry.apiName;
      entidadNombre = matched.entry.displayName;
      entityObj = matched.entry.raw;
      detailText = matched.remainder || cleanLine;
    } else if (hasColon) {
      // Fallback: tomar el texto antes del primer ":" como nombre de entidad
      const firstColon = cleanLine.indexOf(":");
      const candidateName = cleanLine.slice(0, firstColon).trim();
      if (candidateName.length >= 2 && candidateName.length <= 45) {
        entidadNombre = candidateName;
        detailText = cleanLine.slice(firstColon + 1).trim();
      } else {
        entidadNombre = "Cambios Generales";
        categoria = "sistema";
      }
    } else {
      entidadNombre = "Cambios Generales";
      categoria = "sistema";
    }

    // 2. Separar etiqueta y valores antes → después
    let etiqueta = "";
    let antes = "";
    let despues = "";

    const arrowMatch = detailText.match(/^(.*?)\s*(?:→|->|=>|>>>)\s*(.+)$/);
    if (arrowMatch) {
      const leftSide = arrowMatch[1].trim();
      despues = arrowMatch[2].trim();

      const lastColon = leftSide.lastIndexOf(":");
      if (lastColon !== -1) {
        etiqueta = leftSide.slice(0, lastColon).trim();
        antes = leftSide.slice(lastColon + 1).trim();
      } else {
        // Intentar separar etiqueta textual de valor numérico al final de leftSide
        const splitVal = leftSide.match(/^(.*?)(\d+(?:[.,/]\d+)*(?:\s*%|\s*(?:AP|AD|AD\/AP|HP|MR|AS|s|seg))?)$/i);
        if (splitVal && splitVal[1].trim()) {
          etiqueta = splitVal[1].replace(/[:\-–—]+$/, "").trim();
          antes = splitVal[2].trim();
        } else {
          etiqueta = "Valor";
          antes = leftSide;
        }
      }
    } else {
      const colonInDetail = detailText.indexOf(":");
      if (colonInDetail !== -1 && colonInDetail < 60) {
        etiqueta = detailText.slice(0, colonInDetail).trim();
        despues = detailText.slice(colonInDetail + 1).trim();
      } else {
        etiqueta = detailText;
      }
    }

    const subtipo = inferSubtype(categoria, etiqueta, detailText, entityObj);
    const tipoCambio = inferChangeType(etiqueta, antes, despues);

    const changeObj = {
      subtipo,
      etiqueta: etiqueta || "Cambio de balance",
      antes,
      despues,
      tipo_cambio: tipoCambio,
    };

    // 3. Agrupar dentro de la misma card por entidad
    const groupKey = `${categoria}::${entidadApiName || normalizeText(entidadNombre)}`;
    if (!cardsMap.has(groupKey)) {
      cardsMap.set(groupKey, {
        categoria,
        entidad_api_name: entidadApiName,
        entidad_nombre: entidadNombre,
        tendencia: tipoCambio,
        cambios: [changeObj],
        comentario_jupeson: "",
      });
    } else {
      const existing = cardsMap.get(groupKey);
      existing.cambios.push(changeObj);
      existing.tendencia = computeCardTrend(existing.cambios);
    }
  }

  return Array.from(cardsMap.values()).map((card, index) => ({
    ...card,
    orden: index,
  }));
};
