import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "@nanostores/react";
import {
  dataTFTChampions,
  dataTFTTraits,
  dataTFTAllItems,
  dataTFTAllAugments,
  ensureSetDataLoaded,
  setNumberLatest,
} from "@stores/dataTFT";
import { getLocalTftImage } from "@utils/images";
import { findItemByPatchName } from "@utils/tftPatchParser";
import { CapturarImagen } from "@functions/CapturarImagen";
import style from "./css/PatchInfografiaGenerator.module.css";

const TREND_META = {
  buff: { label: "BUFF", icon: "▲" },
  nerf: { label: "NERF", icon: "▼" },
  ajuste: { label: "AJUSTE", icon: "◆" },
  nuevo: { label: "NUEVO", icon: "★" },
  eliminado: { label: "ELIMINADO", icon: "✕" },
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

const CATEGORY_LABELS = {
  campeon: "Campeón",
  rasgo: "Rasgo",
  item: "Objeto",
  aumento: "Aumento",
  sistema: "Sistema",
};

const resolveVisuals = (card, setNum, catalogs) => {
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
    return {
      imgSrc: trait?.icon ? getLocalTftImage(trait.icon, "traits", setNum) : "",
      abilityIconSrc: "",
      abilityName: "",
      cost: 0,
      isTraitIcon: true,
    };
  }

  if (card.categoria === "item") {
    const item = findItemByPatchName(items, api, card.entidad_nombre || "");
    return {
      imgSrc: item?.icon ? getLocalTftImage(item.icon, "items", setNum) : "",
      abilityIconSrc: "",
      abilityName: "",
      cost: 0,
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
    return {
      imgSrc: aug?.icon ? getLocalTftImage(aug.icon, "augments/choiceui", setNum) : "",
      abilityIconSrc: "",
      abilityName: "",
      cost: 0,
      isTraitIcon: false,
    };
  }

  // Fallback: si una card quedó como "sistema" pero corresponde a un ítem/artefacto conocido (ej. "The Collector (Artifact)")
  const fallbackItem = findItemByPatchName(items, api, card.entidad_nombre || "");
  if (fallbackItem?.icon) {
    return {
      imgSrc: getLocalTftImage(fallbackItem.icon, "items", setNum),
      abilityIconSrc: "",
      abilityName: "",
      cost: 0,
      isTraitIcon: false,
    };
  }

  return { imgSrc: "", abilityIconSrc: "", abilityName: "", cost: 0, isTraitIcon: false };
};

/**
 * Estima la altura real en píxeles de una card lineal dentro del lienzo 1080×1080,
 * contemplando la columna izquierda (avatar 72px + nombre, sin subtítulo extra porque
 * la categoría va en vertical en la franja de color) y la columna derecha de cambios.
 */
const estimateLinearCardHeightPx = (card, density = "balanced") => {
  const cambios = Array.isArray(card.cambios) ? card.cambios : [];
  const isCompact = density === "compact";
  const cardPaddingY = isCompact ? 18 : 22; // padding vertical + bordes
  const avatarH = isCompact ? 64 : 72;
  const nameLen = (card?.entidad_nombre || "").trim().length;
  const nameLines = Math.max(1, Math.ceil(nameLen / 13));
  const leftColHeight = avatarH + 5 + nameLines * 22;
  // Mínimo para que el texto vertical de la categoría (ej. "CAMPEÓN" / "AUMENTO") respire bien
  const minCardHeight = Math.max(isCompact ? 92 : 100, cardPaddingY + leftColHeight);
  const changeGap = isCompact ? 8 : 10;

  // En ~710px de columna central a 22-23px caben ~41-45 caracteres por línea
  const charsPerLine = isCompact ? 45 : 41;
  const singleLineH = isCompact ? 42 : 46;
  const extraLineH = isCompact ? 26 : 28;

  let changesHeight = 0;
  cambios.forEach((ch, idx) => {
    const labelLen = (ch?.etiqueta || "").length;
    const valLen = (ch?.antes || "").length + (ch?.despues || "").length + (ch?.antes && ch?.despues ? 6 : 0);
    const totalLen = labelLen + valLen + 4;
    const lines = Math.max(1, Math.ceil(totalLen / charsPerLine));
    changesHeight += singleLineH + (lines - 1) * extraLineH;
    if (idx > 0) changesHeight += changeGap;
  });

  return Math.max(minCardHeight, cardPaddingY + changesHeight);
};

const paginateCardsIntoSlides = (cards, maxCardsPerSlide, density = "balanced") => {
  if (!Array.isArray(cards) || cards.length === 0) return [];

  // Altura útil real del body en 1080×1080 (~824px libres entre header y footer, dejando margen de seguridad)
  const MAX_BODY_HEIGHT_PX = 810;
  const CARD_GAP_PX = density === "compact" ? 10 : 12;

  const slides = [];
  let current = [];
  let currentHeight = 0;

  for (const card of cards) {
    const cardH = estimateLinearCardHeightPx(card, density);
    const addedHeight = (current.length > 0 ? CARD_GAP_PX : 0) + cardH;

    if (
      current.length > 0 &&
      (current.length >= maxCardsPerSlide || currentHeight + addedHeight > MAX_BODY_HEIGHT_PX)
    ) {
      slides.push(current);
      current = [card];
      currentHeight = cardH;
    } else {
      current.push(card);
      currentHeight += addedHeight;
    }
  }

  if (current.length > 0) {
    slides.push(current);
  }
  return slides;
};

const PatchInfografiaGenerator = ({ patch }) => {
  const allChampions = useStore(dataTFTChampions) || [];
  const allTraits = useStore(dataTFTTraits) || [];
  const allItems = useStore(dataTFTAllItems) || [];
  const allAugments = useStore(dataTFTAllAugments) || [];

  const canvasRef = useRef(null);
  const viewportRef = useRef(null);
  const [previewScale, setPreviewScale] = useState(0.68);

  const [filterMode, setFilterMode] = useState("all"); // all | grouped_by_trend | nerf | buff | ajuste | nuevo | eliminado
  const [density, setDensity] = useState("balanced"); // wide | balanced | compact
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [customSubtitle, setCustomSubtitle] = useState("");
  const [showMovilnet, setShowMovilnet] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState("");

  const setNum = String(patch?.set_number || setNumberLatest || "19");
  const versionLabel = patch?.version || "19.1";
  const isHotfix = patch?.tipo === "hotfix";

  useEffect(() => {
    if (setNum) ensureSetDataLoaded(setNum);
  }, [setNum]);

  // Calcular escala visual automática para que el lienzo 1080×1080 quepa completo sin scroll
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || typeof window === "undefined") return;

    const updateScale = () => {
      const availWidth = el.clientWidth || 720;
      const targetVisualSize = Math.min(availWidth, 760);
      const nextScale = Math.max(0.25, Math.min(1, targetVisualSize / 1080));
      setPreviewScale(nextScale);
    };

    updateScale();
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(updateScale);
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener("resize", updateScale);
    return () => window.removeEventListener("resize", updateScale);
  }, []);

  const rawCards = useMemo(
    () => (Array.isArray(patch?.cards) ? patch.cards : []),
    [patch]
  );

  // Contadores reales para mostrar en el selector únicamente los filtros que existen en este parche
  const filterCounts = useMemo(() => {
    const counts = {
      all: rawCards.length,
      nerf: 0,
      buff: 0,
      ajuste: 0,
      nuevo: 0,
      eliminado: 0,
      campeon: 0,
      rasgo: 0,
      item: 0,
      aumento: 0,
      sistema: 0,
    };
    rawCards.forEach((c) => {
      if (counts[c.tendencia] !== undefined) counts[c.tendencia] += 1;
      if (counts[c.categoria] !== undefined) counts[c.categoria] += 1;
    });
    return counts;
  }, [rawCards]);

  // Si el filtro activo ya no tiene cards (ej. al cambiar de parche), volver a "all"
  useEffect(() => {
    if (
      filterMode !== "all" &&
      filterMode !== "grouped_by_trend" &&
      (filterCounts[filterMode] || 0) === 0
    ) {
      setFilterMode("all");
    }
  }, [filterMode, filterCounts]);

  const sortByCategoryOrder = (list) => {
    const CATEGORY_ORDER = {
      campeon: 0,
      rasgo: 1,
      item: 2,
      aumento: 3,
      sistema: 4,
    };
    return list
      .map((card, idx) => ({ card, idx }))
      .sort((a, b) => {
        const orderA = CATEGORY_ORDER[a.card.categoria] ?? 99;
        const orderB = CATEGORY_ORDER[b.card.categoria] ?? 99;
        if (orderA !== orderB) return orderA - orderB;
        return a.idx - b.idx;
      })
      .map((item) => item.card);
  };

  const slides = useMemo(() => {
    const maxCardsMap = {
      wide: 5,
      balanced: 7,
      compact: 9,
    };
    const maxCards = maxCardsMap[density] || 7;

    // Modo carrusel separado por tipo: Nerfs → Buffs → Ajustes → Nuevos → Eliminados (solo si existen)
    // Dentro de cada tipo, siempre ordenado: Campeones → Rasgos → Ítems → Aumentos → Sistema
    if (filterMode === "grouped_by_trend") {
      const trendGroups = [
        { key: "nerf", label: "NERFS DEL PARCHE", short: "Nerfs" },
        { key: "buff", label: "BUFFS DEL PARCHE", short: "Buffs" },
        { key: "ajuste", label: "AJUSTES DEL PARCHE", short: "Ajustes" },
        { key: "nuevo", label: "NOVEDADES DEL PARCHE", short: "Nuevos" },
        { key: "eliminado", label: "ELIMINADOS DEL PARCHE", short: "Elim." },
      ];

      const resultSlides = [];
      trendGroups.forEach((group) => {
        const groupCards = sortByCategoryOrder(
          rawCards.filter((c) => c.tendencia === group.key)
        );
        if (groupCards.length === 0) return;
        const groupPages = paginateCardsIntoSlides(groupCards, maxCards, density);
        groupPages.forEach((pageCards) => {
          resultSlides.push({
            cards: pageCards,
            subtitle: "",
            trendKey: group.key,
            tabTag: group.short,
          });
        });
      });
      return resultSlides;
    }

    const trendFilters = new Set(["nerf", "buff", "ajuste", "nuevo", "eliminado"]);
    const matched =
      filterMode === "all"
        ? rawCards
        : trendFilters.has(filterMode)
          ? rawCards.filter((c) => c.tendencia === filterMode)
          : rawCards.filter((c) => c.categoria === filterMode);

    const ordered = sortByCategoryOrder(matched);
    const pages = paginateCardsIntoSlides(ordered, maxCards, density);
    const activeTrendKey = trendFilters.has(filterMode) ? filterMode : "";

    return pages.map((pageCards) => ({
      cards: pageCards,
      subtitle: "",
      trendKey: activeTrendKey,
      tabTag: "",
    }));
  }, [rawCards, filterMode, density, isHotfix]);

  useEffect(() => {
    if (activeSlideIdx >= slides.length) {
      setActiveSlideIdx(0);
    }
  }, [slides.length, activeSlideIdx]);

  const catalogs = useMemo(
    () => ({ champions: allChampions, traits: allTraits, items: allItems, augments: allAugments }),
    [allChampions, allTraits, allItems, allAugments]
  );

  const currentSlide = slides[activeSlideIdx] || { cards: [], subtitle: "", trendKey: "", tabTag: "" };
  const currentSlideCards = currentSlide.cards || [];
  const totalSlides = slides.length;
  const defaultSubtitle = currentSlide.subtitle || "";
  const subtitleToRender = customSubtitle.trim() || defaultSubtitle;
  const TREND_TITLE_WORD = {
    nerf: "NERFS",
    buff: "BUFFS",
    ajuste: "AJUSTES",
    nuevo: "NUEVOS",
    eliminado: "ELIMINADOS",
  };
  const headerTrendWord = TREND_TITLE_WORD[currentSlide.trendKey] || "";

  const handleDownloadCurrent = async () => {
    if (!canvasRef.current || totalSlides === 0) return;
    setIsDownloading(true);
    setDownloadProgress(`Descargando lámina ${activeSlideIdx + 1} de ${totalSlides}...`);
    try {
      // Esperar 2 frames para que se quite el scale() del previsualizador antes de capturar a 1:1 real
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const safeVer = versionLabel.replace(/[^a-zA-Z0-9._-]/g, "_");
      const suffix = totalSlides > 1 ? `_${activeSlideIdx + 1}de${totalSlides}` : "";
      await CapturarImagen({
        backgroundRef: canvasRef,
        nombre: `TFT_Parche_${safeVer}${suffix}`,
      });
    } finally {
      setIsDownloading(false);
      setDownloadProgress("");
    }
  };

  const handleDownloadAll = async () => {
    if (!canvasRef.current || totalSlides === 0) return;
    setIsDownloading(true);
    const prevIdx = activeSlideIdx;
    const safeVer = versionLabel.replace(/[^a-zA-Z0-9._-]/g, "_");

    try {
      for (let i = 0; i < totalSlides; i++) {
        setActiveSlideIdx(i);
        setDownloadProgress(`Generando lámina ${i + 1} de ${totalSlides}...`);
        // Dar tiempo a React y al navegador para renderizar la lámina antes de capturar
        await new Promise((r) => setTimeout(r, 350));
        await CapturarImagen({
          backgroundRef: canvasRef,
          nombre: `TFT_Parche_${safeVer}_${i + 1}de${totalSlides}`,
        });
        await new Promise((r) => setTimeout(r, 250));
      }
    } finally {
      setActiveSlideIdx(prevIdx);
      setIsDownloading(false);
      setDownloadProgress("");
    }
  };

  return (
    <div className={style.generatorWrapper}>
      {/* Controles de Configuración */}
      <div className={style.controlsBar}>
        <div className={style.controlsGrid}>
          <label className={style.controlField}>
            <span>Contenido</span>
            <select value={filterMode} onChange={(e) => setFilterMode(e.target.value)}>
              <option value="all">Todo el Parche junto ({filterCounts.all} cards)</option>
              <option value="grouped_by_trend">
                Carrusel separado: Nerfs → Buffs → Ajustes ({filterCounts.all})
              </option>
              {filterCounts.nerf > 0 && (
                <option value="nerf">▼ Solo Nerfs ({filterCounts.nerf})</option>
              )}
              {filterCounts.buff > 0 && (
                <option value="buff">▲ Solo Buffs ({filterCounts.buff})</option>
              )}
              {filterCounts.ajuste > 0 && (
                <option value="ajuste">◆ Solo Ajustes ({filterCounts.ajuste})</option>
              )}
              {filterCounts.nuevo > 0 && (
                <option value="nuevo">★ Solo Nuevos ({filterCounts.nuevo})</option>
              )}
              {filterCounts.eliminado > 0 && (
                <option value="eliminado">✕ Solo Eliminados ({filterCounts.eliminado})</option>
              )}
            </select>
          </label>

          <label className={style.controlField}>
            <span>Densidad por lámina 1:1</span>
            <select value={density} onChange={(e) => setDensity(e.target.value)}>
              <option value="wide">Amplia (máx 5 cards · más aire)</option>
              <option value="balanced">Balanceada (máx 7 cards · recomendado)</option>
              <option value="compact">Compacta (máx 9 cards)</option>
            </select>
          </label>

          <label className={style.controlField}>
            <span>Subtítulo personalizado (opcional)</span>
            <input
              type="text"
              value={customSubtitle}
              onChange={(e) => setCustomSubtitle(e.target.value)}
              placeholder={defaultSubtitle}
            />
          </label>

          <label className={style.checkboxControl}>
            <input
              type="checkbox"
              checked={showMovilnet}
              onChange={(e) => setShowMovilnet(e.target.checked)}
            />
            <span>Mostrar logo Movilnet</span>
          </label>
        </div>

        {/* Navegación de Láminas + Botones de Descarga */}
        <div className={style.slidesAndActionsRow}>
          <div className={style.slideTabs}>
            {slides.map((slideItem, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setActiveSlideIdx(idx)}
                disabled={isDownloading}
                className={`${style.slideTab} ${idx === activeSlideIdx ? style.slideTabActive : ""}`}
              >
                Lámina {idx + 1}/{totalSlides}
                {slideItem.tabTag ? ` · ${slideItem.tabTag}` : ""}
              </button>
            ))}
          </div>

          <div className={style.downloadActions}>
            <button
              type="button"
              className={style.btnDownloadOne}
              onClick={handleDownloadCurrent}
              disabled={isDownloading || totalSlides === 0}
            >
              ⬇️ Descargar Lámina {totalSlides > 0 ? `${activeSlideIdx + 1}/${totalSlides}` : ""}
            </button>
            {totalSlides > 1 && (
              <button
                type="button"
                className={style.btnDownloadAll}
                onClick={handleDownloadAll}
                disabled={isDownloading}
              >
                📦 Descargar Todas ({totalSlides} PNGs)
              </button>
            )}
          </div>
        </div>

        {downloadProgress && <div className={style.progressBanner}>{downloadProgress}</div>}
      </div>

      {/* Vista Previa Escalada 1:1 sin scroll (el nodo interno canvasRef mantiene 1080×1080 exacto) */}
      {totalSlides === 0 ? (
        <div className={style.emptyBox}>
          No hay cards para mostrar en la infografía con el filtro seleccionado.
        </div>
      ) : (
        <div ref={viewportRef} className={style.canvasScrollWrap}>
          <div
            className={style.canvasScaleStage}
            style={{
              width: `${Math.round(1080 * previewScale)}px`,
              height: `${Math.round(1080 * previewScale)}px`,
            }}
          >
            <div
              className={style.canvasScaleInner}
              style={{
                transform: isDownloading ? "none" : `scale(${previewScale})`,
              }}
            >
              {/* LIENZO 1:1 (1080 x 1080) QUE SE CAPTURA A PNG */}
              <div ref={canvasRef} className={style.infografiaCanvas}>
            {/* Decoración de fondo gamer */}
            <div className={style.bgGlowTopLeft} />
            <div className={style.bgGlowBottomRight} />

            {/* HEADER COMPACTO EN 1 SOLA LÍNEA */}
            <header className={style.infoHeader}>
              <div className={style.headerInlineLeft}>
                {isHotfix && <span className={style.eyebrowHotfix}>🔥 HOTFIX</span>}
                <span className={style.headerTitle}>
                  {headerTrendWord ? (
                    <>
                      <span className={style[`headerTrend_${currentSlide.trendKey}`]}>
                        {headerTrendWord}
                      </span>{" "}
                      DEL PARCHE{" "}
                      <span className={style.headerVersionHighlight}>{versionLabel}</span>
                    </>
                  ) : isHotfix ? (
                    <>
                      PARCHE <span className={style.headerVersionHighlight}>{versionLabel}</span>
                    </>
                  ) : (
                    <>
                      NOTAS DEL PARCHE{" "}
                      <span className={style.headerVersionHighlight}>{versionLabel}</span>
                    </>
                  )}
                </span>
                {subtitleToRender && (
                  <span className={style.headerSubtitleInline}>{subtitleToRender}</span>
                )}
              </div>

              <div className={style.headerInlineRight}>
                <span className={style.eyebrowSet}>TFT SET {setNum}</span>
                {totalSlides > 1 && (
                  <div className={style.slideCounterBadge}>
                    <span className={style.slideCounterNum}>{activeSlideIdx + 1}</span>
                    <span className={style.slideCounterSep}>/</span>
                    <span className={style.slideCounterTotal}>{totalSlides}</span>
                  </div>
                )}
              </div>
            </header>

            {/* BODY: CARDS LINEALES DE ANCHO COMPLETO */}
            <main
              className={`${style.infoBody} ${density === "compact" ? style.densityCompact : ""}`}
            >
              {currentSlideCards.map((card, idx) => {
                const visuals = resolveVisuals(card, setNum, catalogs);
                const trend = TREND_META[card.tendencia] || TREND_META.ajuste;
                const cambios = Array.isArray(card.cambios) ? card.cambios : [];

                const borderColor =
                  card.categoria === "campeon" && visuals.cost > 0
                    ? COST_COLORS[visuals.cost] || "#38b6ff"
                    : "rgba(56, 182, 255, 0.55)";

                const trendKey = card.tendencia || "ajuste";
                const categoryText = CATEGORY_LABELS[card.categoria] || card.categoria || "Sistema";

                return (
                  <article
                    key={idx}
                    className={`${style.infoCard} ${style[`infoCard_${trendKey}`]}`}
                  >
                    {/* Franja vertical de color (buff/nerf/ajuste) con el tipo de entidad */}
                    <div className={`${style.infoCategoryStrip} ${style[`strip_${trendKey}`]}`}>
                      <span className={style.infoCategoryStripText}>{categoryText}</span>
                    </div>

                    <div className={style.infoCardInner}>
                      {/* Columna Izquierda: Imagen + Nombre */}
                      <div className={style.infoEntityLeft}>
                        {visuals.imgSrc ? (
                          <div
                            className={`${style.infoAvatarWrap} ${visuals.isTraitIcon ? style.infoTraitWrap : ""}`}
                            style={{ borderColor }}
                          >
                            <img
                              src={visuals.imgSrc}
                              alt={card.entidad_nombre}
                              className={`${style.infoAvatar} ${visuals.isTraitIcon ? style.infoTraitImg : ""}`}
                              crossOrigin="anonymous"
                            />
                          </div>
                        ) : (
                          <div className={style.infoFallbackAvatar}>
                            {card.entidad_nombre?.slice(0, 2).toUpperCase()}
                          </div>
                        )}

                        <div className={style.infoEntityTitles}>
                          <span className={style.infoEntityName}>{card.entidad_nombre}</span>
                        </div>
                      </div>

                      {/* Columna Central: Cambios en texto ancho completo */}
                      <div className={style.infoChangesList}>
                        {cambios.map((ch, cIdx) => {
                          const cTrend = TREND_META[ch.tipo_cambio] || TREND_META.ajuste;
                          const hasValues = Boolean(ch.antes || ch.despues);

                          return (
                            <div key={cIdx} className={style.infoChangeLine}>
                              <span
                                className={`${style.infoChangeArrowIcon} ${style[`txt_${ch.tipo_cambio || "ajuste"}`]}`}
                              >
                                {cTrend.icon}
                              </span>
                              <div className={style.infoChangeContent}>
                                <span className={style.infoChangeLabel}>
                                  {ch.etiqueta}
                                  {hasValues ? ":" : ""}
                                </span>
                                {hasValues && (
                                  <span className={style.infoChangeValues}>
                                    {ch.antes && (
                                      <span className={style.infoValBefore}>{ch.antes}</span>
                                    )}
                                    {ch.antes && ch.despues && (
                                      <span className={style.infoValArrow}>→</span>
                                    )}
                                    {ch.despues && (
                                      <span
                                        className={`${style.infoValAfter} ${style[`after_${ch.tipo_cambio || "ajuste"}`]}`}
                                      >
                                        {ch.despues}
                                      </span>
                                    )}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </article>
                );
              })}
            </main>

            {/* FOOTER DE MARCA */}
            <footer className={style.infoFooter}>
              {showMovilnet && (
                <img
                  src="/tft/assets/logoMovilnet-e-letras-blancas.png"
                  alt="Sponsor"
                  className={style.footerLogo}
                  crossOrigin="anonymous"
                />
              )}
              <img
                src="/tft/assets/Jupeson_LOGO_Sin_Publicidad.png"
                alt="Jupeson"
                className={style.footerLogo}
                crossOrigin="anonymous"
              />
              <img
                src={`/tft/sets/${setNum}/logo2.webp`}
                alt={`TFT Set ${setNum}`}
                className={style.footerLogoSet}
                crossOrigin="anonymous"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
              <img
                src="/web/logoGPHorizontal.webp"
                alt="Guiadeparche.com"
                className={style.footerLogoGP}
                crossOrigin="anonymous"
              />
            </footer>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PatchInfografiaGenerator;
