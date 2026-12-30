import { useState, useEffect, useMemo } from "react";
import style from "./css/InfografiaMPTFT.module.css";
import { dataTFTAllAugments, dataTFTAllItems, dataTFTChampions, dataTFTTraits, teamPlannerCode, setMutatorPBE, setMutatorLatest, versionTFT, buildTeamPlannerCode, setNumberPBE, setNumberLatest, AllCraftableItems } from "@stores/dataTFT";
import { $itemizacionPorSet, loadItemizacionBySet } from "@stores/tft/itemizacionCampeones";
import { buildCraftableApiSet, deriveMejoresItemsFromBestBuild, filterDeletedCombosFromBestBuild } from "@utils/tftItemClassifier";
import { findBuildMetaStats, formatPlaceChange } from "@utils/metaTFTBuilds";
import { useStore } from "@nanostores/react";
import Sinergias from "@components/main/Admin/Sinergias";
import ImgItem from "@components/TFT/ImgItem";
import CampeonesNivel from "../elementosInfografia/CampeonesNivel";
import NuevoBuilderTFT from "../NuevoBuilderTFT";
import ImgCampeon from "../ImgCampeon";
import ImgAugment from "../ImgAugment";
import ImgTrait from "../ImgTrait";

import copyToClipboard from "@functions/copyToClipboard.js";
import { getLocalTftImage } from "@utils/images.js";
import Youtube from "@components/youtube/Youtube";
import { getTraitDisplayName } from "@components/main/Admin/TraitsList";
const InfografiaMPTFT = ({comp = {}, gruposSalidasEarly = []}) => {
  const AllItems = useStore(dataTFTAllItems);
  const AllChampions = useStore(dataTFTChampions);
  const AllAugments = useStore(dataTFTAllAugments);
  const AllTraits = useStore(dataTFTTraits);
  const codeOfChampions = useStore(teamPlannerCode);
  const currentVersion = useStore(versionTFT);
  const itemizacionPorSet = useStore($itemizacionPorSet);
  const [hoveredItemApiName, setHoveredItemApiName] = useState(null);
  const [showPlaceChangeHelp, setShowPlaceChangeHelp] = useState(false);

  const compSetNumber = String(
    comp?.set_number ||
    (comp?.version === "pbe" ? setNumberPBE : comp?.version === "latest" ? setNumberLatest : currentVersion === "pbe" ? setNumberPBE : setNumberLatest)
  );

  useEffect(() => {
    if (compSetNumber) {
      loadItemizacionBySet(compSetNumber);
    }
  }, [compSetNumber]);

  const setItemizacionMap = itemizacionPorSet?.[compSetNumber] || {};

  // Filtrar en vivo cualquier combinación de 3 ítems eliminada desde "Itemizacion Campeones"
  const filteredBestBuild = useMemo(() => {
    return filterDeletedCombosFromBestBuild(comp?.bestBuild || [], setItemizacionMap);
  }, [comp?.bestBuild, setItemizacionMap]);

  // Recalcular "Mejores Objetos de la Composición" estrictamente desde las combinaciones activas en esta composición
  const effectiveMejoresItems = useMemo(() => {
    const craftableSet = buildCraftableApiSet(AllItems || [], AllCraftableItems(AllItems || []));
    const derived = deriveMejoresItemsFromBestBuild(filteredBestBuild, AllItems || [], craftableSet);
    const hasDerived = Object.values(derived).some((arr) => arr.length > 0);
    const hasFilteredChanges = JSON.stringify(filteredBestBuild) !== JSON.stringify(comp?.bestBuild || []);

    if (hasDerived || hasFilteredChanges) {
      return derived;
    }
    return comp?.mejoresItems || {};
  }, [filteredBestBuild, comp?.bestBuild, comp?.mejoresItems, AllItems]);

  const handleBestItemHelper = (apiName, action) => {
    if (action === "show") {
      setHoveredItemApiName(apiName);
    } else {
      setHoveredItemApiName(null);
    }
  };
  const Header= ()=>{

    const campeonMetaObj = comp?.campeonMeta?.apiNameCampeon ? AllChampions.find((apiName)=>apiName.apiName===comp.campeonMeta.apiNameCampeon) : null;
    const tableroArray = comp?.posicionamiento?.[0]?.tablero || [];
    return (
      <div className={style.headerInfografia}>
        <div className={style.headerLeft}>
          <div className={`${style.containerTopLeft} ${style.cBoxTitleInfo}`}>
            <div className={style.containerChampCarry}>
              {comp?.campeonMeta?.estrellas && <img className={style.champStars} src="/tft/assets/3estrellas.webp"/>}
              {comp?.campeonMeta?.estrellas === 4 && <img className={style.champStars} src="/tft/assets/4estrellas.webp"/>}
              <img className={style.backgroundComp} src={getLocalTftImage(campeonMetaObj?.tileIcon, "champions/tileIcon")} alt={comp?.nombre || "Nueva Composición"} />
            </div>
            
            <div className={style.containerTitleInfo}>
              <span className={style.titleInfografia}>{comp?.nombre || "Nueva Composición"}</span>
              <div className={style.containerTopInfo}>
                <span className={style.dificultadCard} data-dificultad={comp?.dificultad}>{comp?.dificultad}</span>
                <span className={style.categoriaCard} data-categoria={comp?.categoria}>{comp?.categoria}</span>
                <span className={style.dañoCard} data-tipoDeDano={comp?.tipoDeDano}>{comp?.tipoDeDano}</span>
                <div className={style.containerTextoInfoPrimarioCode} onClick={(e)=>copyToClipboard(e, "Código de campeones copiado", buildTeamPlannerCode(tableroArray.map((info)=> ({ apiName: info.apiNameCampeon }))))}>
                  {"COPIAR CÓDIGO 📋"}
                </div>
              </div>
            </div>
          </div>
          <Fundamentals/>
        </div>
        <div className={style.headerRight}>
          <Preliminares/>
        </div>
      </div>
    )
  }
  const renderCondicion = (condicion, index) => {
    const condicionGrande= condicion.apiNameGrande;
    const condicionPequeno = condicion.ApiNamePequeno;
    const isCondicionGrandeAugment = AllAugments.some((item) => item.apiName === condicionGrande);
    const isCondicionPequenoAugment = AllAugments.some((item) => item.apiName === condicionPequeno);
    const isCondicionGrandeItem = AllItems.some((item) => item.apiName === condicionGrande);
    const isCondicionPequenoItem = AllItems.some((item) => item.apiName === condicionPequeno);
    const isCondicionGrandeChamp = AllChampions.some((item) => item.apiName === condicionGrande);
    const isCondicionPequenoChamp = AllChampions.some((item) => item.apiName === condicionPequeno);
    const isCondicionGrandeSinergia = AllTraits.some((item) => item.apiName === condicionGrande);
    const isCondicionPequenoSinergia = AllTraits.some((item) => item.apiName === condicionPequeno);
    const extras = [
      { apiName:"winstreak", img:"/tft/assets/WinStreak.webp" },
      { apiName:"lossstreak", img:"/tft/assets/LossStreak.webp" },
      { apiName:"Win Streak", img:"/tft/assets/WinStreak.webp" },
      { apiName:"Loss Streak", img:"/tft/assets/LossStreak.webp" },
      { apiName:"orbedecampeon", img:"/tft/assets/Orbe.webp" },
      { apiName:"3 estrellas", img:"/tft/assets/3estrellas.webp" },
      { apiName:"4 estrellas", img:"/tft/assets/4estrellas.webp" }
    ];
    const isCondicionGrandeExtra = extras.some((item) => item.apiName === condicionGrande);
    const isCondicionPequenoExtra = extras.some((item) => item.apiName === condicionPequeno);

    const isOPM = condicion.op === 'opm';
    
    let containerClass = condicion.op ? style.cCondicionOP : style.cCondicionNormal;
    if (isOPM) {
      containerClass += ` ${style.cCondicionOPM}`;
    }

    return (
      <div key={`${condicionGrande}-${index}`} className={containerClass}>
        <div className={style.cCondicionGrande}>
          {isCondicionGrandeAugment && <ImgAugment augment={AllAugments.find((item) => item.apiName === condicionGrande)}/>}
          {isCondicionGrandeItem && <ImgItem item={AllItems.find((item) => item.apiName === condicionGrande)}/>}
          {isCondicionGrandeChamp && <ImgCampeon championData={AllChampions.find((item) => item.apiName === condicionGrande)}/>}
          {isCondicionGrandeSinergia && <ImgTrait trait={AllTraits.find((item) => item.apiName === condicionGrande)} />}
          {isCondicionGrandeExtra && <img src={extras.find((item) => item.apiName === condicionGrande).img} alt="" style={{width:"100%"}}/>}
          {condicion.op && (
          <div className={style.opAumento}>
            <span className={`${style.textOP} ${isOPM ? style.textOPM : ''}`}>{isOPM ? 'OPM' : 'OP'}</span>
          </div>
            )}
        </div>
        <div className={style.cCondicionPequeno}>
          {isCondicionPequenoAugment && <ImgAugment augment={AllAugments.find((item) => item.apiName === condicionPequeno)}/>}
          {isCondicionPequenoItem && <ImgItem item={AllItems.find((item) => item.apiName === condicionPequeno)}/>}
          {isCondicionPequenoChamp && <ImgCampeon championData={AllChampions.find((item) => item.apiName === condicionPequeno)} showName={false}/>}
          {isCondicionPequenoSinergia && <ImgTrait trait={AllTraits.find((item) => item.apiName === condicionPequeno)} showName={false} />} 
          {isCondicionPequenoExtra && <img src={extras.find((item) => item.apiName === condicionPequeno).img} alt="" style={{width:"100%"}} />}
        </div>
      </div>
    );
  };

  const Preliminares = ()=>{
    const todasCondiciones = (comp?.condiciones || []).filter(c => c.early);
    const isItemCond = (c) => (c?.condType || c?.condTypeGrande || c?.type) === 'Item';
    
    const condicionesOP = todasCondiciones.filter(c => c.op === true || c.op === 'opm');
    // Los ítems (Extra Items) solo se muestran en Preliminares si están marcados como OP o OPM
    const condicionesNormales = todasCondiciones.filter(c => !c.op && !isItemCond(c));

    condicionesOP.sort((a, b) => {
      if (a.op === 'opm' && b.op !== 'opm') return -1;
      if (a.op !== 'opm' && b.op === 'opm') return 1;
      return 0;
    });

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: '100%', height: '100%' }}>
        {condicionesOP.length > 0 && (
          <div className={`${style.cBoxTitleInfo} ${style.cCondicionOpEarly}`}>
            <span className={style.tBox}>Preliminares OP</span>
            <div className={style.cCondicionOpEarlyImg}>
              {condicionesOP.map((c, i) => renderCondicion(c, i))}
            </div>
          </div>
        )}
        
        {condicionesNormales.length > 0 && (
          <div className={`${style.cBoxTitleInfo} ${style.cCondicionOpEarly}`}>
            <span className={style.tBox}>Preliminares</span>
            <div className={style.cCondicionOpEarlyImg}>
              {condicionesNormales.map((c, i) => renderCondicion(c, i))}
            </div>
          </div>
        )}
      </div>
    );
  }
  const Fundamentals = ()=>{
    const allEarlyGroups = (comp.salidasEarly || [])
                    .map(grupoId => gruposSalidasEarly.find(g => g.id === grupoId))
                    .filter(Boolean);
                  
    return(
        <div className={style.cFundamentalsInfo}>
          <div className={`${style.cBoxTitleInfo} ${style.cCampeonesPrio}`}> 
            <span className={style.tBox}>Salidas Early</span>
            <div className={style.cCampeonesPrioInfo}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%', alignItems: 'center', justifyContent: 'center' }}>

                  
                 {(allEarlyGroups.length === 0) ? (
                   <span style={{ fontSize: '0.85rem', color: '#aaa', fontStyle: 'italic' }}>Sin salidas early</span>
                  )
                  :
                  allEarlyGroups.map((grupo, index) => (
                    <div key={index} style={{ display: 'flex', flexDirection: 'column', width: '100%', alignItems: 'center', marginBottom: '8px' }}>
                      <span style={{ fontSize: '0.9rem', fontWeight: 'bold', marginBottom: '4px', color: '#fff' }}>{grupo?.tipo && grupo.tipo !== '' && grupo.tipo !== 'N/A' ? grupo.tipo : 'Tempo'}</span>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', width: '100%', justifyContent: 'center' }}>
                        {grupo.campeones.map(apiName => {
                          const champ = AllChampions.find(c => c.apiName === apiName);
                          return champ ? (
                            <div key={apiName} style={{ width: 'calc((100% - (4px *4)) / 5)'}}>
                              <ImgCampeon championData={champ} imgType="tileIcon" showName={true} />
                            </div>
                          ) : null;
                        })}
                      </div>
                    </div>
                  ))
                 }
                  
              </div>
            </div>
          </div>
          <div className={`${style.cBoxTitleInfo} ${style.cPrioridadObjetos}`}> 
            <span className={style.tBox}>Priodidad de Objetos</span>
            <div className={style.cPrioridadObjetosInfo}>
              {(comp?.itemsPrio || []).map((itemEntry, index) => {
                  const itemName = typeof itemEntry === 'object' && itemEntry !== null ? itemEntry.apiName : itemEntry;
                  const isOp = typeof itemEntry === 'object' && itemEntry !== null ? !!itemEntry.op : false;
                  const itemData = AllItems.find(i => i.apiName === itemName);
                  return itemData ? [
                    <div key={`itemPrio-${index}`} className={style.carouselItem}>
                      <ImgItem item={itemData} />
                      {isOp && (
                        <div className={style.opAumento}>
                          <span className={style.textOP}>OP</span>
                        </div>
                      )}
                    </div>,
                    (index < (comp?.itemsPrio?.length || 0) - 1  && index !== 3) ? <span key={`itemPrio-gt-${index}`} className={style.mayorQue}>{'>'}</span> : null
                  ] : null;
                })}
            </div>
          </div>
        </div>
    )
  }
  const sortAumentos = (a, b) => {
    const getTierPriority = (tier) => {
      const t = (tier || "").toLowerCase();
      if (t === "plata" || t === "silver") return 1;
      if (t === "oro" || t === "gold") return 2;
      if (t === "prismatico" || t === "prismatic") return 3;
      return 4;
    };
    
    const pA = getTierPriority(a.tier);
    const pB = getTierPriority(b.tier);
    
    if (pA !== pB) return pA - pB;
    
    // Si tienen el mismo tier, el OP va primero
    if (a.op && !b.op) return -1;
    if (!a.op && b.op) return 1;
    
    return 0;
  };

  const AumentosEarly = ()=>{
    const list = (comp?.aumentos || []).filter(a => a.early).sort(sortAumentos);

    return (
      <div className={`${style.cBoxTitleInfo} ${style.cAumentos}`}>
        <span className={style.tBox}>Aumentos Early (2-1)</span>
        <div className={style.cAumentosInfo}>
          {list.map((aumento, index) => (
            <div key={index} className={style.cAumento}>
              <ImgAugment augment={AllAugments.find((item) => item.apiName === aumento.apiNameGrande)}/>
              {aumento.op && (
                <div className={style.opAumento}>
                  <span className={style.textOP}>OP</span>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    )
  }

  const AumentosMidLate = ()=>{
    const list = (comp?.aumentos || []).filter(a => !a.early).sort(sortAumentos);

    return (
      <div className={`${style.cBoxTitleInfo} ${style.cAumentos}`}>
        <span className={style.tBox}>Aumentos Mid/Late (3-2 & 4-2)</span>
        <div className={style.cAumentosInfo}>
          {list.map((aumento, index) => (
            <div key={index} className={style.cAumento}>
              <ImgAugment augment={AllAugments.find((item) => item.apiName === aumento.apiNameGrande)}/>
              {aumento.op && (
                <div className={style.opAumento}>
                  <span className={style.textOP}>OP</span>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    )
  }
  const Niveles = ()=>{
    return (
      <div className={`${style.cBoxTitleInfo} ${style.cNiveles}`}>
        <span className={style.tBox}>Niveles</span>
        <CampeonesNivel comp={comp} isMP={true}/>
        {comp?.planB && comp.planB.length > 0 && (
        <div className={style.cBoxRow}>
          {PlanB()}
        </div>
      )}
      </div>
    )
  }
  const Posicionamiento = ()=>{
    const [activeTableroIndex, setActiveTableroIndex] = useState(0);

    if (!comp?.posicionamiento || comp.posicionamiento.length === 0) return null;

    const activePos = comp.posicionamiento[activeTableroIndex] || comp.posicionamiento[0];

    const renderNavegacionTableros = () => {
      // Si quieres que siempre se muestre la columna incluso con 1 tablero, quita esta condición.
      if (comp.posicionamiento.length <= 1) return null;

      return (
        <div className={style.containerNavegacionTableros}>
          {comp.posicionamiento.map((pos, index) => {
            const condicion = pos.condicionExtra;
            let imgUrl = null;
            if (condicion) {
              if (condicion.type === 'campeon') imgUrl = getLocalTftImage(AllChampions?.find(c => c.apiName === condicion.apiName)?.tileIcon, 'champions/tileIcon');
              else if (condicion.type === 'item') imgUrl = getLocalTftImage(AllItems?.find(i => i.apiName === condicion.apiName)?.icon, 'items');
              else if (condicion.type === 'augment') imgUrl = getLocalTftImage(AllAugments?.find(a => a.apiName === condicion.apiName)?.icon, 'augments/choiceui');
              else if (condicion.type === 'trait') imgUrl = getLocalTftImage(AllTraits?.find(t => t.apiName === condicion.apiName)?.icon, 'traits');
              else if (condicion.type === 'extra') {
                const extrasMap = { "Win Streak": "/tft/assets/WinStreak.webp", "Loss Streak": "/tft/assets/LossStreak.webp", "orbedecampeon": "/tft/assets/Orbe.webp", "3 estrellas": "/tft/assets/3estrellas.webp", "4 estrellas": "/tft/assets/4estrellas.webp" };
                imgUrl = extrasMap[condicion.apiName];
              }
            }

            return (
              <div 
                key={index} 
                onClick={() => setActiveTableroIndex(index)}
                className={`${style.tableroNavegacionItem } ${activeTableroIndex === index ? style.tableroActive : ''}`}
                title={pos.nombreTablero || `Tablero ${index + 1}`}
              >
                {imgUrl ? (
                  <img src={imgUrl} alt={pos.nombreTablero || `Tablero ${index + 1}`} className={style.imgChampTablero} style={{ width: '100%', objectFit: 'contain' }} />
                ) : (
                  <span style={{ color: 'white', fontSize: '13px', fontWeight: 'bold', wordBreak: 'break-word', lineHeight: '1.2' }}>{pos.nombreTablero || `Tablero ${index + 1}`}</span>
                )}
              </div>
            )
          })}
        </div>
      );
    };

    return (
      <div className={`${style.cBoxTitleInfo} ${style.cPosicionamiento}`}>
        <span className={style.tBox}>Posicionamiento</span>
        <div className={style.posicionamientoContenedorGeneral}>
          
          <div className={style.cPosicionamientoInfo} style={{ flex: 1 }}>
            <div className={style.containerSinergiasActivas}>
              <Sinergias sinergias={activePos.tablero} orientacion={"vertical"} show={true} version={"latest" || comp?.version} />
            </div>
            <NuevoBuilderTFT customTablero={activePos.tablero} readOnly={true} />
          </div>

          {renderNavegacionTableros()}

        </div>
      </div>
    )
  }
  const MejoresItems = ()=>{
    const categories = Object.keys(effectiveMejoresItems || {}).filter((key) =>
      (effectiveMejoresItems?.[key] || []).some((d) => (d?.apiNameItemsDelCampeon || []).length > 0)
    );
    if (categories.length === 0) return null;

    return (
      <div className={`${style.cBoxTitleInfo} ${style.cBestItemComp}`}>
        <span className={style.tBox}>Mejores Objetos de la Composición</span>
        <div className={style.cBestItemCompInfo}>
          {
            categories.map((key, index)=>{
              const allItemApiNames = (effectiveMejoresItems?.[key] || [])
                .flatMap(data => data?.apiNameItemsDelCampeon || []);
              const uniqueItems = [...new Set(allItemApiNames)];

              if (uniqueItems.length === 0) return null;

              return (
                <div key={index} className={style.cBestItemCompItem}>
                  <span className={style.tBox}>{key}</span>
                  <div className={style.cBestItemsInfo}>
                  {
                    uniqueItems.map((itemApiName, itemIndex) => {
                      return (
                        <div key={itemIndex} className={style.cBestItem} onMouseEnter={()=>handleBestItemHelper(itemApiName, "show")} onMouseLeave={()=>handleBestItemHelper(itemApiName, "hide")}>
                          <ImgItem item={AllItems.find((item) => item.apiName === itemApiName)}/>
                        </div>
                      )
                    })
                  }
                  </div>
                </div>
              )
            })
          }
        </div>
      </div>
    )
  }
  const MejoresBuilds = ()=>{
    return (
      <div className={`${style.cBoxTitleInfo} ${style.cBestItems}`}>
        <div className={style.tBoxWithHelp}>
          <span className={style.tBox}>Mejores Builds</span>
          <div
            className={style.helpWrapper}
            onMouseEnter={() => setShowPlaceChangeHelp(true)}
            onMouseLeave={() => setShowPlaceChangeHelp(false)}
          >
            <button
              type="button"
              className={style.helpBtn}
              aria-label="¿Qué es el Place Change?"
              onClick={() => setShowPlaceChangeHelp((prev) => !prev)}
            >
              ?
            </button>
            {showPlaceChangeHelp && (
              <div className={style.helpPopover} role="tooltip">
                <strong>¿Qué significan los números?</strong>
                <p>
                  El número principal es el <strong>Place Change</strong> (cuánto mejora o empeora tu posición promedio con esa build) y el <strong>% inferior</strong> es la frecuencia con la que se juega.
                </p>
                <ul>
                  <li><strong>Negativo (ej. -0.25):</strong> mejora tu posición promedio en partida.</li>
                  <li><strong>0.00:</strong> rinde igual que el promedio.</li>
                  <li><strong>Positivo (ej. +0.15):</strong> posición promedio más baja que la media de la compo.</li>
                </ul>
              </div>
            )}
          </div>
        </div>
        <div className={style.cBestItemsInfo}>
          {filteredBestBuild.map((info, index) => {
              const itemsData = (info?.apiNameItemsBisDelCampeon || [])
                .map((itemsName) => {
                  const stats = findBuildMetaStats(info, itemsName);
                  const pc = stats && typeof stats.placeChange === "number" && !Number.isNaN(stats.placeChange)
                    ? stats.placeChange
                    : null;
                  const freqLabel =
                    stats?.frequencyPct != null
                      ? `${stats.frequencyPct}%`
                      : stats?.frequency != null
                        ? `${stats.frequency}`
                        : null;
                  return {
                    items: (itemsName || []).map((itemName)=>AllItems.find(i => i.apiName === itemName)).filter(Boolean),
                    placeChange: pc !== null ? pc : 0,
                    freqLabel,
                    stats,
                  };
                })
                .filter((row) => row.items.length > 0);
              const itemsDataSpecial = (info?.apiNameItemsSpecialBisDelCampeon || [])
                .map((itemsName) => {
                  const stats = findBuildMetaStats(info, itemsName);
                  const pc = stats && typeof stats.placeChange === "number" && !Number.isNaN(stats.placeChange)
                    ? stats.placeChange
                    : null;
                  const freqLabel =
                    stats?.frequencyPct != null
                      ? `${stats.frequencyPct}%`
                      : stats?.frequency != null
                        ? `${stats.frequency}`
                        : null;
                  return {
                    items: (itemsName || []).map((itemName)=>AllItems.find(i => i.apiName === itemName)).filter(Boolean),
                    placeChange: pc !== null ? pc : 0,
                    freqLabel,
                    stats,
                  };
                })
                .filter((row) => row.items.length > 0);
              const campeonData = AllChampions.find((campeon) => campeon.apiName === info.apiNameCampeon);
              if (itemsData.length === 0 && itemsDataSpecial.length === 0) return null;
              return (
                <div key={index} className={`${style.cardCampeonBIS}`} style={{ borderColor: `var(--color-hex-cost-${campeonData?.cost}, var(--border-purple-color))`,backgroundColor: `rgba(0, 0, 0, 0.5)` }}>
                  
                  {/* {campeonData?.name} */}
                  <ImgCampeon championData={campeonData} imgType="icon" showName={true} borderColor={false} richTooltip={true} className={style.imgCampeonRectangular}/>
                  {itemsData.length > 0 && (
                  <div className={style.cardCampeonBISItems}>
                    <span className={style.lineWithText}>BIS</span>
                    {
                      itemsData.map((rowObj, rowIdx) => {
                        const { items: itemsRow, placeChange, freqLabel, stats } = rowObj;
                        return (
                          <div key={rowIdx} className={style.cItems}>
                            
                            <div className={`${style.cItemsInfo} ${hoveredItemApiName && itemsRow.some(item => item?.apiName === hoveredItemApiName) ? style.highlightedItem : ''}`}>
                              <div className={style.cItemsSlots}>
                                {itemsRow.map((itemData, idx) => {
                                  return (
                                    <div key={idx} className={style.cItem}>
                                      <ImgItem item={itemData} />
                                    </div>
                                  )
                                })}
                              </div>
                              {placeChange !== null && (
                                <span
                                  className={`${style.placeChangeBadge} ${placeChange < 0 ? style.placeChangePositive : style.placeChangeNonPositive}`}
                                  title={
                                    stats
                                      ? `Place Change: ${formatPlaceChange(placeChange)} · Frecuencia: ${stats.frequencyPct != null ? `${stats.frequencyPct}%` : "-"} (${stats.frequency ?? 0} partidas)`
                                      : "Place Change - Frecuencia"
                                  }
                                >
                                  <span>{formatPlaceChange(placeChange)}</span>
                                  {freqLabel && <span className={style.freqSubBadge}>{freqLabel}</span>}
                                </span>
                              )}
                            </div>
                          </div>
                        )
                      })
                    }
                  </div>
                  )}
                  {
                    itemsDataSpecial.length > 0 && (
                  <div className={style.cardCampeonBISItems}>
                    <span className={style.lineWithText}>BIS ESPECIALES</span>
                    {
                      itemsDataSpecial.map((rowObj, rowIdx) => {
                        const { items: itemsRow, placeChange, freqLabel, stats } = rowObj;
                        return (
                          <div key={rowIdx} className={style.cItems}>
                            {/* <span>Especial Bis</span> */}
                            <div className={`${style.cItemsInfo} ${hoveredItemApiName && itemsRow.some(item => item?.apiName === hoveredItemApiName) ? style.highlightedItem : ''}`}>
                              <div className={style.cItemsSlots}>
                                {itemsRow.map((itemData, idx) => {
                                  return (
                                    <div key={idx} className={style.cItem}>
                                      <ImgItem item={itemData} />
                                    </div>
                                  )
                                })}
                              </div>
                              {placeChange !== null && (
                                <span
                                  className={`${style.placeChangeBadge} ${placeChange < 0 ? style.placeChangePositive : style.placeChangeNonPositive}`}
                                  title={
                                    stats
                                      ? `Place Change: ${formatPlaceChange(placeChange)} · Frecuencia: ${stats.frequencyPct != null ? `${stats.frequencyPct}%` : "-"} (${stats.frequency ?? 0} partidas)`
                                      : "Place Change - Frecuencia"
                                  }
                                >
                                  <span>{formatPlaceChange(placeChange)}</span>
                                  {freqLabel && <span className={style.freqSubBadge}>{freqLabel}</span>}
                                </span>
                              )}
                            </div>
                          </div>
                        )
                      })
                    }
                  </div>
                    )}
                </div>
              )
            })}
        </div>
      </div>
    )
  }

  const PlanB = () => {
    return (
      <div className={`${style.cBoxTitleInfo} ${style.cPlanB}`} style={{ width: '100%' }}>
        <span className={style.tBox}>Plan B (Reemplazos)</span>
        <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', padding: '10px' }}>
          {(comp?.planB || []).map((row, index) => {
            if (!row[0] || !row[1]) return null;
            const champLeft = AllChampions.find(c => c.apiName === row[0]);
            const champRight = AllChampions.find(c => c.apiName === row[1]);
            if (!champLeft || !champRight) return null;

            return (
              <div key={index} style={{ display: 'flex', alignItems: 'center', gap: '10px', background: 'rgba(0,0,0,0.3)', padding: '5px 10px', borderRadius: '8px' }}>
                <div style={{ width: '45px' }}>
                  <ImgCampeon championData={champLeft} imgType="tileIcon" showName={false} />
                </div>
                <span style={{ color: 'white', fontWeight: 'bold', fontSize: '24px' }}>{'⇄'}</span>
                <div style={{ width: '45px' }}>
                  <ImgCampeon championData={champRight} imgType="tileIcon" showName={false} />
                </div>
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  return (
    <div className={style.cardsMPCompContainer}>
      <Header/>
      {/* <div className={style.cBoxRow}>
        {Fundamentals()}
      </div>             */}
      {(comp?.aumentos || []).some(aumento => aumento.early) && AumentosEarly()}
      {(comp?.aumentos || []).some(aumento => !aumento.early) && AumentosMidLate()}
      <div className={style.cBoxRow}>
        {Niveles()}
        {Posicionamiento()}
      </div>
      <div className={style.cBoxRow}>
        {effectiveMejoresItems && Object.keys(effectiveMejoresItems).length > 0 && MejoresItems()}
        {filteredBestBuild.length > 0 && MejoresBuilds()}
      </div>
      
      {comp?.videosYoutube && comp.videosYoutube.filter(v => v.trim() !== "").length > 0 && (
        <div className={`${style.cBoxTitleInfo} hideForCapture`} style={{ width: '100%', marginTop: '15px' }}>
          <span className={style.tBox}>Videos</span>
          <div className={style.videosGrid}>
            {comp.videosYoutube.filter(v => v.trim() !== "").map((videoUrl, idx) => (
              <div key={idx} style={{ width: '100%', aspectRatio: '16/9' }}>
                <Youtube src={videoUrl} />
              </div>
            ))}
          </div>
        </div>
      )}

    </div>
  )
}

export default InfografiaMPTFT;
