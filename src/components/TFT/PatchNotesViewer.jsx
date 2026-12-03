import { useEffect, useMemo, useState } from "react";
import { useStore } from "@nanostores/react";
import {
  dataTFTChampions,
  dataTFTTraits,
  dataTFTAllItems,
  dataTFTAllAugments,
  ensureSetDataLoaded,
  setNumberLatest,
} from "@stores/dataTFT";
import {
  $activePatch,
  $patchHistory,
  $patchLoading,
  $patchError,
  loadPatchByVersion,
} from "@stores/tft/patchNotes";
import { getLocalTftImage } from "@utils/images";
import Youtube from "@components/youtube/Youtube.jsx";
import style from "./css/PatchNotesViewer.module.css";

const CATEGORY_LABELS = {
  all: "Todos",
  campeon: "Campeones",
  rasgo: "Rasgos",
  item: "Ítems",
  aumento: "Aumentos",
  sistema: "Sistema",
};

const CATEGORY_SINGULAR_LABELS = {
  campeon: "Campeón",
  rasgo: "Rasgo",
  item: "Ítem",
  aumento: "Aumento",
  sistema: "Sistema",
};

const TREND_META = {
  buff: { label: "BUFF", icon: "▲" },
  nerf: { label: "NERF", icon: "▼" },
  ajuste: { label: "AJUSTE", icon: "◆" },
  nuevo: { label: "NUEVO", icon: "★" },
  eliminado: { label: "ELIMINADO", icon: "✕" },
};

const SUBTYPE_LABELS = {
  habilidad: "Habilidad",
  estadistica: "Estadísticas",
  rol: "Rol",
  rango: "Rangos / Sinergia",
  descripcion: "Efecto / Descripción",
  general: "General",
};

const COST_COLORS = {
  1: "#9ca3af",
  2: "#22c55e",
  3: "#3b82f6",
  4: "#a855f7",
  5: "#f59e0b",
  6: "#f59e0b",
  7: "#ec4899",
};

const formatDateEs = (dateStr) => {
  if (!dateStr) return "";
  try {
    const [y, m, d] = String(dateStr).slice(0, 10).split("-").map(Number);
    if (!y || !m || !d) return dateStr;
    const date = new Date(y, m - 1, d);
    return date.toLocaleDateString("es-ES", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return dateStr;
  }
};

const resolveEntityVisuals = (card, setNum, catalogs) => {
  const { champions, traits, items, augments } = catalogs;
  const api = card.entidad_api_name || "";
  const normName = (card.entidad_nombre || "").toLowerCase().trim();

  if (card.categoria === "campeon") {
    const champ =
      champions.find((c) => c.apiName === api && String(c.tft_set || setNum) === String(setNum)) ||
      champions.find((c) => c.apiName === api) ||
      champions.find((c) => (c.name || "").toLowerCase().trim() === normName);

    const imgSrc = champ?.tileIcon
      ? getLocalTftImage(champ.tileIcon, "champions/tileIcon", setNum)
      : champ?.squareIcon
        ? getLocalTftImage(champ.squareIcon, "champions/squareIcon", setNum)
        : "";

    const rawAbilityIcon = champ?.ability_icon || champ?.ability?.icon || "";
    const abilityIconSrc = rawAbilityIcon
      ? rawAbilityIcon.startsWith("/") || rawAbilityIcon.startsWith("http")
        ? rawAbilityIcon
        : getLocalTftImage(rawAbilityIcon, "champions/habilidad", setNum)
      : champ?.apiName
        ? `/tft/sets/${setNum}/champions/habilidad/${champ.apiName.toLowerCase()}.png`
        : "";

    return {
      imgSrc,
      abilityIconSrc,
      abilityName: champ?.ability_name || champ?.ability?.name || "Habilidad",
      cost: Number(champ?.cost || 0),
      urlSeo: champ?.url_seo ? `/tft/meta-comps-tier-list-teamfight-tactics/${champ.url_seo}` : "",
      isTraitIcon: false,
    };
  }

  if (card.categoria === "rasgo") {
    const trait =
      traits.find((t) => t.apiName === api) ||
      traits.find(
        (t) =>
          (t.name || "").toLowerCase().trim() === normName ||
          (t.name_EN || "").toLowerCase().trim() === normName
      );
    const imgSrc = trait?.icon ? getLocalTftImage(trait.icon, "traits", setNum) : "";
    return {
      imgSrc,
      abilityIconSrc: "",
      abilityName: "",
      cost: 0,
      urlSeo: trait?.url_seo ? `/tft/meta-comps-tier-list-teamfight-tactics/${trait.url_seo}` : "",
      isTraitIcon: true,
    };
  }

  if (card.categoria === "item") {
    const item =
      items.find((i) => i.apiName === api) ||
      items.find(
        (i) =>
          (i.name || "").toLowerCase().trim() === normName ||
          (i.name_EN || "").toLowerCase().trim() === normName
      );
    const imgSrc = item?.icon ? getLocalTftImage(item.icon, "items", setNum) : "";
    return {
      imgSrc,
      abilityIconSrc: "",
      abilityName: "",
      cost: 0,
      urlSeo: item?.url_seo ? `/tft/meta-comps-tier-list-teamfight-tactics/${item.url_seo}` : "",
      isTraitIcon: false,
    };
  }

  if (card.categoria === "aumento") {
    const aug =
      augments.find((a) => a.apiName === api) ||
      augments.find(
        (a) =>
          (a.name || "").toLowerCase().trim() === normName ||
          (a.name_EN || "").toLowerCase().trim() === normName
      );
    const imgSrc = aug?.icon ? getLocalTftImage(aug.icon, "augments/choiceui", setNum) : "";
    return {
      imgSrc,
      abilityIconSrc: "",
      abilityName: "",
      cost: 0,
      urlSeo: "",
      isTraitIcon: false,
    };
  }

  return {
    imgSrc: "",
    abilityIconSrc: "",
    abilityName: "",
    cost: 0,
    urlSeo: "",
    isTraitIcon: false,
  };
};

const PatchChangeCard = ({ card, setNum, catalogs }) => {
  const visuals = resolveEntityVisuals(card, setNum, catalogs);
  const trend = TREND_META[card.tendencia] || TREND_META.ajuste;
  const cambios = Array.isArray(card.cambios) ? card.cambios : [];

  const borderColor =
    card.categoria === "campeon" && visuals.cost > 0
      ? COST_COLORS[visuals.cost] || "#64748b"
      : "rgba(56, 182, 255, 0.45)";

  const renderChangeRow = (change, idx) => {
    const cTrend = TREND_META[change.tipo_cambio] || TREND_META.ajuste;
    const hasArrowValues = Boolean(change.antes || change.despues);

    return (
      <div key={idx} className={style.changeRow}>
        <span
          className={`${style.changeDot} ${style[`dot_${change.tipo_cambio || "ajuste"}`]}`}
          title={cTrend.label}
        >
          {cTrend.icon}
        </span>
        <div className={style.changeContent}>
          <span className={style.changeLabel}>
            {change.etiqueta}
            {hasArrowValues ? ":" : ""}
          </span>
          {hasArrowValues && (
            <span className={style.changeValues}>
              {change.antes && <span className={style.valBefore}>{change.antes}</span>}
              {change.antes && change.despues && <span className={style.valArrow}>→</span>}
              {change.despues && (
                <span
                  className={`${style.valAfter} ${style[`after_${change.tipo_cambio || "ajuste"}`]}`}
                >
                  {change.despues}
                </span>
              )}
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <article className={`${style.card} ${style[`card_${card.tendencia || "ajuste"}`]}`}>
      <div className={style.cardLeftCol}>
        <div className={style.entityInfo}>
          {visuals.imgSrc ? (
            <div
              className={`${style.entityAvatarWrap} ${visuals.isTraitIcon ? style.traitAvatarWrap : ""}`}
              style={{ borderColor }}
            >
              <img
                src={visuals.imgSrc}
                alt={card.entidad_nombre}
                className={`${style.entityAvatar} ${visuals.isTraitIcon ? style.traitAvatar : ""}`}
                loading="lazy"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
            </div>
          ) : (
            <div className={style.entityFallbackIcon}>
              {card.categoria === "sistema" ? "⚙" : card.entidad_nombre?.slice(0, 2).toUpperCase()}
            </div>
          )}

          <div className={style.entityMeta}>
            {visuals.urlSeo ? (
              <a href={visuals.urlSeo} className={style.entityNameLink}>
                {card.entidad_nombre}
              </a>
            ) : (
              <h3 className={style.entityName}>{card.entidad_nombre}</h3>
            )}
            <span className={style.entityCategoryTag}>
              {CATEGORY_SINGULAR_LABELS[card.categoria] || card.categoria}
              {card.categoria === "campeon" && visuals.cost > 0 ? ` · Coste ${visuals.cost}` : ""}
            </span>
          </div>
        </div>

        <span className={`${style.trendBadgeMobile} ${style[`trend_${card.tendencia || "ajuste"}`]}`}>
          <span>{trend.icon}</span>
          <span>{trend.label}</span>
        </span>
      </div>

      <div className={style.cardBody}>
        <div className={style.changesList}>
          {cambios.map((ch, i) => renderChangeRow(ch, i))}
        </div>

        {card.comentario_jupeson && card.comentario_jupeson.trim() !== "" && (
          <div className={style.jupesonNote}>
            <strong>💡 Opinión de Jupeson:</strong> {card.comentario_jupeson}
          </div>
        )}
      </div>

      <span className={`${style.trendBadge} ${style[`trend_${card.tendencia || "ajuste"}`]}`}>
        <span>{trend.icon}</span>
        <span>{trend.label}</span>
      </span>
    </article>
  );
};

const PatchNotesViewer = ({
  initialPatch = null,
  initialHistory = [],
  previewPatch = null,
}) => {
  const storePatch = useStore($activePatch);
  const storeHistory = useStore($patchHistory);
  const isLoading = useStore($patchLoading);
  const errorMsg = useStore($patchError);

  const champions = useStore(dataTFTChampions) || [];
  const traits = useStore(dataTFTTraits) || [];
  const items = useStore(dataTFTAllItems) || [];
  const augments = useStore(dataTFTAllAugments) || [];

  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedTrend, setSelectedTrend] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const isPreview = Boolean(previewPatch);
  const activePatch = isPreview ? previewPatch : storePatch || initialPatch;
  const history = isPreview ? [] : storeHistory.length > 0 ? storeHistory : initialHistory;

  const setNum = String(activePatch?.set_number || setNumberLatest || "19");

  // Asegurar que los datos del set del parche estén cargados para resolver imágenes
  useEffect(() => {
    if (setNum) {
      ensureSetDataLoaded(setNum);
    }
  }, [setNum]);

  // En modo público, refrescar desde la API respetando ?v=... en la URL
  useEffect(() => {
    if (isPreview) return;
    if (typeof window === "undefined") return;

    const urlParams = new URLSearchParams(window.location.search);
    const requestedVersion = urlParams.get("v") || "";
    loadPatchByVersion(requestedVersion);
  }, [isPreview]);

  const handleSelectVersion = async (version) => {
    if (!version || version === activePatch?.version) return;
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("v", version);
      window.history.replaceState({}, "", url.toString());
    }
    setSelectedCategory("all");
    setSelectedTrend("all");
    setSearchQuery("");
    await loadPatchByVersion(version);
  };

  const cards = useMemo(
    () => (Array.isArray(activePatch?.cards) ? activePatch.cards : []),
    [activePatch]
  );

  const summaryCounts = useMemo(() => {
    const counts = { all: cards.length, buff: 0, nerf: 0, ajuste: 0, nuevo: 0, eliminado: 0 };
    cards.forEach((c) => {
      if (counts[c.tendencia] !== undefined) counts[c.tendencia] += 1;
    });
    return counts;
  }, [cards]);

  const categoryCounts = useMemo(() => {
    const counts = { all: cards.length, campeon: 0, rasgo: 0, item: 0, aumento: 0, sistema: 0 };
    cards.forEach((c) => {
      if (counts[c.categoria] !== undefined) counts[c.categoria] += 1;
    });
    return counts;
  }, [cards]);

  const filteredCards = useMemo(() => {
    const CATEGORY_ORDER = {
      campeon: 0,
      rasgo: 1,
      item: 2,
      aumento: 3,
      sistema: 4,
    };
    const TREND_ORDER = {
      nerf: 0,
      buff: 1,
      ajuste: 2,
      nuevo: 3,
      eliminado: 4,
    };

    const q = searchQuery.trim().toLowerCase();
    const matched = cards.filter((card) => {
      if (selectedCategory !== "all" && card.categoria !== selectedCategory) return false;
      if (selectedTrend !== "all") {
        if (selectedTrend === "especiales") {
          if (card.tendencia !== "nuevo" && card.tendencia !== "eliminado") return false;
        } else if (card.tendencia !== selectedTrend) {
          return false;
        }
      }
      if (q) {
        const inName = (card.entidad_nombre || "").toLowerCase().includes(q);
        const inChanges = (card.cambios || []).some(
          (ch) =>
            (ch.etiqueta || "").toLowerCase().includes(q) ||
            (ch.antes || "").toLowerCase().includes(q) ||
            (ch.despues || "").toLowerCase().includes(q)
        );
        const inNote = (card.comentario_jupeson || "").toLowerCase().includes(q);
        if (!inName && !inChanges && !inNote) return false;
      }
      return true;
    });

    // Ordenar: Campeones (Nerf → Buff → otros) → Rasgos (Nerf → Buff) → Ítems (Nerf → Buff) → Aumentos → Sistema
    return matched
      .map((card, idx) => ({ card, idx }))
      .sort((a, b) => {
        const catA = CATEGORY_ORDER[a.card.categoria] ?? 99;
        const catB = CATEGORY_ORDER[b.card.categoria] ?? 99;
        if (catA !== catB) return catA - catB;

        const trendA = TREND_ORDER[a.card.tendencia] ?? 99;
        const trendB = TREND_ORDER[b.card.tendencia] ?? 99;
        if (trendA !== trendB) return trendA - trendB;

        return a.idx - b.idx;
      })
      .map((item) => item.card);
  }, [cards, selectedCategory, selectedTrend, searchQuery]);

  const catalogs = useMemo(
    () => ({ champions, traits, items, augments }),
    [champions, traits, items, augments]
  );

  return (
    <div className={style.viewerWrapper}>
      {/* Barra de Historial de Parches y Hotfixes */}
      {!isPreview && history.length > 0 && (
        <section className={style.historyBar} aria-label="Historial de parches y hotfixes">
          <div className={style.historyHeader}>
            <span className={style.historyTitle}>📜 Historial de Parches y Hotfixes</span>
            <span className={style.historyCount}>{history.length} registros</span>
          </div>
          <div className={style.historyChips}>
            {history.map((item) => {
              const isSelected = activePatch?.version === item.version;
              return (
                <button
                  key={item.id || item.version}
                  type="button"
                  onClick={() => handleSelectVersion(item.version)}
                  className={`${style.historyChip} ${isSelected ? style.historyChipActive : ""}`}
                >
                  <span className={style.historyChipVersion}>{item.version}</span>
                  {item.tipo === "hotfix" && (
                    <span className={style.hotfixTag}>HOTFIX</span>
                  )}
                  {item.es_actual && (
                    <span className={style.currentTag}>ACTUAL</span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Encabezado del Parche Activo */}
      {activePatch ? (
        <>
          <section className={style.patchBanner}>
            <div className={style.patchBannerTop}>
              <div className={style.patchBadgesRow}>
                <span className={style.versionPill}>
                  Parche {activePatch.version}
                </span>
                <span className={style.setPill}>Set {setNum}</span>
                {activePatch.tipo === "hotfix" && (
                  <span className={style.hotfixBannerPill}>🔥 Hotfix</span>
                )}
                {activePatch.fecha_publicacion && (
                  <span className={style.datePill}>
                    📅 {formatDateEs(activePatch.fecha_publicacion)}
                  </span>
                )}
              </div>

              {activePatch.fuente_url && (
                <a
                  href={activePatch.fuente_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={style.sourceLink}
                >
                  Ver notas oficiales ↗
                </a>
              )}
            </div>

            <h2 className={style.patchTitle}>
              {activePatch.titulo || `TFT Patch ${activePatch.version}: Notas del Parche`}
            </h2>

            {activePatch.resumen_intro && (
              <p className={style.patchIntro}>{activePatch.resumen_intro}</p>
            )}
          </section>

          {/* Video de Análisis de YouTube (opcional) */}
          {activePatch.video_youtube && !isPreview && (
            <section className={style.videoSection}>
              <div className={style.videoWrapper}>
                <Youtube src={activePatch.video_youtube} />
              </div>
            </section>
          )}

          {/* Barra de Contadores (Buff/Nerf) + Categorías + Buscador */}
          <section className={style.controlsSection}>
            <div className={style.trendFilters}>
              <button
                type="button"
                className={`${style.trendFilterBtn} ${selectedTrend === "all" ? style.trendFilterActive : ""}`}
                onClick={() => setSelectedTrend("all")}
              >
                Todos <strong>{summaryCounts.all}</strong>
              </button>
              <button
                type="button"
                className={`${style.trendFilterBtn} ${style.filterBuff} ${selectedTrend === "buff" ? style.trendFilterActive : ""}`}
                onClick={() => setSelectedTrend("buff")}
              >
                ▲ Buffs <strong>{summaryCounts.buff}</strong>
              </button>
              <button
                type="button"
                className={`${style.trendFilterBtn} ${style.filterNerf} ${selectedTrend === "nerf" ? style.trendFilterActive : ""}`}
                onClick={() => setSelectedTrend("nerf")}
              >
                ▼ Nerfs <strong>{summaryCounts.nerf}</strong>
              </button>
              <button
                type="button"
                className={`${style.trendFilterBtn} ${style.filterAjuste} ${selectedTrend === "ajuste" ? style.trendFilterActive : ""}`}
                onClick={() => setSelectedTrend("ajuste")}
              >
                ◆ Ajustes <strong>{summaryCounts.ajuste}</strong>
              </button>
              {summaryCounts.nuevo + summaryCounts.eliminado > 0 && (
                <button
                  type="button"
                  className={`${style.trendFilterBtn} ${style.filterEspecial} ${selectedTrend === "especiales" ? style.trendFilterActive : ""}`}
                  onClick={() => setSelectedTrend("especiales")}
                >
                  ★ Nuevos / Elim.{" "}
                  <strong>{summaryCounts.nuevo + summaryCounts.eliminado}</strong>
                </button>
              )}
            </div>

            <div className={style.categoryAndSearchRow}>
              <div className={style.categoryTabs}>
                {Object.keys(CATEGORY_LABELS).map((catKey) => {
                  if (catKey !== "all" && categoryCounts[catKey] === 0) return null;
                  return (
                    <button
                      key={catKey}
                      type="button"
                      className={`${style.categoryTab} ${selectedCategory === catKey ? style.categoryTabActive : ""}`}
                      onClick={() => setSelectedCategory(catKey)}
                    >
                      {CATEGORY_LABELS[catKey]} ({categoryCounts[catKey]})
                    </button>
                  );
                })}
              </div>

              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar campeón, rasgo, ítem..."
                className={style.searchInput}
              />
            </div>
          </section>

          {/* Grid de Cards */}
          {isLoading && !isPreview && (
            <div className={style.loadingState}>Actualizando notas del parche...</div>
          )}

          {filteredCards.length > 0 ? (
            <div className={style.cardsGrid}>
              {filteredCards.map((card, idx) => (
                <PatchChangeCard
                  key={card.id || `${card.categoria}-${card.entidad_api_name || card.entidad_nombre}-${idx}`}
                  card={card}
                  setNum={setNum}
                  catalogs={catalogs}
                />
              ))}
            </div>
          ) : (
            <div className={style.emptyState}>
              No se encontraron cambios con los filtros actuales.
            </div>
          )}
        </>
      ) : (
        <div className={style.emptyState}>
          {isLoading
            ? "Cargando notas del parche..."
            : errorMsg || "Todavía no hay notas de parche publicadas en el historial."}
        </div>
      )}
    </div>
  );
};

export default PatchNotesViewer;
