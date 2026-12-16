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
  $patchHistory,
  loadPatchByVersion,
  loadPatchHistory,
  savePatchNotes,
  deletePatchNotes,
  fetchRiotPatchText,
} from "@stores/tft/patchNotes";
import {
  parsePatchNotesText,
  computeCardTrend,
  inferChangeType,
} from "@utils/tftPatchParser";
import PatchNotesViewer from "@components/TFT/PatchNotesViewer.jsx";
import PatchInfografiaGenerator from "@components/TFT/PatchInfografiaGenerator.jsx";
import style from "./css/AdminTFTParches.module.css";

const todayISO = () => new Date().toISOString().slice(0, 10);

const createEmptyPatch = (setNum = setNumberLatest || "19") => ({
  id: 0,
  version: "",
  set_number: String(setNum),
  tipo: "parche",
  titulo: "",
  resumen_intro: "",
  video_youtube: "",
  fuente_url: "",
  fecha_publicacion: todayISO(),
  publicado: true,
  es_actual: true,
  cards: [],
});

const createEmptyChange = (categoria = "campeon") => ({
  subtipo:
    categoria === "campeon"
      ? "habilidad"
      : categoria === "rasgo"
        ? "rango"
        : categoria === "sistema"
          ? "general"
          : "descripcion",
  etiqueta: "",
  antes: "",
  despues: "",
  tipo_cambio: "ajuste",
});

const AdminTFTParches = () => {
  const history = useStore($patchHistory) || [];
  const allChampions = useStore(dataTFTChampions) || [];
  const allTraits = useStore(dataTFTTraits) || [];
  const allItems = useStore(dataTFTAllItems) || [];
  const allAugments = useStore(dataTFTAllAugments) || [];

  const [form, setForm] = useState(() => createEmptyPatch());
  const [rawImportText, setRawImportText] = useState("");
  const [riotUrlInput, setRiotUrlInput] = useState("");
  const [importCategoryMode, setImportCategoryMode] = useState("auto");
  const [isFetchingRiot, setIsFetchingRiot] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState({ type: "", text: "" });
  const [viewMode, setViewMode] = useState("editor"); // editor | preview | infografia

  // Estado para agregar una card manual
  const [newCardCategory, setNewCardCategory] = useState("campeon");
  const [newCardEntityApi, setNewCardEntityApi] = useState("");
  const [newCardCustomName, setNewCardCustomName] = useState("");

  useEffect(() => {
    let mounted = true;
    (async () => {
      const list = await loadPatchHistory({ includeDrafts: true });
      // Auto-cargar el parche actual al abrir el panel para que Vista Previa e Infografía 1:1 funcionen de inmediato
      if (mounted && Array.isArray(list) && list.length > 0) {
        const defaultItem = list.find((p) => p.es_actual) || list[0];
        if (defaultItem?.version) {
          const res = await loadPatchByVersion(defaultItem.version, { includeDrafts: true });
          if (mounted && res?.patch) {
            setForm({
              ...createEmptyPatch(res.patch.set_number),
              ...res.patch,
              cards: Array.isArray(res.patch.cards) ? res.patch.cards : [],
            });
            setRiotUrlInput(res.patch.fuente_url || "");
          }
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (form.set_number) {
      ensureSetDataLoaded(form.set_number);
    }
  }, [form.set_number]);

  // Helper de deduplicación priorizando el set actual
  const dedupeByApiName = (list = [], targetSet = "") => {
    const map = new Map();
    const sorted = [...list].sort((a, b) => {
      const aMatch = String(a?.tft_set || "") === String(targetSet) ? 0 : 1;
      const bMatch = String(b?.tft_set || "") === String(targetSet) ? 0 : 1;
      return aMatch - bMatch;
    });
    for (const item of sorted) {
      if (!item?.apiName || !item?.name) continue;
      if (!map.has(item.apiName)) {
        map.set(item.apiName, item);
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      (a.name || "").localeCompare(b.name || "")
    );
  };

  // Filtrar catálogos por el set del parche (sin duplicados)
  const setChampions = useMemo(
    () =>
      dedupeByApiName(
        allChampions.filter(
          (c) => !c.tft_set || String(c.tft_set) === String(form.set_number)
        ),
        form.set_number
      ),
    [allChampions, form.set_number]
  );

  const setTraits = useMemo(
    () =>
      dedupeByApiName(
        allTraits.filter(
          (t) => !t.tft_set || String(t.tft_set) === String(form.set_number)
        ),
        form.set_number
      ),
    [allTraits, form.set_number]
  );

  // Para ítems: incluir también artefactos/radiantes/ítems compartidos aunque vengan de otro tft_set,
  // y deduplicar por apiName + etiqueta clara (Artefacto / Radiante / Soporte)
  const setItems = useMemo(() => {
    const filtered = allItems.filter((i) => {
      if (!i?.apiName || !i?.name) return false;
      const api = String(i.apiName);
      const isSharedOrArtifact =
        !i.tft_set ||
        String(i.tft_set) === String(form.set_number) ||
        /Artifact|Ornn|Radiant|Support/i.test(api) ||
        /^TFT_Item_/i.test(api);
      return isSharedOrArtifact;
    });

    const dedupedApi = dedupeByApiName(filtered, form.set_number);

    // Contar nombres repetidos para distinguir variantes (ej. Radiante / Artefacto) y eliminar duplicados exactos
    const nameCounts = new Map();
    dedupedApi.forEach((i) => {
      const k = (i.name || "").trim().toLowerCase();
      nameCounts.set(k, (nameCounts.get(k) || 0) + 1);
    });

    const seenLabels = new Set();
    const result = [];
    for (const item of dedupedApi) {
      const api = String(item.apiName || "");
      const baseName = (item.name || "").trim();
      const isDupName = (nameCounts.get(baseName.toLowerCase()) || 0) > 1;
      let suffix = "";
      if (/Radiant/i.test(api)) suffix = " (Radiante)";
      else if (/Artifact|Ornn/i.test(api)) suffix = " (Artefacto)";
      else if (/Support/i.test(api)) suffix = " (Soporte)";
      else if (isDupName && /Emblem/i.test(api)) suffix = " (Emblema)";

      const displayLabel =
        suffix && !baseName.toLowerCase().includes(suffix.slice(2, -1).toLowerCase())
          ? `${baseName}${suffix}`
          : baseName;

      const labelKey = displayLabel.toLowerCase();
      if (seenLabels.has(labelKey)) continue;
      seenLabels.add(labelKey);

      result.push({
        ...item,
        _selectLabel: displayLabel,
      });
    }

    return result.sort((a, b) =>
      (a._selectLabel || a.name || "").localeCompare(b._selectLabel || b.name || "")
    );
  }, [allItems, form.set_number]);

  const setAugments = useMemo(
    () =>
      dedupeByApiName(
        allAugments.filter(
          (a) => !a.tft_set || String(a.tft_set) === String(form.set_number)
        ),
        form.set_number
      ),
    [allAugments, form.set_number]
  );

  const selectableEntities = useMemo(() => {
    if (newCardCategory === "campeon") return setChampions;
    if (newCardCategory === "rasgo") return setTraits;
    if (newCardCategory === "item") return setItems;
    if (newCardCategory === "aumento") return setAugments;
    return [];
  }, [newCardCategory, setChampions, setTraits, setItems, setAugments]);

  const showStatus = (type, text) => {
    setStatusMsg({ type, text });
  };

  const handleLoadPatch = async (version, targetMode = null) => {
    showStatus("info", `Cargando parche ${version}...`);
    const res = await loadPatchByVersion(version, { includeDrafts: true });
    if (res?.patch) {
      setForm({
        ...createEmptyPatch(res.patch.set_number),
        ...res.patch,
        cards: Array.isArray(res.patch.cards) ? res.patch.cards : [],
      });
      setRiotUrlInput(res.patch.fuente_url || "");
      if (targetMode) setViewMode(targetMode);
      showStatus("success", `Parche ${version} cargado.`);
    } else {
      showStatus("error", `No se pudo cargar el parche ${version}.`);
    }
  };

  const handleNewPatch = () => {
    setForm(createEmptyPatch(setNumberLatest || "19"));
    setRawImportText("");
    setRiotUrlInput("");
    setViewMode("editor");
    showStatus("info", "Nuevo parche / hotfix listo para completar.");
  };

  const handleFetchFromRiot = async () => {
    const target = riotUrlInput.trim();
    if (!target) {
      showStatus("error", "Pega una URL oficial de teamfighttactics.leagueoflegends.com.");
      return;
    }
    setIsFetchingRiot(true);
    showStatus("info", "Extrayendo notas desde la web oficial de Riot...");
    try {
      const data = await fetchRiotPatchText(target);
      setRawImportText(data.text || "");
      setForm((prev) => ({
        ...prev,
        fuente_url: target,
        titulo: prev.titulo || data.title || prev.titulo,
      }));
      showStatus(
        "success",
        `Se extrajeron ${data.lines_count || 0} líneas. Revisa el texto y haz clic en "Analizar y Generar Cards".`
      );
    } catch (err) {
      showStatus("error", err?.message || "No se pudo extraer texto de Riot.");
    } finally {
      setIsFetchingRiot(false);
    }
  };

  const handleParseText = (replaceExisting = false) => {
    if (!rawImportText.trim()) {
      showStatus("error", "Pega primero el texto de los cambios de balance.");
      return;
    }

    const parsedCards = parsePatchNotesText(rawImportText, {
      champions: setChampions.length > 0 ? setChampions : allChampions,
      traits: setTraits.length > 0 ? setTraits : allTraits,
      items: setItems.length > 0 ? setItems : allItems,
      augments: setAugments.length > 0 ? setAugments : allAugments,
      forcedCategory: importCategoryMode,
    });

    if (parsedCards.length === 0) {
      showStatus("error", "No se detectaron cambios en el texto pegado.");
      return;
    }

    setForm((prev) => {
      if (replaceExisting || prev.cards.length === 0) {
        return { ...prev, cards: parsedCards };
      }

      // Fusionar con cards existentes agrupando misma entidad
      const merged = prev.cards.map((c) => ({ ...c, cambios: [...(c.cambios || [])] }));
      parsedCards.forEach((incoming) => {
        const idx = merged.findIndex(
          (c) =>
            c.categoria === incoming.categoria &&
            ((c.entidad_api_name && c.entidad_api_name === incoming.entidad_api_name) ||
              c.entidad_nombre.toLowerCase() === incoming.entidad_nombre.toLowerCase())
        );
        if (idx >= 0) {
          merged[idx].cambios.push(...incoming.cambios);
          merged[idx].tendencia = computeCardTrend(merged[idx].cambios);
        } else {
          merged.push(incoming);
        }
      });

      return {
        ...prev,
        cards: merged.map((c, idx) => ({ ...c, orden: idx })),
      };
    });

    showStatus(
      "success",
      `Se generaron ${parsedCards.length} cards agrupadas automáticamente. Revisa o edita cualquier detalle antes de guardar.`
    );
  };

  const handleAddManualCard = () => {
    let apiName = newCardEntityApi;
    let displayName = newCardCustomName.trim();

    if (apiName && selectableEntities.length > 0) {
      const found = selectableEntities.find((e) => e.apiName === apiName);
      if (found) {
        displayName = displayName || found.name;
      }
    }

    if (!displayName) {
      showStatus("error", "Selecciona una entidad del catálogo o escribe un nombre.");
      return;
    }

    const newCard = {
      categoria: newCardCategory,
      entidad_api_name: apiName,
      entidad_nombre: displayName,
      tendencia: "ajuste",
      cambios: [createEmptyChange(newCardCategory)],
      comentario_jupeson: "",
      orden: form.cards.length,
    };

    setForm((prev) => ({
      ...prev,
      cards: [...prev.cards, newCard],
    }));
    setNewCardEntityApi("");
    setNewCardCustomName("");
  };

  const updateCard = (cardIdx, patchObj) => {
    setForm((prev) => {
      const next = [...prev.cards];
      next[cardIdx] = { ...next[cardIdx], ...patchObj };
      return { ...prev, cards: next };
    });
  };

  const removeCard = (cardIdx) => {
    setForm((prev) => ({
      ...prev,
      cards: prev.cards
        .filter((_, idx) => idx !== cardIdx)
        .map((c, idx) => ({ ...c, orden: idx })),
    }));
  };

  const moveCard = (cardIdx, dir) => {
    const targetIdx = cardIdx + dir;
    if (targetIdx < 0 || targetIdx >= form.cards.length) return;
    setForm((prev) => {
      const next = [...prev.cards];
      const temp = next[cardIdx];
      next[cardIdx] = next[targetIdx];
      next[targetIdx] = temp;
      return {
        ...prev,
        cards: next.map((c, idx) => ({ ...c, orden: idx })),
      };
    });
  };

  const updateChangeRow = (cardIdx, changeIdx, patchObj) => {
    setForm((prev) => {
      const nextCards = [...prev.cards];
      const card = { ...nextCards[cardIdx] };
      const nextChanges = [...(card.cambios || [])];
      const updated = { ...nextChanges[changeIdx], ...patchObj };

      // Auto-recalcular tipo_cambio si modificó etiqueta/antes/despues sin forzar tipo_cambio
      if (!("tipo_cambio" in patchObj)) {
        updated.tipo_cambio = inferChangeType(updated.etiqueta, updated.antes, updated.despues);
      }
      nextChanges[changeIdx] = updated;
      card.cambios = nextChanges;
      card.tendencia = computeCardTrend(nextChanges);
      nextCards[cardIdx] = card;
      return { ...prev, cards: nextCards };
    });
  };

  const addChangeRow = (cardIdx) => {
    setForm((prev) => {
      const nextCards = [...prev.cards];
      const card = { ...nextCards[cardIdx] };
      card.cambios = [...(card.cambios || []), createEmptyChange(card.categoria)];
      nextCards[cardIdx] = card;
      return { ...prev, cards: nextCards };
    });
  };

  const removeChangeRow = (cardIdx, changeIdx) => {
    setForm((prev) => {
      const nextCards = [...prev.cards];
      const card = { ...nextCards[cardIdx] };
      card.cambios = (card.cambios || []).filter((_, i) => i !== changeIdx);
      card.tendencia = computeCardTrend(card.cambios);
      nextCards[cardIdx] = card;
      return { ...prev, cards: nextCards };
    });
  };

  const handleSave = async () => {
    if (!form.version.trim()) {
      showStatus("error", "Debes indicar la versión (ej: 19.1, 19.1b, 19.2).");
      return;
    }

    setIsSaving(true);
    showStatus("info", `Guardando parche ${form.version}...`);
    try {
      const res = await savePatchNotes({
        ...form,
        version: form.version.trim(),
        cards: form.cards.map((c, idx) => ({ ...c, orden: idx })),
      });
      if (res?.patch) {
        setForm({
          ...createEmptyPatch(res.patch.set_number),
          ...res.patch,
          cards: Array.isArray(res.patch.cards) ? res.patch.cards : [],
        });
      }
      showStatus(
        "success",
        `✅ Parche ${form.version} guardado y publicado. Ya está visible en /tft/patch.`
      );
    } catch (err) {
      showStatus("error", err?.message || "Error al guardar el parche.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeletePatch = async (item) => {
    if (
      typeof window !== "undefined" &&
      !window.confirm(`¿Eliminar el parche ${item.version} y todas sus cards del historial?`)
    ) {
      return;
    }
    try {
      await deletePatchNotes(item.id);
      if (form.id === item.id) {
        handleNewPatch();
      }
      showStatus("success", `Parche ${item.version} eliminado del historial.`);
    } catch (err) {
      showStatus("error", err?.message || "No se pudo eliminar el parche.");
    }
  };

  return (
    <div className={style.adminContainer}>
      <header className={style.topHeader}>
        <div>
          <h2 className={style.pageTitle}>Notas de Parche & Hotfixes TFT</h2>
          <p className={style.pageSubtitle}>
            Importa cambios desde texto oficial de Riot (ES/EN) o URL, agrupa buffs/nerfs por entidad y mantén el historial en /tft/patch.
          </p>
        </div>

        <div className={style.topActions}>
          <button
            type="button"
            className={style.btnSecondary}
            onClick={() => setViewMode((m) => (m === "preview" ? "editor" : "preview"))}
          >
            {viewMode === "preview" ? "✏️ Volver al Editor" : "👁️ Vista Previa"}
          </button>
          <button
            type="button"
            className={style.btnSecondary}
            onClick={() => setViewMode((m) => (m === "infografia" ? "editor" : "infografia"))}
          >
            {viewMode === "infografia" ? "✏️ Volver al Editor" : "📸 Infografía 1:1"}
          </button>
          <button type="button" className={style.btnSecondary} onClick={handleNewPatch}>
            + Nuevo Parche / Hotfix
          </button>
          <button
            type="button"
            className={style.btnPrimary}
            onClick={handleSave}
            disabled={isSaving}
          >
            {isSaving ? "Guardando..." : "💾 Guardar y Publicar"}
          </button>
        </div>
      </header>

      {statusMsg.text && (
        <div className={`${style.statusBanner} ${style[`status_${statusMsg.type || "info"}`]}`}>
          {statusMsg.text}
        </div>
      )}

      {/* Historial de Parches Existentes */}
      <section className={style.panelBlock}>
        <div className={style.blockHeaderRow}>
          <h3 className={style.blockTitle}>📜 Historial Guardado ({history.length})</h3>
        </div>
        {history.length === 0 ? (
          <p className={style.mutedText}>
            Aún no hay parches guardados en la base de datos. Crea el primero abajo.
          </p>
        ) : (
          <div className={style.historyGrid}>
            {history.map((item) => (
              <div
                key={item.id}
                className={`${style.historyCard} ${form.id === item.id ? style.historyCardActive : ""}`}
              >
                <div className={style.historyCardTop}>
                  <strong>{item.version}</strong>
                  <span className={style.badgeMini}>
                    {item.tipo === "hotfix" ? "🔥 Hotfix" : "Parche"}
                  </span>
                  {item.es_actual && <span className={style.badgeActual}>ACTUAL</span>}
                  {!item.publicado && <span className={style.badgeDraft}>BORRADOR</span>}
                </div>
                <div className={style.historyCardMeta}>
                  Set {item.set_number} · {item.stats?.total || 0} cards (▲
                  {item.stats?.buffs || 0} / ▼{item.stats?.nerfs || 0})
                </div>
                <div className={style.historyCardActions}>
                  <button
                    type="button"
                    className={style.btnTiny}
                    onClick={() => handleLoadPatch(item.version, "editor")}
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    className={style.btnTiny}
                    onClick={() => handleLoadPatch(item.version, "infografia")}
                  >
                    📸 Infografía
                  </button>
                  <button
                    type="button"
                    className={style.btnTinyDanger}
                    onClick={() => handleDeletePatch(item)}
                  >
                    Eliminar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {viewMode === "preview" ? (
        <section className={style.panelBlock}>
          <h3 className={style.blockTitle}>👁️ Vista Previa en /tft/patch</h3>
          <PatchNotesViewer previewPatch={form} />
        </section>
      ) : viewMode === "infografia" ? (
        <section className={style.panelBlock}>
          <h3 className={style.blockTitle}>📸 Generador de Infografía 1:1 (Redes Sociales)</h3>
          <PatchInfografiaGenerator patch={form} />
        </section>
      ) : (
        <>
          {/* 1. Datos Generales del Parche */}
          <section className={style.panelBlock}>
            <h3 className={style.blockTitle}>1. Datos del Parche / Hotfix</h3>
            <div className={style.metaGrid}>
              <label className={style.field}>
                <span>Versión *</span>
                <input
                  type="text"
                  placeholder="Ej: 19.1, 19.1b, 19.2"
                  value={form.version}
                  onChange={(e) => setForm({ ...form, version: e.target.value })}
                />
              </label>

              <label className={style.field}>
                <span>Set</span>
                <input
                  type="text"
                  placeholder="19"
                  value={form.set_number}
                  onChange={(e) => setForm({ ...form, set_number: e.target.value })}
                />
              </label>

              <label className={style.field}>
                <span>Tipo</span>
                <select
                  value={form.tipo}
                  onChange={(e) => setForm({ ...form, tipo: e.target.value })}
                >
                  <option value="parche">Parche Principal (cada 2 semanas)</option>
                  <option value="hotfix">Hotfix (19.1b, 19.1c...)</option>
                </select>
              </label>

              <label className={style.field}>
                <span>Fecha de Publicación</span>
                <input
                  type="date"
                  value={form.fecha_publicacion || ""}
                  onChange={(e) => setForm({ ...form, fecha_publicacion: e.target.value })}
                />
              </label>

              <label className={`${style.field} ${style.span2}`}>
                <span>Título (opcional, se autogenera si queda vacío)</span>
                <input
                  type="text"
                  placeholder="TFT Patch 19.1b: Hotfix de Balance"
                  value={form.titulo}
                  onChange={(e) => setForm({ ...form, titulo: e.target.value })}
                />
              </label>

              <label className={`${style.field} ${style.span2}`}>
                <span>Video / Playlist de YouTube (opcional)</span>
                <input
                  type="url"
                  placeholder="https://www.youtube.com/watch?v=... o playlist"
                  value={form.video_youtube}
                  onChange={(e) => setForm({ ...form, video_youtube: e.target.value })}
                />
              </label>

              <label className={`${style.field} ${style.span4}`}>
                <span>Introducción de Jupeson (opcional)</span>
                <textarea
                  rows={3}
                  placeholder="Resumen rápido del enfoque de este parche o hotfix..."
                  value={form.resumen_intro}
                  onChange={(e) => setForm({ ...form, resumen_intro: e.target.value })}
                />
              </label>
            </div>

            <div className={style.checkboxRow}>
              <label className={style.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={Boolean(form.es_actual)}
                  onChange={(e) => setForm({ ...form, es_actual: e.target.checked })}
                />
                <span>Marcar como Parche Actual (por defecto en /tft/patch)</span>
              </label>

              <label className={style.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={Boolean(form.publicado)}
                  onChange={(e) => setForm({ ...form, publicado: e.target.checked })}
                />
                <span>Publicado (visible al público)</span>
              </label>
            </div>
          </section>

          {/* 2. Importador Semi-Automático */}
          <section className={style.panelBlock}>
            <h3 className={style.blockTitle}>2. Importador Semi-Automático (Riot ES / EN)</h3>
            <p className={style.mutedText}>
              Pega la URL de Riot o escribe/pega con jerarquía de guiones:{" "}
              <code>-Entidad</code>, <code>--Cambio</code>, <code>---Subcambio</code> (ej.{" "}
              <code>-Arcanista</code> / <code>--PH con 6: 30% → 35%</code>). También soporta texto copiado directo de Riot sin viñetas.
            </p>

            <div className={style.riotUrlRow}>
              <input
                type="url"
                placeholder="https://teamfighttactics.leagueoflegends.com/es-mx/news/game-updates/..."
                value={riotUrlInput}
                onChange={(e) => setRiotUrlInput(e.target.value)}
                className={style.riotUrlInput}
              />
              <button
                type="button"
                className={style.btnSecondary}
                onClick={handleFetchFromRiot}
                disabled={isFetchingRiot}
              >
                {isFetchingRiot ? "Extrayendo..." : "🌐 Traer desde Riot"}
              </button>
            </div>

            <textarea
              rows={8}
              className={style.importTextarea}
              placeholder={
                "Pega aquí las notas de balance...\nEjemplo:\n• Collab: Reward value lowered on Stage 3/4/5\n• Ahri Foxfire Damage: 28/42 AP → 27/40\n• Yone % Strikes on Primary Target: 50% → 60%\n• Yone Primary Target Damage: 185/280 AD/AP → 200/300 AD/AP\n• Sona Total Mana: 220 → 240"
              }
              value={rawImportText}
              onChange={(e) => setRawImportText(e.target.value)}
            />

            <div className={style.importActions}>
              <select
                value={importCategoryMode}
                onChange={(e) => setImportCategoryMode(e.target.value)}
                className={style.riotUrlInput}
                style={{ maxWidth: "230px" }}
                title="Elige Automática o fuerza una categoría si estás pegando solo una sección (ej. solo Rasgos o solo Aumentos)"
              >
                <option value="auto">✨ Categoría: Automática</option>
                <option value="campeon">⚔️ Forzar: Campeones</option>
                <option value="rasgo">🛡️ Forzar: Rasgos</option>
                <option value="item">🗡️ Forzar: Objetos / Artefactos</option>
                <option value="aumento">💠 Forzar: Aumentos</option>
                <option value="sistema">⚙️ Forzar: Sistema</option>
              </select>

              <button
                type="button"
                className={style.btnPrimary}
                onClick={() => handleParseText(false)}
              >
                ⚡ Analizar y Agregar Cards
              </button>
              <button
                type="button"
                className={style.btnSecondary}
                onClick={() => handleParseText(true)}
              >
                🔄 Reemplazar Cards con este Texto
              </button>
            </div>
          </section>

          {/* 3. Editor Visual de Cards */}
          <section className={style.panelBlock}>
            <div className={style.blockHeaderRow}>
              <h3 className={style.blockTitle}>
                3. Cards de Cambios ({form.cards.length})
              </h3>
            </div>

            {/* Agregar Card Manual */}
            <div className={style.addManualRow}>
              <select
                value={newCardCategory}
                onChange={(e) => {
                  setNewCardCategory(e.target.value);
                  setNewCardEntityApi("");
                }}
              >
                <option value="campeon">Campeón</option>
                <option value="rasgo">Rasgo</option>
                <option value="item">Ítem</option>
                <option value="aumento">Aumento</option>
                <option value="sistema">Sistema</option>
              </select>

              {selectableEntities.length > 0 && (
                <select
                  value={newCardEntityApi}
                  onChange={(e) => setNewCardEntityApi(e.target.value)}
                >
                  <option value="">-- Elegir del Set {form.set_number} --</option>
                  {selectableEntities.map((ent) => (
                    <option key={ent.apiName} value={ent.apiName}>
                      {ent._selectLabel || ent.name}
                    </option>
                  ))}
                </select>
              )}

              <input
                type="text"
                placeholder="O nombre manual (si es nuevo / eliminado)"
                value={newCardCustomName}
                onChange={(e) => setNewCardCustomName(e.target.value)}
              />

              <button
                type="button"
                className={style.btnSecondary}
                onClick={handleAddManualCard}
              >
                + Agregar Card
              </button>
            </div>

            {/* Lista de Cards Editables */}
            <div className={style.cardsEditorList}>
              {form.cards.map((card, cardIdx) => (
                <div key={cardIdx} className={style.cardEditorItem}>
                  <div className={style.cardEditorHeader}>
                    <div className={style.cardEditorTitleFields}>
                      <select
                        value={card.categoria}
                        onChange={(e) => updateCard(cardIdx, { categoria: e.target.value })}
                      >
                        <option value="campeon">Campeón</option>
                        <option value="rasgo">Rasgo</option>
                        <option value="item">Ítem</option>
                        <option value="aumento">Aumento</option>
                        <option value="sistema">Sistema</option>
                      </select>

                      <input
                        type="text"
                        value={card.entidad_nombre}
                        onChange={(e) =>
                          updateCard(cardIdx, { entidad_nombre: e.target.value })
                        }
                        placeholder="Nombre de la entidad"
                        className={style.entityNameInput}
                      />

                      <select
                        value={card.tendencia}
                        onChange={(e) => updateCard(cardIdx, { tendencia: e.target.value })}
                        className={style[`select_${card.tendencia}`]}
                      >
                        <option value="buff">▲ BUFF</option>
                        <option value="nerf">▼ NERF</option>
                        <option value="ajuste">◆ AJUSTE</option>
                        <option value="nuevo">★ NUEVO</option>
                        <option value="eliminado">✕ ELIMINADO</option>
                      </select>
                    </div>

                    <div className={style.cardOrderButtons}>
                      <button
                        type="button"
                        className={style.btnTiny}
                        onClick={() => moveCard(cardIdx, -1)}
                        disabled={cardIdx === 0}
                        title="Subir"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className={style.btnTiny}
                        onClick={() => moveCard(cardIdx, 1)}
                        disabled={cardIdx === form.cards.length - 1}
                        title="Bajar"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className={style.btnTinyDanger}
                        onClick={() => removeCard(cardIdx)}
                        title="Eliminar card"
                      >
                        ✕
                      </button>
                    </div>
                  </div>

                  {/* Filas de cambios dentro de la card */}
                  <div className={style.changeRowsEditor}>
                    {(card.cambios || []).map((ch, chIdx) => (
                      <div key={chIdx} className={style.changeRowEditor}>
                        <select
                          value={ch.subtipo || "habilidad"}
                          onChange={(e) =>
                            updateChangeRow(cardIdx, chIdx, { subtipo: e.target.value })
                          }
                        >
                          <option value="habilidad">Habilidad</option>
                          <option value="estadistica">Estadística</option>
                          <option value="rol">Rol</option>
                          <option value="rango">Rango / Sinergia</option>
                          <option value="descripcion">Descripción</option>
                          <option value="general">General</option>
                        </select>

                        <input
                          type="text"
                          value={ch.etiqueta || ""}
                          onChange={(e) =>
                            updateChangeRow(cardIdx, chIdx, { etiqueta: e.target.value })
                          }
                          placeholder="Etiqueta (ej: Daño de Habilidad, Maná Total...)"
                        />

                        <input
                          type="text"
                          value={ch.antes || ""}
                          onChange={(e) =>
                            updateChangeRow(cardIdx, chIdx, { antes: e.target.value })
                          }
                          placeholder="Antes (ej: 28/42 AP)"
                        />

                        <input
                          type="text"
                          value={ch.despues || ""}
                          onChange={(e) =>
                            updateChangeRow(cardIdx, chIdx, { despues: e.target.value })
                          }
                          placeholder="Después (ej: 27/40 AP)"
                        />

                        <select
                          value={ch.tipo_cambio || "ajuste"}
                          onChange={(e) =>
                            updateChangeRow(cardIdx, chIdx, { tipo_cambio: e.target.value })
                          }
                        >
                          <option value="buff">▲ Buff</option>
                          <option value="nerf">▼ Nerf</option>
                          <option value="ajuste">◆ Ajuste</option>
                          <option value="nuevo">★ Nuevo</option>
                          <option value="eliminado">✕ Elim.</option>
                        </select>

                        <button
                          type="button"
                          className={style.btnTinyDanger}
                          onClick={() => removeChangeRow(cardIdx, chIdx)}
                          title="Quitar cambio"
                        >
                          ✕
                        </button>
                      </div>
                    ))}

                    <button
                      type="button"
                      className={style.btnAddChange}
                      onClick={() => addChangeRow(cardIdx)}
                    >
                      + Añadir otro cambio a {card.entidad_nombre || "esta card"}
                    </button>
                  </div>

                  {/* Opinión opcional de Jupeson */}
                  <input
                    type="text"
                    value={card.comentario_jupeson || ""}
                    onChange={(e) =>
                      updateCard(cardIdx, { comentario_jupeson: e.target.value })
                    }
                    placeholder="💡 Opinión de Jupeson para esta card (opcional)..."
                    className={style.jupesonInput}
                  />
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
};

export default AdminTFTParches;
