// Mapa ligero de campeones desbloqueables (Unlock) para detección automática en el tablero sin cargar el JSON completo en el cliente.
// También detecta dinámicamente si el objeto del campeón trae `unlock.isUnlockable` desde la API (futuros sets).
export const UNLOCKABLE_CHAMPIONS_SET_19_INFO = {
  tft19_akali_kda: {
    levelRequired: null,
    description: "12 niveles de estrella únicos de K/DA sin tener a Akali True Damage desbloqueada.",
  },
  tft19_akali_truedamage: {
    levelRequired: null,
    description: "Obtienes 320 de Bling de True Damage sin tener a Akali K/DA desbloqueada.",
  },
  tft19_alistar: {
    levelRequired: 7,
    description: "Nivel 7 - Una Cota de Malla equipada a un Hechicero o Tirador.",
  },
  tft19_alune: {
    levelRequired: 7,
    description: "Nivel 7 - 4 campeones únicos de Heartsteel o Prodigio.",
  },
  tft19_aphelios: {
    levelRequired: null,
    description: "Alune o Yone de 2 estrellas.",
  },
  tft19_ashe: {
    levelRequired: null,
    description: "Un campeón Pop Playero con 2 objetos.",
  },
  tft19_baronnashor: {
    levelRequired: null,
    description: "Reúne a todos los 5 integrantes de la banda del Barón. | Inflige 60000 de daño con tu Malzahar más fuerte.",
  },
  tft19_evelynn: {
    levelRequired: null,
    description: "3 campeones únicos de K/DA o Renegado.",
  },
  tft19_gwen: {
    levelRequired: null,
    description: "Los fans de Ionic Spark celebran 250 veces.",
  },
  tft19_janna: {
    levelRequired: null,
    description: "Obtienes 25 de interés al usar a Xayah.",
  },
  tft19_jinx: {
    levelRequired: 7,
    description: "Nivel 7 - 3 objetos en un campeón Ionic Spark o Hitazos.",
  },
  tft19_kayle: {
    levelRequired: 7,
    description: "Nivel 7 - 4 campeones únicos de Pentakill o Atacante Veloz.",
  },
  tft19_kobuko: {
    levelRequired: null,
    description: "Ziggs de 2 estrellas con 1 objeto.",
  },
  tft19_leesin: {
    levelRequired: null,
    description: "Inflige 40 de daño a jugadores al colocar a Xayah.",
  },
  tft19_lulu: {
    levelRequired: null,
    description: "Haz que tus campeones Hyperpop lancen su habilidad 10 veces con el rasgo activo.",
  },
  tft19_mordekaiser: {
    levelRequired: null,
    description: "9 niveles de estrellas únicos de Pentakill.",
  },
  tft19_pyke: {
    levelRequired: 7,
    description: "Nivel 7 - Ten 85 o más de oro al final del combate.",
  },
  tft19_rakan: {
    levelRequired: null,
    description: "Gana 4 combates seguidos en nivel 8+ | Pierde 3 combates consecutivos en el nivel 8 o superior.",
  },
  tft19_samira: {
    levelRequired: null,
    description: "2 objetos equipados en un campeón Sinfonía, Renegado o Tirotruco.",
  },
  tft19_seraphine: {
    levelRequired: null,
    description: "Rerrolea 4 veces antes del carrusel de la fase 2.",
  },
  tft19_smeech: {
    levelRequired: 9,
    description: "Nivel 9 - Activa 9 o más rasgos no únicos.",
  },
  tft19_sona: {
    levelRequired: 10,
    description: "Nivel 10 - Las unidades Collab se inspiran 20 veces durante los combates contra jugadores.",
  },
  tft19_taliyah: {
    levelRequired: null,
    description: "Un campeón de cada costo comienza en un hexágono de Pop Playero.",
  },
  tft19_teemo: {
    levelRequired: null,
    description: "Consigue 900 Hype de Hyperpop.",
  },
  tft19_thresh: {
    levelRequired: null,
    description: "Haz que los enemigos pasen 250 seg cautivados por Sinfonía.",
  },
  tft19_tibbers: {
    levelRequired: null,
    description: "Annie de 2 estrellas tiene equipado 1 objeto.",
  },
  tft19_tristana: {
    levelRequired: null,
    description: "Logra 5 asesinatos con Hyperpop activo.",
  },
  tft19_vayne: {
    levelRequired: 7,
    description: "Nivel 7 - 5 niveles de estrella únicos de Rock o Tirotruco.",
  },
  tft19_vladimir: {
    levelRequired: 8,
    description: "Nivel 8 - Solo 1 campeón en las dos filas frontales del campo de batalla.",
  },
  tft19_wukong: {
    levelRequired: null,
    description: "Los aliados infligen 25000 de daño al colocar a Xayah.",
  },
  tft19_yasuo: {
    levelRequired: 7,
    description: "Nivel 7 - 6 niveles de estrella únicos de campeones True Damage o Fulminador.",
  },
  tft19_zac: {
    levelRequired: 7,
    description: "Nivel 7 - 5 campeones únicos de Pop Playero o Coloso.",
  },
};

export const UNLOCKABLE_CHAMPIONS_SET_19 = new Set(
  Object.keys(UNLOCKABLE_CHAMPIONS_SET_19_INFO)
);

export const isChampionUnlockable = (champion) => {
  if (!champion) return false;
  if (champion.unlock?.isUnlockable || champion.ability?.unlock?.isUnlockable) {
    return true;
  }
  const apiName = String(champion.apiName || champion.apiNameCampeon || "").toLowerCase();
  return UNLOCKABLE_CHAMPIONS_SET_19.has(apiName);
};

export const getChampionUnlockInfo = (champion) => {
  if (!champion) return null;
  const rawUnlock = champion.unlock || champion.ability?.unlock || null;
  const apiName = String(champion.apiName || champion.apiNameCampeon || "").toLowerCase();
  const fallback = UNLOCKABLE_CHAMPIONS_SET_19_INFO[apiName] || null;

  if (rawUnlock?.isUnlockable) {
    const condText =
      rawUnlock.description ||
      (Array.isArray(rawUnlock.conditions) && rawUnlock.conditions.length > 0
        ? rawUnlock.conditions.join(" · ")
        : "") ||
      fallback?.description ||
      "";
    return {
      isUnlockable: true,
      levelRequired: rawUnlock.levelRequired ?? fallback?.levelRequired ?? null,
      description: condText,
    };
  }

  if (fallback) {
    return {
      isUnlockable: true,
      levelRequired: fallback.levelRequired ?? null,
      description: fallback.description || "",
    };
  }

  return null;
};
