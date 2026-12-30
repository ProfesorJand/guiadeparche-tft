import React, { useState, useEffect } from "react";
import style from "./master-plan/css/InfografiaMPTFT.module.css";
import styleForm from "./css/FormularioCrearCompoTFT.module.css";
import { dataTFTAllAugments, dataTFTAllItems, dataTFTChampions, dataTFTTraits, versionTFT, swapVersionTFT, setNumberLatest, setNumberPBE, AllCraftableItems } from "@stores/dataTFT";
import { $itemizacionPorSet, loadItemizacionBySet, syncItemizacionFromComp, getItemizacionAuthHeaders } from "@stores/tft/itemizacionCampeones";
import { atom } from "nanostores";
import { METATFT_CATEGORIES, METATFT_DEFAULTS, METATFT_RANK_OPTIONS, applyMetaTFTToBestBuild, fetchMetaTFTBuilds, findBuildMetaStats, findBuildPlaceChange, formatPlaceChange, getStoredMetaTFTSource, isMetaTFTExplorerUrl } from "@utils/metaTFTBuilds";
import { buildCraftableApiSet, deriveMejoresItemsFromBestBuild, filterDeletedCombosFromBestBuild, findChampionItemizacion, normalizeTriplet } from "@utils/tftItemClassifier";
import { useStore } from "@nanostores/react";
import ImgItem from "./ImgItem";
import CampeonesNivel from "./elementosInfografia/CampeonesNivel";
import Sinergias from "@components/main/Admin/Sinergias";
import NuevoBuilderTFT from "./NuevoBuilderTFT";
import ImgCampeon from "./ImgCampeon";
import ImgAugment from "./ImgAugment";
import ChampionsList from "@components/main/Admin/ChampionsList";
import { Items as ItemsList } from "@components/main/Admin/Items";
import AugmentsList from "@components/main/Admin/AugmentsList";
import TraitsList, { getTraitDisplayName } from "@components/main/Admin/TraitsList";
import { composicionTFT as datosCompos, actualizarComposicionTFT, reiniciarComposicionTFT, dificultades, categorias, tiers, tiersExtras, dañoTipo, dioses as listaDioses, EXTRAS_ITEMS } from "@stores/tft/dataFormularioCrear.js";
import { getLocalTftImage } from "@utils/images";
import CardsMasterPlanCompos from "@components/TFT/master-plan/CardsMasterPlanCompos.jsx";
import AdminTFTCampeonesEarly from "@components/main/Admin/AdminTFTCampeonesEarly";
import Tooltip from "@components/tooltips";

// -1. Datos Básicos
import localStyle from "./css/FormularioVisualTFT.module.css";

// Si está desactivado, las filas de Mejores Builds importadas desde MetaTFT se guardan SOLO en la composición
// (no se copian a Admin > TFT > Itemización Campeones al guardar).
const $metaTFTSyncGlobal = atom(false);

const EXTRA_ITEMS_CATS = ["Artefactos", "Radiantes", "Emblemas", "Especiales"];

/**
 * Sincroniza las condiciones de tipo "Item" en `comp.condiciones` a partir de `mejoresItems`
 * (Artefactos, Radiantes, Emblemas, Especiales), conservando los estados OP / OPM existentes.
 * Así se reemplaza la caja manual "Condición Items" y cada ítem extra mantiene su campeón en `ApiNamePequeno`.
 */
const syncItemCondicionesFromMejoresItems = (prevCondiciones = [], mejoresItems = {}) => {
  const condicionesArray = Array.isArray(prevCondiciones) ? prevCondiciones : [];
  const nonItemCondiciones = condicionesArray.filter(
    (c) => (c?.condType || c?.condTypeGrande || c?.type) !== "Item"
  );

  // Preservar estado OP / OPM previo por par (item, campeón) y respaldo por item solo
  const opByPair = new Map();
  const opByItem = new Map();
  const opRank = (v) => (v === "opm" ? 2 : v === true ? 1 : 0);

  condicionesArray.forEach((c) => {
    if ((c?.condType || c?.condTypeGrande || c?.type) !== "Item") return;
    const itemApi = c?.apiNameGrande || "";
    const champApi = c?.ApiNamePequeno || c?.apiNamePequeno || "";
    if (!itemApi) return;
    const opVal = c.op === "opm" ? "opm" : c.op === true ? true : false;
    const pairKey = `${itemApi}::${champApi}`;
    if (!opByPair.has(pairKey) || opRank(opVal) > opRank(opByPair.get(pairKey))) {
      opByPair.set(pairKey, opVal);
    }
    if (!opByItem.has(itemApi) || opRank(opVal) > opRank(opByItem.get(itemApi))) {
      opByItem.set(itemApi, opVal);
    }
  });

  const syncedItemCondiciones = [];
  const seenPairs = new Set();

  EXTRA_ITEMS_CATS.forEach((cat) => {
    (mejoresItems?.[cat] || []).forEach((entry) => {
      const champApi = String(entry?.apiNameCampeon || "").trim();
      const itemsArr = Array.isArray(entry?.apiNameItemsDelCampeon) ? entry.apiNameItemsDelCampeon : [];
      itemsArr.forEach((rawItem) => {
        const itemApi = String(rawItem || "").trim();
        if (!itemApi) return;
        const pairKey = `${itemApi}::${champApi}`;
        if (seenPairs.has(pairKey)) return;
        seenPairs.add(pairKey);

        const prevOp = opByPair.has(pairKey)
          ? opByPair.get(pairKey)
          : (opByItem.get(itemApi) || false);

        syncedItemCondiciones.push({
          apiNameGrande: itemApi,
          condTypeGrande: "Item",
          ApiNamePequeno: champApi,
          condTypePequeno: champApi ? "Campeon" : "",
          condType: "Item",
          early: true,
          op: prevOp,
        });
      });
    });
  });

  return [...nonItemCondiciones, ...syncedItemCondiciones];
};
const DatosBasicosVisual = ({
  gruposSalidasEarly,
  isCreateMode = false,
  existingCompos = [],
  loadingExistingCompos = false,
  onDuplicateFromComp,
  duplicatedFromName = "",
}) => {
  const comp = useStore(datosCompos);
  const currentVersion = useStore(versionTFT);
  const [selectedSourceId, setSelectedSourceId] = useState("");

  const handleDuplicateClick = () => {
    if (!selectedSourceId || !onDuplicateFromComp) return;
    const source = existingCompos.find((c) => String(c.id) === String(selectedSourceId));
    if (!source) return;
    const hasCurrentData = Boolean((comp.nombre || "").trim() || (comp.urlSEO || "").trim());
    if (
      hasCurrentData &&
      !window.confirm(
        `Esto reemplazará los campos actuales del formulario con una copia de "${source.nombre}" (sin ID ni URL). ¿Continuar?`
      )
    ) {
      return;
    }
    onDuplicateFromComp(source);
  };

  return (
    <div className={`${style.cBoxTitleInfo} ${localStyle.styleBox1}`}>
      <span className={style.tBox}>Datos Básicos</span>
      
      {/* Indicador fijo del Set activo (Set 19 por defecto, sin botón de cambio de versión) */}
      <div style={{
          display: 'flex',
          gap: '8px',
          padding: '10px 15px',
          background: 'rgba(18, 18, 28, 0.95)',
          borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderRadius: '8px 8px 0 0',
          marginBottom: '8px'
        }}>
          <span style={{ fontSize: '13px', fontWeight: 'bold', color: '#ccc', letterSpacing: '0.5px' }}>
            SET ACTIVO:
          </span>
          <span style={{
            padding: '6px 14px',
            borderRadius: '6px',
            border: '1px solid #38b6ff',
            background: 'rgba(56, 182, 255, 0.15)',
            color: '#38b6ff',
            fontWeight: '700',
            fontSize: '12px',
          }}>
            {`Set ${currentVersion === 'pbe' ? setNumberPBE : setNumberLatest}`}
          </span>
        </div>

      {/* Selector para duplicar una composición existente como plantilla base (solo en modo Crear) */}
      {isCreateMode && (
        <div className={localStyle.duplicateBox}>
          <div className={localStyle.duplicateHeader}>
            <span className={localStyle.duplicateTitle}>
              📋 Duplicar desde una composición existente
            </span>
            <span className={localStyle.duplicateHint}>
              Copia tablero, niveles, ítems y aumentos sin copiar el ID ni la URL.
            </span>
          </div>
          <div className={localStyle.duplicateControls}>
            <select
              value={selectedSourceId}
              onChange={(e) => setSelectedSourceId(e.target.value)}
              className={localStyle.duplicateSelect}
              disabled={loadingExistingCompos}
            >
              <option value="">
                {loadingExistingCompos
                  ? "Cargando composiciones del set..."
                  : `-- Seleccionar composición base (${existingCompos.length}) --`}
              </option>
              {existingCompos.map((c) => (
                <option key={c.id} value={c.id}>
                  {`[Tier ${c.tier || "?"}] ${c.nombre || c.titulo || "Sin nombre"}${c.ocultar ? " (Oculta)" : ""}`}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleDuplicateClick}
              disabled={!selectedSourceId}
              className={localStyle.duplicateBtn}
            >
              Duplicar como base
            </button>
          </div>
          {duplicatedFromName && (
            <div className={localStyle.duplicateNotice}>
              ✅ Duplicada desde <strong>{duplicatedFromName}</strong> (nuevo ID limpio y URL vacía). Recuerda cambiar el <strong>Nombre</strong> y asignar una <strong>URL única</strong> antes de guardar.
            </div>
          )}
        </div>
      )}

      <div className={style.cBoxRow}>
          

        <div className={localStyle.styleBox1}>
          
          <label className={localStyle.styleBox3}>
            <span className={localStyle.styleBox4}>Nombre de la Composición:</span>
            <input type="text" value={comp.nombre || ""} onChange={e => actualizarComposicionTFT({
              nombre: e.target.value
            })} className={localStyle.styleBox5} />
          </label>
          
          <label className={localStyle.styleBox3}>
            <span className={localStyle.styleBox4}>Url de la Composición:</span>
            <input type="text" value={comp.urlSEO || ""} onChange={e => actualizarComposicionTFT({
            urlSEO: e.target.value.toLowerCase().replace(/\s+/g, "-")
          })} className={localStyle.styleBox5} />
          </label>

          <label className={localStyle.styleBox3}>
            <span className={localStyle.styleBox4}>Tier:</span>
            <select value={comp.tier || ""} onChange={e => actualizarComposicionTFT({
            tier: e.target.value
          })} className={localStyle.styleBox5}>
              <option value="">Seleccionar Tier</option>
              {tiers.map(option => <option key={option} value={option}>{option}</option>)}
            </select>
          </label>

          <label className={localStyle.styleBox3}>
            <span className={localStyle.styleBox4}>Tier Extra "H" o "X":</span>
            <select value={comp.tierExtra || ""} onChange={e => actualizarComposicionTFT({
            tierExtra: e.target.value
          })} className={localStyle.styleBox5}>
              <option value={comp.tierExtra || "N/A"}>{comp.tierExtra || "Seleccionar Tier Extra"}</option>
              {tiersExtras.map(option => <option key={option} value={option}>{option}</option>)}
            </select>
          </label>
          
          <label className={localStyle.styleBox3}>
            <span className={localStyle.styleBox4}>Posición en el Tier:</span>
            <input type="number" min={1} max={15} value={comp.posicion || 0} onChange={e => actualizarComposicionTFT({
            posicion: e.target.value
          })} className={localStyle.styleBox5} />
          </label>
          
          <label className={localStyle.styleBox3}>
            <span className={localStyle.styleBox4}>Dificultad:</span>
            <select value={comp.dificultad || ""} onChange={e => actualizarComposicionTFT({
            dificultad: e.target.value
          })} className={localStyle.styleBox5}>
              <option value="">Seleccionar Dificultad</option>
              {dificultades.Es.map(option => <option key={option} value={option}>{option}</option>)}
            </select>
          </label>

          <label className={localStyle.styleBox3}>
            <span className={localStyle.styleBox4}>Categoría:</span>
            <select value={comp.categoria || ""} onChange={e => actualizarComposicionTFT({
            categoria: e.target.value
          })} className={localStyle.styleBox5}>
              <option value="">Seleccionar Categoría</option>
              {categorias.Es.map(option => <option key={option} value={option}>{option}</option>)}
            </select>
          </label>

          <label className={localStyle.styleBox3}>
            <span className={localStyle.styleBox4}>Tipo de Daño:</span>
            <select value={comp.tipoDeDano || ""} onChange={e => actualizarComposicionTFT({
            tipoDeDano: e.target.value
          })} className={localStyle.styleBox5}>
              <option value="">Seleccionar Daño</option>
              {dañoTipo.Es.map((option, idx) => <option key={idx} value={option}>{option}</option>)}
            </select>
          </label>

          <label className={localStyle.styleBox6}>
            <input type="checkbox" checked={comp.ocultar} onChange={e => actualizarComposicionTFT({
            ocultar: e.target.checked
          })} />
            <span className={localStyle.styleBox4}>¿Ocultar Composición?</span>
          </label>
          
        </div>
        <div className={localStyle.styleBox1}>
          <CardsMasterPlanCompos compo={comp} gruposSalidasEarly={gruposSalidasEarly} />
        </div>
      </div>
    </div>
    );
};

// 0. Campeón Meta
const CampeonMetaVisual = () => {
  const comp = useStore(datosCompos);
  const allChampionsTFT = useStore(dataTFTChampions);
  const allItemsTFT = useStore(dataTFTAllItems);
  const AllAugments = useStore(dataTFTAllAugments);
  const updateField = (field, value) => {
    const newCampeonMeta = {
      ...(comp.campeonMeta || {})
    };
    if (field.startsWith("item")) {
      const idx = parseInt(field.replace("item", ""));
      if (!newCampeonMeta.apiNameItemsDelCampeon) newCampeonMeta.apiNameItemsDelCampeon = ["", "", ""];
      newCampeonMeta.apiNameItemsDelCampeon[idx] = value;
    } else {
      newCampeonMeta[field] = value;
    }
    const updates = {
      campeonMeta: newCampeonMeta
    };
    if (field === "emblema" && !value && comp.champTrait) {
      updates.champTrait = [];
    }
    actualizarComposicionTFT(updates);
  };

  const handleDragEndElement = (e, field) => {
    e.stopPropagation();
    const dropTarget = (e.clientX && e.clientY) ? document.elementFromPoint(e.clientX, e.clientY) : null;
    const isOutside = !dropTarget || !e.currentTarget.contains(dropTarget);
    if (e.dataTransfer.dropEffect === "none" || isOutside) {
      updateField(field, "");
    }
  };

  const champ = comp.campeonMeta?.apiNameCampeon;
  const items = comp.campeonMeta?.apiNameItemsDelCampeon || ["", "", ""];
  const emblema = comp.campeonMeta?.emblema;
  const aumento = comp.campeonMeta?.aumento;
  const estrellas = comp.campeonMeta?.estrellas === 3;
  const isChampValid = allChampionsTFT?.some(c => c.apiName === champ);
  const isAumentoValid = AllAugments?.some(a => a.apiName === aumento);
  const isEmblemaValid = allItemsTFT?.some(i => i.apiName === emblema);
  return (
    <div className={`${style.cBoxTitleInfo} ${localStyle.styleBox7}`}>
      <span className={style.tBox}>Campeón Meta</span>
      <div className={localStyle.styleBox8}>
        
        {/* Campeón */}
        <div className={localStyle.styleBox9}>
          <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', marginBottom: '4px'}}>
            <span className={localStyle.styleBox4}>Campeón</span>
            <label style={{display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10px', color: '#ccc', cursor: 'pointer'}}>
              <input type="checkbox" checked={estrellas} onChange={e => updateField("estrellas", e.target.checked ? 3 : 1)} style={{ cursor: 'pointer' }} /> 
              3 Estrellas
            </label>
          </div>
          <div
            draggable={isChampValid}
            onDragStart={e => {
              if (isChampValid) {
                e.dataTransfer.setData("campeon", JSON.stringify({ apiName: champ }));
                e.dataTransfer.setData("text/plain", champ);
                e.dataTransfer.effectAllowed = "all";
              }
            }}
            onDragEnd={e => handleDragEndElement(e, "apiNameCampeon")}
            onDragOver={e => e.preventDefault()}
            onDrop={e => {
              e.preventDefault();
              const c = e.dataTransfer.getData("campeon");
              if (c) updateField("apiNameCampeon", JSON.parse(c).apiName || JSON.parse(c).name);
            }}
            onDoubleClick={() => updateField("apiNameCampeon", "")}
            onContextMenu={e => {
              e.preventDefault();
              updateField("estrellas", estrellas ? 1 : 3);
            }}
            style={{
              border: !isChampValid ? '2px dashed #777' : 'none',
              cursor: isChampValid ? 'grab' : 'pointer'
            }}
            title="Arrastra el campeón o arrastra fuera para borrar. Doble clic para borrar. Clic derecho para cambiar 3 estrellas"
            className={localStyle.styleBox10}
          >
            {isChampValid && <ImgCampeon championData={allChampionsTFT.find(c => c.apiName === champ)} imgType="tileIcon" showName={false} />}
            {estrellas && <img src="/tft/assets/3-estrellas.webp" alt="3 estrellas" className={localStyle.styleBox11} />}
            {isChampValid && (
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  updateField("apiNameCampeon", "");
                }}
                className={localStyle.styleBox22}
                title="Quitar campeón"
              >
                X
              </button>
            )}
            {!isChampValid && <span className={localStyle.styleBox12}>Champ</span>}
          </div>
        </div>

        {/* Ítems */}
        <div className={localStyle.styleBox3}>
          <span className={localStyle.styleBox13}>Ítems</span>
          <div className={localStyle.styleBox14}>
            {[0, 1, 2].map(idx => {
              const apiNameItem = items[idx];
              const isItemValid = allItemsTFT?.some(i => i.apiName === apiNameItem);
              return (
                <div
                  key={idx}
                  draggable={isItemValid}
                  onDragStart={e => {
                    if (isItemValid) {
                      e.dataTransfer.setData("item", JSON.stringify({ apiName: apiNameItem }));
                      e.dataTransfer.setData("text/plain", apiNameItem);
                      e.dataTransfer.effectAllowed = "all";
                    }
                  }}
                  onDragEnd={e => handleDragEndElement(e, `item${idx}`)}
                  onDragOver={e => e.preventDefault()}
                  onDrop={e => {
                    e.preventDefault();
                    const i = e.dataTransfer.getData("item");
                    if (i) updateField(`item${idx}`, JSON.parse(i).apiName);
                  }}
                  onDoubleClick={() => updateField(`item${idx}`, "")}
                  style={{
                    border: !isItemValid ? '2px dashed #777' : 'none',
                    cursor: isItemValid ? 'grab' : 'pointer'
                  }}
                  title="Arrastra el ítem o arrastra fuera para borrar. Doble clic para borrar."
                  className={localStyle.styleBox15}
                >
                  {isItemValid && <ImgItem item={allItemsTFT.find(i => i.apiName === apiNameItem)} />}
                  {isItemValid && (
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        updateField(`item${idx}`, "");
                      }}
                      className={localStyle.styleBox22}
                      title="Quitar ítem"
                    >
                      X
                    </button>
                  )}
                  {!isItemValid && <span className={localStyle.styleBox16}>{idx + 1}</span>}
                </div>
              );
            })}
          </div>
        </div>

        {/* Emblema */}
        <div className={localStyle.styleBox9}>
          <span className={localStyle.styleBox4}>Emblema</span>
          <div
            draggable={isEmblemaValid}
            onDragStart={e => {
              if (isEmblemaValid) {
                e.dataTransfer.setData("item", JSON.stringify({ apiName: emblema }));
                e.dataTransfer.setData("text/plain", emblema);
                e.dataTransfer.effectAllowed = "all";
              }
            }}
            onDragEnd={e => handleDragEndElement(e, "emblema")}
            onDragOver={e => e.preventDefault()}
            onDrop={e => {
              e.preventDefault();
              const i = e.dataTransfer.getData("item");
              if (i) updateField("emblema", JSON.parse(i).apiName);
            }}
            onDoubleClick={() => updateField("emblema", "")}
            style={{
              border: !isEmblemaValid ? '2px dashed #777' : 'none',
              cursor: isEmblemaValid ? 'grab' : 'pointer'
            }}
            title="Arrastra el emblema o arrastra fuera para borrar. Doble clic para borrar."
            className={localStyle.styleBox15}
          >
            {isEmblemaValid && <ImgItem item={allItemsTFT.find(i => i.apiName === emblema)} />}
            {isEmblemaValid && (
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  updateField("emblema", "");
                }}
                className={localStyle.styleBox22}
                title="Quitar emblema"
              >
                X
              </button>
            )}
            {!isEmblemaValid && <span className={localStyle.styleBox16}>Emb</span>}
          </div>
        </div>

        {/* Aumento */}
        <div className={localStyle.styleBox9}>
          <span className={localStyle.styleBox4}>Aumento</span>
          <div
            draggable={isAumentoValid}
            onDragStart={e => {
              if (isAumentoValid) {
                e.dataTransfer.setData("augment", JSON.stringify({ apiName: aumento }));
                e.dataTransfer.setData("text/plain", aumento);
                e.dataTransfer.effectAllowed = "all";
              }
            }}
            onDragEnd={e => handleDragEndElement(e, "aumento")}
            onDragOver={e => e.preventDefault()}
            onDrop={e => {
              e.preventDefault();
              const a = e.dataTransfer.getData("augment");
              if (a) updateField("aumento", JSON.parse(a).apiName);
            }}
            onDoubleClick={() => updateField("aumento", "")}
            style={{
              border: !isAumentoValid ? '2px dashed #777' : 'none',
              cursor: isAumentoValid ? 'grab' : 'pointer'
            }}
            title="Arrastra el aumento o arrastra fuera para borrar. Doble clic para borrar."
            className={localStyle.styleBox15}
          >
            {isAumentoValid && <ImgAugment augment={AllAugments.find(a => a.apiName === aumento)} />}
            {isAumentoValid && (
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  updateField("aumento", "");
                }}
                className={localStyle.styleBox22}
                title="Quitar aumento"
              >
                X
              </button>
            )}
            {!isAumentoValid && <span className={localStyle.styleBox16}>Aug</span>}
          </div>
        </div>

      </div>
    </div>
  );
};



const ExtrasList = () => {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', padding: '12px' }}>
      {EXTRAS_ITEMS.map((item, index) => (
        <div
          key={index}
          draggable
          onDragStart={(e) => {
            e.dataTransfer.setData("extra", JSON.stringify(item));
            e.dataTransfer.setData("text/plain", item.apiName);
          }}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            cursor: 'grab',
            width: '75px',
            background: '#222',
            padding: '10px 5px',
            borderRadius: '6px',
            border: '1px solid #333'
          }}
          title={item.name}
        >
          <img src={item.icon} alt={item.name} style={{ width: '45px', height: '45px', objectFit: 'contain' }} />
          <span style={{ fontSize: '11px', color: '#ccc', textAlign: 'center', marginTop: '6px', lineHeight: '1.2', fontWeight: '500' }}>{item.name}</span>
        </div>
      ))}
    </div>
  );
};

// 1. Preliminares OP (Condiciones) - Soporta múltiples tipos (Campeon, Item, Extra, Sinergia, Aumento)
const PreliminaresOPVisual = ({ title = "Preliminares OP", condTypeGrande, condTypePequeno, condType, isFaltante = false }) => {
  const comp = useStore(datosCompos);
  const AllItems = useStore(dataTFTAllItems);
  const AllAugments = useStore(dataTFTAllAugments);
  const allChampionsTFT = useStore(dataTFTChampions);
  const AllTraits = useStore(dataTFTTraits);
  const currentVersion = useStore(versionTFT);
  const versionNumber = currentVersion === "latest" ? setNumberLatest : setNumberPBE;
  const mainType = condTypeGrande || condType || "Aumento";

  const addCondicion = (tamano, apiName, index = null, droppedType = null) => {
    const newCondiciones = [...(comp.condiciones || [])];
    const targetType = droppedType || mainType;
    if (index === null) {
      newCondiciones.push({
        apiNameGrande: tamano === 'grande' ? apiName : "",
        ApiNamePequeno: tamano === 'pequeno' ? apiName : "",
        op: false,
        early: true,
        condType: mainType,
        condTypeGrande: tamano === 'grande' ? mainType : "",
        condTypePequeno: tamano === 'pequeno' ? targetType : "",
      });
    } else {
      if (tamano === 'grande') {
        newCondiciones[index].apiNameGrande = apiName;
        newCondiciones[index].condTypeGrande = mainType;
        newCondiciones[index].condType = mainType;
      }
      if (tamano === 'pequeno') {
        newCondiciones[index].ApiNamePequeno = apiName;
        newCondiciones[index].condTypePequeno = targetType;
      }
    }
    actualizarComposicionTFT({
      condiciones: newCondiciones
    });
  };

  const removeCondicion = index => {
    const newCondiciones = [...(comp.condiciones || [])];
    newCondiciones.splice(index, 1);
    actualizarComposicionTFT({
      condiciones: newCondiciones
    });
  };

  const toggleOp = (e, index) => {
    e.preventDefault();
    const newCondiciones = [...(comp.condiciones || [])];
    const currentOp = newCondiciones[index].op;
    
    if (currentOp === false || !currentOp) {
      newCondiciones[index].op = true;
    } else if (currentOp === true) {
      newCondiciones[index].op = 'opm';
    } else {
      newCondiciones[index].op = false;
    }
    
    actualizarComposicionTFT({ condiciones: newCondiciones });
  };

  const isCondicionFaltante = cond => {
    if (!cond || typeof cond !== 'object') return true;
    if (cond.op === undefined || !cond.early || !cond.condType) return true;
    if (cond.apiNameGrande && !cond.condTypeGrande) return true;
    if (cond.ApiNamePequeno && !cond.condTypePequeno) return true;
    return false;
  };

  const detectType = apiName => {
    if (!apiName) return "Aumento";
    if (allChampionsTFT?.some(c => c.apiName === apiName)) return "Campeon";
    if (AllItems?.some(i => i.apiName === apiName)) return "Item";
    if (AllTraits?.some(t => t.apiName === apiName)) return "Sinergia";
    if (EXTRAS_ITEMS.some(e => e.apiName === apiName)) return "Extra";
    return "Aumento";
  };

  const faltantesList = [];
  if (isFaltante) {
    (comp.condiciones || []).forEach((cond, idx) => {
      if (isCondicionFaltante(cond)) {
        faltantesList.push({ cond, idx, source: 'condiciones' });
      }
    });
    (comp.condicion || []).forEach((cond, idx) => {
      faltantesList.push({ cond, idx, source: 'condicion' });
    });
  }

  useEffect(() => {
    if (isFaltante && faltantesList.length === 0) {
      const hasOldCondicion = Array.isArray(comp.condicion) && comp.condicion.length > 0;
      const hasFaltanteInCondiciones = (comp.condiciones || []).some(isCondicionFaltante);
      if (hasOldCondicion || hasFaltanteInCondiciones) {
        const validCondiciones = (comp.condiciones || []).filter(c => !isCondicionFaltante(c));
        actualizarComposicionTFT({
          condiciones: validCondiciones,
          condicion: []
        });
      }
    }
  }, [isFaltante, comp.condicion, comp.condiciones]);

  const removeFaltante = (idx, source) => {
    if (source === 'condicion') {
      const newOld = [...(comp.condicion || [])];
      newOld.splice(idx, 1);
      actualizarComposicionTFT({ condicion: newOld });
    } else {
      const newConds = [...(comp.condiciones || [])];
      newConds.splice(idx, 1);
      actualizarComposicionTFT({ condiciones: newConds });
    }
  };

  const renderIcon = (apiName, showName = true, explicitType = null) => {
    if (!apiName) return null;

    const checkChamp = () => {
      const champObj = allChampionsTFT?.find(champ => champ.apiName === apiName);
      if (champObj) return <ImgCampeon championData={champObj} imgType="tileIcon" showName={showName} />;
      return null;
    };
    const checkAugment = () => {
      const augObj = AllAugments?.find(item => item.apiName === apiName);
      if (augObj) return <ImgAugment augment={augObj} />;
      return null;
    };
    const checkItem = () => {
      const itemObj = AllItems?.find(item => item.apiName === apiName);
      if (itemObj) return <ImgItem item={itemObj} />;
      return null;
    };
    const checkTrait = () => {
      const traitObj = AllTraits?.find(trait => trait.apiName === apiName);
      if (traitObj) {
        const traitImgUrl = traitObj.icon ? (traitObj.icon.includes("http") ? traitObj.icon.replace(".tex", ".png").toLowerCase() : getLocalTftImage(traitObj.icon, 'traits', versionNumber)) : "";
        const displayName = getTraitDisplayName(traitObj);
        return <img src={traitImgUrl} alt={displayName} style={{ width: '100%', height: '100%', objectFit: 'contain' }} title={displayName} />;
      }
      return null;
    };
    const checkExtra = () => {
      const extraObj = EXTRAS_ITEMS.find(item => item.apiName === apiName);
      if (extraObj) {
        return <img src={extraObj.icon} alt={extraObj.name} style={{ width: '100%', height: '100%', objectFit: 'contain' }} title={extraObj.name} />;
      }
      return null;
    };

    if (explicitType === "Campeon") { const r = checkChamp(); if (r) return r; }
    if (explicitType === "Aumento") { const r = checkAugment(); if (r) return r; }
    if (explicitType === "Item") { const r = checkItem(); if (r) return r; }
    if (explicitType === "Sinergia") { const r = checkTrait(); if (r) return r; }
    if (explicitType === "Extra") { const r = checkExtra(); if (r) return r; }

    return checkChamp() || checkItem() || checkAugment() || checkTrait() || checkExtra() || null;
  };

  const handleDragStartBox = (e, apiName) => {
    if (!apiName) return;
    const augObj = AllAugments?.find(item => item.apiName === apiName);
    if (augObj) {
      e.dataTransfer.setData("augment", JSON.stringify(augObj));
      e.dataTransfer.setData("aumento", JSON.stringify(augObj));
    }
    const itemObj = AllItems?.find(item => item.apiName === apiName);
    if (itemObj) e.dataTransfer.setData("item", JSON.stringify(itemObj));
    const champObj = allChampionsTFT?.find(champ => champ.apiName === apiName);
    if (champObj) e.dataTransfer.setData("campeon", JSON.stringify(champObj));
    const traitObj = AllTraits?.find(trait => trait.apiName === apiName);
    if (traitObj) {
      e.dataTransfer.setData("sinergia", JSON.stringify(traitObj));
      e.dataTransfer.setData("trait", JSON.stringify(traitObj));
    }
    const extraObj = EXTRAS_ITEMS.find(item => item.apiName === apiName);
    if (extraObj) e.dataTransfer.setData("extra", JSON.stringify(extraObj));
    e.dataTransfer.setData("text/plain", apiName);
  };

  const handleDropBox = (e, tamano, index = null) => {
    e.preventDefault();
    const aug = e.dataTransfer.getData("augment") || e.dataTransfer.getData("aumento");
    const item = e.dataTransfer.getData("item");
    const champ = e.dataTransfer.getData("campeon");
    const sinergia = e.dataTransfer.getData("sinergia") || e.dataTransfer.getData("trait");
    const extra = e.dataTransfer.getData("extra");
    const plain = e.dataTransfer.getData("text/plain");

    let droppedType = mainType;
    if (aug) droppedType = "Aumento";
    else if (item) droppedType = "Item";
    else if (champ) droppedType = "Campeon";
    else if (sinergia) droppedType = "Sinergia";
    else if (extra) droppedType = "Extra";

    if (aug) addCondicion(tamano, JSON.parse(aug).apiName, index, droppedType);
    else if (item) addCondicion(tamano, JSON.parse(item).apiName, index, droppedType);
    else if (champ) addCondicion(tamano, JSON.parse(champ).apiName || JSON.parse(champ).name, index, droppedType);
    else if (sinergia) addCondicion(tamano, JSON.parse(sinergia).apiName, index, droppedType);
    else if (extra) addCondicion(tamano, JSON.parse(extra).apiName, index, droppedType);
    else if (plain) addCondicion(tamano, plain, index, droppedType);
  };

  if (isFaltante) {
    if (faltantesList.length === 0) return null;
    return (
      <div className={`${style.cBoxTitleInfo} ${style.cCondicionOpEarly} ${localStyle.boxCondiciones}`} style={{ border: '2px solid #ff9800', background: '#1c150c' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', padding: '0 4px' }}>
          <span className={style.tBox} style={{ color: '#ffb74d', fontWeight: 'bold' }}>{title} ({faltantesList.length})</span>
          <button
            type="button"
            onClick={() => {
              const validCondiciones = (comp.condiciones || []).filter(c => !isCondicionFaltante(c));
              actualizarComposicionTFT({ condiciones: validCondiciones, condicion: [] });
            }}
            style={{ padding: '3px 8px', fontSize: '0.75rem', background: '#d32f2f', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
            title="Limpiar todas las condiciones faltantes"
          >
            Limpiar faltantes
          </button>
        </div>
        <div className={`${style.cCondicionOpEarlyImg} ${localStyle.styleBox18}`} style={{ flexWrap: 'wrap', gap: '8px' }}>
          {faltantesList.map(({ cond, idx, source }, i) => {
            const apiNameG = typeof cond === 'object' && cond !== null ? (cond.apiNameGrande || cond.apiName || cond.ApiNamePequeno || "") : cond;
            const apiNameP = typeof cond === 'object' && cond !== null ? (cond.ApiNamePequeno || "") : "";
            const typeG = (typeof cond === 'object' && cond !== null ? (cond.condTypeGrande || cond.condType || cond.type) : null) || detectType(apiNameG);
            const typeP = (typeof cond === 'object' && cond !== null ? cond.condTypePequeno : null) || detectType(apiNameP);
            return (
              <div key={`${source}-${idx}-${i}`} className={`${style.cCondicionOP} ${localStyle.boxCondicionesInfo}`} style={{ border: '1px dashed #ff9800', background: '#2a1e10' }}>
                {apiNameG && (
                  <div 
                    className={`${style.cCondicionGrande} ${localStyle.styleBox20}`}
                    draggable={true}
                    onDragStart={e => handleDragStartBox(e, apiNameG)}
                    style={{ cursor: 'grab', border: 'none' }}
                    title="Arrastra y suelta en su respectiva caja OP"
                  >
                    {renderIcon(apiNameG, true, typeG)}
                  </div>
                )}
                {apiNameP && apiNameP !== apiNameG && (
                  <div 
                    className={`${style.cCondicionPequeno} ${localStyle.styleBox21}`}
                    draggable={true}
                    onDragStart={e => handleDragStartBox(e, apiNameP)}
                    style={{ cursor: 'grab', border: 'none' }}
                    title="Arrastra y suelta en su respectiva caja OP"
                  >
                    {renderIcon(apiNameP, false, typeP)}
                  </div>
                )}
                <button 
                  type="button"
                  onClick={() => removeFaltante(idx, source)} 
                  className={localStyle.styleBox22}
                  title="Eliminar condición faltante"
                >
                  X
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className={`${style.cBoxTitleInfo} ${style.cCondicionOpEarly} ${localStyle.boxCondiciones}`}>
      <span className={style.tBox}>{title}</span>
      <div className={`${style.cCondicionOpEarlyImg} ${localStyle.styleBox18}`}>
        {(comp.condiciones || []).map((condicion, index) => {
          const itemCondType = condicion.condType || condicion.type || 'Aumento';
          if (condicion.early && itemCondType === mainType && !isCondicionFaltante(condicion)) {
            const condicionGrande = condicion.apiNameGrande;
            const condicionPequeno = condicion.ApiNamePequeno;
            return (
              <div 
                key={index} 
                className={` ${localStyle.boxCondicionesInfo2}`}
                onContextMenu={(e) => toggleOp(e, index)}
                title="Click derecho para cambiar estado OP/OPM"
              >
                <div 
                  className={`${style.cCondicionGrande} ${localStyle.styleBox20}`} 
                  draggable={!!condicionGrande} 
                  onDragStart={e => handleDragStartBox(e, condicionGrande)} 
                  onDragEnd={e => {
                    if (e.dataTransfer.dropEffect === "none") {
                      addCondicion('grande', "", index, mainType);
                    }
                  }} 
                  onDragOver={e => e.preventDefault()} 
                  onDrop={e => handleDropBox(e, 'grande', index)} 
                  onDoubleClick={() => addCondicion('grande', "", index, mainType)} 
                  style={{
                    border: !condicionGrande ? '1px dashed #777' : 'none',
                    cursor: condicionGrande ? 'grab' : 'default'
                  }}
                >
                  {renderIcon(condicionGrande, true, condicion.condTypeGrande || condicion.condType || mainType)}
                  {!condicionGrande && <span className={localStyle.styleBox16}>Grande</span>}
                  {condicion.op && (
                    <div className={style.opAumento}>
                      <span className={style.textOP}>{condicion.op === 'opm' ? 'OPM' : 'OP'}</span>
                    </div>
                  )}
                </div>
                
                <div 
                  className={`${style.cCondicionPequeno} ${localStyle.styleBox21}`} 
                  draggable={!!condicionPequeno} 
                  onDragStart={e => handleDragStartBox(e, condicionPequeno)} 
                  onDragEnd={e => {
                    if (e.dataTransfer.dropEffect === "none") {
                      addCondicion('pequeno', "", index, mainType);
                    }
                  }} 
                  onDragOver={e => e.preventDefault()} 
                  onDrop={e => handleDropBox(e, 'pequeno', index)} 
                  onDoubleClick={() => addCondicion('pequeno', "", index, mainType)} 
                  style={{
                    border: !condicionPequeno ? '1px dashed #777' : 'none',
                    cursor: condicionPequeno ? 'grab' : 'default'
                  }}
                >
                  {renderIcon(condicionPequeno, false, condicion.condTypePequeno)}
                  {!condicionPequeno && <span className={localStyle.styleBox16}>Pequeño</span>}
                </div>
                
                <button onClick={() => removeCondicion(index)} className={localStyle.styleBox22}>X</button>
              </div>
            );
          }
          return null;
        })}

        {/* Zona para añadir una nueva Condición OP */}
        <div 
          onDragOver={e => e.preventDefault()} 
          onDrop={e => handleDropBox(e, 'grande', null)} 
          className={localStyle.styleBox23}
        >
          <span className={localStyle.styleBox24}>Soltar aquí</span>
        </div>
      </div>
    </div>
  );
};
const SalidasEarlyVisual = ({ gruposSalidasEarly }) => {
  const comp = useStore(datosCompos);
  const allChampionsTFT = useStore(dataTFTChampions);
  const currentVersion = useStore(versionTFT);
  const targetSet = currentVersion === "pbe" ? setNumberPBE : setNumberLatest;

  const toggleSalidaEarly = (grupoId) => {
    const currentSalidas = [...(comp.salidasEarly || [])];
    if (currentSalidas.includes(grupoId)) {
      actualizarComposicionTFT({ salidasEarly: currentSalidas.filter(id => id !== grupoId) });
    } else {
      currentSalidas.push(grupoId);
      actualizarComposicionTFT({ salidasEarly: currentSalidas });
    }
  };

  return (
    <div className={`${style.cBoxTitleInfo} ${localStyle.styleBox25}`}>
      <span className={style.tBox}>Salidas Early</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '10px', background: '#2a203b', padding: '15px', borderRadius: '8px', width: '100%' }}>
        {(comp.salidasEarly || []).length === 0 ? <span style={{fontSize: '0.85rem', color: '#aaa'}}>Añade salidas early desde la pestaña derecha.</span> : null}
        {(comp.salidasEarly || []).map(grupoId => {
          const grupo = gruposSalidasEarly.find(g => g.id === grupoId);
          const nombreGrupo = grupo ? grupo.nombre : `Grupo ${grupoId}`;
          return (
            <div
              key={grupoId}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '6px 10px',
                borderRadius: '6px',
                background: '#1e162b',
                color: 'white',
                border: '1px solid #d8b4fe',
                fontSize: '0.85rem'
              }}
            >
              <span style={{ fontWeight: 'bold', color: '#d8b4fe' }}>{nombreGrupo}</span>
              {grupo && (
                <div style={{ display: 'flex', gap: '4px', alignItems: 'center', marginLeft: '5px' }}>
                  {grupo.campeones.map(apiName => {
                    const champ = allChampionsTFT?.find(c => c.apiName === apiName);
                    if (!champ) return null;
                    const cost = champ.cost != null ? Number(champ.cost) : 1;
                    const colors = { 1: '#808080', 2: '#11b288', 3: '#207ac7', 4: '#c440da', 5: '#ffb93b' };
                    const borderColor = colors[cost] || '#808080';
                    return (
                      <Tooltip key={apiName} type="campeon" campeon={champ}>
                        <img 
                          src={getLocalTftImage(champ.img || champ.tileIcon, 'champions/tileIcon', targetSet)} 
                          alt={champ.name}
                          style={{ width: '28px', height: '28px', borderRadius: '4px', border: `2px solid ${borderColor}`, objectFit: 'cover' }}
                        />
                      </Tooltip>
                    );
                  })}
                </div>
              )}
              <button 
                onClick={(e) => { e.preventDefault(); toggleSalidaEarly(grupoId); }}
                style={{
                  background: '#e00000',
                  border: 'none',
                  borderRadius: '4px',
                  color: 'white',
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  padding: '4px 8px',
                  marginLeft: '10px'
                }}
                title="Quitar"
              >
                X
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const RachaVisual = () => {
  const comp = useStore(datosCompos);

  const setRacha = (rachaType) => {
    if (comp.racha === rachaType) {
      actualizarComposicionTFT({ racha: null });
    } else {
      actualizarComposicionTFT({ racha: rachaType });
    }
  };

  return (
    <div className={`${style.cBoxTitleInfo} ${localStyle.styleBox25}`}>
      <span className={style.tBox}>Racha (Opcional)</span>
      <div style={{ display: 'flex', gap: '15px', marginTop: '10px' }}>
        <button 
          onClick={() => setRacha('Win Streak')}
          style={{ 
            flex: 1, 
            padding: '10px', 
            borderRadius: '6px', 
            background: comp.racha === 'Win Streak' ? '#11b288' : '#2a203b', 
            border: comp.racha === 'Win Streak' ? '2px solid white' : '2px solid transparent',
            color: 'white', 
            cursor: 'pointer',
            fontWeight: 'bold',
            transition: 'all 0.2s'
          }}>
          Win Streak
        </button>
        <button 
          onClick={() => setRacha('Lose Streak')}
          style={{ 
            flex: 1, 
            padding: '10px', 
            borderRadius: '6px', 
            background: comp.racha === 'Lose Streak' ? '#e14a4a' : '#2a203b', 
            border: comp.racha === 'Lose Streak' ? '2px solid white' : '2px solid transparent',
            color: 'white', 
            cursor: 'pointer',
            fontWeight: 'bold',
            transition: 'all 0.2s'
          }}>
          Lose Streak
        </button>
      </div>
    </div>
  );
};

const FundamentalsVisual = () => {
  const comp = useStore(datosCompos);
  const allChampionsTFT = useStore(dataTFTChampions);
  const allItemsTFT = useStore(dataTFTAllItems);
  const currentVersion = useStore(versionTFT);
  const targetSet = currentVersion === "pbe" ? setNumberPBE : setNumberLatest;

  const addItemPrio = apiName => {
    const newItemsPrio = [...(comp.itemsPrio || [])];
    if (newItemsPrio.length >= 8) return;
    newItemsPrio.push({
      apiName: apiName,
      op: false
    });
    actualizarComposicionTFT({
      itemsPrio: newItemsPrio
    });
  };

  const addItemPrioTanque = apiName => {
    const newItemsPrioTanque = [...(comp.itemsPrioTanque || [])];
    if (newItemsPrioTanque.length >= 2) return;
    newItemsPrioTanque.push({
      apiName: apiName,
      op: false
    });
    actualizarComposicionTFT({
      itemsPrioTanque: newItemsPrioTanque
    });
  };

  const removeItemPrioTanque = index => {
    const newItemsPrioTanque = [...(comp.itemsPrioTanque || [])];
    newItemsPrioTanque.splice(index, 1);
    actualizarComposicionTFT({
      itemsPrioTanque: newItemsPrioTanque
    });
  };

  const toggleOpItemPrioTanque = (index, e) => {
    e.preventDefault();
    const newItemsPrioTanque = [...(comp.itemsPrioTanque || [])];
    const currentItem = newItemsPrioTanque[index];
    if (typeof currentItem === "object" && currentItem !== null) {
      newItemsPrioTanque[index] = { ...currentItem, op: !currentItem.op };
    } else {
      newItemsPrioTanque[index] = { apiName: currentItem, op: true };
    }
    actualizarComposicionTFT({
      itemsPrioTanque: newItemsPrioTanque
    });
  };
  const removeItemPrio = index => {
    const newItemsPrio = [...(comp.itemsPrio || [])];
    newItemsPrio.splice(index, 1);
    actualizarComposicionTFT({
      itemsPrio: newItemsPrio
    });
  };
  const toggleOpItemPrio = (index, e) => {
    e.preventDefault();
    const newItemsPrio = [...(comp.itemsPrio || [])];
    const currentItem = newItemsPrio[index];
    if (typeof currentItem === "object" && currentItem !== null) {
      newItemsPrio[index] = { ...currentItem, op: !currentItem.op };
    } else {
      newItemsPrio[index] = { apiName: currentItem, op: true };
    }
    actualizarComposicionTFT({
      itemsPrio: newItemsPrio
    });
  };

  const handleDropOnItemPrio = (e, targetIndex) => {
    e.preventDefault();
    const draggedIndex = e.dataTransfer.getData("draggedItemIndex");
    const newItemData = e.dataTransfer.getData("item");

    if (draggedIndex !== "") {
      const sourceIndex = parseInt(draggedIndex, 10);
      if (sourceIndex === targetIndex) return;

      const newItemsPrio = [...(comp.itemsPrio || [])];
      const temp = newItemsPrio[sourceIndex];
      newItemsPrio[sourceIndex] = newItemsPrio[targetIndex];
      newItemsPrio[targetIndex] = temp;
      actualizarComposicionTFT({ itemsPrio: newItemsPrio });
    } else if (newItemData) {
      const newItemObj = JSON.parse(newItemData);
      const newItemsPrio = [...(comp.itemsPrio || [])];
      const currentOp = typeof newItemsPrio[targetIndex] === 'object' ? newItemsPrio[targetIndex].op : false;
      newItemsPrio[targetIndex] = { apiName: newItemObj.apiName, op: currentOp };
      actualizarComposicionTFT({ itemsPrio: newItemsPrio });
    }
  };

  const handleDropOnItemTanque = (e, targetIndex) => {
    e.preventDefault();
    const draggedIndex = e.dataTransfer.getData("draggedItemTanqueIndex");
    const newItemData = e.dataTransfer.getData("item");

    if (draggedIndex !== "") {
      const sourceIndex = parseInt(draggedIndex, 10);
      if (sourceIndex === targetIndex) return;

      const newItemsTanque = [...(comp.itemsPrioTanque || [])];
      const temp = newItemsTanque[sourceIndex];
      newItemsTanque[sourceIndex] = newItemsTanque[targetIndex];
      newItemsTanque[targetIndex] = temp;
      actualizarComposicionTFT({ itemsPrioTanque: newItemsTanque });
    } else if (newItemData) {
      const newItemObj = JSON.parse(newItemData);
      const newItemsTanque = [...(comp.itemsPrioTanque || [])];
      const currentOp = typeof newItemsTanque[targetIndex] === 'object' ? newItemsTanque[targetIndex].op : false;
      newItemsTanque[targetIndex] = { apiName: newItemObj.apiName, op: currentOp };
      actualizarComposicionTFT({ itemsPrioTanque: newItemsTanque });
    }
  };

  return <div className={style.cFundamentalsInfo}>
        <div className={`${style.cBoxTitleInfo} ${style.cPrioridadObjetos}`}>
          <span className={style.tBox}>Prioridad de Objetos</span>
          <div className={`${style.cPrioridadObjetosInfo} ${localStyle.styleBox30}`}>
            {(comp.itemsPrio || []).map((itemEntry, index) => {
            const itemName = typeof itemEntry === "object" && itemEntry !== null ? itemEntry.apiName : itemEntry;
            const isOp = typeof itemEntry === "object" && itemEntry !== null ? !!itemEntry.op : false;
            const itemData = allItemsTFT?.find(i => i.apiName === itemName);
            return itemData ? <React.Fragment key={index}>
                  <div 
                    className={`${style.carouselItem} ${localStyle.styleBox31}`} 
                    onContextMenu={e => toggleOpItemPrio(index, e)} 
                    title="Click derecho para marcar como OP. Arrastra para intercambiar."
                    draggable
                    onDragStart={e => {
                      e.dataTransfer.setData("draggedItemIndex", index.toString());
                    }}
                    onDragOver={e => e.preventDefault()}
                    onDrop={e => handleDropOnItemPrio(e, index)}
                  >
                    <ImgItem item={itemData} />
                    {isOp && <div className={style.opAumento}>
                        <span className={style.textOP}>OP</span>
                      </div>}
                    <button onClick={() => removeItemPrio(index)} className={localStyle.styleBox22}>X</button>
                  </div>
                  {(index < (comp.itemsPrio || []).length - 1) && index !== 3 && <span className={style.mayorQue}>{'>'}</span>}
                </React.Fragment> : null;
          })}
            <div onDragOver={e => e.preventDefault()} onDrop={e => {
            e.preventDefault();
            const item = e.dataTransfer.getData("item");
            if (item) addItemPrio(JSON.parse(item).apiName);
          }} className={localStyle.styleBox32}>
              <span className={localStyle.styleBox33}>+</span>
            </div>
          </div>
        </div>
        
        <div className={`${style.cBoxTitleInfo} ${style.cPrioridadObjetos}`} style={{marginTop: '20px'}}>
          <span className={style.tBox}>Objetos Tanques</span>
          <div className={`${style.cPrioridadObjetosInfo} ${localStyle.styleBox30}`}>
            {(comp.itemsPrioTanque || []).map((itemEntry, index) => {
            const itemName = typeof itemEntry === "object" && itemEntry !== null ? itemEntry.apiName : itemEntry;
            const isOp = typeof itemEntry === "object" && itemEntry !== null ? !!itemEntry.op : false;
            const itemData = allItemsTFT?.find(i => i.apiName === itemName);
            return itemData ? <React.Fragment key={index}>
                  <div 
                    className={`${style.carouselItem} ${localStyle.styleBox31}`} 
                    onContextMenu={e => toggleOpItemPrioTanque(index, e)} 
                    title="Click derecho para marcar como OP. Arrastra para intercambiar."
                    draggable
                    onDragStart={e => {
                      e.dataTransfer.setData("draggedItemTanqueIndex", index.toString());
                    }}
                    onDragOver={e => e.preventDefault()}
                    onDrop={e => handleDropOnItemTanque(e, index)}
                  >
                    <ImgItem item={itemData} />
                    {isOp && <div className={style.opAumento}>
                        <span className={style.textOP}>OP</span>
                      </div>}
                    <button onClick={() => removeItemPrioTanque(index)} className={localStyle.styleBox22}>X</button>
                  </div>
                  {index < (comp.itemsPrioTanque || []).length - 1 && <span className={style.mayorQue}>{'>'}</span>}
                </React.Fragment> : null;
          })}
            <div onDragOver={e => e.preventDefault()} onDrop={e => {
            e.preventDefault();
            const item = e.dataTransfer.getData("item");
            if (item) addItemPrioTanque(JSON.parse(item).apiName);
          }} className={localStyle.styleBox32}>
              <span className={localStyle.styleBox33}>+</span>
            </div>
          </div>
        </div>
      </div>;
};
const AumentosVisual = ({
  title,
  isEarly
}) => {
  const comp = useStore(datosCompos);
  const AllAugments = useStore(dataTFTAllAugments);

  const addAumento = (apiName, tier) => {
    const newAumentos = [...(comp.aumentos || [])];
    newAumentos.push({
      apiNameGrande: apiName,
      op: false,
      early: isEarly,
      tier: tier
    });
    actualizarComposicionTFT({
      aumentos: newAumentos
    });
  };
  
  const removeAumento = index => {
    const newAumentos = [...(comp.aumentos || [])];
    newAumentos.splice(index, 1);
    actualizarComposicionTFT({
      aumentos: newAumentos
    });
  };
  
  const toggleOp = (index, e) => {
    e.preventDefault();
    const newAumentos = [...(comp.aumentos || [])];
    newAumentos[index].op = !newAumentos[index].op;
    actualizarComposicionTFT({
      aumentos: newAumentos
    });
  };
  
  const handleDragStart = (e, index) => {
    e.dataTransfer.setData("aumentoIndex", index);
  };
  
  const handleDrop = (e, targetIndex, targetTier) => {
    const fromIndexRaw = e.dataTransfer.getData("aumentoIndex");
    if (fromIndexRaw !== "") {
      e.stopPropagation();
      const fromIndex = parseInt(fromIndexRaw, 10);
      const newAumentos = [...(comp.aumentos || [])];
      
      const itemToMove = newAumentos[fromIndex];
      if (targetTier) itemToMove.tier = targetTier;

      if (fromIndex === targetIndex) {
        actualizarComposicionTFT({ aumentos: newAumentos });
        return;
      }
      
      newAumentos.splice(fromIndex, 1);
      const toIndex = targetIndex > fromIndex ? targetIndex - 1 : targetIndex;
      newAumentos.splice(toIndex, 0, itemToMove);
      actualizarComposicionTFT({
        aumentos: newAumentos
      });
    }
  };

  const columns = [
    { id: 'plata', label: 'Plata' },
    { id: 'oro', label: 'Oro' },
    { id: 'prismatico', label: 'Prismático' }
  ];

  return (
    <div className={`${style.cBoxTitleInfo} ${style.cAumentos}`}>
      <span className={style.tBox}>{title}</span>
      <div style={{ display: 'flex', width: '100%', gap: '10px' }}>
        {columns.map(col => (
          <div key={col.id} style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '5px' }}>
            <span style={{ fontSize: '14px', textAlign: 'center', fontWeight: 'bold' }}>{col.label}</span>
            <div className={`${style.cAumentosInfo} ${localStyle.styleBox18}`}>
              {(comp.aumentos || []).map((aumento, globalIndex) => {
                const currentTier = aumento.tier || 'plata';
                if (!!aumento.early === isEarly && aumento.apiNameGrande && currentTier === col.id) {
                  return (
                    <div key={globalIndex} className={`${localStyle.cAumento} ${localStyle.styleBox34}`} draggable onDragStart={e => handleDragStart(e, globalIndex)} onDragOver={e => e.preventDefault()} onDrop={e => handleDrop(e, globalIndex, col.id)} onContextMenu={e => toggleOp(globalIndex, e)} title="Arrastra para reordenar. Click derecho para marcar como OP">
                      <ImgAugment augment={AllAugments?.find(item => item.apiName === aumento.apiNameGrande)} />
                      {aumento.op && (
                        <div className={style.opAumento}>
                          <span className={style.textOP}>OP</span>
                        </div>
                      )}
                      <button onClick={() => removeAumento(globalIndex)} className={localStyle.styleBox22}>X</button>
                    </div>
                  );
                }
                return null;
              })}
              <div onDragOver={e => e.preventDefault()} onDrop={e => {
                e.preventDefault();
                const aug = e.dataTransfer.getData("augment");
                if (aug) {
                  addAumento(JSON.parse(aug).apiName, col.id);
                } else {
                  const fromIndexRaw = e.dataTransfer.getData("aumentoIndex");
                  if (fromIndexRaw !== "") {
                    e.stopPropagation();
                    const fromIndex = parseInt(fromIndexRaw, 10);
                    const newAumentos = [...(comp.aumentos || [])];
                    const itemToMove = newAumentos[fromIndex];
                    itemToMove.tier = col.id;
                    newAumentos.splice(fromIndex, 1);
                    newAumentos.push(itemToMove);
                    actualizarComposicionTFT({ aumentos: newAumentos });
                  }
                }
              }} className={localStyle.cAumentoSoltar}>
                <span className={localStyle.styleBox36}>Soltar aquí</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
const NivelesVisual = () => {
  const comp = useStore(datosCompos);
  const allChampionsTFT = useStore(dataTFTChampions);
  const addLevel = () => {
    const nuevosNiveles = [...(comp.niveles || [])];
    if (nuevosNiveles.length > 0) {
      const lastLevel = nuevosNiveles[nuevosNiveles.length - 1];
      const duplicatedLevel = JSON.parse(JSON.stringify(lastLevel));
      nuevosNiveles.push(duplicatedLevel);
    } else {
      nuevosNiveles.push({
        lv: 1,
        etapa: 1,
        ronda: 1,
        roll: false,
        campeones: []
      });
    }
    actualizarComposicionTFT({
      niveles: nuevosNiveles
    });
  };
  const removeLevel = index => {
    const nuevosNiveles = [...(comp.niveles || [])];
    nuevosNiveles.splice(index, 1);
    actualizarComposicionTFT({
      niveles: nuevosNiveles
    });
  };
  const updateLevel = (index, field, value) => {
    const nuevosNiveles = [...(comp.niveles || [])];
    nuevosNiveles[index][field] = value;
    actualizarComposicionTFT({
      niveles: nuevosNiveles
    });
  };
  const addChampion = (levelIndex, apiName) => {
    const nuevosNiveles = [...(comp.niveles || [])];
    if (!nuevosNiveles[levelIndex].campeones) nuevosNiveles[levelIndex].campeones = [];
    nuevosNiveles[levelIndex].campeones.push({
      apiNameCampeon: apiName,
      estrella: 1,
      apiNameItemsDelCampeon: []
    });
    actualizarComposicionTFT({
      niveles: nuevosNiveles
    });
  };
  const removeChampion = (levelIndex, champIndex) => {
    const nuevosNiveles = [...(comp.niveles || [])];
    nuevosNiveles[levelIndex].campeones.splice(champIndex, 1);
    actualizarComposicionTFT({
      niveles: nuevosNiveles
    });
  };
  return <div className={`${style.cBoxTitleInfo} ${style.cNiveles}`}>
      <span className={style.tBox}>Niveles</span>
      <div className={localStyle.styleBox37}>
        {(comp.niveles || []).map((nivel, levelIndex) => <div key={levelIndex} className={localStyle.styleBox38}>
            <div className={localStyle.styleBox39}>
              <label>Nivel: <input type="number" value={nivel.lv} onChange={e => updateLevel(levelIndex, 'lv', parseInt(e.target.value) || 0)} className={localStyle.styleBox40} /></label>
              <label>Etapa: <input type="number" value={nivel.etapa} onChange={e => updateLevel(levelIndex, 'etapa', parseInt(e.target.value) || 0)} className={localStyle.styleBox40} /></label>
              <label>Ronda: <input type="number" value={nivel.ronda} onChange={e => updateLevel(levelIndex, 'ronda', parseInt(e.target.value) || 0)} className={localStyle.styleBox40} /></label>
              <label className={localStyle.styleBox41}>
                <input type="checkbox" checked={nivel.roll} onChange={e => updateLevel(levelIndex, 'roll', e.target.checked)} />
                ¿Hacer Roll?
              </label>
              <button onClick={() => removeLevel(levelIndex)} className={localStyle.styleBox42}>X Nivel</button>
            </div>
            <div className={localStyle.styleBox43}>
              {(nivel.campeones || []).map((champ, champIndex) => {
            if (!champ.apiNameCampeon) return null;
            const champData = allChampionsTFT?.find(c => c.apiName === champ.apiNameCampeon);
            const imgUrl = champData?.tileIcon ? champData.tileIcon.includes("http") ? champData.tileIcon.toLowerCase().replace(".tex", ".png") : getLocalTftImage(champData.tileIcon, 'champions/tileIcon') : null;
            return <div key={champIndex} className={localStyle.styleBox44}>
                    {imgUrl ? <img src={imgUrl} alt={champ.apiNameCampeon} className={localStyle.styleBox45} /> : <span>?</span>}
                    <button onClick={() => removeChampion(levelIndex, champIndex)} className={localStyle.styleBox22}>X</button>
                  </div>;
          })}
              <div onDragOver={e => e.preventDefault()} onDrop={e => {
            e.preventDefault();
            const c = e.dataTransfer.getData("campeon");
            if (c) addChampion(levelIndex, JSON.parse(c).apiName || JSON.parse(c).name);
          }} className={localStyle.styleBox46}>
                <span className={localStyle.styleBox47}>+</span>
              </div>
            </div>
          </div>)}
        <button onClick={addLevel} className={localStyle.styleBox48}>+ Añadir Nivel</button>
      </div>
    </div>;
};
const PosicionamientoVisual = () => {
  const comp = useStore(datosCompos);
  const allChampionsTFT = useStore(dataTFTChampions);
  const AllItems = useStore(dataTFTAllItems);
  const AllAugments = useStore(dataTFTAllAugments);
  const AllTraits = useStore(dataTFTTraits);

  const addTablero = () => {
    const nuevoPosicionamiento = [...(comp.posicionamiento || [])];
    if (nuevoPosicionamiento.length > 0) {
      const lastTablero = nuevoPosicionamiento[nuevoPosicionamiento.length - 1];
      const duplicatedTablero = JSON.parse(JSON.stringify(lastTablero));
      duplicatedTablero.nombreTablero = "Tablero " + (nuevoPosicionamiento.length + 1);
      nuevoPosicionamiento.push(duplicatedTablero);
    } else {
      nuevoPosicionamiento.push({
        tablero: [],
        nombreTablero: "Tablero " + (nuevoPosicionamiento.length + 1),
        condicionExtra: null
      });
    }
    actualizarComposicionTFT({
      posicionamiento: nuevoPosicionamiento
    });
  };

  const moveTableroUp = (index) => {
    if (index === 0) return;
    const nuevoPosicionamiento = [...(comp.posicionamiento || [])];
    const temp = nuevoPosicionamiento[index - 1];
    nuevoPosicionamiento[index - 1] = nuevoPosicionamiento[index];
    nuevoPosicionamiento[index] = temp;
    actualizarComposicionTFT({ posicionamiento: nuevoPosicionamiento });
  };

  const moveTableroDown = (index) => {
    const nuevoPosicionamiento = [...(comp.posicionamiento || [])];
    if (index === nuevoPosicionamiento.length - 1) return;
    const temp = nuevoPosicionamiento[index + 1];
    nuevoPosicionamiento[index + 1] = nuevoPosicionamiento[index];
    nuevoPosicionamiento[index] = temp;
    actualizarComposicionTFT({ posicionamiento: nuevoPosicionamiento });
  };

  const removeTablero = index => {
    const nuevoPosicionamiento = [...(comp.posicionamiento || [])];
    nuevoPosicionamiento.splice(index, 1);
    actualizarComposicionTFT({
      posicionamiento: nuevoPosicionamiento
    });
  };

  const updateTableroName = (index, name) => {
    const nuevoPosicionamiento = [...(comp.posicionamiento || [])];
    nuevoPosicionamiento[index].nombreTablero = name;
    actualizarComposicionTFT({ posicionamiento: nuevoPosicionamiento });
  };

  const updateTableroCondicion = (index, condicion) => {
    const nuevoPosicionamiento = [...(comp.posicionamiento || [])];
    nuevoPosicionamiento[index].condicionExtra = condicion;
    actualizarComposicionTFT({ posicionamiento: nuevoPosicionamiento });
  };

  const renderCondicionIcon = (condicion) => {
    if (!condicion) return <span style={{ color: '#ccc', fontSize: '18px' }}>+</span>;
    let imgUrl = null;
    let name = "";
    
    if (condicion.type === 'campeon') {
      const data = allChampionsTFT?.find(c => c.apiName === condicion.apiName);
      if (data) {
        imgUrl = getLocalTftImage(data.tileIcon, 'champions/tileIcon');
        name = data.name;
      }
    } else if (condicion.type === 'item') {
      const data = AllItems?.find(i => i.apiName === condicion.apiName);
      if (data) {
        imgUrl = getLocalTftImage(data.icon, 'items');
        name = data.name;
      }
    } else if (condicion.type === 'augment') {
      const data = AllAugments?.find(a => a.apiName === condicion.apiName);
      if (data) {
        imgUrl = getLocalTftImage(data.icon, 'augments/choiceui');
        name = data.name;
      }
    } else if (condicion.type === 'trait') {
      const data = AllTraits?.find(t => t.apiName === condicion.apiName);
      if (data) {
        imgUrl = getLocalTftImage(data.icon, 'traits');
        name = data.name;
      }
    } else if (condicion.type === 'extra') {
      const extrasMap = {
        "Win Streak": "/tft/assets/WinStreak.webp",
        "Loss Streak": "/tft/assets/LossStreak.webp",
        "orbedecampeon": "/tft/assets/Orbe.webp",
        "3 estrellas": "/tft/assets/3estrellas.webp",
        "4 estrellas": "/tft/assets/4estrellas.webp"
      };
      imgUrl = extrasMap[condicion.apiName];
      name = condicion.apiName;
    }

    if (imgUrl) {
      return (
        <>
          <img src={imgUrl} alt={name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} title={name} />
          <button onClick={(e) => { e.stopPropagation(); updateTableroCondicion(null); }} className={localStyle.styleBox22} style={{ position: 'absolute', top: -5, right: -5 }}>X</button>
        </>
      );
    }
    return <span style={{ color: '#ccc' }}>?</span>;
  };

  return <div className={`${style.cBoxTitleInfo} ${style.cPosicionamiento}`}>
      <span className={style.tBox}>Posicionamiento</span>
      <div className={`${style.cPosicionamientoInfo} ${localStyle.styleBox49}`}>
        {(comp.posicionamiento || []).map((pos, index) => <div key={index} className={localStyle.styleBox50}>
            <div className={localStyle.styleBox51} style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
              
              <div
                onDragOver={e => e.preventDefault()}
                onDrop={e => {
                  e.preventDefault();
                  const champ = e.dataTransfer.getData("campeon");
                  const item = e.dataTransfer.getData("item");
                  const aug = e.dataTransfer.getData("augment") || e.dataTransfer.getData("aumento");
                  const trait = e.dataTransfer.getData("sinergia") || e.dataTransfer.getData("trait");
                  const extra = e.dataTransfer.getData("extra");

                  if (champ) updateTableroCondicion(index, { type: 'campeon', apiName: JSON.parse(champ).apiName || JSON.parse(champ).name });
                  else if (item) updateTableroCondicion(index, { type: 'item', apiName: JSON.parse(item).apiName || JSON.parse(item).name });
                  else if (aug) updateTableroCondicion(index, { type: 'augment', apiName: JSON.parse(aug).apiName || JSON.parse(aug).name });
                  else if (trait) updateTableroCondicion(index, { type: 'trait', apiName: JSON.parse(trait).apiName || JSON.parse(trait).name });
                  else if (extra) updateTableroCondicion(index, { type: 'extra', apiName: extra });
                }}
                style={{ width: '40px', height: '40px', border: '1px dashed #ccc', display: 'flex', justifyContent: 'center', alignItems: 'center', position: 'relative', cursor: 'pointer', background: 'rgba(0,0,0,0.3)', borderRadius: '4px' }}
                title="Arrastra un campeón, ítem, aumento o extra aquí"
              >
                {renderCondicionIcon(pos.condicionExtra)}
              </div>

              <input 
                type="text" 
                value={pos.nombreTablero !== undefined ? pos.nombreTablero : pos.info || `Tablero ${index + 1}`} 
                onChange={(e) => updateTableroName(index, e.target.value)}
                style={{ flex: 1, padding: '5px 10px', background: 'rgba(0,0,0,0.5)', border: '1px solid #444', color: 'white', borderRadius: '4px', fontSize: '16px' }}
                placeholder={`Tablero ${index + 1}`}
              />
              
              <div style={{ display: 'flex', gap: '5px' }}>
                <button onClick={() => moveTableroUp(index)} className={localStyle.styleBox52} style={{ padding: '5px 10px', background: '#333', opacity: index === 0 ? 0.5 : 1 }} title="Subir Tablero" disabled={index === 0}>↑</button>
                <button onClick={() => moveTableroDown(index)} className={localStyle.styleBox52} style={{ padding: '5px 10px', background: '#333', opacity: index === (comp.posicionamiento || []).length - 1 ? 0.5 : 1 }} title="Bajar Tablero" disabled={index === (comp.posicionamiento || []).length - 1}>↓</button>
                <button onClick={() => removeTablero(index)} className={localStyle.styleBox52}>X Tablero</button>
              </div>
            </div>
            <NuevoBuilderTFT posicionIndex={index} />
          </div>)}
        <button onClick={addTablero} className={localStyle.styleBox48}>+ Añadir Tablero</button>
      </div>
    </div>;
};
  const PlanB = () => {
    const comp = useStore(datosCompos);
    const allChampionsTFT = useStore(dataTFTChampions);

    const addPlanBRow = () => {
      const nuevosPlanB = [...(comp.planB || [])];
      nuevosPlanB.push([null, null]);
      actualizarComposicionTFT({ planB: nuevosPlanB });
    };

    const updatePlanBChamp = (rowIndex, positionIndex, apiName) => {
      const nuevosPlanB = [...(comp.planB || [])];
      nuevosPlanB[rowIndex][positionIndex] = apiName;
      actualizarComposicionTFT({ planB: nuevosPlanB });
    };

    const removePlanBRow = (rowIndex) => {
      const nuevosPlanB = [...(comp.planB || [])];
      nuevosPlanB.splice(rowIndex, 1);
      actualizarComposicionTFT({ planB: nuevosPlanB });
    };

    return (
      <div className={`${style.cBoxTitleInfo} ${style.cPlanB}`} style={{ width: '100%' }}>
        <span className={style.tBox}>Plan B (Reemplazos)</span>
        <div className={localStyle.styleBox37}>
          {(comp.planB || []).map((row, rowIndex) => (
            <div key={rowIndex} className={localStyle.styleBox38} style={{ display: 'flex', alignItems: 'center', gap: '20px', padding: '10px', background: 'rgba(0,0,0,0.2)', borderRadius: '8px' }}>
              
              {/* Left Champ */}
              <div
                onDragOver={e => e.preventDefault()}
                onDrop={e => {
                  e.preventDefault();
                  const c = e.dataTransfer.getData("campeon");
                  if (c) updatePlanBChamp(rowIndex, 0, JSON.parse(c).apiName || JSON.parse(c).name);
                }}
                className={localStyle.styleBox46}
                style={{ width: '60px', height: '60px', border: '1px dashed #ccc', display: 'flex', justifyContent: 'center', alignItems: 'center', position: 'relative', cursor: 'pointer' }}
              >
                {row[0] ? (
                  <>
                    <img src={getLocalTftImage(allChampionsTFT.find(c => c.apiName === row[0])?.tileIcon, 'champions/tileIcon')} style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt="champ" />
                    <button onClick={() => updatePlanBChamp(rowIndex, 0, null)} className={localStyle.styleBox22}>X</button>
                  </>
                ) : <span style={{ color: '#ccc', fontSize: '24px' }}>+</span>}
              </div>

              <span style={{ fontSize: '26px', fontWeight: 'bold', color: 'white' }}>{'⇄'}</span>

              {/* Right Champ */}
              <div
                onDragOver={e => e.preventDefault()}
                onDrop={e => {
                  e.preventDefault();
                  const c = e.dataTransfer.getData("campeon");
                  if (c) updatePlanBChamp(rowIndex, 1, JSON.parse(c).apiName || JSON.parse(c).name);
                }}
                className={localStyle.styleBox46}
                style={{ width: '60px', height: '60px', border: '1px dashed #ccc', display: 'flex', justifyContent: 'center', alignItems: 'center', position: 'relative', cursor: 'pointer' }}
              >
                {row[1] ? (
                  <>
                    <img src={getLocalTftImage(allChampionsTFT.find(c => c.apiName === row[1])?.tileIcon, 'champions/tileIcon')} style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt="champ" />
                    <button onClick={() => updatePlanBChamp(rowIndex, 1, null)} className={localStyle.styleBox22}>X</button>
                  </>
                ) : <span style={{ color: '#ccc', fontSize: '24px' }}>+</span>}
              </div>

              <button onClick={() => removePlanBRow(rowIndex)} className={localStyle.styleBox42} style={{ marginLeft: 'auto' }}>X Eliminar Reemplazo</button>
            </div>
          ))}
          <button onClick={addPlanBRow} className={localStyle.styleBox48}>+ Añadir Reemplazo</button>
        </div>
      </div>
    );
  };

const BestBuildYMejoresItemsVisual = () => {
  const comp = useStore(datosCompos);
  const currentVersion = useStore(versionTFT);
  const allChampionsTFT = useStore(dataTFTChampions);
  const allItemsTFT = useStore(dataTFTAllItems);
  const itemizacionPorSet = useStore($itemizacionPorSet);
  const targetSet = String(currentVersion === "pbe" ? setNumberPBE : setNumberLatest);
  const setItemizacionMap = itemizacionPorSet?.[targetSet] || {};
  const bestBuild = comp.bestBuild || [];

  // Filtrar campeones únicamente del set activo (evita mezclar Set 18 y Set 19 en el selector)
  const activeSetChampions = (allChampionsTFT || [])
    .filter((c) => {
      const apiLower = String(c?.apiName || "").toLowerCase();
      return (
        (c?.tft_set && String(c.tft_set) === targetSet) ||
        apiLower.startsWith(`tft${targetSet}_`)
      );
    })
    .sort((a, b) => (a.name || "").localeCompare(b.name || ""));

  const craftableApiSet = buildCraftableApiSet(allItemsTFT || [], AllCraftableItems(allItemsTFT || []));

  // Recalcula `mejoresItems` (Artefactos, Radiantes, Emblemas, Especiales) estrictamente a partir
  // de las combinaciones activas en `bestBuild` para esta composición y sincroniza `condiciones` de tipo Item.
  const commitBestBuild = (newBestBuild) => {
    const derivedMejoresItems = deriveMejoresItemsFromBestBuild(
      newBestBuild,
      allItemsTFT || [],
      craftableApiSet
    );
    const syncedCondiciones = syncItemCondicionesFromMejoresItems(comp.condiciones, derivedMejoresItems);
    actualizarComposicionTFT({
      bestBuild: newBestBuild,
      mejoresItems: derivedMejoresItems,
      condiciones: syncedCondiciones
    });
  };

  const mejoresItems = comp.mejoresItems || {
    Artefactos: [],
    Radiantes: [],
    Emblemas: [],
    Especiales: []
  };
  const handleMejoresItemsUpdate = newMejoresItems => {
    const syncedCondiciones = syncItemCondicionesFromMejoresItems(comp.condiciones, newMejoresItems);
    actualizarComposicionTFT({
      mejoresItems: newMejoresItems,
      condiciones: syncedCondiciones
    });
  };

  // Obtiene el estado OP / OPM actual de un Extra Item para un campeón
  const getExtraItemOpStatus = (champApiName, itemApiName) => {
    const conds = Array.isArray(comp.condiciones) ? comp.condiciones : [];
    const exact = conds.find(
      (c) =>
        (c?.condType || c?.condTypeGrande || c?.type) === "Item" &&
        c.apiNameGrande === itemApiName &&
        (c.ApiNamePequeno || c.apiNamePequeno || "") === champApiName
    );
    if (exact) return exact.op || false;
    const fallback = conds.find(
      (c) =>
        (c?.condType || c?.condTypeGrande || c?.type) === "Item" &&
        c.apiNameGrande === itemApiName
    );
    return fallback?.op || false;
  };

  // Click derecho en Extra Items: cicla Normal -> OP -> OPM -> Normal
  const toggleExtraItemOp = (e, champApiName, itemApiName) => {
    e.preventDefault();
    const synced = syncItemCondicionesFromMejoresItems(comp.condiciones, mejoresItems);
    const idx = synced.findIndex(
      (c) =>
        (c?.condType || c?.condTypeGrande || c?.type) === "Item" &&
        c.apiNameGrande === itemApiName &&
        (c.ApiNamePequeno || c.apiNamePequeno || "") === champApiName
    );
    if (idx === -1) return;
    const currentOp = synced[idx].op;
    let nextOp = false;
    if (!currentOp) nextOp = true;
    else if (currentOp === true) nextOp = "opm";
    else nextOp = false;

    synced[idx] = { ...synced[idx], op: nextOp };
    actualizarComposicionTFT({ condiciones: synced });
  };
  const addBestBuildRow = () => {
    const newBestBuild = [...bestBuild];
    newBestBuild.push({
      apiNameCampeon: "",
      apiNameItemsBisDelCampeon: [["", "", ""]],
      apiNameItemsSpecialBisDelCampeon: [["", "", ""]]
    });
    commitBestBuild(newBestBuild);
  };
  const removeBestBuildRow = index => {
    const newBestBuild = [...bestBuild];
    newBestBuild.splice(index, 1);
    commitBestBuild(newBestBuild);
  };
  const moveBestBuildRow = (index, direction) => {
    const newBestBuild = [...bestBuild];
    if (index + direction < 0 || index + direction >= newBestBuild.length) return;
    const temp = newBestBuild[index];
    newBestBuild[index] = newBestBuild[index + direction];
    newBestBuild[index + direction] = temp;
    actualizarComposicionTFT({ bestBuild: newBestBuild });
  };
  const moveItemsRowInBestBuild = (rowIndex, type, listIdx, direction) => {
    const newBestBuild = [...bestBuild];
    const itemsList = [...(newBestBuild[rowIndex][type] || [])];
    if (listIdx + direction < 0 || listIdx + direction >= itemsList.length) return;
    const temp = itemsList[listIdx];
    itemsList[listIdx] = itemsList[listIdx + direction];
    itemsList[listIdx + direction] = temp;
    newBestBuild[rowIndex] = { ...newBestBuild[rowIndex], [type]: itemsList };
    actualizarComposicionTFT({ bestBuild: newBestBuild });
  };
  const updateBestBuildChamp = (index, apiName) => {
    const newBestBuild = [...bestBuild];
    const dbRecord = apiName ? findChampionItemizacion(setItemizacionMap, apiName) : null;

    const autoBis =
      dbRecord && Array.isArray(dbRecord.bis) && dbRecord.bis.length > 0
        ? dbRecord.bis.map((r) => normalizeTriplet(r))
        : [["", "", ""]];
    const autoSpecial =
      dbRecord && Array.isArray(dbRecord.special_bis) && dbRecord.special_bis.length > 0
        ? dbRecord.special_bis.map((r) => normalizeTriplet(r))
        : [["", "", ""]];

    newBestBuild[index] = {
      ...newBestBuild[index],
      apiNameCampeon: apiName,
      apiNameItemsBisDelCampeon: apiName ? autoBis : [["", "", ""]],
      apiNameItemsSpecialBisDelCampeon: apiName ? autoSpecial : [["", "", ""]]
    };

    commitBestBuild(newBestBuild);
  };
  const restoreBestBuildFromDb = (index) => {
    const champApi = bestBuild[index]?.apiNameCampeon;
    if (!champApi) return;
    updateBestBuildChamp(index, champApi);
  };
  const updateBestBuildItem = (rowIndex, type, listIdx, itemIndex, itemApiName) => {
    const newBestBuild = [...bestBuild];
    const currentRows = newBestBuild[rowIndex][type] || [["", "", ""]];
    const newItemsList = currentRows.map((r) => [...r]);
    if (!newItemsList[listIdx]) newItemsList[listIdx] = ["", "", ""];
    newItemsList[listIdx][itemIndex] = itemApiName || "";
    newBestBuild[rowIndex] = {
      ...newBestBuild[rowIndex],
      [type]: newItemsList
    };
    commitBestBuild(newBestBuild);
  };
  const addItemsRowToBestBuild = (rowIndex, type) => {
    const newBestBuild = [...bestBuild];
    const currentRows = newBestBuild[rowIndex][type] || [["", "", ""]];
    newBestBuild[rowIndex] = {
      ...newBestBuild[rowIndex],
      [type]: [...currentRows, ["", "", ""]]
    };
    actualizarComposicionTFT({
      bestBuild: newBestBuild
    });
  };
  const removeItemsRowFromBestBuild = (rowIndex, type, listIdx) => {
    const newBestBuild = [...bestBuild];
    const nextRows = [...(newBestBuild[rowIndex][type] || [])];
    nextRows.splice(listIdx, 1);
    newBestBuild[rowIndex] = {
      ...newBestBuild[rowIndex],
      [type]: nextRows.length > 0 ? nextRows : [["", "", ""]]
    };
    // Solo se remueve en esta composición (NO borra de la BD global) y recalcula Extra Items / indicadores
    commitBestBuild(newBestBuild);
  };
  const updateMejoresItems = (cat, champApiName, itemsArr) => {
    const newMejoresItems = {
      ...mejoresItems
    };
    const catArray = [...(newMejoresItems[cat] || [])];
    const idx = catArray.findIndex(c => c.apiNameCampeon === champApiName);
    if (idx !== -1) {
      catArray[idx] = {
        ...catArray[idx],
        apiNameItemsDelCampeon: itemsArr
      };
    } else {
      catArray.push({
        apiNameCampeon: champApiName,
        apiNameItemsDelCampeon: itemsArr
      });
    }
    newMejoresItems[cat] = catArray;
    handleMejoresItemsUpdate(newMejoresItems);
  };

  // ---------------- Importar builds desde MetaTFT ----------------
  const storedMetaSource = getStoredMetaTFTSource(bestBuild);
  const syncGlobal = useStore($metaTFTSyncGlobal);
  const compMetaUrl = comp?.metaTFTUrl ?? storedMetaSource?.url ?? "";
  const [metaMinCount, setMetaMinCount] = useState(storedMetaSource?.minCount ?? METATFT_DEFAULTS.minCount);
  const [metaDays, setMetaDays] = useState(storedMetaSource?.days ?? METATFT_DEFAULTS.days);
  const [metaMinRank, setMetaMinRank] = useState(storedMetaSource?.minRank || METATFT_DEFAULTS.minRank);
  const [metaLoading, setMetaLoading] = useState(false);
  const [metaMensajes, setMetaMensajes] = useState([]);
  const [metaStatsAbiertas, setMetaStatsAbiertas] = useState({});

  // Al cambiar de composición (editar otra o crear nueva), sincronizar siempre los controles MetaTFT de ESA compo
  useEffect(() => {
    setMetaMinCount(storedMetaSource?.minCount ?? METATFT_DEFAULTS.minCount);
    setMetaDays(storedMetaSource?.days ?? METATFT_DEFAULTS.days);
    setMetaMinRank(storedMetaSource?.minRank || METATFT_DEFAULTS.minRank);
    setMetaMensajes([]);
    setMetaStatsAbiertas({});
  }, [comp?.id, storedMetaSource?.fetchedAt]);

  const importarDesdeMetaTFT = async () => {
    const url = String(compMetaUrl || "").trim();
    if (!isMetaTFTExplorerUrl(url)) {
      setMetaMensajes(["Pegá una URL del Data Explorer de MetaTFT (https://www.metatft.com/explorer?tab=builds...)."]);
      return;
    }
    const champions = [...new Set(bestBuild.map((b) => b?.apiNameCampeon).filter(Boolean))];
    if (champions.length === 0) {
      setMetaMensajes(['Primero añadí y seleccioná los campeones con "+ Añadir Campeón a Best Build".']);
      return;
    }

    setMetaLoading(true);
    setMetaMensajes([]);
    try {
      const response = await fetchMetaTFTBuilds(
        { url, champions, setNumber: targetSet, minCount: metaMinCount, days: metaDays, minRank: metaMinRank },
        getItemizacionAuthHeaders()
      );
      const { bestBuild: nuevo, avisos, actualizados } = applyMetaTFTToBestBuild(
        bestBuild,
        response,
        allItemsTFT || [],
        targetSet
      );
      actualizarComposicionTFT({ metaTFTUrl: url });
      commitBestBuild(nuevo);
      const src = response.source || {};
      setMetaMensajes([
        `✅ ${actualizados} campeón(es) actualizados · ${src.totalGames?.toLocaleString?.() ?? src.totalGames} partidas analizadas · Parche ${src.patch || "?"} · Min Count ${src.minCount}`,
        ...avisos,
      ]);
    } catch (err) {
      setMetaMensajes([`❌ ${err.message}`]);
    } finally {
      setMetaLoading(false);
    }
  };

  const fmtSigned = (v) => (typeof v === "number" ? `${v > 0 ? "+" : ""}${v.toFixed(2)}` : "-");

  const renderMetaStats = (build, rowIndex) => {
    const meta = build?.metaTFT;
    if (!meta?.builds) return null;
    const abierta = !!metaStatsAbiertas[rowIndex];
    const sinEquivalente = Array.isArray(meta.sinEquivalente) ? meta.sinEquivalente : [];
    return (
      <div style={{ marginTop: '8px', background: 'rgba(0,0,0,0.25)', borderRadius: '6px', padding: '6px 8px' }}>
        {sinEquivalente.length > 0 && (
          <div style={{ marginBottom: '6px', padding: '6px 8px', border: '1px solid #b45309', background: 'rgba(180,83,9,0.15)', borderRadius: '4px', fontSize: '12px', color: '#fbbf24' }}>
            <strong>⚠ Ítems de MetaTFT sin equivalente en tu catálogo</strong>
            <ul style={{ margin: '4px 0 0 16px', padding: 0 }}>
              {sinEquivalente.map((it) => (
                <li key={it.metaApi}>
                  <code style={{ color: '#fff' }}>{it.metaApi}</code>
                  {it.name && it.name !== it.metaApi ? <> — nombre en MetaTFT: <strong style={{ color: '#fff' }}>{it.name}</strong></> : null}
                </li>
              ))}
            </ul>
            <span style={{ fontSize: '11px', color: '#ccc' }}>Corregilo en <code>METATFT_ITEM_ALIASES</code> (src/utils/metaTFTBuilds.js) y volvé a traer las builds.</span>
          </div>
        )}
        <button
          type="button"
          onClick={() => setMetaStatsAbiertas((p) => ({ ...p, [rowIndex]: !p[rowIndex] }))}
          style={{ background: 'transparent', color: '#7dd3fc', border: 'none', cursor: 'pointer', fontSize: '12px', padding: 0 }}
        >
          {abierta ? '▾' : '▸'} Stats MetaTFT ({meta.metaUnit}) · Min Count {meta.source?.minCount} · {meta.source?.fetchedAt ? new Date(meta.source.fetchedAt).toLocaleString() : ''}
        </button>
        {abierta && METATFT_CATEGORIES.map(({ key, label }) => {
          const lista = meta.builds[key] || [];
          if (lista.length === 0) return null;
          return (
            <div key={key} style={{ marginTop: '6px' }}>
              <strong style={{ fontSize: '12px', color: '#e5c07b' }}>{label}</strong>
              <table style={{ width: '100%', fontSize: '11px', borderCollapse: 'collapse', color: '#ddd' }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: '#999' }}>
                    <th>Build</th><th>Avg Place</th><th>Place Change</th><th>Top 4</th><th>Win</th><th>Frecuencia</th>
                  </tr>
                </thead>
                <tbody>
                  {lista.map((b, i) => (
                    <tr key={i} style={{ borderTop: '1px solid #333' }}>
                      <td style={{ display: 'flex', gap: '2px', alignItems: 'center', padding: '2px 0' }}>
                        {(b.items || []).map((api, j) => {
                          const itemData = allItemsTFT?.find((it) => it.apiName === api);
                          const img = itemData?.icon ? (itemData.icon.includes("http") ? itemData.icon.toLowerCase().replace(".tex", ".png") : getLocalTftImage(itemData.icon, 'items')) : null;
                          return img
                            ? <img key={j} src={img} alt={api} title={b.itemNames?.[j] || api} style={{ width: '22px', height: '22px' }} />
                            : <span key={j} title={api} style={{ fontSize: '10px', color: '#f87171' }}>{b.itemNames?.[j] || api}</span>;
                        })}
                      </td>
                      <td>{b.avgPlace?.toFixed?.(2) ?? b.avgPlace}</td>
                      <td style={{ color: b.placeChange < 0 ? '#4ade80' : '#facc15' }}>{fmtSigned(b.placeChange)}</td>
                      <td>{b.top4Rate}%</td>
                      <td>{b.winRate}%</td>
                      <td>{b.frequency}{b.frequencyPct != null ? ` (${b.frequencyPct}%)` : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        })}
      </div>
    );
  };

  return <div className={`${style.cBoxTitleInfo} ${style.cBestItems}`}>
      <span className={style.tBox}>Mejores Builds y Objetos Extra</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'flex-end', padding: '10px', margin: '8px 0', background: 'rgba(14,116,144,0.15)', border: '1px solid #0e7490', borderRadius: '8px' }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: '3px', flex: '1 1 360px', fontSize: '12px', color: '#ccc' }}>
          URL de MetaTFT (Data Explorer → Builds)
          <input
            type="url"
            value={compMetaUrl}
            onChange={(e) => actualizarComposicionTFT({ metaTFTUrl: e.target.value })}
            placeholder="https://www.metatft.com/explorer?tab=builds&unit=..."
            style={{ padding: '6px 8px', background: '#111', color: '#fff', border: '1px solid #444', borderRadius: '4px' }}
          />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: '3px', width: '90px', fontSize: '12px', color: '#ccc' }}>
          Min Count
          <input
            type="number"
            min="1"
            value={metaMinCount}
            onChange={(e) => setMetaMinCount(e.target.value)}
            style={{ padding: '6px 8px', background: '#111', color: '#fff', border: '1px solid #444', borderRadius: '4px' }}
          />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: '3px', width: '80px', fontSize: '12px', color: '#ccc' }}>
          Días
          <select value={metaDays} onChange={(e) => setMetaDays(Number(e.target.value))} style={{ padding: '6px', background: '#111', color: '#fff', border: '1px solid #444', borderRadius: '4px' }}>
            {[1, 2, 3, 4, 5, 6, 7].map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: '3px', width: '110px', fontSize: '12px', color: '#ccc' }}>
          Rango
          <select value={metaMinRank} onChange={(e) => setMetaMinRank(e.target.value)} style={{ padding: '6px', background: '#111', color: '#fff', border: '1px solid #444', borderRadius: '4px' }}>
            {METATFT_RANK_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        </label>
        <button
          type="button"
          onClick={importarDesdeMetaTFT}
          disabled={metaLoading}
          title="Trae builds que superen el % mínimo de frecuencia: Normales ≥1.5%, Artefactos ≥1.5%, Radiantes/Emblemas ≥0.5%"
          style={{ padding: '8px 14px', background: metaLoading ? '#444' : '#0e7490', color: '#fff', border: 'none', borderRadius: '4px', cursor: metaLoading ? 'wait' : 'pointer', fontWeight: 'bold' }}
        >
          {metaLoading ? 'Consultando MetaTFT…' : '⬇ Traer builds de MetaTFT'}
        </button>
        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#ccc', width: '100%' }}>
          <input type="checkbox" checked={syncGlobal} onChange={(e) => $metaTFTSyncGlobal.set(e.target.checked)} />
          Al guardar, copiar también las builds importadas a "Itemización Campeones" (general). Si está desmarcado se guardan solo en esta composición.
        </label>
        {metaMensajes.length > 0 && (
          <div style={{ width: '100%', fontSize: '12px', color: '#ddd', display: 'flex', flexDirection: 'column', gap: '2px' }}>
            {metaMensajes.map((m, i) => <span key={i}>{m}</span>)}
          </div>
        )}
      </div>
      <div className={`${style.cBestItemsInfo} ${localStyle.styleBox53}`}>
        
        {bestBuild.map((build, rowIndex) => {
        const champData = allChampionsTFT?.find(c => c.apiName === build.apiNameCampeon);
        const champImgUrl = champData?.tileIcon ? champData.tileIcon.includes("http") ? champData.tileIcon.toLowerCase().replace(".tex", ".png") : getLocalTftImage(champData.tileIcon, 'champions/tileIcon') : null;
        return <div key={rowIndex} className={localStyle.styleBox54}>
              <div className={localStyle.styleBox55}>
                
                {/* Campeón D&D */}
                <div style={{
              border: champImgUrl ? 'none' : '2px dashed #0af'
            }} onDragOver={e => e.preventDefault()} onDrop={e => {
              e.preventDefault();
              const c = e.dataTransfer.getData("campeon");
              if (c) updateBestBuildChamp(rowIndex, JSON.parse(c).apiName || JSON.parse(c).name);
            }} onDoubleClick={() => updateBestBuildChamp(rowIndex, "")} className={localStyle.styleBox56}>
                  {champImgUrl ? <img src={champImgUrl} alt={build.apiNameCampeon} className={localStyle.styleBox57} /> : 
                    <div style={{display: 'flex', flexDirection: 'column', gap: '5px', alignItems: 'center'}}>
                      <span className={localStyle.styleBox58}>Arrastrar Campeón</span>
                      <select 
                        onChange={(e) => {
                          if (e.target.value) updateBestBuildChamp(rowIndex, e.target.value);
                        }}
                        style={{ background: '#111', color: '#fff', border: '1px solid #333', padding: '2px', fontSize: '10px', maxWidth: '80px' }}
                      >
                        <option value="">Seleccionar...</option>
                        {activeSetChampions.map(c => <option key={c.apiName} value={c.apiName}>{c.name}</option>)}
                      </select>
                    </div>
                  }
                </div>

                {/* BIS y Special BIS */}
                <div className={localStyle.styleBox59}>
                  {/* Item BIS */}
                  <div className={localStyle.styleBox25}>
                    <strong className={localStyle.styleBox60}>Item BIS (Principal)</strong>
                    {(build.apiNameItemsBisDelCampeon || [["", "", ""]]).map((itemList, listIdx) => {
                      const hasAnyItem = Array.isArray(itemList) && itemList.some(Boolean);
                      const buildStats = findBuildMetaStats(build, itemList);
                      const foundPlaceChange =
                        buildStats && typeof buildStats.placeChange === "number" && !Number.isNaN(buildStats.placeChange)
                          ? buildStats.placeChange
                          : null;
                      const placeChangeVal = hasAnyItem ? (foundPlaceChange !== null ? foundPlaceChange : 0) : null;
                      const freqLabel =
                        buildStats?.frequencyPct != null
                          ? `${buildStats.frequencyPct}%`
                          : buildStats?.frequency != null
                            ? `${buildStats.frequency}`
                            : null;
                      return <div key={listIdx} className={localStyle.styleBox61}>
                        {[0, 1, 2].map(itemIndex => {
                    const apiNameItem = itemList[itemIndex];
                    const itemData = allItemsTFT?.find(i => i.apiName === apiNameItem);
                    const itemImgUrl = itemData?.icon ? itemData.icon.includes("http") ? itemData.icon.toLowerCase().replace(".tex", ".png") : getLocalTftImage(itemData.icon, 'items') : null;
                    return <div key={itemIndex} draggable={!!itemImgUrl} onDragStart={e => {
                      e.dataTransfer.setData("text/plain", apiNameItem);
                    }} onDragEnd={e => {
                      if (e.dataTransfer.dropEffect === "none") {
                        updateBestBuildItem(rowIndex, "apiNameItemsBisDelCampeon", listIdx, itemIndex, "");
                      }
                    }} onDragOver={e => e.preventDefault()} onDrop={e => {
                      e.preventDefault();
                      const item = e.dataTransfer.getData("item");
                      if (item) updateBestBuildItem(rowIndex, "apiNameItemsBisDelCampeon", listIdx, itemIndex, JSON.parse(item).apiName);
                    }} onDoubleClick={() => updateBestBuildItem(rowIndex, "apiNameItemsBisDelCampeon", listIdx, itemIndex, "")} className={localStyle.styleBox62}>
                              {itemImgUrl ? <img src={itemImgUrl} alt={apiNameItem} className={localStyle.styleBox45} /> : apiNameItem ? <span title={`Ítem de MetaTFT sin equivalente en tu catálogo: ${apiNameItem}`} style={{ fontSize: '8px', lineHeight: '9px', color: '#fbbf24', wordBreak: 'break-all', textAlign: 'center', padding: '2px', overflow: 'hidden' }}>⚠ {apiNameItem}</span> : null}
                            </div>;
                  })}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', marginLeft: '5px' }}>
                          <button onClick={() => moveItemsRowInBestBuild(rowIndex, "apiNameItemsBisDelCampeon", listIdx, -1)} style={{ background: '#333', color: 'white', border: 'none', borderRadius: '2px', cursor: 'pointer', padding: '1px 5px', fontSize: '10px' }}>↑</button>
                          <button onClick={() => removeItemsRowFromBestBuild(rowIndex, "apiNameItemsBisDelCampeon", listIdx)} className={localStyle.styleBox63} style={{ margin: 0 }}>-</button>
                          <button onClick={() => moveItemsRowInBestBuild(rowIndex, "apiNameItemsBisDelCampeon", listIdx, 1)} style={{ background: '#333', color: 'white', border: 'none', borderRadius: '2px', cursor: 'pointer', padding: '1px 5px', fontSize: '10px' }}>↓</button>
                        </div>
                        {placeChangeVal !== null && (
                          <span
                            className={`${localStyle.placeChangeTag} ${placeChangeVal < 0 ? localStyle.placeChangePositive : localStyle.placeChangeNonPositive}`}
                            title={
                              buildStats
                                ? `Place Change: ${formatPlaceChange(placeChangeVal)} · Frecuencia: ${buildStats.frequencyPct != null ? `${buildStats.frequencyPct}%` : "-"} (${buildStats.frequency ?? 0} partidas) · Avg: ${buildStats.avgPlace ?? "-"}`
                                : "Place Change - Frecuency"
                            }
                          >
                            <span>{formatPlaceChange(placeChangeVal)}</span>
                            {freqLabel && <span className={localStyle.freqSubTag}>{freqLabel}</span>}
                          </span>
                        )}
                      </div>;
                    })}
                    <button onClick={() => addItemsRowToBestBuild(rowIndex, "apiNameItemsBisDelCampeon")} className={localStyle.styleBox64}>+ Fila BIS</button>
                  </div>
                  
                  <div className={localStyle.styleBox25}>
                    <strong className={localStyle.styleBox60}>Special BIS (Situacional)</strong>
                    {(build.apiNameItemsSpecialBisDelCampeon || [["", "", ""]]).map((itemList, listIdx) => {
                      const hasAnyItem = Array.isArray(itemList) && itemList.some(Boolean);
                      const buildStats = findBuildMetaStats(build, itemList);
                      const foundPlaceChange =
                        buildStats && typeof buildStats.placeChange === "number" && !Number.isNaN(buildStats.placeChange)
                          ? buildStats.placeChange
                          : null;
                      const placeChangeVal = hasAnyItem ? (foundPlaceChange !== null ? foundPlaceChange : 0) : null;
                      const freqLabel =
                        buildStats?.frequencyPct != null
                          ? `${buildStats.frequencyPct}%`
                          : buildStats?.frequency != null
                            ? `${buildStats.frequency}`
                            : null;
                      return <div key={listIdx} className={localStyle.styleBox65}>
                        {[0, 1, 2].map(itemIndex => {
                    const apiNameItem = itemList[itemIndex];
                    const itemData = allItemsTFT?.find(i => i.apiName === apiNameItem);
                    const itemImgUrl = itemData?.icon ? itemData.icon.includes("http") ? itemData.icon.toLowerCase().replace(".tex", ".png") : getLocalTftImage(itemData.icon, 'items') : null;
                    return <div key={itemIndex} draggable={!!itemImgUrl} onDragStart={e => {
                      e.dataTransfer.setData("text/plain", apiNameItem);
                    }} onDragEnd={e => {
                      if (e.dataTransfer.dropEffect === "none") {
                        updateBestBuildItem(rowIndex, "apiNameItemsSpecialBisDelCampeon", listIdx, itemIndex, "");
                      }
                    }} onDragOver={e => e.preventDefault()} onDrop={e => {
                      e.preventDefault();
                      const item = e.dataTransfer.getData("item");
                      if (item) updateBestBuildItem(rowIndex, "apiNameItemsSpecialBisDelCampeon", listIdx, itemIndex, JSON.parse(item).apiName);
                    }} onDoubleClick={() => updateBestBuildItem(rowIndex, "apiNameItemsSpecialBisDelCampeon", listIdx, itemIndex, "")} className={localStyle.styleBox62}>
                              {itemImgUrl ? <img src={itemImgUrl} alt={apiNameItem} className={localStyle.styleBox45} /> : apiNameItem ? <span title={`Ítem de MetaTFT sin equivalente en tu catálogo: ${apiNameItem}`} style={{ fontSize: '8px', lineHeight: '9px', color: '#fbbf24', wordBreak: 'break-all', textAlign: 'center', padding: '2px', overflow: 'hidden' }}>⚠ {apiNameItem}</span> : null}
                            </div>;
                  })}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', marginLeft: '5px' }}>
                          <button onClick={() => moveItemsRowInBestBuild(rowIndex, "apiNameItemsSpecialBisDelCampeon", listIdx, -1)} style={{ background: '#333', color: 'white', border: 'none', borderRadius: '2px', cursor: 'pointer', padding: '1px 5px', fontSize: '10px' }}>↑</button>
                          <button onClick={() => removeItemsRowFromBestBuild(rowIndex, "apiNameItemsSpecialBisDelCampeon", listIdx)} className={localStyle.styleBox63} style={{ margin: 0 }}>-</button>
                          <button onClick={() => moveItemsRowInBestBuild(rowIndex, "apiNameItemsSpecialBisDelCampeon", listIdx, 1)} style={{ background: '#333', color: 'white', border: 'none', borderRadius: '2px', cursor: 'pointer', padding: '1px 5px', fontSize: '10px' }}>↓</button>
                        </div>
                        {placeChangeVal !== null && (
                          <span
                            className={`${localStyle.placeChangeTag} ${placeChangeVal < 0 ? localStyle.placeChangePositive : localStyle.placeChangeNonPositive}`}
                            title={
                              buildStats
                                ? `Place Change: ${formatPlaceChange(placeChangeVal)} · Frecuencia: ${buildStats.frequencyPct != null ? `${buildStats.frequencyPct}%` : "-"} (${buildStats.frequency ?? 0} partidas) · Avg: ${buildStats.avgPlace ?? "-"}`
                                : "Place Change - Frecuency"
                            }
                          >
                            <span>{formatPlaceChange(placeChangeVal)}</span>
                            {freqLabel && <span className={localStyle.freqSubTag}>{freqLabel}</span>}
                          </span>
                        )}
                      </div>;
                    })}
                    <button onClick={() => addItemsRowToBestBuild(rowIndex, "apiNameItemsSpecialBisDelCampeon")} className={localStyle.styleBox64}>+ Fila Special</button>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', justifyContent: 'center' }}>
                  <button onClick={() => moveBestBuildRow(rowIndex, -1)} style={{ background: '#333', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', padding: '2px 8px' }}>↑</button>
                  {build.apiNameCampeon && (
                    <button
                      type="button"
                      onClick={() => restoreBestBuildFromDb(rowIndex)}
                      title="Recargar todas las combinaciones BIS y Especiales de este campeón desde la BD"
                      style={{ background: '#0e7490', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', padding: '2px 6px', fontSize: '11px' }}
                    >
                      🔄
                    </button>
                  )}
                  <button onClick={() => removeBestBuildRow(rowIndex)} className={localStyle.styleBox66} style={{ margin: 0 }}>X</button>
                  <button onClick={() => moveBestBuildRow(rowIndex, 1)} style={{ background: '#333', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', padding: '2px 8px' }}>↓</button>
                </div>
              </div>

              {/* Extras (Artefactos, Radiantes, Emblemas, Especiales) auto-detectados desde Mejores Builds */}
              {build.apiNameCampeon && <div className={localStyle.styleBox67}>
                  <p className={localStyle.styleBox68}>Extra Items (auto-completados desde BIS Especiales — clic derecho para marcar OP / OPM)</p>
                  <div className={localStyle.styleBox69}>
                    {["Artefactos", "Radiantes", "Emblemas", "Especiales"].map(cat => {
                const catData = mejoresItems[cat]?.find(c => c.apiNameCampeon === build.apiNameCampeon);
                const itemsArr = catData?.apiNameItemsDelCampeon || [];
                return <div key={cat} className={localStyle.styleBox70}>
                          <strong className={localStyle.styleBox71}>{cat}</strong>
                          <div onDragOver={e => e.preventDefault()} onDrop={e => {
                    e.preventDefault();
                    const itemRaw = e.dataTransfer.getData("item");
                    if (itemRaw) {
                      const itemObj = JSON.parse(itemRaw);
                      if (!itemsArr.includes(itemObj.apiName)) {
                        updateMejoresItems(cat, build.apiNameCampeon, [...itemsArr, itemObj.apiName]);
                      }
                    }
                  }} className={localStyle.styleBox72}>
                            {itemsArr.map((apiName, i) => {
                      const itemData = allItemsTFT?.find(it => it.apiName === apiName);
                      const itemImgUrl = itemData?.icon ? itemData.icon.includes("http") ? itemData.icon.toLowerCase().replace(".tex", ".png") : getLocalTftImage(itemData.icon, 'items') : null;
                      const opStatus = getExtraItemOpStatus(build.apiNameCampeon, apiName);
                      return <div
                        key={i}
                        draggable={!!itemImgUrl}
                        onContextMenu={e => toggleExtraItemOp(e, build.apiNameCampeon, apiName)}
                        onDragStart={e => {
                          e.dataTransfer.setData("text/plain", apiName);
                        }}
                        onDragEnd={e => {
                          if (e.dataTransfer.dropEffect === "none") {
                            const copy = [...itemsArr];
                            copy.splice(i, 1);
                            updateMejoresItems(cat, build.apiNameCampeon, copy);
                          }
                        }}
                        onDoubleClick={() => {
                          const copy = [...itemsArr];
                          copy.splice(i, 1);
                          updateMejoresItems(cat, build.apiNameCampeon, copy);
                        }}
                        title="Clic derecho: marcar OP / OPM · Doble clic o arrastrar fuera: quitar"
                        className={`${localStyle.styleBox73} ${opStatus === 'opm' ? localStyle.extraItemOPM : opStatus ? localStyle.extraItemOP : ''}`}
                      >
                                  {itemImgUrl ? <img src={itemImgUrl} alt={apiName} className={localStyle.styleBox45} /> : apiName ? <span title={`Ítem de MetaTFT sin equivalente en tu catálogo: ${apiName}`} style={{ fontSize: '8px', lineHeight: '9px', color: '#fbbf24', wordBreak: 'break-all', textAlign: 'center', padding: '2px', overflow: 'hidden' }}>⚠ {apiName}</span> : null}
                                  {opStatus && (
                                    <span className={`${localStyle.extraItemOpBadge} ${opStatus === 'opm' ? localStyle.extraItemOpBadgeOPM : ''}`}>
                                      {opStatus === 'opm' ? 'OPM' : 'OP'}
                                    </span>
                                  )}
                                </div>;
                    })}
                          </div>
                        </div>;
              })}
                  </div>
                </div>}
              {renderMetaStats(build, rowIndex)}
            </div>;
      })}
        <button onClick={addBestBuildRow} className={localStyle.styleBox48}>+ Añadir Campeón a Best Build</button>
        
        {/* {bestBuild.length > 0 && (
          <button onClick={guardarMejoresItemsEnBD} style={{ padding: '10px', background: '#e5c07b', color: '#000', border: 'none', cursor: 'pointer', borderRadius: '4px', fontWeight: 'bold', marginTop: '20px' }}>
            Guardar Extras (Artefactos/Rad/Emb) en BD
          </button>
         )} */}
      </div>
    </div>;
};


export default function FormularioVisualTFT({
  compo = {}
}) {
  const comp = useStore(datosCompos);
  const currentVersion = useStore(versionTFT);
  const [panelActivo, setPanelActivo] = useState("campeones"); // campeones, items, aumentos, datos basicos

  const toggleSalidaEarly = (grupoId) => {
    const currentSalidas = [...(comp.salidasEarly || [])];
    if (currentSalidas.includes(grupoId)) {
      actualizarComposicionTFT({ salidasEarly: currentSalidas.filter(id => id !== grupoId) });
    } else {
      currentSalidas.push(grupoId);
      actualizarComposicionTFT({ salidasEarly: currentSalidas });
    }
  };

  const targetSet = currentVersion === "pbe" ? setNumberPBE : setNumberLatest;
  const [gruposSalidasEarly, setGruposSalidasEarly] = useState([]);
  const [existingCompos, setExistingCompos] = useState([]);
  const [loadingExistingCompos, setLoadingExistingCompos] = useState(false);
  const [duplicatedFromName, setDuplicatedFromName] = useState("");
  const isCreateMode = !compo?.id;

  // Cargar composiciones existentes del set activo para ofrecer duplicación rápida en modo Crear
  useEffect(() => {
    if (!isCreateMode) return;
    let cancelled = false;
    const fetchExisting = async () => {
      setLoadingExistingCompos(true);
      try {
        const res = await fetch("https://api.guiadeparche.com/tft/composicionesBD.php");
        if (!res.ok) return;
        const json = await res.json();
        const list = Array.isArray(json?.data) ? json.data : [];
        const tierRank = { S: 0, A: 1, B: 2, C: 3 };
        const filtered = list
          .filter((c) => !c.set_number || String(c.set_number) === String(targetSet))
          .sort((a, b) => {
            const ta = tierRank[a.tier] ?? 9;
            const tb = tierRank[b.tier] ?? 9;
            if (ta !== tb) return ta - tb;
            return (a.nombre || "").localeCompare(b.nombre || "");
          });
        if (!cancelled) setExistingCompos(filtered);
      } catch (err) {
        console.warn("No se pudieron cargar composiciones existentes para duplicar:", err);
      } finally {
        if (!cancelled) setLoadingExistingCompos(false);
      }
    };
    fetchExisting();
    return () => {
      cancelled = true;
    };
  }, [isCreateMode, targetSet]);

  const buildMappedCompoState = (sourceComp, { isDuplicate = false } = {}) => {
    // Copia profunda para evitar mutar referencias compartidas con la composición original
    const cloned = JSON.parse(JSON.stringify(sourceComp || {}));
    const baseName = cloned.nombre || cloned.titulo || "";

    return {
      id: isDuplicate ? null : cloned.id,
      version: isDuplicate ? currentVersion : cloned.version,
      ocultar: isDuplicate
        ? false
        : cloned.ocultar === 1 ||
          cloned.ocultar === "1" ||
          cloned.ocultar === true ||
          cloned.ocultar === "true" ||
          cloned.isHide === "true" ||
          cloned.isHide === true,
      nombre: isDuplicate ? (baseName ? `${baseName} (Copia)` : "") : baseName,
      tier: cloned.tier || "S",
      tierExtra: cloned.tierExtra || "N/A",
      posicion: cloned.posicion || 1,
      dificultad: dificultades.Es.includes(cloned.dificultad)
        ? cloned.dificultad
        : cloned.dificultad === "Easy"
          ? "Facil"
          : cloned.dificultad === "Medium"
            ? "Medio"
            : cloned.dificultad === "Hard"
              ? "Dificil"
              : dificultades.Es[0],
      categoria: cloned.categoria || cloned.shadowCategory || categorias.Es[1],
      campeonMeta: cloned.campeonMeta || {
        apiNameCampeon: cloned.campeonTierList?.apiName || "",
        apiNameItemsDelCampeon: cloned.champItem?.map((item) => item.apiName) || [],
        estrellas: cloned.estrellas || cloned.champ3Stars ? 3 : 1,
        aumento: cloned?.augmentTierList?.[0]?.apiName,
        emblema: cloned?.champTrait?.[0]?.apiName,
      },
      tipoDeDano: cloned.tipoDeDano || dañoTipo.Es[0],
      niveles: (cloned.niveles || []).map((nivel) => ({
        ...nivel,
        campeones: (nivel.campeones || []).filter((c) => c && c.apiNameCampeon !== ""),
      })),
      itemsPrio: (cloned.itemsPrio || (cloned?.carouselItems ? Object.values(cloned.carouselItems) : [])).map((item) => {
        if (typeof item === "object" && item !== null) {
          return {
            apiName: item.apiName || "",
            op: !!item.op,
          };
        }
        return {
          apiName: item || "",
          op: false,
        };
      }),
      itemsPrioTanque: (cloned.itemsPrioTanque || []).map((item) => {
        if (typeof item === "object" && item !== null) {
          return {
            apiName: item.apiName || "",
            op: !!item.op,
          };
        }
        return {
          apiName: item || "",
          op: false,
        };
      }),
      posicionamiento: cloned.posicionamiento,
      tipSEO: cloned.tipSEO || cloned.tipSeo || "",
      url: isDuplicate ? "" : cloned.url || "",
      urlSEO: isDuplicate ? "" : cloned.urlSEO || cloned.urlSeo || cloned.compUrl || "",
      condicionVictoria: cloned.condicionVictoria || "",
      campeonesEarly:
        cloned.campeonesEarly ||
        (cloned?.boardInfo?.early?.data
          ? Object.values(cloned.boardInfo.early.data).map((champ) => ({
              apiNameCampeon: JSON.parse(champ.dataCampeon.campeon).apiName,
              apiNameItemsDelCampeon: champ.dataItem || [],
            }))
          : []),
      dioses: cloned.dioses || [],
      metaTFTUrl: cloned.metaTFTUrl || getStoredMetaTFTSource(cloned.bestBuild || [])?.url || "",
      bestBuild: (() => {
        const compSetKey = String(cloned.set_number || targetSet);
        const setMap = ($itemizacionPorSet.get() || {})[compSetKey] || {};
        const rawBest =
          cloned.bestBuild?.map((b) => ({
            apiNameCampeon: b.apiNameCampeon,
            ...(b.metaTFT ? { metaTFT: b.metaTFT } : {}),
            apiNameItemsBisDelCampeon:
              b.apiNameItemsBisDelCampeon ||
              (b.apiNameItemsDelCampeon ? [b.apiNameItemsDelCampeon.slice(0, 3)] : [["", "", ""]]),
            apiNameItemsSpecialBisDelCampeon: b.apiNameItemsSpecialBisDelCampeon || [["", "", ""]],
          })) || [];
        return filterDeletedCombosFromBestBuild(rawBest, setMap).map((b) => ({
          ...b,
          apiNameItemsBisDelCampeon: b.apiNameItemsBisDelCampeon?.length
            ? b.apiNameItemsBisDelCampeon
            : [["", "", ""]],
          apiNameItemsSpecialBisDelCampeon: b.apiNameItemsSpecialBisDelCampeon?.length
            ? b.apiNameItemsSpecialBisDelCampeon
            : [["", "", ""]],
        }));
      })(),
      condiciones: cloned.condiciones || cloned.condicion || [],
      condicion: cloned.condicion || [],
      aumentos: cloned.aumentos?.every((item) => typeof item === "object")
        ? cloned.aumentos.map((aument) => ({
            apiNameGrande: aument.apiName || aument.apiNameGrande,
            apiNamePequeno: aument.apiNamePequeno,
            early: aument.early,
            midLate: aument.midLate,
            op: aument.op,
            tier: aument.tier,
          }))
        : cloned.aumentos || [],
      encuentros: cloned.encuentros || [],
      mejoresItems: cloned.mejoresItems,
      proTip: cloned.proTip || {},
      salidasEarly: cloned.salidasEarly,
      racha: cloned.racha,
      planB: cloned.planB || [],
      videosYoutube: isDuplicate ? [] : cloned.videosYoutube || [],
    };
  };

  const handleDuplicateFromComp = (sourceComp) => {
    if (!sourceComp) return;
    actualizarComposicionTFT(buildMappedCompoState(sourceComp, { isDuplicate: true }));
    setDuplicatedFromName(sourceComp.nombre || sourceComp.titulo || "Composición");
  };

  const fetchGruposSalidasEarly = async () => {
    try {
      const res = await fetch(`https://api.guiadeparche.com/tft/campeones-early.php`);
      const result = await res.json();
      if (result.status === 'success') {
        const allGrupos = result.data || [];
        setGruposSalidasEarly(allGrupos.filter(g => g.set_number === targetSet || g.set_number === "all"));
      } else {
        const dataArr = Array.isArray(result) ? result : [];
        setGruposSalidasEarly(dataArr.filter(g => g.set_number === targetSet || g.set_number === "all"));
      }
    } catch (e) {
      console.error("Error fetching grupos salidas early", e);
    }
  };

  useEffect(() => {
    fetchGruposSalidasEarly();
    loadItemizacionBySet(targetSet, true).then((freshMap) => {
      if (!compo?.id || !freshMap) return;
      const currentComp = datosCompos.get();
      if (!Array.isArray(currentComp?.bestBuild) || currentComp.bestBuild.length === 0) return;

      const filtered = filterDeletedCombosFromBestBuild(currentComp.bestBuild, freshMap).map((b) => ({
        ...b,
        apiNameItemsBisDelCampeon: b.apiNameItemsBisDelCampeon?.length ? b.apiNameItemsBisDelCampeon : [["", "", ""]],
        apiNameItemsSpecialBisDelCampeon: b.apiNameItemsSpecialBisDelCampeon?.length ? b.apiNameItemsSpecialBisDelCampeon : [["", "", ""]],
      }));

      if (JSON.stringify(filtered) !== JSON.stringify(currentComp.bestBuild)) {
        const allItemsNow = dataTFTAllItems.get() || [];
        const craftableSet = buildCraftableApiSet(allItemsNow, AllCraftableItems(allItemsNow));
        const derivedMejores = deriveMejoresItemsFromBestBuild(filtered, allItemsNow, craftableSet);
        actualizarComposicionTFT({
          bestBuild: filtered,
          mejoresItems: derivedMejores,
          condiciones: syncItemCondicionesFromMejoresItems(currentComp.condiciones, derivedMejores),
        });
      }
    });
  }, [targetSet, compo?.id]);

  useEffect(() => {
    if (Object.keys(compo).length) {
      actualizarComposicionTFT(buildMappedCompoState(compo, { isDuplicate: false }));
    } else {
      reiniciarComposicionTFT();
      setDuplicatedFromName("");
    }
  }, [compo.id]);
  function generadorID() {
    const a = Date.now().toString(30);
    const b = Math.random().toString(30).substring(2);
    return a + b;
  }

  // Helper para guardar compo completa
  const guardarComposicion = async () => {
    try {
      const targetSet = currentVersion === "latest" ? setNumberLatest : setNumberPBE;
      const cleanUrl = (comp.urlSEO || "").toLowerCase().trim();
      if (!cleanUrl) {
        alert("Debes ingresar una URL de la Composición antes de guardar.");
        return;
      }
      
      // 1. Chequear si la URL ya existe en otra composición
      const resCheck = await fetch("https://api.guiadeparche.com/tft/composicionesBD.php");
      if (resCheck.ok) {
        const dataCheck = await resCheck.json();
        if (dataCheck.status === 'success' && dataCheck.data) {
          const targetUrl = (comp.urlSEO || "").toLowerCase().trim();
          const currentId = comp?.id || "";
          
          const conflict = dataCheck.data.find(c => c.urlSEO && c.urlSEO.toLowerCase().trim() === targetUrl && c.id !== currentId);
          
          if (conflict) {
            if (conflict.set_number !== targetSet) {
              const confirmDelete = window.confirm(`ATENCIÓN: La URL '${targetUrl}' ya está siendo usada por una composición antigua ("${conflict.nombre}", Set ${conflict.set_number || 'desconocido'}).\n\n¿Quieres ELIMINAR definitivamente esa composición antigua para que esta nueva pueda usar su URL?`);
              if (confirmDelete) {
                const delRes = await fetch("https://api.guiadeparche.com/tft/composicionesBD.php", {
                  method: 'DELETE',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ id: conflict.id })
                });
                const delData = await delRes.json();
                if (delData.status !== 'success') {
                  alert("Error al intentar eliminar la compo antigua: " + delData.message);
                  return;
                }
              } else {
                return; // El usuario canceló
              }
            } else {
              alert(`La URL '${targetUrl}' ya existe en este mismo Set en la compo "${conflict.nombre}". Por favor, cambia la URL para evitar conflictos.`);
              return;
            }
          }
        }
      }

      const token = import.meta.env.PUBLIC_TOKEN_META || "dummy_token";
      const nivelesLimpios = (comp.niveles || []).map(nivel => ({
        ...nivel,
        campeones: (nivel.campeones || []).filter(c => c && c.apiNameCampeon !== "")
      }));

      const condicionesSincronizadas = syncItemCondicionesFromMejoresItems(
        comp.condiciones,
        comp.mejoresItems || {}
      );

      const payload = {
        ...comp,
        condiciones: condicionesSincronizadas,
        niveles: nivelesLimpios,
        id: comp?.id ? comp.id : generadorID(),
        set_number: targetSet
      };
      const response = await fetch("https://api.guiadeparche.com/tft/composicionesBD.php", {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });
      const result = await response.json();

      // Sincronizar nuevas combinaciones de 3 ítems hacia la BD de Itemización de Campeones (solo upsert, nunca borra)
      try {
        const bestBuildParaSync = $metaTFTSyncGlobal.get()
          ? (payload.bestBuild || [])
          : (payload.bestBuild || []).filter((b) => !b?.metaTFT);
        await syncItemizacionFromComp(targetSet, bestBuildParaSync.map(({ metaTFT, ...rest }) => rest));
      } catch (syncErr) {
        console.warn("No se pudo sincronizar itemización de campeones desde la composición:", syncErr);
      }

      alert("Composición guardada exitosamente: " + (result.message || ""));
    } catch (error) {
      alert("Error al guardar la composición: " + error.message);
    }
  };
  return <div className={localStyle.styleBox74}>
      
      {/* Columna Izquierda: Formulario Visual imitando InfografiaMPTFT */}
      <div className={localStyle.styleBox75}>
        <div className={`${style.cardsMPCompContainer} ${localStyle.styleBox76}`}>
          <div className={style.cBoxRow}>
            <DatosBasicosVisual
              gruposSalidasEarly={gruposSalidasEarly}
              isCreateMode={isCreateMode}
              existingCompos={existingCompos}
              loadingExistingCompos={loadingExistingCompos}
              onDuplicateFromComp={handleDuplicateFromComp}
              duplicatedFromName={duplicatedFromName}
            />
          </div>
          <div className={style.cBoxRow}>
            <CampeonMetaVisual />
          </div>
          {/* <div className={style.cBoxRow}>
            <DiosesVisual />
          </div> */}
          <div className={style.cBoxRow} style={{ flexWrap: 'wrap', gap: '10px' }}>
            <PreliminaresOPVisual title="Condición Campeones" condTypeGrande="Campeon" condType="Campeon" />
            <PreliminaresOPVisual title="Condición Extras" condTypeGrande="Extra" condType="Extra" />
            <PreliminaresOPVisual title="Condición Sinergias" condTypeGrande="Sinergia" condType="Sinergia" />
            <PreliminaresOPVisual title="Condición Aumentos Resultado Aleatorio" condTypeGrande="AumentoResAleatorio" condType="AumentoResAleatorio" />
            <PreliminaresOPVisual title="Condición Aumentos Especificos" condTypeGrande="AumentoEspecifico" condType="AumentoEspecifico" />
            <PreliminaresOPVisual title="todas las condiciones faltantes" isFaltante={true} />
          </div>
          <div className={style.cBoxRow}>
            <FundamentalsVisual />
          </div>
          <AumentosVisual title="Aumentos Early (has click derecho para que sea OP)" isEarly={true} />
          <AumentosVisual title="Aumentos Mid/Late (has click derecho para que sea OP)" isEarly={false} />
          <div className={style.cBoxRow}>
            <SalidasEarlyVisual gruposSalidasEarly={gruposSalidasEarly} />
          </div>
          <div className={style.cBoxRow}>
            <RachaVisual />
          </div>
          <div className={style.cBoxRow}>
            <NivelesVisual />
            <PosicionamientoVisual />
          </div>
          <div className={style.cBoxRow}>
            <PlanB />
          </div>
          <div className={style.cBoxRow}>
            {/* Aquí combiné Mejores Items y Best Build en uno solo porque así lo diseñamos arriba, pero ocupa 100% */}
            <BestBuildYMejoresItemsVisual />
          </div>
        </div>

        {/* Footer info (SEO, Cuando jugar, Condicion victoria, etc) */}
        <div className={localStyle.styleBox77}>
          <h3 className={localStyle.styleBox78}>Datos Finales</h3>
          <label className={localStyle.styleBox3}>
            <span className={localStyle.styleBox4}>Tip SEO</span>
            <textarea value={comp.tipSEO || ""} onChange={e => actualizarComposicionTFT({
            tipSEO: e.target.value
          })} className={localStyle.styleBox79} />
          </label>
          <label className={localStyle.styleBox3}>
            <span className={localStyle.styleBox4}>Condición de Victoria</span>
            <textarea value={comp.condicionVictoria || ""} onChange={e => actualizarComposicionTFT({
            condicionVictoria: e.target.value
          })} className={localStyle.styleBox79} />
          </label>
          <label className={localStyle.styleBox3}>
            <span className={localStyle.styleBox4}>Pro Tip (General)</span>
            <textarea value={comp.proTip?.General || ""} onChange={e => actualizarComposicionTFT({
            proTip: {
              ...comp.proTip,
              general: e.target.value
            }
          })} className={localStyle.styleBox80} />
          </label>
          <label className={localStyle.styleBox3}>
            <span className={localStyle.styleBox4}>Pro Tip (niveles)</span>
            <textarea value={comp.proTip?.niveles || ""} onChange={e => actualizarComposicionTFT({
            proTip: {
              ...comp.proTip,
              niveles: e.target.value
            }
          })} className={localStyle.styleBox80} />
          </label>
          <label className={localStyle.styleBox3}>
            <span className={localStyle.styleBox4}>Pro Tip (posicionamiento)</span>
            <textarea value={comp.proTip?.posicionamiento || ""} onChange={e => actualizarComposicionTFT({
            proTip: {
              ...comp.proTip,
              posicionamiento: e.target.value
            }
          })} className={localStyle.styleBox80} />
          </label>
          <label className={localStyle.styleBox3}>
            <span className={localStyle.styleBox4}>Pro Tip (Preliminar OP)</span>
            <textarea value={comp.proTip?.preliminarOP || ""} onChange={e => actualizarComposicionTFT({
            proTip: {
              ...comp.proTip,
              preliminarOP: e.target.value
            }
          })} className={localStyle.styleBox80} />
          </label>
          <label className={localStyle.styleBox3}>
            <span className={localStyle.styleBox4}>Pro Tip (Aumentos)</span>
            <textarea value={comp.proTip?.aumentos || ""} onChange={e => actualizarComposicionTFT({
            proTip: {
              ...comp.proTip,
              aumentos: e.target.value
            }
          })} className={localStyle.styleBox80} />
          </label>
          <label className={localStyle.styleBox3}>
            <span className={localStyle.styleBox4}>Pro Tip (Items)</span>
            <textarea value={comp.proTip?.items || ""} onChange={e => actualizarComposicionTFT({
            proTip: {
              ...comp.proTip,
              items: e.target.value
            }
          })} className={localStyle.styleBox80} />
          </label>
        </div>

        {/* --- NUEVO BLOQUE: VIDEOS YOUTUBE --- */}
        <div className={`${style.cBoxTitleInfo}`} style={{ marginTop: '20px' }}>
          <span className={style.tBox}>Videos de YouTube</span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '15px', width:'100%', padding: '15px' }}>
            {(comp.videosYoutube || []).map((videoUrl, index) => (
              <div key={index} style={{ display: 'flex', gap: '10px', width: '100%' }}>
                <input
                  type="text"
                  placeholder="https://www.youtube.com/watch?v=..."
                  value={videoUrl}
                  onChange={(e) => {
                    const newVideos = [...(comp.videosYoutube || [])];
                    newVideos[index] = e.target.value;
                    actualizarComposicionTFT({ videosYoutube: newVideos });
                  }}
                  className={localStyle.styleBox80}
                  style={{ flex: 1 }}
                />
                <button
                  onClick={() => {
                    const newVideos = [...(comp.videosYoutube || [])];
                    newVideos.splice(index, 1);
                    actualizarComposicionTFT({ videosYoutube: newVideos });
                  }}
                  style={{ background: '#d9534f', color: '#fff', border: 'none', borderRadius: '4px', padding: '0 15px', cursor: 'pointer' }}
                >
                  X
                </button>
              </div>
            ))}
          </div>
          <button
            onClick={() => {
              const newVideos = [...(comp.videosYoutube || []), ""];
              actualizarComposicionTFT({ videosYoutube: newVideos });
            }}
            style={{ padding: '10px', background: '#0af', color: '#000', border: 'none', cursor: 'pointer', borderRadius: '4px', fontWeight: 'bold', width: 'fit-content', marginLeft: '15px', marginBottom: '15px' }}
          >
            + Añadir Video de YouTube
          </button>
        </div>
        {/* ------------------------------------ */}

        {/* Botones de acción general */}
      <div className={localStyle.styleBox79}>
        <button onClick={() => {
        if (window.confirm("¿Seguro que deseas reiniciar el formulario?")) {
          reiniciarComposicionTFT();
        }
      }} className={localStyle.styleBox80}>
          Reiniciar Formulario
        </button>
        <button onClick={guardarComposicion} className={localStyle.styleBox81}>
          Guardar Composición en BD
        </button>
      </div>

      </div>

      {/* Columna Derecha: Panel de Herramientas Flotante / Sticky */}
      <div className={localStyle.styleBox82}>

        <div className={localStyle.styleBox83} style={{ flexWrap: 'wrap' }}>
          <button onClick={() => setPanelActivo("campeones")} style={{
          background: panelActivo === 'campeones' ? '#0af' : '#222'
        }} className={localStyle.styleBox84}>Campeones</button>
          <button onClick={() => setPanelActivo("items")} style={{
          background: panelActivo === 'items' ? '#0af' : '#222'
        }} className={localStyle.styleBox84}>Ítems</button>
          <button onClick={() => setPanelActivo("aumentos")} style={{
          background: panelActivo === 'aumentos' ? '#0af' : '#222'
        }} className={localStyle.styleBox84}>Aumentos</button>
          <button onClick={() => setPanelActivo("sinergias")} style={{
          background: panelActivo === 'sinergias' ? '#0af' : '#222'
        }} className={localStyle.styleBox84}>Sinergias</button>
          <button onClick={() => setPanelActivo("salidas_early")} style={{
          background: panelActivo === 'salidas_early' ? '#0af' : '#222'
        }} className={localStyle.styleBox84}>Salidas Early</button>
          <button onClick={() => setPanelActivo("extras")} style={{
          background: panelActivo === 'extras' ? '#0af' : '#222'
        }} className={localStyle.styleBox84}>Extra</button>
        </div>

        <div className={localStyle.styleBox85}>
          {panelActivo === 'campeones' && <ChampionsList />}
          {panelActivo === 'items' && <ItemsList />}
          {panelActivo === 'aumentos' && <AugmentsList />}
          {panelActivo === 'sinergias' && <TraitsList />}
          {panelActivo === 'salidas_early' && <AdminTFTCampeonesEarly onAddToComp={toggleSalidaEarly} selectedGrupos={comp.salidasEarly || []} isSidebar={true} onGruposChanged={fetchGruposSalidasEarly} />}
          {panelActivo === 'extras' && <ExtrasList />}
        </div>
      </div>
    </div>;
}