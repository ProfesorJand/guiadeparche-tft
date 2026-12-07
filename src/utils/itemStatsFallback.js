// Estadísticas base de respaldo para ítems crafteables DA_* (que en FModel vienen con effects: {}),
// estadísticas por componente para emblemas crafteables y descripciones en español para ítems Support.

export const BASIC_COMPONENT_KEYS = new Set([
  "tft_item_bfsword",
  "tft_item_recurvebow",
  "tft_item_needlesslylargerod",
  "tft_item_tearofthegoddess",
  "tft_item_chainvest",
  "tft_item_negatroncloak",
  "tft_item_giantsbelt",
  "tft_item_sparringgloves",
  "tft_item_spatula",
  "tft_item_fryingpan",
  "da_component_bfsword",
  "da_component_recurvebow",
  "da_component_needlesslylargerod",
  "da_component_tearofthegoddess",
  "da_component_chainvest",
  "da_component_negatroncloak",
  "da_component_giantsbelt",
  "da_component_sparringgloves",
  "da_component_spatula",
  "da_component_fryingpan",
]);

export const isBasicComponentItem = (apiName = "") => {
  const key = String(apiName || "").toLowerCase();
  return BASIC_COMPONENT_KEYS.has(key) || key.startsWith("da_component_");
};

export const COMPONENT_BASE_STATS = {
  bfsword: { AD: 0.1 },
  recurvebow: { AS: 10 },
  needlesslylargerod: { AP: 10 },
  tearofthegoddess: { ManaRegen: 1 },
  chainvest: { Armor: 20 },
  negatroncloak: { MagicResist: 20 },
  giantsbelt: { Health: 150 },
  sparringgloves: { CritChance: 20 },
};

export const getEmblemBaseStatsFromComposition = (composition = []) => {
  if (!Array.isArray(composition) || composition.length === 0) {
    // Emblemas no crafteables otorgan 150 de Vida base
    return { Health: 150 };
  }
  const merged = {};
  composition.forEach((compApi) => {
    const clean = String(compApi || "")
      .toLowerCase()
      .replace(/^(tft_item_|da_component_|da_)/i, "");
    const statObj = COMPONENT_BASE_STATS[clean];
    if (statObj) {
      Object.entries(statObj).forEach(([k, v]) => {
        merged[k] = (merged[k] || 0) + v;
      });
    }
  });
  return Object.keys(merged).length > 0 ? merged : { Health: 150 };
};

export const CRAFTABLE_BASE_STATS_FALLBACK = {
  DA_AdaptiveHelm: { MagicResist: 20, ManaRegen: 3 },
  DA_ArchangelsStaff: { AP: 30, ManaRegen: 1 },
  DA_Bloodthirster: { AD: 0.15, AP: 15, MagicResist: 20, StatOmnivamp: 0.2 },
  DA_BlueBuff: { AD: 0.15, AP: 15, ManaRegen: 5 },
  DA_BrambleVest: { Armor: 50 },
  DA_Crownguard: { Health: 100, AP: 20, Armor: 20 },
  DA_Deathblade: { AD: 0.55, "{1543aa48}": 0.1 },
  DA_DragonsClaw: { MagicResist: 60 },
  DA_EdgeOfNight: { AD: 0.1, AP: 10, AS: 15, Armor: 20 },
  DA_Evenshroud: { Health: 250, MagicResist: 20 },
  DA_GargoyleStoneplate: { Health: 100, Armor: 25, MagicResist: 25 },
  DA_GiantSlayer: { AD: 0.15, AP: 15, AS: 15, "{1543aa48}": 0.15 },
  DA_GuinsoosRageblade: { AP: 10, AS: 10 },
  DA_HandOfJustice: { ManaRegen: 1, CritChance: 20 },
  DA_HextechGunblade: { AD: 0.2, AP: 20, ManaRegen: 1, StatOmnivamp: 0.15 },
  DA_InfinityEdge: { AD: 0.35, CritChance: 35 },
  DA_IonicSpark: { Health: 250, AP: 15, MagicResist: 35 },
  DA_JeweledGauntlet: { AP: 35, CritChance: 35 },
  DA_KrakensFury: { AD: 0.1, AS: 10, MagicResist: 20 },
  DA_LastWhisper: { AD: 0.15, AS: 20, CritChance: 20 },
  DA_Morellonomicon: { Health: 150, AP: 20, ManaRegen: 1 },
  DA_NashorsTooth: { Health: 150, AP: 15, AS: 10, CritChance: 20 },
  DA_ProtectorsVow: { Armor: 25, MagicResist: 25, ManaRegen: 1 },
  DA_Quicksilver: { AS: 15, MagicResist: 20, CritChance: 20 },
  DA_RabadonsDeathcap: { AP: 55, "{1543aa48}": 0.15 },
  DA_RedBuff: { AS: 45, "{1543aa48}": 0.03 },
  DA_SpearOfShojin: { AD: 0.15, AP: 15, ManaRegen: 1 },
  DA_SpiritVisage: { Health: 300, ManaRegen: 2, "{cd951938}": 0.08 },
  DA_SteadfastHeart: { Health: 250, Armor: 20, CritChance: 20, BaseDurability: 0.05 },
  DA_SteraksGage: { Health: 300, AD: 0.45 },
  DA_StrikersFlail: { Health: 150, AS: 10, CritChance: 20, "{1543aa48}": 0.1 },
  DA_SunfireCape: { Health: 150, Armor: 20 },
  DA_ThiefsGloves: { Health: 150, CritChance: 20 },
  DA_TitansResolve: { AS: 10, Armor: 20 },
  DA_VoidStaff: { AP: 35, AS: 15, ManaRegen: 1 },
  DA_WarmogsArmor: { Health: 500 },
};

export const SUPPORT_ITEM_DESCRIPTIONS_ES = {
  TFT_Item_BansheesVeil:
    "Al inicio del combate: otorga al portador y a los aliados a @HexRange@ hexágono(s) en la misma fila inmunidad al control de masas y @BuffAttackSpeed*100@% de Velocidad de Ataque durante @Duration@ seg.",
  TFT_Item_AegisOfTheLegion:
    "Al inicio del combate: otorga @ASBuff@% de Velocidad de Ataque y @BonusResists@ de Armadura y Resistencia Mágica al portador, a los aliados adyacentes en la misma fila y a todos los aliados detrás de ellos durante @BuffDuration@ seg.",
  TFT_Item_Chalice:
    "Al inicio del combate: otorga @ChaliceAP@ de Poder de Habilidad y @BonusInitialMana@ de Maná al portador y a los aliados a 2 hexágonos en la misma fila.",
  TFT_Item_SupportKnightsVow:
    "Al inicio del combate: otorga @AllyHealth@ de Vida y @Omnivamp*100@% de Omnivampirismo al portador y a los aliados a 1 hexágono en la misma fila.",
  TFT_Item_LocketOfTheIronSolari:
    "Al inicio del combate: el portador y los aliados a @HexRange@ hexágonos en la misma fila obtienen un escudo de @ShieldValue@, @BonusResists@ de Armadura y @BonusResists@ de Resistencia Mágica durante @ShieldDuration@ seg.",
  TFT_Item_Moonstone:
    "Cada @ShieldRate@ seg, otorga un escudo de @BaseShieldAmount@-@MaxShield@ (según la fase) a los @ShieldTargets@ aliados con menor porcentaje de Vida durante @ShieldDuration@ seg.",
  TFT7_Item_ShimmerscaleHeartOfGold:
    "Tu equipo obtiene @BaseBonusDamage*100@% de Amplificación de Daño. Cada segundo que el portador siga con vida, tu equipo obtiene @AmpPerSec*100@% adicional, hasta un máximo de @MaxDamageAmp*100@%.",
  TFT4_Item_OrnnObsidianCleaver:
    "El daño infligido reduce en @Shred@% la Armadura y la Resistencia Mágica de los enemigos durante @Duration@ seg.<br/><br/>Tu equipo obtiene @TeamAD*100@% de Daño de Ataque y @TeamAP@ de Poder de Habilidad.",
  TFT4_Item_OrnnRanduinsSanctum:
    "Al inicio del combate: otorga @BonusDefense@ de Armadura y @BonusDefense@ de Resistencia Mágica al portador y a los aliados adyacentes.",
  TFT_Item_Shroud:
    "Al inicio del combate: dispara un rayo que aumenta en @CostIncrease@% el costo de Maná máximo de los enemigos hasta su siguiente lanzamiento.<br/><br/>Tu equipo obtiene @BonusAllyHealth@ de Vida.",
  TFT_Item_Spite:
    "Al inicio del combate: el portador y todos los aliados adyacentes obtienen @ADIncrease*100@% de Daño de Ataque y @APIncrease@ de Poder de Habilidad.<br/><br/>Al morir el portador, aturde a todos los enemigos a 2 hexágonos durante @Duration@ seg.",
  TFT_Item_EternalFlame:
    "Mientras el portador siga con vida, todos los enemigos reciben Herida (@TOOLTIPWoundAmount@% menos de curación) y todos los aliados obtienen @DamageAmp*100@% de Amplificación de Daño.",
  TFT_Item_UnstableTreasureChest:
    "Cuando el portador muere, los @ItemsGranted@ aliados con mayor porcentaje de Vida obtienen un objeto completo temporal.",
  TFT_Item_RadiantVirtue:
    "Cada @HealTickRate@ seg, cura a tu equipo un @MaxHealthHeal@% de su Vida Máxima. Al morir el portador, la curación aumenta al @TOOLTIPEmpoweredHeal@% durante @NumBonusHeals@ curaciones adicionales.",
  TFT_Item_ZekesHerald:
    "Al inicio del combate: otorga @AttackSpeed@% de Velocidad de Ataque al portador y a los aliados a 2 hexágonos en la misma fila.",
  TFT_Item_Zephyr:
    "Al inicio del combate: invoca un torbellino en el lado opuesto de la arena que saca del combate al enemigo más cercano durante @BanishDuration@ seg.<br/><br/>Tu equipo obtiene @AllyBonusAS@% de Velocidad de Ataque.",
  TFT5_Item_ZzRotPortalRadiant:
    "Invoca un gran Engendro del Vacío. Su fuerza aumenta con cada fase.",
};
