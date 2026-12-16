// Motor puro de tienda, probabilidades, pozo (pool) y fusiones de estrellas para TFT Skills Test.

// Probabilidades oficiales de tienda por nivel [coste1, coste2, coste3, coste4, coste5]
// Fuente oficial FModel: Set_Shared/Content/Config/CT_ShopOdds.json
export const SHOP_ODDS_BY_LEVEL = {
  1: [100, 0, 0, 0, 0],
  2: [100, 0, 0, 0, 0],
  3: [75, 25, 0, 0, 0],
  4: [55, 30, 15, 0, 0],
  5: [45, 33, 20, 2, 0],
  6: [30, 40, 25, 5, 0],
  7: [16, 30, 43, 10, 1],
  8: [15, 20, 32, 30, 3],
  9: [10, 17, 25, 33, 15],
  10: [5, 10, 20, 40, 25],
};

// Cantidad de copias por campeón en el pozo (pool) según su coste
export const POOL_SIZE_BY_COST = {
  1: 30,
  2: 25,
  3: 18,
  4: 10,
  5: 9,
};

// XP requerida para subir al siguiente nivel
// Fuente oficial FModel: Set_Shared/Content/Config/CT_ExpPerLevel.json
export const XP_TO_NEXT_LEVEL = {
  1: 2,
  2: 2,
  3: 6,
  4: 10,
  5: 20,
  6: 36,
  7: 60,
  8: 68,
  9: 68,
  10: 0,
};

export const BENCH_SIZE = 9;
export const BOARD_ROWS = 4;
export const BOARD_COLS = 7;
export const MAX_STARS = 4;
export const REROLL_COST = 2;
export const BUY_XP_COST = 4;
export const BUY_XP_AMOUNT = 4;

export const COPIES_PER_STAR = {
  1: 1,
  2: 3,
  3: 9,
  4: 27,
};

let unitUidCounter = 1;
export const createUnitUid = () => `u_${Date.now().toString(36)}_${unitUidCounter++}`;

/**
 * Crea el pozo inicial de copias disponibles por apiName de campeón
 */
export const createInitialPool = (champions = []) => {
  const pool = {};
  champions.forEach((c) => {
    const cost = Number(c?.cost || 0);
    if (c?.apiName && POOL_SIZE_BY_COST[cost]) {
      pool[c.apiName] = POOL_SIZE_BY_COST[cost];
    }
  });
  return pool;
};

/**
 * Cuenta cuántas copias equivalentes (1★) posee el jugador de un campeón en banca + tablero
 */
export const countOwnedCopies = (apiName, bench = [], board = []) => {
  let total = 0;
  bench.forEach((u) => {
    if (u && u.apiName === apiName) total += COPIES_PER_STAR[u.stars] || 1;
  });
  board.forEach((u) => {
    if (u && u.apiName === apiName) total += COPIES_PER_STAR[u.stars] || 1;
  });
  return total;
};

/**
 * Devuelve la estrella máxima que el jugador posee de un campeón
 */
export const getMaxOwnedStars = (apiName, bench = [], board = []) => {
  let maxS = 0;
  bench.forEach((u) => {
    if (u && u.apiName === apiName && u.stars > maxS) maxS = u.stars;
  });
  board.forEach((u) => {
    if (u && u.apiName === apiName && u.stars > maxS) maxS = u.stars;
  });
  return maxS;
};

/**
 * Cuenta cuántas unidades de exactamente `stars` estrellas tiene el jugador de `apiName`
 */
export const countOwnedAtStar = (apiName, stars, bench = [], board = []) => {
  let count = 0;
  bench.forEach((u) => {
    if (u && u.apiName === apiName && u.stars === stars) count++;
  });
  board.forEach((u) => {
    if (u && u.apiName === apiName && u.stars === stars) count++;
  });
  return count;
};

/**
 * Predice si comprar 1 copia 1★ de `apiName` producirá una fusión y a qué estrella máxima llegará (0 si no fusiona, 2, 3 o 4)
 */
export const predictStarUpOnBuy = (apiName, bench = [], board = []) => {
  let c1 = countOwnedAtStar(apiName, 1, bench, board) + 1;
  let c2 = countOwnedAtStar(apiName, 2, bench, board);
  let c3 = countOwnedAtStar(apiName, 3, bench, board);
  let maxResult = 0;

  while (c1 >= 3) {
    c1 -= 3;
    c2 += 1;
    maxResult = Math.max(maxResult, 2);
  }
  while (c2 >= 3) {
    c2 -= 3;
    c3 += 1;
    maxResult = Math.max(maxResult, 3);
  }
  while (c3 >= 3 && MAX_STARS >= 4) {
    c3 -= 3;
    maxResult = Math.max(maxResult, 4);
  }
  return maxResult;
};

/**
 * Verifica si el jugador puede comprar `apiName`:
 * - Si hay al menos 1 hueco libre en banca (9 slots), siempre puede.
 * - Si la banca está llena, SOLO puede si comprar esta copia dispara una fusión de estrellas (2 copias 1★ ya en banca o tablero).
 */
export const canPurchaseChampion = (apiName, bench = [], board = []) => {
  const hasEmptyBench = bench.some((slot) => slot === null);
  if (hasEmptyBench) return { allowed: true, viaFusion: false };

  const starResult = predictStarUpOnBuy(apiName, bench, board);
  if (starResult >= 2) {
    return { allowed: true, viaFusion: true, starResult };
  }
  return { allowed: false, viaFusion: false };
};

/**
 * Aplica todas las fusiones en cadena (1★ → 2★ → 3★ → 4★) respetando la regla exacta de TFT:
 * - Si al menos 1 de las 3 copias está en el tablero de combate, la unidad fusionada queda en el tablero (en esa casilla).
 * - Si las 3 están en la banca, la unidad fusionada queda en el primer slot de la banca y las otras 2 desaparecen.
 */
export const applyStarUpFusions = (apiName, benchIn = [], boardIn = []) => {
  const bench = [...benchIn];
  const board = [...boardIn];
  let highestStarCreated = 0;

  for (let star = 1; star < MAX_STARS; star++) {
    let mergedInLoop = true;
    while (mergedInLoop) {
      mergedInLoop = false;

      const boardMatches = [];
      board.forEach((u, idx) => {
        if (u && u.apiName === apiName && u.stars === star) {
          boardMatches.push({ location: "board", idx, unit: u });
        }
      });

      const benchMatches = [];
      bench.forEach((u, idx) => {
        if (u && u.apiName === apiName && u.stars === star) {
          benchMatches.push({ location: "bench", idx, unit: u });
        }
      });

      // Prioridad: primero las del tablero, luego las de la banca
      const allMatches = [...boardMatches, ...benchMatches];
      if (allMatches.length >= 3) {
        const [target, remove1, remove2] = allMatches;
        const upgraded = {
          ...target.unit,
          stars: star + 1,
          justUpgradedAt: Date.now(),
        };

        if (target.location === "board") {
          board[target.idx] = upgraded;
        } else {
          bench[target.idx] = upgraded;
        }

        [remove1, remove2].forEach((rem) => {
          if (rem.location === "board") {
            board[rem.idx] = null;
          } else {
            bench[rem.idx] = null;
          }
        });

        highestStarCreated = Math.max(highestStarCreated, star + 1);
        mergedInLoop = true;
      }
    }
  }

  return { bench, board, highestStarCreated };
};

/**
 * Devuelve las copias de la tienda actual al pozo antes de refrescar
 */
export const returnShopToPool = (shop = [], poolIn = {}) => {
  const pool = { ...poolIn };
  shop.forEach((slot) => {
    if (slot && !slot.bought && slot.apiName) {
      pool[slot.apiName] = (pool[slot.apiName] || 0) + 1;
    }
  });
  return pool;
};

/**
 * Genera 5 cartas nuevas de tienda ponderadas por nivel y copias restantes en el pozo.
 * Excluye campeones que el jugador ya tenga a 3★ o más (comportamiento real de TFT).
 */
export const rollShopSlots = ({
  level = 8,
  champions = [],
  poolIn = {},
  bench = [],
  board = [],
  allow4Star = false,
}) => {
  const pool = { ...poolIn };
  const odds = SHOP_ODDS_BY_LEVEL[Math.max(1, Math.min(10, level))] || SHOP_ODDS_BY_LEVEL[8];

  // Agrupar campeones disponibles por coste
  const byCost = { 1: [], 2: [], 3: [], 4: [], 5: [] };
  champions.forEach((c) => {
    const cost = Number(c?.cost || 0);
    if (!byCost[cost]) return;
    const maxOwned = getMaxOwnedStars(c.apiName, bench, board);
    if (!allow4Star && maxOwned >= 3) return;
    if (maxOwned >= MAX_STARS) return;
    byCost[cost].push(c);
  });

  const pickCostTier = () => {
    // Calcular probabilidades solo sobre costes que aún tengan copias en el pozo
    const availableTiers = [];
    let totalWeight = 0;
    for (let cost = 1; cost <= 5; cost++) {
      const weight = odds[cost - 1] || 0;
      if (weight <= 0) continue;
      const hasCopies = byCost[cost].some((c) => (pool[c.apiName] || 0) > 0);
      if (hasCopies) {
        availableTiers.push({ cost, weight });
        totalWeight += weight;
      }
    }
    if (totalWeight <= 0) return null;
    let r = Math.random() * totalWeight;
    for (const t of availableTiers) {
      r -= t.weight;
      if (r <= 0) return t.cost;
    }
    return availableTiers[availableTiers.length - 1].cost;
  };

  const slots = [];
  for (let i = 0; i < 5; i++) {
    const cost = pickCostTier();
    if (!cost) {
      slots.push(null);
      continue;
    }
    const candidates = byCost[cost].filter((c) => (pool[c.apiName] || 0) > 0);
    const totalCopies = candidates.reduce((acc, c) => acc + (pool[c.apiName] || 0), 0);
    if (totalCopies <= 0) {
      slots.push(null);
      continue;
    }

    let r = Math.random() * totalCopies;
    let picked = candidates[candidates.length - 1];
    for (const c of candidates) {
      r -= pool[c.apiName] || 0;
      if (r <= 0) {
        picked = c;
        break;
      }
    }

    pool[picked.apiName] = Math.max(0, (pool[picked.apiName] || 0) - 1);
    slots.push({
      slotIndex: i,
      apiName: picked.apiName,
      bought: false,
    });
  }

  return { slots, pool };
};

/**
 * Calcula el reembolso de oro al vender una unidad
 */
export const getSellValue = (cost = 1, stars = 1) => {
  const c = Number(cost || 1);
  if (stars === 1) return c;
  if (c === 1) return COPIES_PER_STAR[stars] || 1;
  return Math.max(1, c * (COPIES_PER_STAR[stars] || 1) - 1);
};
