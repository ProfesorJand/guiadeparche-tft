import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "@nanostores/react";
import {
  dataTFTChampions,
  dataTFTTraits,
  versionTFT,
  setNumberLatest,
  setNumberPBE,
  loadDataTFTFromAPI,
} from "@stores/dataTFT";
import { $user } from "@stores/auth.js";
import { getLocalTftImage } from "@utils/images";
import { isChampionUnlockable } from "@utils/unlockableChampions.js";
import { getTraitDisplayName } from "@components/main/Admin/TraitsList";
import { CapturarImagen } from "@functions/CapturarImagen.js";
import { playSfx, playChampionStarUpVO } from "@utils/tftSkillsAudio.js";
import {
  SHOP_ODDS_BY_LEVEL,
  POOL_SIZE_BY_COST,
  XP_TO_NEXT_LEVEL,
  BENCH_SIZE,
  BOARD_ROWS,
  BOARD_COLS,
  REROLL_COST,
  BUY_XP_COST,
  BUY_XP_AMOUNT,
  COPIES_PER_STAR,
  createUnitUid,
  createInitialPool,
  countOwnedCopies,
  getMaxOwnedStars,
  predictStarUpOnBuy,
  canPurchaseChampion,
  applyStarUpFusions,
  returnShopToPool,
  rollShopSlots,
  getSellValue,
} from "@utils/tftShopEngine.js";
import style from "./css/SkillsTestTFT.module.css";

const BOARD_TOTAL_HEXES = BOARD_ROWS * BOARD_COLS;
const BEST_RECORDS_KEY = "gp_tft_skills_best_v2";
const PENDING_SCORE_KEY = "gp_tft_skills_pending_score_v1";
const INITIAL_PLAYER_LEVEL = 3;
const RANKING_API_URL = "https://api.guiadeparche.com/tft/skills_ranking.php";
const RIOT_API_BASE = "https://api.guiadeparche.com/riot";
const MISSED_PENALTY_MS = 5000;
const LOGIN_REDIRECT_URL = "/login?redirect=/tft/skills-test";

const SHOP_COST_GEM_MAP = {
  2: "/tft/assets/shop/T_ShopItem_Gem_Green.png",
  3: "/tft/assets/shop/T_ShopItem_Gem_Blue.png",
  4: "/tft/assets/shop/T_ShopItem_Gem_Purple.png",
  5: "/tft/assets/shop/T_ShopItem_Gem_Gold.png",
};

const CONFETTI_COLORS = ["#facc15", "#38bdf8", "#d946ef", "#4ade80", "#fb7185", "#f97316", "#ffffff"];
const CONFETTI_PIECES = Array.from({ length: 44 }, (_, i) => ({
  id: i,
  left: `${(i * 2.27 + (i % 3) * 1.1) % 98}%`,
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  delay: `${((i * 0.09) % 0.95).toFixed(2)}s`,
  duration: `${(2.3 + (i % 5) * 0.32).toFixed(2)}s`,
  width: `${6 + (i % 4) * 2}px`,
  height: `${10 + (i % 3) * 4}px`,
  drift: `${(i % 2 === 0 ? 1 : -1) * (18 + (i % 5) * 10)}px`,
}));

const MISSION_MODES = [
  { id: "cost_1", label: "Coste 1 (3★)", costs: [1], costTier: 1, defaultTargets: 2 },
  { id: "cost_2", label: "Coste 2 (3★)", costs: [2], costTier: 2, defaultTargets: 2 },
  { id: "cost_3", label: "Coste 3 (3★)", costs: [3], costTier: 3, defaultTargets: 2 },
  { id: "cost_4", label: "Coste 4 (3★)", costs: [4], costTier: 4, defaultTargets: 1 },
  { id: "cost_5", label: "Coste 5 (3★)", costs: [5], costTier: 5, defaultTargets: 1 },
  {
    id: "mix_1_2",
    label: "Mixto (1 Coste 1 + 1 Coste 2)",
    fixedCosts: [1, 2],
    costTier: 12,
    defaultTargets: 2,
  },
  {
    id: "mix_2_3",
    label: "Mixto (1 Coste 2 + 1 Coste 3)",
    fixedCosts: [2, 3],
    costTier: 23,
    defaultTargets: 2,
  },
  {
    id: "mix_3_4",
    label: "Mixto (1 Coste 3 + 1 Coste 4)",
    fixedCosts: [3, 4],
    costTier: 34,
    defaultTargets: 2,
  },
  {
    id: "mix_2_3_4",
    label: "Mixto (1 C2 + 1 C3 + 1 C4)",
    fixedCosts: [2, 3, 4],
    costTier: 24,
    defaultTargets: 3,
  },
];

const resolveChampSplash = (champ, versionNumber) => {
  const src = champ?.icon || champ?.squareIcon || champ?.tileIcon || "";
  if (!src) return "";
  if (src.startsWith("http") || src.startsWith("/")) {
    return src.toLowerCase().replace(".tex", ".png");
  }
  const folder = champ?.icon ? "champions/icon" : "champions/tileIcon";
  return getLocalTftImage(src, folder, versionNumber);
};

const resolveChampTile = (champ, versionNumber) => {
  const src = champ?.tileIcon || champ?.squareIcon || champ?.icon || "";
  if (!src) return "";
  if (src.startsWith("http") || src.startsWith("/")) {
    return src.toLowerCase().replace(".tex", ".png");
  }
  return getLocalTftImage(src, "champions/tileIcon", versionNumber);
};

const resolveTraitImg = (trait, versionNumber) => {
  if (!trait?.icon) return "";
  if (trait.icon.startsWith("http") || trait.icon.startsWith("/")) {
    return trait.icon.toLowerCase().replace(".tex", ".png");
  }
  return getLocalTftImage(trait.icon, "traits", versionNumber);
};

const formatTimer = (ms = 0) => {
  const totalSec = Math.max(0, ms) / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const tenths = Math.floor((totalSec - Math.floor(totalSec)) * 10);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${tenths}`;
};

const readBestRecords = () => {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(BEST_RECORDS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

const saveBestRecord = (modeKey, timeMs, goldSpent) => {
  if (typeof window === "undefined") return null;
  try {
    const all = readBestRecords();
    const prev = all[modeKey];
    const isNewRecord = !prev || timeMs < prev.timeMs;
    if (isNewRecord) {
      all[modeKey] = { timeMs, goldSpent, savedAt: Date.now() };
      localStorage.setItem(BEST_RECORDS_KEY, JSON.stringify(all));
    }
    return { all, isNewRecord };
  } catch {
    return null;
  }
};

const renderStarBadge = (stars = 1) => {
  const label = "★".repeat(Math.min(4, Math.max(1, stars)));
  const cls =
    stars >= 4
      ? style.stars4
      : stars === 3
        ? style.stars3
        : stars === 2
          ? style.stars2
          : style.stars1;
  return <span className={`${style.starBadge} ${cls}`}>{label}</span>;
};

const SkillsTestTFT = ({
  initialChampions = [],
  initialTraits = [],
  setNumberProp = null,
}) => {
  const storeChampions = useStore(dataTFTChampions);
  const storeTraits = useStore(dataTFTTraits);
  const activeVersion = useStore(versionTFT);
  const user = useStore($user);

  const versionNumber = String(
    setNumberProp || (activeVersion === "pbe" ? setNumberPBE : setNumberLatest)
  );

  useEffect(() => {
    if ((!initialChampions || initialChampions.length === 0) && (!storeChampions || storeChampions.length === 0)) {
      loadDataTFTFromAPI();
    }
  }, []);

  const allTraits = useMemo(() => {
    const src = storeTraits?.length > 0 ? storeTraits : initialTraits;
    return (src || []).filter((t) => !t?.tft_set || String(t.tft_set) === versionNumber);
  }, [storeTraits, initialTraits, versionNumber]);

  const shopChampions = useMemo(() => {
    const src = initialChampions?.length > 0 ? initialChampions : storeChampions;
    const seen = new Set();
    return (src || []).filter((c) => {
      if (!c?.apiName || seen.has(c.apiName)) return false;
      const cost = Number(c.cost || 0);
      if (cost < 1 || cost > 5) return false;
      if (isChampionUnlockable(c)) return false;
      if (c.isOther || c.ability?.isOther) return false;
      if (c.apiName.toLowerCase() === "tft19_aatrox") return false;
      seen.add(c.apiName);
      return true;
    });
  }, [initialChampions, storeChampions]);

  const champMap = useMemo(() => {
    const m = new Map();
    shopChampions.forEach((c) => m.set(c.apiName, c));
    return m;
  }, [shopChampions]);

  // Configuración de misión (costes exactos para ranking justo)
  const [modeId, setModeId] = useState("cost_4");
  const [targetCount, setTargetCount] = useState(1);
  const [muted, setMuted] = useState(false);

  // Estado del Ranking global (MySQL)
  const [rankingTop3, setRankingTop3] = useState([]);
  const [rankingUserRow, setRankingUserRow] = useState(null);
  const [rankingTotalPlayers, setRankingTotalPlayers] = useState(0);
  const [rankingLoading, setRankingLoading] = useState(false);
  const [showFullRanking, setShowFullRanking] = useState(false);
  const [fullRankingRows, setFullRankingRows] = useState([]);
  const [fullRankingLoading, setFullRankingLoading] = useState(false);
  const [submittedRankInfo, setSubmittedRankInfo] = useState(null);
  const [pendingSavedNotice, setPendingSavedNotice] = useState("");
  const [reviewRecord, setReviewRecord] = useState(null);
  const [riotAccount, setRiotAccount] = useState(null);
  const [openDropdown, setOpenDropdown] = useState(null);
  const dropdownsRef = useRef(null);

  // Estado de la partida (siempre inicia en Nivel 3)
  const [level, setLevel] = useState(INITIAL_PLAYER_LEVEL);
  const [xp, setXp] = useState(0);
  const [pool, setPool] = useState({});
  const [bench, setBench] = useState(() => Array(BENCH_SIZE).fill(null));
  const [board, setBoard] = useState(() => Array(BOARD_TOTAL_HEXES).fill(null));
  const [shop, setShop] = useState(() => Array(5).fill(null));
  const [targets, setTargets] = useState([]);

  // Métricas y temporizador
  const [goldSpent, setGoldSpent] = useState(0);
  const [rerollCount, setRerollCount] = useState(0);
  const [missedTargets, setMissedTargets] = useState(0);
  const [startedAt, setStartedAt] = useState(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [missionDone, setMissionDone] = useState(false);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [bestRecords, setBestRecords] = useState(() => readBestRecords());
  const [copiedShare, setCopiedShare] = useState(false);
  const [isCapturingShare, setIsCapturingShare] = useState(false);
  const [xImageReady, setXImageReady] = useState(false);
  const [xShareHint, setXShareHint] = useState("");

  // UI interactiva
  const [toastMsg, setToastMsg] = useState("");
  const [dragInfo, setDragInfo] = useState(null);
  const [isHoveringSellZone, setIsHoveringSellZone] = useState(false);
  const [showOddsTable, setShowOddsTable] = useState(false);
  const hoveredUnitRef = useRef(null);
  const toastTimerRef = useRef(null);
  const shareCardRef = useRef(null);

  const currentMode = useMemo(
    () => MISSION_MODES.find((m) => m.id === modeId) || MISSION_MODES[3],
    [modeId]
  );

  const missionKey = useMemo(
    () => `set${versionNumber}_${modeId}_x${targetCount}`,
    [versionNumber, modeId, targetCount]
  );

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(""), 2200);
  }, []);

  const fetchTopRanking = useCallback(async () => {
    setRankingLoading(true);
    try {
      const emailParam = user?.email ? `&email=${encodeURIComponent(user.email)}` : "";
      const res = await fetch(
        `${RANKING_API_URL}?action=top&mission_key=${encodeURIComponent(missionKey)}${emailParam}`
      );
      if (!res.ok) return;
      const data = await res.json();
      if (data?.success) {
        setRankingTop3(Array.isArray(data.rows) ? data.rows : []);
        setRankingUserRow(data.user_rank || null);
        setRankingTotalPlayers(Number(data.total_players || 0));
      }
    } catch {
      // Silencioso si el endpoint aún no se subió al servidor
    } finally {
      setRankingLoading(false);
    }
  }, [missionKey, user?.email]);

  useEffect(() => {
    fetchTopRanking();
  }, [fetchTopRanking]);

  // Consultar si el usuario tiene su cuenta de Riot Games vinculada y leer feedback de retorno RSO
  useEffect(() => {
    if (!user?.email) {
      setRiotAccount(null);
      return;
    }
    fetch(`${RIOT_API_BASE}/status.php?email=${encodeURIComponent(user.email)}&_t=${Date.now()}`, {
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.linked && data?.account) {
          setRiotAccount(data.account);
        } else {
          setRiotAccount(null);
        }
      })
      .catch(() => {});
  }, [user?.email]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("riot_linked") === "1") {
      setPendingSavedNotice(
        "✅ ¡Cuenta de Riot Games vinculada! Tu Riot ID y región ya aparecen en el ranking."
      );
      setTimeout(() => setPendingSavedNotice(""), 7000);
      fetchTopRanking();
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (params.get("riot_error")) {
      const code = params.get("riot_error");
      showToast(
        code === "already_linked"
          ? "Esa cuenta de Riot ya está vinculada a otro usuario."
          : "No se pudo vincular tu cuenta de Riot Games."
      );
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [fetchTopRanking, showToast]);

  const handleConnectRiotFromSkills = useCallback(() => {
    if (typeof window === "undefined") return;
    if (!user?.email) {
      window.location.href = LOGIN_REDIRECT_URL;
      return;
    }
    const origin = window.location.origin;
    window.location.href = `${RIOT_API_BASE}/login.php?email=${encodeURIComponent(
      user.email
    )}&return_to=${encodeURIComponent("/tft/skills-test")}&origin=${encodeURIComponent(origin)}`;
  }, [user?.email]);

  // Cerrar menús desplegables personalizados al hacer clic fuera
  useEffect(() => {
    if (!openDropdown) return;
    const handleOutsideClick = (e) => {
      if (dropdownsRef.current && !dropdownsRef.current.contains(e.target)) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [openDropdown]);

  // Si un invitado completó una misión y volvió tras registrarse, guardar automáticamente su puntaje pendiente
  useEffect(() => {
    if (!user?.email || typeof window === "undefined") return;
    let raw = null;
    try {
      raw = localStorage.getItem(PENDING_SCORE_KEY);
    } catch {
      return;
    }
    if (!raw) return;

    let pending = null;
    try {
      pending = JSON.parse(raw);
    } catch {
      localStorage.removeItem(PENDING_SCORE_KEY);
      return;
    }
    if (!pending?.mission_key || !pending?.time_ms) {
      localStorage.removeItem(PENDING_SCORE_KEY);
      return;
    }

    localStorage.removeItem(PENDING_SCORE_KEY);

    if (pending.mode_id && MISSION_MODES.some((m) => m.id === pending.mode_id)) {
      setModeId(pending.mode_id);
      if (pending.target_count) setTargetCount(Number(pending.target_count));
    }

    fetch(`${RANKING_API_URL}?action=submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: user.email,
        mission_key: pending.mission_key,
        set_number: pending.set_number || versionNumber,
        cost_tier: pending.cost_tier,
        target_count: pending.target_count,
        time_ms: pending.time_ms,
        missed_count: pending.missed_count || 0,
        gold_spent: pending.gold_spent || 0,
        reroll_count: pending.reroll_count || 0,
        targets_summary: pending.targets_summary || "",
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.success) {
          setRankingTop3(Array.isArray(data.rows) ? data.rows : []);
          setRankingUserRow(data.user_rank || null);
          setRankingTotalPlayers(Number(data.total_players || 0));
          const rankTxt = data.user_rank?.rank
            ? `Puesto #${data.user_rank.rank} de ${data.total_players}`
            : "Récord registrado";
          setPendingSavedNotice(
            `🎉 ¡Registro completado! Tu puntaje anterior (${formatTimer(
              data.effective_time_ms || pending.time_ms
            )}) se guardó en el ranking (${rankTxt}).`
          );
          setTimeout(() => setPendingSavedNotice(""), 7000);
        }
      })
      .catch(() => {});
  }, [user?.email, versionNumber]);

  const handleOpenFullRanking = async () => {
    setShowFullRanking(true);
    setFullRankingLoading(true);
    try {
      const emailParam = user?.email ? `&email=${encodeURIComponent(user.email)}` : "";
      const res = await fetch(
        `${RANKING_API_URL}?action=full&mission_key=${encodeURIComponent(missionKey)}&limit=100${emailParam}`
      );
      if (res.ok) {
        const data = await res.json();
        if (data?.success) {
          setFullRankingRows(Array.isArray(data.rows) ? data.rows : []);
          setRankingUserRow(data.user_rank || null);
          setRankingTotalPlayers(Number(data.total_players || 0));
        }
      }
    } catch {
      // Silencioso
    } finally {
      setFullRankingLoading(false);
    }
  };

  const ensureTimerStarted = useCallback(() => {
    setStartedAt((prev) => (prev === null ? Date.now() : prev));
  }, []);

  useEffect(() => {
    if (startedAt === null || missionDone) return;
    const id = setInterval(() => {
      setElapsedMs(Date.now() - startedAt);
    }, 100);
    return () => clearInterval(id);
  }, [startedAt, missionDone]);

  const startNewMission = useCallback(
    (nextModeId = modeId, nextTargetCount = targetCount) => {
      if (shopChampions.length === 0) return;
      const modeCfg = MISSION_MODES.find((m) => m.id === nextModeId) || MISSION_MODES[3];

      let pickedTargets = [];
      if (Array.isArray(modeCfg.fixedCosts) && modeCfg.fixedCosts.length > 0) {
        // Misión mixta justa: exactamente 1 campeón aleatorio por cada coste definido
        const chosenSet = new Set();
        pickedTargets = modeCfg.fixedCosts
          .map((costVal) => {
            const byCost = shopChampions.filter(
              (c) => Number(c.cost) === Number(costVal) && !chosenSet.has(c.apiName)
            );
            if (byCost.length === 0) return null;
            const pick = byCost[Math.floor(Math.random() * byCost.length)];
            chosenSet.add(pick.apiName);
            return pick.apiName;
          })
          .filter(Boolean);
      } else {
        const eligible = shopChampions.filter((c) => modeCfg.costs.includes(Number(c.cost)));
        const shuffled = [...eligible].sort(() => Math.random() - 0.5);
        const count = Math.max(1, Math.min(3, nextTargetCount, shuffled.length));
        pickedTargets = shuffled.slice(0, count).map((c) => c.apiName);
      }

      const emptyBench = Array(BENCH_SIZE).fill(null);
      const emptyBoard = Array(BOARD_TOTAL_HEXES).fill(null);
      const freshPool = createInitialPool(shopChampions);
      // En la tienda inicial nunca aparecen los campeones objetivo de la misión
      const initialShopChamps = shopChampions.filter((c) => !pickedTargets.includes(c.apiName));
      const rolled = rollShopSlots({
        level: INITIAL_PLAYER_LEVEL,
        champions: initialShopChamps,
        poolIn: freshPool,
        bench: emptyBench,
        board: emptyBoard,
      });

      setLevel(INITIAL_PLAYER_LEVEL);
      setXp(0);
      setBench(emptyBench);
      setBoard(emptyBoard);
      setPool(rolled.pool);
      setShop(rolled.slots);
      setTargets(pickedTargets);
      setGoldSpent(0);
      setRerollCount(0);
      setMissedTargets(0);
      setStartedAt(null);
      setElapsedMs(0);
      setMissionDone(false);
      setIsNewRecord(false);
      setCopiedShare(false);
      setXImageReady(false);
      setXShareHint("");
      setSubmittedRankInfo(null);
      setToastMsg("");
    },
    [modeId, targetCount, shopChampions]
  );

  useEffect(() => {
    if (shopChampions.length > 0 && targets.length === 0) {
      startNewMission(modeId, targetCount);
    }
  }, [shopChampions]);

  const boardUnitCount = useMemo(() => board.filter(Boolean).length, [board]);
  const benchUnitCount = useMemo(() => bench.filter(Boolean).length, [bench]);

  const checkMissionComplete = useCallback(
    (nextBench, nextBoard, nextGoldSpent) => {
      if (missionDone || targets.length === 0) return;
      const allDone = targets.every((api) => getMaxOwnedStars(api, nextBench, nextBoard) >= 3);
      if (allDone) {
        const finalTime = startedAt ? Date.now() - startedAt : elapsedMs;
        const effectiveTime = finalTime + missedTargets * MISSED_PENALTY_MS;
        setElapsedMs(finalTime);
        setMissionDone(true);
        playSfx("missionComplete", { muted });

        const recordKey = `${modeId}_${targets.length}`;
        const saved = saveBestRecord(recordKey, effectiveTime, nextGoldSpent);
        if (saved) {
          setBestRecords(saved.all);
          setIsNewRecord(saved.isNewRecord);
        }

        const summaryNames = targets
          .map((api) => champMap.get(api)?.name || api)
          .join(" + ");

        const scorePayload = {
          mode_id: modeId,
          mission_key: missionKey,
          set_number: versionNumber,
          cost_tier: currentMode.costTier,
          target_count: targets.length,
          time_ms: finalTime,
          missed_count: missedTargets,
          gold_spent: nextGoldSpent,
          reroll_count: rerollCount,
          targets_summary: summaryNames,
        };

        // Enviar puntaje al ranking global si está registrado; si es invitado, guardarlo pendiente para al registrarse
        if (user?.email) {
          fetch(`${RANKING_API_URL}?action=submit`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              email: user.email,
              ...scorePayload,
            }),
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((data) => {
              if (data?.success) {
                setRankingTop3(Array.isArray(data.rows) ? data.rows : []);
                setRankingUserRow(data.user_rank || null);
                setRankingTotalPlayers(Number(data.total_players || 0));
                setSubmittedRankInfo({
                  rank: data.user_rank?.rank || null,
                  total: Number(data.total_players || 0),
                  isNewPersonalBest: Boolean(data.is_new_personal_best),
                });
              }
            })
            .catch(() => {});
        } else if (typeof window !== "undefined") {
          try {
            localStorage.setItem(PENDING_SCORE_KEY, JSON.stringify(scorePayload));
          } catch {
            // Ignorar si localStorage está bloqueado
          }
        }
      }
    },
    [
      missionDone,
      targets,
      startedAt,
      elapsedMs,
      missedTargets,
      muted,
      modeId,
      user?.email,
      champMap,
      missionKey,
      versionNumber,
      currentMode.costTier,
      rerollCount,
    ]
  );

  const handleReroll = useCallback(() => {
    if (missionDone || shopChampions.length === 0) return;
    ensureTimerStarted();

    // Contar cuántos campeones objetivo (aún no 3★) estaban disponibles en la tienda y se pasaron al hacer reroll
    const missedNow = shop.filter(
      (slot) =>
        slot &&
        !slot.bought &&
        targets.includes(slot.apiName) &&
        getMaxOwnedStars(slot.apiName, bench, board) < 3
    ).length;
    if (missedNow > 0) {
      setMissedTargets((m) => m + missedNow);
    }

    const returnedPool = returnShopToPool(shop, pool);
    const rolled = rollShopSlots({
      level,
      champions: shopChampions,
      poolIn: returnedPool,
      bench,
      board,
    });

    setPool(rolled.pool);
    setShop(rolled.slots);
    setGoldSpent((g) => g + REROLL_COST);
    setRerollCount((r) => r + 1);

    const hasNear3Star = rolled.slots.some(
      (slot) => slot && !slot.bought && predictStarUpOnBuy(slot.apiName, bench, board) >= 3
    );
    const hasNear2Star = rolled.slots.some(
      (slot) => slot && !slot.bought && predictStarUpOnBuy(slot.apiName, bench, board) === 2
    );
    const hasMissionHint = rolled.slots.some(
      (slot) => slot && !slot.bought && targets.includes(slot.apiName)
    );
    const hasOwnedInShop = rolled.slots.some(
      (slot) => slot && !slot.bought && countOwnedCopies(slot.apiName, bench, board) > 0
    );

    playSfx("reroll", { muted, volume: 0.72 });
    if (hasNear3Star) {
      playSfx("near3StarAlert", { muted, volume: 0.9 });
    } else if (hasNear2Star || hasMissionHint || hasOwnedInShop) {
      playSfx("shopHint", { muted, volume: 0.85 });
    }
  }, [
    missionDone,
    shopChampions,
    ensureTimerStarted,
    shop,
    pool,
    level,
    bench,
    board,
    targets,
    muted,
  ]);

  const handleBuyXp = useCallback(() => {
    if (missionDone || level >= 10) return;
    ensureTimerStarted();

    let nextLevel = level;
    let nextXp = xp + BUY_XP_AMOUNT;
    let leveledUp = false;

    while (nextLevel < 10 && nextXp >= XP_TO_NEXT_LEVEL[nextLevel]) {
      nextXp -= XP_TO_NEXT_LEVEL[nextLevel];
      nextLevel += 1;
      leveledUp = true;
    }
    if (nextLevel >= 10) {
      nextLevel = 10;
      nextXp = 0;
    }

    setLevel(nextLevel);
    setXp(nextXp);
    setGoldSpent((g) => g + BUY_XP_COST);
    playSfx(leveledUp ? "levelUp" : "xp", { muted });
  }, [missionDone, level, xp, ensureTimerStarted, muted]);

  const handleBuyShopSlot = useCallback(
    (slotIdx) => {
      if (missionDone) return;
      const slot = shop[slotIdx];
      if (!slot || slot.bought) return;

      const champ = champMap.get(slot.apiName);
      if (!champ) return;

      const check = canPurchaseChampion(slot.apiName, bench, board);
      if (!check.allowed) {
        playSfx("benchFull", { muted });
        showToast("¡La banca está llena! (9/9) Vende o mueve campeones al tablero.");
        return;
      }

      ensureTimerStarted();

      const nextBench = [...bench];
      const nextBoard = [...board];
      const newUnit = {
        uid: createUnitUid(),
        apiName: slot.apiName,
        stars: 1,
      };

      if (!check.viaFusion) {
        const emptyIdx = nextBench.findIndex((s) => s === null);
        nextBench[emptyIdx] = newUnit;
      } else {
        nextBench.push(newUnit);
      }

      const fused = applyStarUpFusions(slot.apiName, nextBench, nextBoard);
      const finalBench = fused.bench.slice(0, BENCH_SIZE);
      while (finalBench.length < BENCH_SIZE) finalBench.push(null);
      const finalBoard = fused.board;

      const nextShop = shop.map((s, idx) =>
        idx === slotIdx ? { ...s, bought: true } : s
      );
      const costGold = Number(champ.cost || 1);
      const nextGoldSpent = goldSpent + costGold;

      setBench(finalBench);
      setBoard(finalBoard);
      setShop(nextShop);
      setGoldSpent(nextGoldSpent);

      if (fused.highestStarCreated >= 3) {
        playSfx("starUp3", { muted });
        playChampionStarUpVO(slot.apiName, { setNumber: versionNumber, muted });
      } else if (fused.highestStarCreated === 2) {
        playSfx("starUp2", { muted });
        playChampionStarUpVO(slot.apiName, { setNumber: versionNumber, muted });
      } else {
        playSfx("buy", { muted });
      }

      checkMissionComplete(finalBench, finalBoard, nextGoldSpent);
    },
    [
      missionDone,
      shop,
      champMap,
      bench,
      board,
      muted,
      showToast,
      ensureTimerStarted,
      goldSpent,
      versionNumber,
      checkMissionComplete,
    ]
  );

  const handleSellUnit = useCallback(
    (from, index) => {
      const unit = from === "bench" ? bench[index] : board[index];
      if (!unit) return;

      const copiesBack = COPIES_PER_STAR[unit.stars] || 1;
      setPool((prev) => ({
        ...prev,
        [unit.apiName]: (prev[unit.apiName] || 0) + copiesBack,
      }));

      if (from === "bench") {
        setBench((prev) => prev.map((u, idx) => (idx === index ? null : u)));
      } else {
        setBoard((prev) => prev.map((u, idx) => (idx === index ? null : u)));
      }

      playSfx("sell", { muted });
    },
    [bench, board, muted]
  );

  const handleQuickMoveUnit = useCallback(
    (from, index) => {
      if (from === "bench") {
        const unit = bench[index];
        if (!unit) return;
        if (boardUnitCount >= level) {
          playSfx("benchFull", { muted });
          showToast(`Tablero lleno (${boardUnitCount}/${level}). Sube de nivel con F para colocar más.`);
          return;
        }
        const emptyHex = board.findIndex((h) => h === null);
        if (emptyHex === -1) return;
        setBench((prev) => prev.map((u, idx) => (idx === index ? null : u)));
        setBoard((prev) => prev.map((u, idx) => (idx === emptyHex ? unit : u)));
        playSfx("drop", { muted, volume: 0.7 });
      } else if (from === "board") {
        const unit = board[index];
        if (!unit) return;
        const emptyBench = bench.findIndex((b) => b === null);
        if (emptyBench === -1) {
          playSfx("benchFull", { muted });
          showToast("¡La banca está llena! (9/9)");
          return;
        }
        setBoard((prev) => prev.map((u, idx) => (idx === index ? null : u)));
        setBench((prev) => prev.map((u, idx) => (idx === emptyBench ? unit : u)));
        playSfx("drop", { muted, volume: 0.7 });
      }
    },
    [bench, board, boardUnitCount, level, muted, showToast]
  );

  const handleDropOnTarget = useCallback(
    (to, toIndex) => {
      if (!dragInfo) return;
      const { from, index: fromIndex } = dragInfo;
      setDragInfo(null);
      setIsHoveringSellZone(false);

      if (from === to && fromIndex === toIndex) return;

      const nextBench = [...bench];
      const nextBoard = [...board];
      const sourceUnit = from === "bench" ? nextBench[fromIndex] : nextBoard[fromIndex];
      if (!sourceUnit) return;

      const targetUnit = to === "bench" ? nextBench[toIndex] : nextBoard[toIndex];

      if (from === "bench" && to === "board" && !targetUnit && boardUnitCount >= level) {
        playSfx("benchFull", { muted });
        showToast(`Límite del tablero alcanzado (${boardUnitCount}/${level}). Compra XP (F) para subir de nivel.`);
        return;
      }

      if (from === "bench") nextBench[fromIndex] = targetUnit || null;
      else nextBoard[fromIndex] = targetUnit || null;

      if (to === "bench") nextBench[toIndex] = sourceUnit;
      else nextBoard[toIndex] = sourceUnit;

      setBench(nextBench);
      setBoard(nextBoard);
      playSfx("drop", { muted, volume: 0.65 });
    },
    [dragInfo, bench, board, boardUnitCount, level, muted, showToast]
  );

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target && ["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)) return;
      const key = e.key.toLowerCase();
      if (key === "d") {
        e.preventDefault();
        handleReroll();
      } else if (key === "f") {
        e.preventDefault();
        handleBuyXp();
      } else if (key === "e" && hoveredUnitRef.current) {
        e.preventDefault();
        handleSellUnit(hoveredUnitRef.current.from, hoveredUnitRef.current.index);
        hoveredUnitRef.current = null;
      } else if (key === "w" && hoveredUnitRef.current) {
        e.preventDefault();
        handleQuickMoveUnit(hoveredUnitRef.current.from, hoveredUnitRef.current.index);
        hoveredUnitRef.current = null;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleReroll, handleBuyXp, handleSellUnit, handleQuickMoveUnit]);

  // Compartir resultado en redes sociales
  const targetNamesList = useMemo(
    () => targets.map((api) => champMap.get(api)?.name || api).join(" + "),
    [targets, champMap]
  );

  // Abrir la tarjeta compartible de un récord propio desde el ranking
  const handleOpenReviewFromRanking = useCallback(
    (row) => {
      if (!row || !row.is_me) return;
      playSfx("buy", { muted, volume: 0.65 });
      setShowFullRanking(false);
      setCopiedShare(false);
      setXImageReady(false);
      setXShareHint("");
      setReviewRecord(row);
    },
    [muted]
  );

  // Datos unificados para el Modal de Resultado / Compartir (misión recién completada o récord reabierto desde el ranking)
  const activeShareData = useMemo(() => {
    if (reviewRecord) {
      const names = String(reviewRecord.targets_summary || "")
        .split("+")
        .map((s) => s.trim())
        .filter(Boolean);
      const resolvedChamps = names
        .map((n) =>
          shopChampions.find((c) => c.name?.toLowerCase() === n.toLowerCase()) || {
            apiName: n,
            name: n,
            cost: currentMode.costTier <= 5 ? currentMode.costTier : 4,
          }
        );
      const timeMs = Number(reviewRecord.time_ms || 0);
      const missed = Number(reviewRecord.missed_count || 0);
      const effectiveMs = Number(reviewRecord.effective_time_ms || timeMs + missed * MISSED_PENALTY_MS);
      const rerolls = Number(reviewRecord.reroll_count || 0);
      const speed =
        reviewRecord.rolls_per_sec !== undefined
          ? Number(reviewRecord.rolls_per_sec).toFixed(2)
          : timeMs > 0
            ? (rerolls / (timeMs / 1000)).toFixed(2)
            : "0";

      return {
        isReview: true,
        badgeText: `🏆 RÉCORD GUARDADO · #${reviewRecord.rank}`,
        champs: resolvedChamps,
        namesList: names.join(" + ") || currentMode.label,
        timeMs,
        effectiveMs,
        missed,
        gold: Number(reviewRecord.gold_spent || 0),
        rerolls,
        speed,
        rank: reviewRecord.rank,
        totalPlayers: rankingTotalPlayers,
        isNewPersonalBest: false,
      };
    }

    if (missionDone) {
      const resolvedChamps = targets
        .map((api) => champMap.get(api))
        .filter(Boolean);
      const effectiveMs = elapsedMs + missedTargets * MISSED_PENALTY_MS;
      const speed = elapsedMs > 0 ? (rerollCount / (elapsedMs / 1000)).toFixed(2) : "0";
      const currentRank = submittedRankInfo?.rank || rankingUserRow?.rank || null;
      const currentTotal = submittedRankInfo?.total || rankingTotalPlayers || 0;

      return {
        isReview: false,
        badgeText: isNewRecord ? "🏆 NUEVO RÉCORD" : "✨ MISIÓN COMPLETADA",
        champs: resolvedChamps,
        namesList: targetNamesList,
        timeMs: elapsedMs,
        effectiveMs,
        missed: missedTargets,
        gold: goldSpent,
        rerolls: rerollCount,
        speed,
        rank: currentRank,
        totalPlayers: currentTotal,
        isNewPersonalBest: Boolean(submittedRankInfo?.isNewPersonalBest),
      };
    }

    return null;
  }, [
    reviewRecord,
    missionDone,
    shopChampions,
    currentMode.costTier,
    currentMode.label,
    rankingTotalPlayers,
    targets,
    champMap,
    elapsedMs,
    missedTargets,
    rerollCount,
    submittedRankInfo,
    rankingUserRow?.rank,
    isNewRecord,
    targetNamesList,
    goldSpent,
  ]);

  const shareText = useMemo(() => {
    const d = activeShareData;
    const names = d?.namesList || targetNamesList;
    const eff = d ? d.effectiveMs : elapsedMs + missedTargets * MISSED_PENALTY_MS;
    const realTime = d ? d.timeMs : elapsedMs;
    const gold = d ? d.gold : goldSpent;
    const rerolls = d ? d.rerolls : rerollCount;
    const speed = d ? d.speed : elapsedMs > 0 ? (rerollCount / (elapsedMs / 1000)).toFixed(2) : "0";
    const missed = d ? d.missed : missedTargets;
    const rankLine = d?.rank ? ` | 🏅 Puesto #${d.rank}${d.totalPlayers ? ` de ${d.totalPlayers}` : ""}` : "";

    return `🏆 ¡Completé el TFT Skills Test (Set ${versionNumber}) en Guiadeparche!${rankLine}\n🎯 Misión: ${names} 3★ (${currentMode.label})\n⏱️ Tiempo Efectivo: ${formatTimer(eff)} (Real: ${formatTimer(realTime)}) | 🪙 Oro: ${gold} | 🔁 Rerolls: ${rerolls} (${speed}/s) | ❌ Pasados: ${missed}\n🔥 ¿Puedes superarme? https://guiadeparche.com/tft/skills-test/`;
  }, [activeShareData, versionNumber, targetNamesList, currentMode.label, elapsedMs, goldSpent, rerollCount, missedTargets]);

  const redirectToRegisterWithScore = useCallback(() => {
    if (typeof window === "undefined") return;
    if (missionDone && elapsedMs > 0 && targets.length > 0) {
      try {
        localStorage.setItem(
          PENDING_SCORE_KEY,
          JSON.stringify({
            mode_id: modeId,
            mission_key: missionKey,
            set_number: versionNumber,
            cost_tier: currentMode.costTier,
            target_count: targets.length,
            time_ms: elapsedMs,
            missed_count: missedTargets,
            gold_spent: goldSpent,
            reroll_count: rerollCount,
            targets_summary: targetNamesList,
          })
        );
      } catch {
        // Ignorar
      }
    }
    window.location.href = LOGIN_REDIRECT_URL;
  }, [
    missionDone,
    elapsedMs,
    targets.length,
    modeId,
    missionKey,
    versionNumber,
    currentMode.costTier,
    missedTargets,
    goldSpent,
    rerollCount,
    targetNamesList,
  ]);

  const handleCopyShareText = async () => {
    if (!user?.email) {
      redirectToRegisterWithScore();
      return;
    }
    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2500);
    } catch {
      showToast("No se pudo copiar el texto al portapapeles.");
    }
  };

  const handleDownloadShareCard = async () => {
    if (!user?.email) {
      redirectToRegisterWithScore();
      return;
    }
    if (!shareCardRef.current) return;
    setIsCapturingShare(true);
    try {
      const safeName = (activeShareData?.namesList || targetNamesList).replace(/[^a-zA-Z0-9_-]+/g, "_");
      const timeForFile = activeShareData ? activeShareData.effectiveMs : elapsedMs;
      await CapturarImagen({
        backgroundRef: shareCardRef,
        nombre: `TFT_SkillsTest_${safeName}_${formatTimer(timeForFile).replace(":", "-")}`,
      });
    } catch (err) {
      console.error("Error capturando tarjeta de resultado:", err);
      showToast("No se pudo descargar la imagen.");
    } finally {
      setIsCapturingShare(false);
    }
  };

  const handleShareX = async () => {
    if (!user?.email) {
      redirectToRegisterWithScore();
      return;
    }
    const tweetUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}`;

    // Paso 2: la imagen ya fue copiada y el usuario leyó el aviso -> abrir X directamente
    if (xImageReady) {
      window.open(tweetUrl, "_blank", "noopener,noreferrer");
      return;
    }

    // Paso 1: copiar imagen al portapapeles y avisar claramente que presione Ctrl + V en X
    if (shareCardRef.current) {
      setIsCapturingShare(true);
      try {
        const { toBlob } = await import("html-to-image");
        const blob = await toBlob(shareCardRef.current, {
          pixelRatio: 2,
          cacheBust: false,
        });

        if (
          blob &&
          typeof navigator !== "undefined" &&
          navigator.clipboard &&
          typeof window.ClipboardItem !== "undefined"
        ) {
          await navigator.clipboard.write([
            new window.ClipboardItem({ "image/png": blob }),
          ]);
          setXImageReady(true);
          setXShareHint(
            "✅ ¡Imagen copiada al portapapeles! Ahora haz clic en \"Abrir X\" y presiona Ctrl + V (pegar) para que aparezca tu imagen."
          );
          return;
        }
      } catch (err) {
        console.warn("No se pudo copiar la imagen automáticamente para X:", err);
      } finally {
        setIsCapturingShare(false);
      }
    }

    // Respaldo si el navegador no soporta copiar imágenes al portapapeles
    setXShareHint(
      "💡 Usa '📸 Descargar Imagen' si deseas adjuntar la tarjeta manualmente en X."
    );
    window.open(tweetUrl, "_blank", "noopener,noreferrer");
  };

  const currentOdds = SHOP_ODDS_BY_LEVEL[level] || SHOP_ODDS_BY_LEVEL[3];
  const xpNeeded = XP_TO_NEXT_LEVEL[level] || 0;

  // Segmentos de XP: si el total no es múltiplo de 4 (ej. 6 o 10), el primer segmento es de 2 XP y el resto de 4 XP
  const xpSegments = useMemo(() => {
    if (level >= 10 || xpNeeded <= 0) {
      return [{ start: 0, size: 4, flex: 1 }];
    }
    const segs = [];
    let cursor = 0;
    const remainder = xpNeeded % 4;
    if (remainder > 0) {
      segs.push({ start: 0, size: remainder, flex: remainder / 4 });
      cursor = remainder;
    }
    while (cursor < xpNeeded) {
      segs.push({ start: cursor, size: 4, flex: 1 });
      cursor += 4;
    }
    return segs;
  }, [level, xpNeeded]);

  const currentBest = bestRecords[`${modeId}_${targets.length}`] || null;

  return (
    <div className={style.pageWrap}>
      {/* ==================== BARRA SUPERIOR COMPACTA: LOGO + CONTROLES + MÉTRICAS ==================== */}
      <section className={style.topControlBar}>
        <div className={style.brandBox}>
          <img
            src="/web/logoGPHorizontal.webp"
            alt="Guiadeparche"
            className={style.brandLogo}
          />
          <span className={style.brandSubtitle}>SKILLS TEST · SET {versionNumber}</span>
        </div>

        <div className={style.modeSelectors} ref={dropdownsRef}>
          {/* Selector personalizado de Misión con sonido hover y sonido de compra al elegir */}
          <div className={style.customDropdown}>
            <button
              type="button"
              className={style.selectControl}
              onClick={() => {
                playSfx("uiHover", { muted, volume: 0.45 });
                setOpenDropdown((prev) => (prev === "mode" ? null : "mode"));
              }}
            >
              <span>{currentMode.label}</span>
              <span className={style.dropdownCaret}>▾</span>
            </button>

            {openDropdown === "mode" && (
              <div className={style.dropdownMenu} role="listbox">
                {MISSION_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`${style.dropdownOption} ${
                      m.id === modeId ? style.dropdownOptionActive : ""
                    }`}
                    onMouseEnter={() => playSfx("uiHover", { muted, volume: 0.45 })}
                    onClick={() => {
                      playSfx("buy", { muted, volume: 0.75 });
                      setOpenDropdown(null);
                      setModeId(m.id);
                      const nextCount = m.defaultTargets || 1;
                      setTargetCount(nextCount);
                      startNewMission(m.id, nextCount);
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Selector personalizado de Cantidad de campeones */}
          <div className={style.customDropdown}>
            <button
              type="button"
              className={style.selectControl}
              disabled={Boolean(currentMode.fixedCosts)}
              title={
                currentMode.fixedCosts
                  ? "Las misiones mixtas tienen una composición fija de costes para un ranking justo"
                  : "Cantidad de campeones a llevar a 3★"
              }
              onClick={() => {
                if (currentMode.fixedCosts) return;
                playSfx("uiHover", { muted, volume: 0.45 });
                setOpenDropdown((prev) => (prev === "count" ? null : "count"));
              }}
            >
              <span>
                {targetCount} {targetCount === 1 ? "campeón 3★" : "campeones 3★"}
              </span>
              {!currentMode.fixedCosts && <span className={style.dropdownCaret}>▾</span>}
            </button>

            {openDropdown === "count" && !currentMode.fixedCosts && (
              <div className={style.dropdownMenu} role="listbox">
                {[1, 2, 3].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`${style.dropdownOption} ${
                      n === targetCount ? style.dropdownOptionActive : ""
                    }`}
                    onMouseEnter={() => playSfx("uiHover", { muted, volume: 0.45 })}
                    onClick={() => {
                      playSfx("buy", { muted, volume: 0.75 });
                      setOpenDropdown(null);
                      setTargetCount(n);
                      startNewMission(modeId, n);
                    }}
                  >
                    {n} {n === 1 ? "campeón 3★" : "campeones 3★"}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            className={style.btnIcon}
            onClick={() => setMuted((m) => !m)}
            title={muted ? "Activar sonido" : "Silenciar sonido"}
          >
            {muted ? "🔇" : "🔊"}
          </button>

          <button
            type="button"
            className={style.btnNewMission}
            onClick={() => {
              playSfx("reroll", { muted, volume: 0.72 });
              startNewMission(modeId, targetCount);
            }}
          >
            ↻ Nueva Misión
          </button>
        </div>

        <div className={style.metricsBar}>
          <div className={style.metricPill}>
            <span className={style.metricLabel}>TIEMPO</span>
            <strong className={style.metricValTimer}>{formatTimer(elapsedMs)}</strong>
          </div>
          <div className={style.metricPill}>
            <span className={style.metricLabel}>ORO</span>
            <strong className={style.metricValGold}>🪙 {goldSpent}</strong>
          </div>
          <div className={style.metricPill}>
            <span className={style.metricLabel}>REROLLS</span>
            <strong>{rerollCount}</strong>
          </div>
          <div
            className={style.metricPill}
            title="Veces que diste Reroll teniendo un campeón objetivo disponible para comprar"
          >
            <span className={style.metricLabel}>PASADOS</span>
            <strong className={missedTargets > 0 ? style.metricValMissed : ""}>
              {missedTargets}
            </strong>
          </div>
          {currentBest && (
            <div className={style.metricPill}>
              <span className={style.metricLabel}>RÉCORD</span>
              <strong className={style.metricValBest}>🏆 {formatTimer(currentBest.timeMs)}</strong>
            </div>
          )}
        </div>
      </section>

      {/* ==================== FILA PRINCIPAL (3 COLUMNAS): MISIÓN | TABLERO + BANCA | ATAJOS ==================== */}
      {pendingSavedNotice && (
        <div className={style.pendingSavedBanner}>{pendingSavedNotice}</div>
      )}

      <div className={style.arenaStageGrid}>
        {/* IZQUIERDA: MISIÓN */}
        <aside className={style.missionSidePanel}>
          <div className={style.sidePanelHeader}>
            <span className={style.targetsLabel}>🎯 MISIÓN (3★)</span>
            <span className={style.sideModeTag}>{currentMode.label}</span>
          </div>

          <div className={style.targetsVerticalList}>
            {targets.map((api) => {
              const champ = champMap.get(api);
              if (!champ) return null;
              const copies = countOwnedCopies(api, bench, board);
              const maxStars = getMaxOwnedStars(api, bench, board);
              const done = maxStars >= 3;
              const remainingPool = pool[api] ?? 0;

              return (
                <div
                  key={api}
                  className={`${style.targetCard} ${style[`costBorder${champ.cost}`]} ${
                    done ? style.targetDone : ""
                  }`}
                >
                  <img src={resolveChampTile(champ, versionNumber)} alt={champ.name} />
                  <div className={style.targetInfo}>
                    <strong>{champ.name}</strong>
                    <span className={style.targetProgress}>
                      {done ? "✓ ¡3★ Completado!" : `${copies}/9 copias`}
                    </span>
                    {!done && (
                      <span className={style.targetPoolText}>Pool restante: {remainingPool}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* RANKING TOP 3 DE LA MISIÓN + PUESTO DEL USUARIO + VER MÁS */}
          <div className={style.rankingBox}>
            <div className={style.rankingHeader}>
              <span className={style.rankingTitle}>🏆 RANKING</span>
              <button
                type="button"
                className={style.btnRankingMore}
                onClick={handleOpenFullRanking}
              >
                Ver más
              </button>
            </div>

            {rankingLoading ? (
              <div className={style.rankingEmpty}>Cargando ranking...</div>
            ) : rankingTop3.length === 0 ? (
              <div className={style.rankingEmpty}>
                Sé el primero en registrar récord en esta misión.
              </div>
            ) : (
              <div className={style.rankingList}>
                {rankingTop3.map((row) => {
                  const medal =
                    row.rank === 1 ? "🥇" : row.rank === 2 ? "🥈" : "🥉";
                  return (
                    <div
                      key={`${row.rank}-${row.display_name}`}
                      className={`${style.rankingRow} ${
                        row.is_me ? `${style.rankingRowMe} ${style.rankingRowClickable}` : ""
                      }`}
                      onClick={() => row.is_me && handleOpenReviewFromRanking(row)}
                      title={
                        row.is_me
                          ? "Haz clic para ver o compartir tu tarjeta de récord"
                          : `Tiempo real: ${formatTimer(row.time_ms)} · Pasados: ${row.missed_count} · Oro: ${row.gold_spent} · ${row.rolls_per_sec} rolls/s`
                      }
                    >
                      <span className={style.rankingPos}>{medal}</span>
                      <span className={style.rankingName}>
                        {row.display_name}
                        {row.is_me && <span className={style.rankingShareCue}> 📸</span>}
                      </span>
                      <strong className={style.rankingTime}>
                        {formatTimer(row.effective_time_ms)}
                      </strong>
                    </div>
                  );
                })}

                {rankingUserRow && rankingUserRow.rank > 3 && (
                  <>
                    <div className={style.rankingEllipsis}>···</div>
                    <div
                      className={`${style.rankingRow} ${style.rankingRowMe} ${style.rankingRowClickable}`}
                      onClick={() => handleOpenReviewFromRanking(rankingUserRow)}
                      title="Haz clic para ver o compartir tu tarjeta de récord"
                    >
                      <span className={style.rankingPos}>#{rankingUserRow.rank}</span>
                      <span className={style.rankingName}>
                        {rankingUserRow.display_name}
                        <span className={style.rankingShareCue}> 📸</span>
                      </span>
                      <strong className={style.rankingTime}>
                        {formatTimer(rankingUserRow.effective_time_ms)}
                      </strong>
                    </div>
                  </>
                )}
              </div>
            )}

            {!user?.email ? (
              <button
                type="button"
                className={style.btnRankingLogin}
                onClick={redirectToRegisterWithScore}
              >
                🔐 Regístrate para guardar récords
              </button>
            ) : riotAccount ? (
              <div className={style.riotLinkedPill} title="Cuenta de Riot Games verificada">
                ✓ {riotAccount.riot_id}
                {riotAccount.region ? ` (${riotAccount.region})` : ""}
              </div>
            ) : (
              <button
                type="button"
                className={style.btnRiotLinkCompact}
                onClick={handleConnectRiotFromSkills}
                title="Vincula tu cuenta de Riot Games para mostrar tu Riot ID y región en el ranking"
              >
                🔴 Vincular Riot ID
              </button>
            )}
          </div>
        </aside>

        {/* CENTRO: TABLERO DE COMBATE (4x7 HEX) + BANCA */}
        <section className={style.arenaSection}>
          {toastMsg && <div className={style.toastFloating}>⚠️ {toastMsg}</div>}

          <div className={style.arenaHeader}>
            <div className={style.arenaTitle}>
              <span>Tablero</span>
              <span className={style.unitCounter}>
                <strong>{boardUnitCount}</strong> / {level}
              </span>
            </div>
            <div className={style.arenaTitle}>
              <span>Banca</span>
              <span className={style.unitCounter}>
                <strong>{benchUnitCount}</strong> / {BENCH_SIZE}
              </span>
            </div>
          </div>

        <div className={style.hexBoard}>
          {Array.from({ length: BOARD_ROWS }).map((_, rowIdx) => (
            <div
              key={rowIdx}
              className={`${style.hexRow} ${rowIdx % 2 === 1 ? style.hexRowOffset : ""}`}
            >
              {Array.from({ length: BOARD_COLS }).map((__, colIdx) => {
                const hexIndex = rowIdx * BOARD_COLS + colIdx;
                const unit = board[hexIndex];
                const champ = unit ? champMap.get(unit.apiName) : null;

                return (
                  <div
                    key={hexIndex}
                    className={`${style.hexSlot} ${unit ? style.hexOccupied : ""}`}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDropOnTarget("board", hexIndex)}
                    onMouseEnter={() => {
                      if (unit) hoveredUnitRef.current = { from: "board", index: hexIndex };
                    }}
                    onMouseLeave={() => {
                      if (
                        hoveredUnitRef.current?.from === "board" &&
                        hoveredUnitRef.current?.index === hexIndex
                      ) {
                        hoveredUnitRef.current = null;
                      }
                    }}
                    onContextMenu={(e) => {
                      if (unit) {
                        e.preventDefault();
                        handleSellUnit("board", hexIndex);
                      }
                    }}
                  >
                    {unit && champ && (
                      <div
                        className={`${style.unitTile} ${style[`costBorder${champ.cost}`]} ${
                          unit.stars >= 3 ? style.unitTileGold : ""
                        }`}
                        draggable
                        onDragStart={() => {
                          playSfx("pickup", { muted, volume: 0.6 });
                          setDragInfo({ from: "board", index: hexIndex, unit });
                        }}
                        onDragEnd={() => {
                          setDragInfo(null);
                          setIsHoveringSellZone(false);
                        }}
                        title={`${champ.name} (${unit.stars}★) — Clic derecho o E para vender · W para bajar a banca`}
                      >
                        <img src={resolveChampTile(champ, versionNumber)} alt={champ.name} />
                        {renderStarBadge(unit.stars)}
                        <span className={style.unitNameTag}>{champ.name}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {/* ==================== BANCA (9 SLOTS) ==================== */}
        <div className={style.benchRow}>
          {bench.map((unit, idx) => {
            const champ = unit ? champMap.get(unit.apiName) : null;
            return (
              <div
                key={idx}
                className={`${style.benchSlot} ${unit ? style.benchOccupied : ""}`}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDropOnTarget("bench", idx)}
                onMouseEnter={() => {
                  if (unit) hoveredUnitRef.current = { from: "bench", index: idx };
                }}
                onMouseLeave={() => {
                  if (
                    hoveredUnitRef.current?.from === "bench" &&
                    hoveredUnitRef.current?.index === idx
                  ) {
                    hoveredUnitRef.current = null;
                  }
                }}
                onContextMenu={(e) => {
                  if (unit) {
                    e.preventDefault();
                    handleSellUnit("bench", idx);
                  }
                }}
              >
                {unit && champ ? (
                  <div
                    className={`${style.unitTile} ${style[`costBorder${champ.cost}`]} ${
                      unit.stars >= 3 ? style.unitTileGold : ""
                    }`}
                    draggable
                    onDragStart={() => {
                      playSfx("pickup", { muted, volume: 0.6 });
                      setDragInfo({ from: "bench", index: idx, unit });
                    }}
                    onDragEnd={() => {
                      setDragInfo(null);
                      setIsHoveringSellZone(false);
                    }}
                    onDoubleClick={() => handleQuickMoveUnit("bench", idx)}
                    title={`${champ.name} (${unit.stars}★) — Arrastra al tablero, W para subir, E o clic derecho para vender`}
                  >
                    <img src={resolveChampTile(champ, versionNumber)} alt={champ.name} />
                    {renderStarBadge(unit.stars)}
                    <span className={style.unitNameTag}>{champ.name}</span>
                  </div>
                ) : (
                  <span className={style.benchSlotNum}>{idx + 1}</span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* DERECHA: ATAJOS DE TECLADO */}
      <aside className={style.hotkeysSidePanel}>
        <div className={style.sidePanelHeader}>
          <span className={style.hotkeysPanelTitle}>⌨️ ATAJOS</span>
        </div>

        <ul className={style.hotkeysList}>
          <li>
            <kbd>D</kbd>
            <span>Actualizar tienda (2 oro)</span>
          </li>
          <li>
            <kbd>F</kbd>
            <span>Comprar XP (4 oro)</span>
          </li>
          <li>
            <kbd>W</kbd>
            <span>Subir / bajar campeón</span>
          </li>
          <li>
            <kbd>E</kbd>
            <span>Vender bajo cursor</span>
          </li>
          <li>
            <kbd>Clic der.</kbd>
            <span>Vender rápido</span>
          </li>
          <li>
            <kbd>Arrastrar</kbd>
            <span>Mover o vender en tienda</span>
          </li>
        </ul>
      </aside>
      </div>

      {/* ==================== TIENDA TFT (CON TEXTURAS OFICIALES) ==================== */}
      <section className={style.shopDock}>
        <div className={style.shopTopStrip}>
          {/* Izquierda: Nivel + Barra de XP segmentada + Probabilidades justo al lado */}
          <div className={style.shopTopLeft}>
            <div className={style.levelBox}>
              <div className={style.levelTextRow}>
                <strong>Lvl. {level}</strong>
                <span className={style.xpText}>
                  {level >= 10 ? "MAX" : `${xp}/${xpNeeded}`}
                </span>
              </div>
              <div
                className={style.xpSegmentsTrack}
                title="Barra de XP (primer segmento de 2 XP si aplica, resto de 4 XP)"
              >
                {xpSegments.map((seg, segIdx) => {
                  const fillRatio =
                    level >= 10
                      ? 1
                      : Math.max(0, Math.min(1, (xp - seg.start) / seg.size));
                  return (
                    <div
                      key={segIdx}
                      className={style.xpSegment}
                      style={{ flex: seg.flex }}
                    >
                      <div
                        className={style.xpSegmentFill}
                        style={{ width: `${fillRatio * 100}%` }}
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Probabilidades de tienda por coste con íconos oficiales + tooltip con tabla completa */}
            <div
              className={style.oddsStripWrap}
              onMouseEnter={() => setShowOddsTable(true)}
              onMouseLeave={() => setShowOddsTable(false)}
              onClick={() => setShowOddsTable((v) => !v)}
            >
              <div
                className={style.oddsStrip}
                title="Pasa el mouse para ver la tabla de probabilidades por nivel"
              >
                <span className={`${style.oddItem} ${style.oddCost1}`}>
                  <span className={style.oddDot1} /> {currentOdds[0]}%
                </span>
                <span className={`${style.oddItem} ${style.oddCost2}`}>
                  <span
                    className={style.oddMaskIcon}
                    style={{
                      backgroundColor: "#4ade80",
                      WebkitMaskImage: "url(/tft/assets/shop/T_Icon_Shop_RarityDistribution_L2.png)",
                      maskImage: "url(/tft/assets/shop/T_Icon_Shop_RarityDistribution_L2.png)",
                    }}
                  />
                  {currentOdds[1]}%
                </span>
                <span className={`${style.oddItem} ${style.oddCost3}`}>
                  <span
                    className={style.oddMaskIcon}
                    style={{
                      backgroundColor: "#38bdf8",
                      WebkitMaskImage: "url(/tft/assets/shop/T_Icon_Shop_RarityDistribution_L3.png)",
                      maskImage: "url(/tft/assets/shop/T_Icon_Shop_RarityDistribution_L3.png)",
                    }}
                  />
                  {currentOdds[2]}%
                </span>
                <span className={`${style.oddItem} ${style.oddCost4}`}>
                  <span
                    className={style.oddMaskIcon}
                    style={{
                      backgroundColor: "#d946ef",
                      WebkitMaskImage: "url(/tft/assets/shop/T_Icon_Shop_RarityDistribution_L4.png)",
                      maskImage: "url(/tft/assets/shop/T_Icon_Shop_RarityDistribution_L4.png)",
                    }}
                  />
                  {currentOdds[3]}%
                </span>
                <span className={`${style.oddItem} ${style.oddCost5}`}>
                  <span
                    className={style.oddMaskIcon}
                    style={{
                      backgroundColor: "#f59e0b",
                      WebkitMaskImage: "url(/tft/assets/shop/T_Icon_Shop_RarityDistribution_L5.png)",
                      maskImage: "url(/tft/assets/shop/T_Icon_Shop_RarityDistribution_L5.png)",
                    }}
                  />
                  {currentOdds[4]}%
                </span>
              </div>

              {showOddsTable && (
                <div className={style.oddsTooltip}>
                  <div className={style.oddsTooltipTitle}>
                    📊 Probabilidades de Tienda por Nivel
                  </div>
                  <table className={style.oddsTable}>
                    <thead>
                      <tr>
                        <th>Nivel</th>
                        <th className={style.oddCost1}>C1</th>
                        <th className={style.oddCost2}>C2</th>
                        <th className={style.oddCost3}>C3</th>
                        <th className={style.oddCost4}>C4</th>
                        <th className={style.oddCost5}>C5</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((lvl) => {
                        const row = SHOP_ODDS_BY_LEVEL[lvl];
                        const isCurrent = lvl === level;
                        return (
                          <tr
                            key={lvl}
                            className={isCurrent ? style.oddsTableRowActive : ""}
                          >
                            <td className={style.oddsLvlCell}>
                              Lvl {lvl} {isCurrent ? "◀" : ""}
                            </td>
                            <td className={row[0] > 0 ? style.oddCost1 : style.oddsZero}>
                              {row[0]}%
                            </td>
                            <td className={row[1] > 0 ? style.oddCost2 : style.oddsZero}>
                              {row[1]}%
                            </td>
                            <td className={row[2] > 0 ? style.oddCost3 : style.oddsZero}>
                              {row[2]}%
                            </td>
                            <td className={row[3] > 0 ? style.oddCost4 : style.oddsZero}>
                              {row[3]}%
                            </td>
                            <td className={row[4] > 0 ? style.oddCost5 : style.oddsZero}>
                              {row[4]}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <div className={style.oddsTooltipFooter}>
                    Copias en pool: C1: {POOL_SIZE_BY_COST[1]} · C2: {POOL_SIZE_BY_COST[2]} · C3:{" "}
                    {POOL_SIZE_BY_COST[3]} · C4: {POOL_SIZE_BY_COST[4]} · C5:{" "}
                    {POOL_SIZE_BY_COST[5]}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Pestaña de oro estilo TFT nítida (sin pixelado) */}
          <div className={style.goldTab}>
            <span className={style.goldTabInner}>🪙 ∞</span>
          </div>
        </div>

        {/* Cuerpo de la tienda */}
        <div className={style.shopBody}>
          <div className={style.shopActionsCol}>
            <button
              type="button"
              className={style.btnBuyXp}
              onClick={handleBuyXp}
              disabled={level >= 10 || missionDone}
            >
              <div className={style.shopBtnText}>
                <strong>Buy XP</strong>
                <span>🪙 {BUY_XP_COST} · [F]</span>
              </div>
              <img
                src="/tft/assets/shop/T_Icon_Buy_XP.png"
                alt="Buy XP"
                className={style.shopBtnTexIcon}
              />
            </button>

            <button
              type="button"
              className={style.btnReroll}
              onClick={handleReroll}
              disabled={missionDone}
            >
              <div className={style.shopBtnText}>
                <strong>Reroll</strong>
                <span>🪙 {REROLL_COST} · [D]</span>
              </div>
              <img
                src="/tft/assets/shop/T_Icon_Buy_Refresh.png"
                alt="Reroll"
                className={style.shopBtnTexIcon}
              />
            </button>
          </div>

          <div
            className={`${style.shopCardsGrid} ${
              dragInfo ? style.shopSellDropActive : ""
            } ${isHoveringSellZone ? style.shopSellDropHover : ""}`}
            onDragOver={(e) => {
              if (dragInfo) {
                e.preventDefault();
                setIsHoveringSellZone(true);
              }
            }}
            onDragLeave={() => setIsHoveringSellZone(false)}
            onDrop={(e) => {
              e.preventDefault();
              if (dragInfo) {
                handleSellUnit(dragInfo.from, dragInfo.index);
                setDragInfo(null);
                setIsHoveringSellZone(false);
              }
            }}
          >
            {dragInfo && (
              <div className={style.sellOverlay}>
                💰 Suelta aquí para vender{" "}
                <strong>
                  {champMap.get(dragInfo.unit.apiName)?.name || "campeón"} ({dragInfo.unit.stars}★)
                </strong>{" "}
                (+
                {getSellValue(
                  champMap.get(dragInfo.unit.apiName)?.cost,
                  dragInfo.unit.stars
                )}{" "}
                oro al pool)
              </div>
            )}

            {shop.map((slot, idx) => {
              if (!slot || slot.bought) {
                return <div key={idx} className={style.shopCardEmpty} />;
              }
              const champ = champMap.get(slot.apiName);
              if (!champ) return <div key={idx} className={style.shopCardEmpty} />;

              const starPrediction = predictStarUpOnBuy(slot.apiName, bench, board);
              const isMissionHint = targets.includes(slot.apiName);
              const isOwnedOnBoardOrBench = countOwnedCopies(slot.apiName, bench, board) > 0;
              const champTraits = (champ.traits || []).slice(0, 3).map((tName) => {
                const tr = allTraits.find((x) => x.apiName === tName || x.name === tName);
                return tr
                  ? { name: getTraitDisplayName(tr), icon: resolveTraitImg(tr, versionNumber) }
                  : { name: tName, icon: "" };
              });

              const hasSpinHighlight = isMissionHint || starPrediction >= 2;
              const spinModeClass =
                starPrediction >= 3
                  ? style.shopCardSpinGold
                  : starPrediction === 2
                    ? style.shopCardSpinDouble
                    : "";
              const costGemSrc = SHOP_COST_GEM_MAP[Number(champ.cost)] || "";

              return (
                <div key={`${idx}-${slot.apiName}`} className={style.shopCardSlotOuter}>
                  {/* Gema oficial de rareza arriba al centro para costes 2, 3, 4 y 5 */}
                  {costGemSrc && (
                    <img
                      src={costGemSrc}
                      alt=""
                      className={style.shopCostGem}
                      draggable={false}
                      aria-hidden="true"
                    />
                  )}

                  {/* Indicador superior izquierdo: 3★ pirámide dorada > 2★ plateadas > ícono Team Planner */}
                  {starPrediction >= 3 ? (
                    <div className={style.shopStars3Pyramid} aria-label="Sube a 3 estrellas">
                      <span className={`${style.shopStarGold} ${style.shopStarTop}`}>★</span>
                      <div className={style.shopStarsBottomRow}>
                        <span className={style.shopStarGold}>★</span>
                        <span className={style.shopStarGold}>★</span>
                      </div>
                    </div>
                  ) : starPrediction === 2 ? (
                    <div className={style.shopStars2Row} aria-label="Sube a 2 estrellas">
                      <span className={style.shopStarSilver}>★</span>
                      <span className={style.shopStarSilver}>★</span>
                    </div>
                  ) : isMissionHint ? (
                    <img
                      src="/tft/assets/shop/T_ShopItem_TeamPlanner_Reminder.png"
                      alt="Objetivo de misión"
                      className={style.teamPlannerBadge}
                      draggable={false}
                    />
                  ) : null}

                  <div
                    className={`${style.shopCardSlotWrap} ${
                      hasSpinHighlight ? style.shopCardSpinWrap : ""
                    } ${spinModeClass}`}
                  >
                    <button
                      type="button"
                      className={`${style.shopCard} ${style[`shopCost${champ.cost}`]}`}
                      onClick={() => handleBuyShopSlot(idx)}
                    >
                      <div className={style.shopCardArtWrap}>
                        <img
                          src={resolveChampSplash(champ, versionNumber)}
                          alt={champ.name}
                          className={style.shopCardArt}
                          draggable={false}
                        />
                        <div className={style.shopCardGradient} />

                        {/* Barrido diagonal (10° horario) cuando ya tienes este campeón en banca o tablero */}
                        {isOwnedOnBoardOrBench && (
                          <span className={style.shopOwnedSweep} aria-hidden="true" />
                        )}

                        <div className={style.shopTraitsOverlay}>
                          {champTraits.map((tr, i) => (
                            <div key={i} className={style.shopTraitLine}>
                              {tr.icon && <img src={tr.icon} alt={tr.name} />}
                              <span>{tr.name}</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Barra inferior con background del color del coste del campeón */}
                      <div className={`${style.shopCardFooter} ${style[`shopFooterCost${champ.cost}`]}`}>
                        <span className={style.shopCardName}>{champ.name}</span>
                        <span className={style.shopCardPrice}>🪙 {champ.cost}</span>
                      </div>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ==================== AVISO EDUCATIVO Y POLÍTICA LEGAL DE RIOT GAMES ==================== */}
      <footer className={style.legalDisclaimerBar}>
        <p className={style.legalDisclaimerMain}>
          <strong>Herramienta de entrenamiento gratuito:</strong> TFT Skills Test está diseñado exclusivamente con el propósito de mejorar tus habilidades en Teamfight Tactics — practicar la rapidez de respuesta al comprar campeones en la tienda y familiarizarte con los campeones, sonidos y atajos de teclado. En ningún momento pretende ser parte del juego ni un juego independiente.
        </p>
        <p className={style.legalDisclaimerRiot}>
          Guiadeparche.com TFT Skills Test fue creado bajo la política &ldquo;Legal Jibber Jabber&rdquo; de Riot Games utilizando recursos propiedad de Riot Games. Riot Games no respalda ni patrocina este proyecto, y no refleja los puntos de vista ni las opiniones de Riot Games ni de nadie involucrado oficialmente en la producción o gestión de sus propiedades. Riot Games y todas las propiedades asociadas son marcas comerciales o marcas registradas de Riot Games, Inc.
        </p>
      </footer>

      {/* ==================== MODAL DE MISIÓN COMPLETADA / RÉCORD + COMPARTIR ==================== */}
      {activeShareData && (
        <div
          className={style.modalBackdrop}
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (activeShareData.isReview) setReviewRecord(null);
          }}
        >
          {/* Confeti solo al completar misión (fuera de shareCardRef para que NUNCA salga en la captura PNG) */}
          {!activeShareData.isReview && (
            <div className={style.confettiLayer} aria-hidden="true">
              {CONFETTI_PIECES.map((piece) => (
                <span
                  key={piece.id}
                  className={style.confettiPiece}
                  style={{
                    left: piece.left,
                    backgroundColor: piece.color,
                    width: piece.width,
                    height: piece.height,
                    animationDelay: piece.delay,
                    animationDuration: piece.duration,
                    "--confetti-drift": piece.drift,
                  }}
                />
              ))}
            </div>
          )}

          <div className={style.modalOuter} onClick={(e) => e.stopPropagation()}>
            {/* Tarjeta capturable para compartir en redes con imagen del campeón objetivo y puesto en ranking */}
            <div ref={shareCardRef} className={style.shareCard}>
              <div className={style.shareCardHeader}>
                <img
                  src="/web/logoGPHorizontal.webp"
                  alt="Guiadeparche"
                  className={style.shareBrandLogo}
                  crossOrigin="anonymous"
                />
                <span className={style.modalBadge}>{activeShareData.badgeText}</span>
              </div>

              <h3 className={style.shareTitle}>TFT Skills Test — {currentMode.label}</h3>

              {/* Nombre del jugador / Invocador Riot + Región dentro de la captura */}
              {(() => {
                const riotLabel = riotAccount
                  ? `${riotAccount.riot_id}${riotAccount.region ? ` (${riotAccount.region})` : ""}`
                  : null;
                const playerLabel =
                  riotLabel ||
                  (activeShareData.isReview ? reviewRecord?.display_name : null) ||
                  rankingUserRow?.display_name ||
                  user?.nombre ||
                  user?.name ||
                  null;
                if (!playerLabel) return null;
                return (
                  <div className={style.sharePlayerTag}>
                    <span className={style.sharePlayerBadge}>🎮 {playerLabel}</span>
                  </div>
                );
              })()}

              {/* Puesto en el ranking incluido dentro de la captura */}
              {activeShareData.rank && (
                <div className={style.modalRankBanner}>
                  🏆 Puesto en el ranking:{" "}
                  <strong>
                    #{activeShareData.rank}
                    {activeShareData.totalPlayers ? ` de ${activeShareData.totalPlayers}` : ""}
                  </strong>
                  {activeShareData.isNewPersonalBest ? " · ¡Nuevo récord personal!" : ""}
                </div>
              )}

              {/* Campeones requeridos por la misión con borde de su coste y glow dorado */}
              <div className={style.shareTargetsRow}>
                {activeShareData.champs.map((champ, idx) => (
                  <div
                    key={`${champ.apiName}-${idx}`}
                    className={`${style.shareTargetChamp} ${style[`costBorder${champ.cost || 4}`]}`}
                  >
                    <img
                      src={resolveChampTile(champ, versionNumber)}
                      alt={champ.name}
                      crossOrigin="anonymous"
                    />
                    <span className={style.shareTargetStars}>★★★</span>
                    <span className={style.shareTargetName}>{champ.name}</span>
                  </div>
                ))}
              </div>

              <div className={style.modalStatsGrid}>
                <div className={style.modalStatBox}>
                  <span>Tiempo Efectivo</span>
                  <strong>{formatTimer(activeShareData.effectiveMs)}</strong>
                </div>
                <div className={style.modalStatBox}>
                  <span>Tiempo real</span>
                  <strong>{formatTimer(activeShareData.timeMs)}</strong>
                </div>
                <div className={style.modalStatBox}>
                  <span>Oro gastado</span>
                  <strong>🪙 {activeShareData.gold}</strong>
                </div>
                <div className={style.modalStatBox}>
                  <span>Rerolls / Velocidad</span>
                  <strong>
                    {activeShareData.rerolls} ({activeShareData.speed}/s)
                  </strong>
                </div>
                <div className={`${style.modalStatBox} ${style.modalStatBoxFull}`}>
                  <span>Campeones pasados (+5s c/u)</span>
                  <strong
                    className={
                      activeShareData.missed > 0 ? style.metricValMissed : style.metricValBest
                    }
                  >
                    {activeShareData.missed === 0
                      ? "0 (¡Sin errores!)"
                      : `${activeShareData.missed} (+${activeShareData.missed * 5}s)`}
                  </strong>
                </div>
              </div>

              <div className={style.shareFooter}>
                Practica tu rolldown en <strong>guiadeparche.com/tft/skills-test</strong>
              </div>
            </div>

            {!user?.email ? (
              <div className={style.guestRegisterBanner}>
                <span>
                  🔒 Regístrate o inicia sesión para guardar este puntaje en el ranking y compartirlo.
                </span>
                <button
                  type="button"
                  className={style.btnGuestRegister}
                  onClick={redirectToRegisterWithScore}
                >
                  🔐 Registrarme y guardar puntaje
                </button>
              </div>
            ) : !riotAccount ? (
              <div className={style.riotLinkModalBanner}>
                <span>
                  Vincula tu cuenta de Riot Games para mostrar tu nombre de invocador y región en el ranking y en tu tarjeta.
                </span>
                <button
                  type="button"
                  className={style.btnRiotLinkModal}
                  onClick={handleConnectRiotFromSkills}
                >
                  Iniciar sesión con Riot Games
                </button>
              </div>
            ) : null}

            {/* Botones de compartir en redes y nueva misión */}
            <div className={style.shareButtonsRow}>
              <button
                type="button"
                className={style.btnSharePng}
                onClick={handleDownloadShareCard}
                disabled={isCapturingShare}
              >
                {isCapturingShare
                  ? "Generando PNG..."
                  : user?.email
                    ? "📸 Descargar Imagen"
                    : "🔒 Descargar Imagen"}
              </button>
              <button
                type="button"
                className={`${style.btnShareX} ${xImageReady ? style.btnShareXReady : ""}`}
                onClick={handleShareX}
                disabled={isCapturingShare}
              >
                {isCapturingShare
                  ? "Copiando imagen..."
                  : !user?.email
                    ? "🔒 Compartir en X"
                    : xImageReady
                      ? "𝕏 Abrir X (Pega con Ctrl+V)"
                      : "𝕏 Compartir en X"}
              </button>
              <button
                type="button"
                className={style.btnShareCopy}
                onClick={handleCopyShareText}
              >
                {copiedShare
                  ? "✓ ¡Copiado!"
                  : user?.email
                    ? "📋 Copiar Puntaje"
                    : "🔒 Copiar Puntaje"}
              </button>
            </div>

            {xShareHint && <p className={style.xShareHint}>{xShareHint}</p>}

            <div className={style.modalActions}>
              {activeShareData.isReview ? (
                <button
                  type="button"
                  className={style.btnNewMission}
                  onClick={() => setReviewRecord(null)}
                >
                  ✕ Cerrar
                </button>
              ) : (
                <button
                  type="button"
                  className={style.btnNewMission}
                  onClick={() => {
                    playSfx("reroll", { muted, volume: 0.72 });
                    startNewMission(modeId, targetCount);
                  }}
                >
                  ▶ Siguiente Misión
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL DE RANKING COMPLETO ==================== */}
      {showFullRanking && (
        <div
          className={style.modalBackdrop}
          role="dialog"
          aria-modal="true"
          onClick={() => setShowFullRanking(false)}
        >
          <div className={style.rankingModalCard} onClick={(e) => e.stopPropagation()}>
            <div className={style.rankingModalHeader}>
              <div>
                <h3>
                  🏆 Ranking — {currentMode.label} ({targetCount}{" "}
                  {targetCount === 1 ? "campeón" : "campeones"})
                </h3>
                <p>
                  Ordenado por <strong>Tiempo Efectivo</strong> (Tiempo real + 5s por cada campeón objetivo pasado). Desempate por menor oro.
                </p>
              </div>
              <button
                type="button"
                className={style.btnCloseModal}
                onClick={() => setShowFullRanking(false)}
              >
                ✕
              </button>
            </div>

            {user?.email ? (
              <div className={style.rankingUserSummary}>
                {rankingUserRow ? (
                  <div className={style.rankingUserSummaryRow}>
                    <span>
                      Tu ubicación:{" "}
                      <strong>
                        #{rankingUserRow.rank} de {rankingTotalPlayers}
                      </strong>{" "}
                      · Mejor tiempo efectivo:{" "}
                      <strong>{formatTimer(rankingUserRow.effective_time_ms)}</strong> (
                      {rankingUserRow.missed_count} pasados · {rankingUserRow.attempts_count}{" "}
                      {rankingUserRow.attempts_count === 1 ? "intento" : "intentos"})
                    </span>
                    <button
                      type="button"
                      className={style.btnShareMyRank}
                      onClick={() => handleOpenReviewFromRanking(rankingUserRow)}
                    >
                      📸 Ver / Compartir tarjeta
                    </button>
                  </div>
                ) : (
                  <>Aún no tienes marca registrada en esta misión. ¡Complétala para aparecer aquí!</>
                )}
              </div>
            ) : (
              <div className={style.rankingUserSummary}>
                Inicia sesión para registrar tus mejores marcas y ver tu puesto en el ranking.
              </div>
            )}

            <div className={style.rankingTableWrap}>
              {fullRankingLoading ? (
                <div className={style.rankingEmpty}>Cargando tabla completa...</div>
              ) : fullRankingRows.length === 0 ? (
                <div className={style.rankingEmpty}>
                  Todavía no hay puntajes registrados para esta misión.
                </div>
              ) : (
                <table className={style.rankingTable}>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Jugador</th>
                      <th>T. Efectivo</th>
                      <th>Tiempo</th>
                      <th>Pasados</th>
                      <th>Oro</th>
                      <th>Rolls/s</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fullRankingRows.map((row) => (
                      <tr
                        key={`${row.rank}-${row.display_name}`}
                        className={`${row.is_me ? style.rankingTrMe : ""} ${
                          row.is_me ? style.rankingRowClickable : ""
                        }`}
                        onClick={() => row.is_me && handleOpenReviewFromRanking(row)}
                        title={row.is_me ? "Haz clic para ver o compartir tu tarjeta de récord" : undefined}
                      >
                        <td>
                          {row.rank === 1
                            ? "🥇"
                            : row.rank === 2
                              ? "🥈"
                              : row.rank === 3
                                ? "🥉"
                                : `#${row.rank}`}
                        </td>
                        <td className={style.rankingTdName}>
                          {row.display_name}
                          {row.is_me && <span className={style.youTag}>Tú</span>}
                        </td>
                        <td className={style.rankingTdEff}>
                          {formatTimer(row.effective_time_ms)}
                        </td>
                        <td>{formatTimer(row.time_ms)}</td>
                        <td className={row.missed_count > 0 ? style.metricValMissed : style.metricValBest}>
                          {row.missed_count}
                        </td>
                        <td>🪙 {row.gold_spent}</td>
                        <td>{row.rolls_per_sec}/s</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SkillsTestTFT;
