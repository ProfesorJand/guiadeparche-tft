import { useEffect, useState } from "react";
import { useStore } from "@nanostores/react";
import {
  STREAMERS,
  STREAMERS_LIVE_BTN,
  SHOW_TWITCH_EMBED,
} from "@stores/menuFiltradoAdmin";
import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import { constantesPHP } from "@stores/dataTFT";
import style from "./css/StreamersManager.module.css";

const guardarConstante = async (key, value) => {
  const token = import.meta.env.PUBLIC_TOKEN_META;
  const response = await fetch(constantesPHP, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ key, value }),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} al guardar ${key}`);
  }
  return response.json();
};

const sanitizeList = (list = []) =>
  (Array.isArray(list) ? list : [])
    .filter((s) => s && typeof s.name === "string" && s.name.trim() !== "")
    .map((s) => ({
      name: s.name.trim(),
      platform: s.platform === "kick" ? "kick" : "twitch",
    }));

const StreamersManager = () => {
  const storeFooterStreamers = useStore(STREAMERS);
  const storeLiveBtnStreamers = useStore(STREAMERS_LIVE_BTN);
  const storeShowTwitchEmbed = useStore(SHOW_TWITCH_EMBED);

  const [footerList, setFooterList] = useState(() => sanitizeList(storeFooterStreamers));
  const [liveBtnList, setLiveBtnList] = useState(() => {
    const cleanLive = sanitizeList(storeLiveBtnStreamers);
    return cleanLive.length > 0 ? cleanLive : sanitizeList(storeFooterStreamers);
  });
  const [showTwitchEmbed, setShowTwitchEmbed] = useState(() => Boolean(storeShowTwitchEmbed));

  const [newStreamerName, setNewStreamerName] = useState("");
  const [newStreamerPlatform, setNewStreamerPlatform] = useState("twitch");
  const [addTarget, setAddTarget] = useState("both"); // both | live | footer
  const [isSaving, setIsSaving] = useState(false);

  // Sincronizar si las constantes terminan de cargar después del primer render
  useEffect(() => {
    const cleanFooter = sanitizeList(storeFooterStreamers);
    if (cleanFooter.length > 0 && footerList.length === 0) {
      setFooterList(cleanFooter);
    }
  }, [storeFooterStreamers]);

  useEffect(() => {
    const cleanLive = sanitizeList(storeLiveBtnStreamers);
    if (cleanLive.length > 0 && liveBtnList.length === 0) {
      setLiveBtnList(cleanLive);
    }
  }, [storeLiveBtnStreamers]);

  useEffect(() => {
    setShowTwitchEmbed(Boolean(storeShowTwitchEmbed));
  }, [storeShowTwitchEmbed]);

  const reorder = (list, startIndex, endIndex) => {
    const result = Array.from(list);
    const [moved] = result.splice(startIndex, 1);
    result.splice(endIndex, 0, moved);
    return result;
  };

  const onDragEndLive = (result) => {
    if (!result.destination) return;
    setLiveBtnList((prev) => reorder(prev, result.source.index, result.destination.index));
  };

  const onDragEndFooter = (result) => {
    if (!result.destination) return;
    setFooterList((prev) => reorder(prev, result.source.index, result.destination.index));
  };

  const addStreamer = () => {
    const cleanName = newStreamerName.trim();
    if (!cleanName) return;

    const entry = { name: cleanName, platform: newStreamerPlatform };
    const existsIn = (list) =>
      list.some(
        (s) =>
          s.name.toLowerCase() === entry.name.toLowerCase() &&
          s.platform === entry.platform
      );

    if (addTarget === "both" || addTarget === "live") {
      setLiveBtnList((prev) => (existsIn(prev) ? prev : [...prev, entry]));
    }
    if (addTarget === "both" || addTarget === "footer") {
      setFooterList((prev) => (existsIn(prev) ? prev : [...prev, entry]));
    }

    setNewStreamerName("");
    setNewStreamerPlatform("twitch");
  };

  const removeFromLive = (target) => {
    setLiveBtnList((prev) =>
      prev.filter((s) => !(s.name === target.name && s.platform === target.platform))
    );
  };

  const removeFromFooter = (target) => {
    setFooterList((prev) =>
      prev.filter((s) => !(s.name === target.name && s.platform === target.platform))
    );
  };

  const saveChanges = async () => {
    setIsSaving(true);
    try {
      const cleanFooter = sanitizeList(footerList);
      const cleanLive = sanitizeList(liveBtnList);

      await Promise.all([
        guardarConstante("Streamers", cleanFooter),
        guardarConstante("StreamersLiveBtn", cleanLive),
        guardarConstante("ShowTwitchEmbed", Boolean(showTwitchEmbed)),
      ]);

      STREAMERS.set(cleanFooter);
      STREAMERS_LIVE_BTN.set(cleanLive);
      SHOW_TWITCH_EMBED.set(Boolean(showTwitchEmbed));

      alert("Prioridades de streamers guardadas correctamente.");
    } catch (error) {
      console.error("Error actualizando streamers:", error);
      alert("Hubo un error al actualizar los streamers.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className={style.wrapper}>
      <div className={style.header}>
        <h2>Administrar Prioridad de Streamers</h2>
        <p>
          Arrastra los canales para definir el orden prioritario independiente para el{" "}
          <strong>botón &ldquo;¡En vivo!&rdquo;</strong> del header y para el{" "}
          <strong>embed del footer</strong>. El primer canal online de cada lista será el que se muestre.
        </p>
      </div>

      {/* Agregar nuevo streamer */}
      <div className={style.addBar}>
        <input
          type="text"
          className={style.inputText}
          value={newStreamerName}
          onChange={(e) => setNewStreamerName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") addStreamer();
          }}
          placeholder="Nombre del canal (ej. jupeson)"
        />
        <select
          className={style.select}
          value={newStreamerPlatform}
          onChange={(e) => setNewStreamerPlatform(e.target.value)}
        >
          <option value="twitch">Twitch</option>
          <option value="kick">Kick</option>
        </select>
        <select
          className={style.select}
          value={addTarget}
          onChange={(e) => setAddTarget(e.target.value)}
        >
          <option value="both">En ambas listas</option>
          <option value="live">Solo Botón En Vivo</option>
          <option value="footer">Solo Embed Footer</option>
        </select>
        <button type="button" onClick={addStreamer} className={style.btnAdd}>
          + Agregar
        </button>
      </div>

      {/* Opción de Embed de Twitch en el Footer */}
      <label className={style.embedToggleRow}>
        <input
          type="checkbox"
          checked={showTwitchEmbed}
          onChange={(e) => setShowTwitchEmbed(e.target.checked)}
        />
        <span>
          Mostrar reproductor embebido de Twitch en el Footer (si se desmarca, muestra tarjeta con enlace directo)
        </span>
      </label>

      {/* Dos columnas independientes de Drag & Drop */}
      <div className={style.columnsGrid}>
        {/* Columna 1: Botón "¡En vivo!" del Header */}
        <div className={style.columnCard}>
          <div className={style.columnHeader}>
            <div>
              <h3>🔴 Botón &ldquo;¡En vivo!&rdquo; (Header)</h3>
              <span className={style.columnSub}>Orden de prioridad para el botón rojo superior</span>
            </div>
            <button
              type="button"
              className={style.btnCopy}
              onClick={() => setLiveBtnList([...footerList])}
              title="Copiar lista y orden desde Embed Footer"
            >
              Copiar de Footer
            </button>
          </div>

          <DragDropContext onDragEnd={onDragEndLive}>
            <Droppable droppableId="liveBtnStreamersList">
              {(provided) => (
                <ul
                  className={style.streamersList}
                  {...provided.droppableProps}
                  ref={provided.innerRef}
                >
                  {liveBtnList.length === 0 ? (
                    <li className={style.emptyItem}>Sin streamers en esta lista</li>
                  ) : (
                    liveBtnList.map((streamer, index) => (
                      <Draggable
                        key={`live-${streamer.name}-${streamer.platform}`}
                        draggableId={`live-${streamer.name}-${streamer.platform}`}
                        index={index}
                      >
                        {(provided) => (
                          <li
                            ref={provided.innerRef}
                            {...provided.draggableProps}
                            {...provided.dragHandleProps}
                            className={style.streamerItem}
                          >
                            <div className={style.itemLeft}>
                              <span className={style.dragHandle}>☰</span>
                              <span className={style.priorityNum}>#{index + 1}</span>
                              <span className={style.streamerName}>{streamer.name}</span>
                              <span
                                className={`${style.platformBadge} ${
                                  streamer.platform === "kick" ? style.badgeKick : style.badgeTwitch
                                }`}
                              >
                                {streamer.platform}
                              </span>
                            </div>
                            <button
                              type="button"
                              className={style.btnRemove}
                              onClick={() => removeFromLive(streamer)}
                              title="Quitar de Botón En Vivo"
                            >
                              ✕
                            </button>
                          </li>
                        )}
                      </Draggable>
                    ))
                  )}
                  {provided.placeholder}
                </ul>
              )}
            </Droppable>
          </DragDropContext>
        </div>

        {/* Columna 2: Embed del Footer */}
        <div className={style.columnCard}>
          <div className={style.columnHeader}>
            <div>
              <h3>📺 Embed del Footer</h3>
              <span className={style.columnSub}>Orden de prioridad para el reproductor/tarjeta inferior</span>
            </div>
            <button
              type="button"
              className={style.btnCopy}
              onClick={() => setFooterList([...liveBtnList])}
              title="Copiar lista y orden desde Botón En Vivo"
            >
              Copiar de En Vivo
            </button>
          </div>

          <DragDropContext onDragEnd={onDragEndFooter}>
            <Droppable droppableId="footerStreamersList">
              {(provided) => (
                <ul
                  className={style.streamersList}
                  {...provided.droppableProps}
                  ref={provided.innerRef}
                >
                  {footerList.length === 0 ? (
                    <li className={style.emptyItem}>Sin streamers en esta lista</li>
                  ) : (
                    footerList.map((streamer, index) => (
                      <Draggable
                        key={`footer-${streamer.name}-${streamer.platform}`}
                        draggableId={`footer-${streamer.name}-${streamer.platform}`}
                        index={index}
                      >
                        {(provided) => (
                          <li
                            ref={provided.innerRef}
                            {...provided.draggableProps}
                            {...provided.dragHandleProps}
                            className={style.streamerItem}
                          >
                            <div className={style.itemLeft}>
                              <span className={style.dragHandle}>☰</span>
                              <span className={style.priorityNum}>#{index + 1}</span>
                              <span className={style.streamerName}>{streamer.name}</span>
                              <span
                                className={`${style.platformBadge} ${
                                  streamer.platform === "kick" ? style.badgeKick : style.badgeTwitch
                                }`}
                              >
                                {streamer.platform}
                              </span>
                            </div>
                            <button
                              type="button"
                              className={style.btnRemove}
                              onClick={() => removeFromFooter(streamer)}
                              title="Quitar de Embed Footer"
                            >
                              ✕
                            </button>
                          </li>
                        )}
                      </Draggable>
                    ))
                  )}
                  {provided.placeholder}
                </ul>
              )}
            </Droppable>
          </DragDropContext>
        </div>
      </div>

      <div className={style.actionsRow}>
        <button
          type="button"
          onClick={saveChanges}
          disabled={isSaving}
          className={style.btnSave}
        >
          {isSaving ? "Guardando..." : "Guardar Cambios"}
        </button>
      </div>
    </div>
  );
};

export default StreamersManager;
