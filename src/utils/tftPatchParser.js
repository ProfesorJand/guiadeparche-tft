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

// Métricas donde un número MAYOR empeora al campeón/objeto (ej. Maná Total, Costo, Enfriamiento, Penalización)
const INVERTED_METRIC_REGEX =
  /\b(total mana|max mana|mana maximo|mana total|mana cost|costo de mana|coste de mana|cooldown|enfriamiento|cast time|tiempo de lanzamiento|delay|retraso|cost|costo|coste|penalizacion|penalización|lanzamientos necesarios|oro necesario|necesario para cobrar)\b/i;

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
  "indomable": ["el indomable", "the indomitable", "tft_item_artifact_theindomitable"],
  "el indomable": ["indomable", "the indomitable", "tft_item_artifact_theindomitable"],
  "the indomitable": ["indomable", "el indomable", "tft_item_artifact_theindomitable"],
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

    // Alias de notas de parche para artefactos (ej. "The Collector" / "Indomable")
    if (categoria === "item") {
      const apiLower = String(obj.apiName || "").toLowerCase();
      if (apiLower.includes("collector")) {
        names.add("The Collector");
        names.add("The Collector (Artifact)");
      }
      if (apiLower.includes("theindomitable") || apiLower.includes("indomitable")) {
        names.add("Indomable");
        names.add("El Indomable");
        names.add("The Indomitable");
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
 * Detecta cambios de sección en encabezados tipo "## Campeones" o títulos sueltos ("Nuevos Aumentos", "Aumentos de campeón", "Misiones Prismáticas")
 */
const detectSectionCategory = (line = "") => {
  const norm = normalizeText(line).replace(/^#+\s*/, "").replace(/:+$/, "").trim();
  if (!norm || norm.length > 52) return null;
  if (/^(campeon|campeones|champion|champions|unidades|units)(\s+de\s+coste\s+\d+)?$/.test(norm)) return "campeon";
  if (/^(rasgo|rasgos|sinergia|sinergias|trait|traits)$/.test(norm)) return "rasgo";
  if (/^(objeto|objetos|item|items|artefacto|artefactos|objetos radiantes|objetos de apoyo|emblemas)$/.test(norm)) return "item";
  if (/^(aumento|aumentos|augment|augments|nuevos aumentos|aumentos de campeon|misiones prismaticas|cambios a aumentos)$/.test(norm)) return "aumento";
  if (/^(sistema|sistemas|system|mecanica|mecanicas|portal|portales|encuentro|encuentros|correccion de errores|bugs|general)$/.test(norm)) return "sistema";
  return null;
};

// Sub-encabezados internos dentro de una misma entidad (ej. "Lado B:", "Oro por asesinato:", "Plata", "Cobros de 5 iguales")
const isSubHeaderLine = (cleanLine = "") => {
  const norm = normalizeText(cleanLine).replace(/:+$/, "").trim();
  if (!norm || norm.length > 42) return false;
  if (/(?:→|->|=>|>>>)/.test(cleanLine)) return false;
  return /^(obtencion de oro|oro por asesinato|lado b|lado a|plata|oro|prismatico|bronce|cobros de\b|efectos?\b|pasiva|activa|bonificacion)/.test(norm);
};

// Detecta si una línea sin flecha parece una oración/descripción (y NO un nombre de entidad)
const looksLikeSentence = (cleanLine = "") => {
  const norm = normalizeText(cleanLine);
  if (cleanLine.length > 56) return true;
  if (/^(ahora|se |el |la |las |los |ya no|cuando|obtienes|ganar|deshabilitado|rediseno|rediseño|celebracion|codigos |código[s]? acortado|multiplicador|velocidad|dano|daño|curacion|escudo|vida|resistencia|armadura|mana|probabilidad|alcance|duracion|tasa|porcentaje|efectividad|ignorar|rerroleos|robo|estadistica|xp |aumento de)/.test(norm)) {
    return true;
  }
  return false;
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
 * Soporta tanto formato de viñeta en una línea ("• Ahri Daño: 28 → 27")
 * como el formato multilínea copiado directo de la web de Riot sin viñetas:
 *   Arcanista
 *   Poder de Habilidad con 6: 30% → 35%
 */
export const parsePatchNotesText = (
  rawText = "",
  { champions = [], traits = [], items = [], augments = [], forcedCategory = "auto" } = {}
) => {
  if (!rawText || !rawText.trim()) return [];

  const catalog = buildEntityCatalog({ champions, traits, items, augments });
  const forcedCat = forcedCategory && forcedCategory !== "auto" ? forcedCategory : null;
  const rawLines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  const cardsMap = new Map();
  let currentSection = forcedCat;
  let currentEntity = null; // { categoria, entidadApiName, entidadNombre, entityObj }
  let currentSubPrefix = "";

  // Detectar si el usuario usó jerarquía explícita con guiones (-Entidad, --Cambio/Subgrupo, ---Subcambio, ----Detalle)
  const getDashDepth = (line = "") => {
    const m = line.match(/^(-+)\s*(.+)$/);
    if (!m) return { depth: 0, text: line };
    return { depth: m[1].length, text: m[2].trim() };
  };
  const usesDashHierarchy = rawLines.some((l) => /^-{2,}\s*\S/.test(l));
  const subStack = [];

  for (let i = 0; i < rawLines.length; i++) {
    const trimmed = rawLines[i];

    // 1. Detectar encabezados markdown o títulos de sección explícitos ("# Rasgos", "Nuevos Aumentos", etc.)
    if (/^#{1,4}\s+/.test(trimmed)) {
      const secCat = detectSectionCategory(trimmed);
      if (secCat && !forcedCat) currentSection = secCat;
      currentEntity = null;
      currentSubPrefix = "";
      subStack.length = 0;
      continue;
    }

    // =========================================================================
    // MODO JERARQUÍA EXPLÍCITA CON GUIONES (-, --, ---, ----)
    // =========================================================================
    if (usesDashHierarchy) {
      const { depth, text } = getDashDepth(trimmed);

      // Línea sin guiones: puede ser título de sección ("Rasgos", "Campeones", "Aumentos", "Objetos")
      if (depth === 0) {
        const plainSec = detectSectionCategory(trimmed);
        if (plainSec) {
          if (!forcedCat) currentSection = plainSec;
          currentEntity = null;
          subStack.length = 0;
          continue;
        }
      }

      // Nivel 1 (-Entidad): abre nueva card de entidad
      if (depth === 1) {
        const activePrefCat = forcedCat || currentSection;
        const matchedDash = matchEntityAtStart(text, catalog, activePrefCat);
        const exactEntityMatch = matchedDash && !matchedDash.remainder;

        currentEntity = exactEntityMatch
          ? {
              categoria: forcedCat || matchedDash.entry.categoria,
              entidadApiName: matchedDash.entry.apiName,
              entidadNombre: matchedDash.entry.displayName,
              entityObj: matchedDash.entry.raw,
            }
          : {
              categoria: forcedCat || currentSection || "sistema",
              entidadApiName: "",
              entidadNombre: text.replace(/:+$/, "").trim(),
              entityObj: null,
            };
        subStack.length = 0;
        continue;
      }

      // Nivel 2+ (--, ---, ----): sub-encabezado o cambio perteneciente a currentEntity
      if (depth >= 2 && currentEntity) {
        const nextLine = rawLines[i + 1] || "";
        const nextDepth = getDashDepth(nextLine).depth;
        const isParentSubgroup = nextDepth > depth && !/(?:→|->|=>|>>>)/.test(text);

        if (isParentSubgroup) {
          subStack.length = depth - 2;
          subStack[depth - 2] = text.replace(/:+$/, "").trim();
          continue;
        }

        // Hoja de cambio dentro de currentEntity
        const activePrefixes = subStack.slice(0, depth - 2).filter(Boolean);
        const detailText = text;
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
            const splitVal = leftSide.match(
              /^(.*?)(\+?-?\d+(?:[.,/\-]\d+)*(?:\s*%|\s*(?:de\s+[\w\s]+|AP|AD|AD\/AP|HP|MR|AS|s|seg))?)$/i
            );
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

        const fullLabel =
          activePrefixes.length > 0
            ? `${activePrefixes.join(" — ")} — ${etiqueta || "Cambio"}`
            : etiqueta || "Cambio de balance";

        const subtipo = inferSubtype(currentEntity.categoria, fullLabel, detailText, currentEntity.entityObj);
        const tipoCambio = inferChangeType(fullLabel, antes, despues);
        const changeObj = {
          subtipo,
          etiqueta: fullLabel,
          antes,
          despues,
          tipo_cambio: tipoCambio,
        };

        const groupKey = `${currentEntity.categoria}::${currentEntity.entidadApiName || normalizeText(currentEntity.entidadNombre)}`;
        if (!cardsMap.has(groupKey)) {
          cardsMap.set(groupKey, {
            categoria: currentEntity.categoria,
            entidad_api_name: currentEntity.entidadApiName,
            entidad_nombre: currentEntity.entidadNombre,
            tendencia: tipoCambio,
            cambios: [changeObj],
            comentario_jupeson: "",
          });
        } else {
          const existing = cardsMap.get(groupKey);
          existing.cambios.push(changeObj);
          existing.tendencia = computeCardTrend(existing.cambios);
        }
        continue;
      }
    }

    const hadBullet = /^[\u2022•·\-*]+\s*/.test(trimmed);
    const cleanLine = trimmed.replace(/^[\u2022•·\-*]+\s*/, "").trim();
    if (!cleanLine || cleanLine.length < 2) continue;

    const hasArrow = /(?:→|->|=>|>>>)/.test(cleanLine);
    const hasColon = cleanLine.includes(":");
    const activePrefCat = forcedCat || currentSection;

    // 1b. Títulos de sección sin "#" (ej. "Nuevos Aumentos", "Misiones Prismáticas", "Aumentos de campeón")
    if (!hadBullet && !hasArrow) {
      const plainSec = detectSectionCategory(cleanLine);
      if (plainSec) {
        if (!forcedCat) currentSection = plainSec;
        currentEntity = null;
        currentSubPrefix = "";
        continue;
      }
    }

    // 2. Detectar coincidencia exacta de encabezado de entidad en una línea sola (formato copiado de web de Riot)
    const matched = matchEntityAtStart(cleanLine, catalog, activePrefCat);
    if (!hadBullet && !hasArrow && matched && !matched.remainder) {
      // Si es exactamente el mismo nombre que la entidad actual (ej. "Clonación" repetido), solo omitir
      const nextCat = forcedCat || matched.entry.categoria;
      currentEntity = {
        categoria: nextCat,
        entidadApiName: matched.entry.apiName,
        entidadNombre: matched.entry.displayName,
        entityObj: matched.entry.raw,
      };
      currentSubPrefix = "";
      continue;
    }

    // 3. Sub-encabezado dentro de la entidad actual (ej. "Lado B:", "Obtención de oro", "Oro por asesinato:", "Plata")
    if (!hadBullet && !hasArrow && currentEntity && isSubHeaderLine(cleanLine)) {
      currentSubPrefix = cleanLine.replace(/:+$/, "").trim();
      continue;
    }

    // 4. Detectar encabezado de entidad nueva que aún no esté en el catálogo (ej. nuevos aumentos de 19.2 como "Hacha Crescendo", "1000 Cortes")
    if (!hadBullet && !hasArrow && !hasColon && !looksLikeSentence(cleanLine)) {
      const nextRaw = rawLines[i + 1] || "";
      const nextClean = nextRaw.replace(/^[\u2022•·\-*]+\s*/, "").trim();
      const nextLooksLikeDetail =
        /(?:→|->|=>|>>>)/.test(nextClean) ||
        nextClean.includes(":") ||
        looksLikeSentence(nextClean) ||
        isSubHeaderLine(nextClean) ||
        normalizeText(nextClean) === normalizeText(cleanLine);

      if (nextLooksLikeDetail && cleanLine.length <= 52) {
        // Evitar duplicar si la entidad actual ya se llama igual
        if (!currentEntity || normalizeText(currentEntity.entidadNombre) !== normalizeText(cleanLine)) {
          currentEntity = {
            categoria: forcedCat || currentSection || "sistema",
            entidadApiName: "",
            entidadNombre: cleanLine,
            entityObj: null,
          };
          currentSubPrefix = "";
        }
        continue;
      }
    }

    // 5. Resolver a qué entidad pertenece esta línea de cambio
    let categoria = forcedCat || currentSection || "sistema";
    let entidadApiName = "";
    let entidadNombre = "";
    let entityObj = null;
    let detailText = cleanLine;

    if (matched && (hadBullet || !currentEntity || matched.remainder)) {
      // Caso viñeta en una línea ("• Ahri Daño: 28 → 27") o entidad seguida de cambio en la misma línea
      // Evitar falsos positivos cuando una línea de descripción empieza con una palabra que coincide con un rasgo/ítem (ej. "Oro otorgado: 7 → 11" o "Vida: 250 → 300")
      const isLikelyStatOfCurrent =
        currentEntity &&
        !hadBullet &&
        (STAT_KEYWORDS_REGEX.test(cleanLine.split(":")[0] || "") ||
          ABILITY_KEYWORDS_REGEX.test(cleanLine.split(":")[0] || "") ||
          looksLikeSentence(cleanLine));

      if (isLikelyStatOfCurrent) {
        categoria = currentEntity.categoria;
        entidadApiName = currentEntity.entidadApiName;
        entidadNombre = currentEntity.entidadNombre;
        entityObj = currentEntity.entityObj;
        detailText = cleanLine;
      } else {
        categoria = forcedCat || matched.entry.categoria;
        entidadApiName = matched.entry.apiName;
        entidadNombre = matched.entry.displayName;
        entityObj = matched.entry.raw;
        detailText = matched.remainder || cleanLine;
      }
    } else if (currentEntity) {
      // Pertenece al bloque de la entidad activa (formato web Riot)
      categoria = currentEntity.categoria;
      entidadApiName = currentEntity.entidadApiName;
      entidadNombre = currentEntity.entidadNombre;
      entityObj = currentEntity.entityObj;
      detailText = cleanLine;
    } else if (hasColon) {
      // Fallback sin entidad activa: texto antes del primer ":" como nombre
      const firstColon = cleanLine.indexOf(":");
      const candidateName = cleanLine.slice(0, firstColon).trim();
      if (candidateName.length >= 2 && candidateName.length <= 45) {
        entidadNombre = candidateName;
        detailText = cleanLine.slice(firstColon + 1).trim();
      } else {
        entidadNombre = "Cambios Generales";
        categoria = forcedCat || "sistema";
      }
    } else {
      // Ignorar párrafos narrativos largos sin entidad activa ni flecha
      if (!hasArrow && cleanLine.length > 130) continue;
      entidadNombre = "Cambios Generales";
      categoria = forcedCat || "sistema";
    }

    // 6. Separar etiqueta y valores antes → después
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
        const splitVal = leftSide.match(
          /^(.*?)(\+?-?\d+(?:[.,/\-]\d+)*(?:\s*%|\s*(?:de\s+[\w\s]+|AP|AD|AD\/AP|HP|MR|AS|s|seg))?)$/i
        );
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

    if (currentSubPrefix && currentEntity && entidadNombre === currentEntity.entidadNombre) {
      etiqueta = `${currentSubPrefix} — ${etiqueta || "Cambio"}`;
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

    // 7. Agrupar dentro de la misma card por entidad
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
