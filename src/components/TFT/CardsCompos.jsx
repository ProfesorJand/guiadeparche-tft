import { useEffect, useRef, useState } from "react";
import style from "./css/CardsCompos.module.css";
import { composMetaJSON, constantesTFT, dataTFTAllItems, teamPlannerCode, versionTFT, setMutatorPBE, setMutatorLatest, setNumberPBE, setNumberLatest, dataTFTChampions, compActiveId, buildTeamPlannerCode, EXCLUDED_API_NAMES } from "@stores/dataTFT";
import { getLocalTftImage } from "@utils/images";
import GuiaFreeTFTMeta from "./GuiaFreeTFTMeta.jsx";
import { navigate } from "astro:transitions/client";
import { CapturarImagen } from "@functions/CapturarImagen.js";
//import FormularioCrearCompoTFT from "./FormularioCrearCompoTFT.jsx";
import FormularioVisualTFT from "./FormularioVisualTFT.jsx"
import { useStore } from "@nanostores/react";
import { usePermission } from "@stores/permissions.js";

import ImgCampeon from "./ImgCampeon.jsx";
import ImgItem from "./ImgItem.jsx";

const CardsCompos = ({ comp, numeracion, isActive, edit = false, isInfografia = false, compactInfografia = false, isIndividual = false, expandInline = false, hideToggleButton = false, hideRightContainer = false, preventScroll = false, h4Title = false, ssrAssets = null }) => {
  const currentVersion = useStore(versionTFT);
  const constantes = useStore(constantesTFT);
  const codeOfChampions = useStore(teamPlannerCode);
  const championsTFT = useStore(dataTFTChampions);
  const allItemsTFT = useStore(dataTFTAllItems);
  const [localIsActive, setLocalIsActive] = useState(false);
  const [activeTableroIndex, setActiveTableroIndex] = useState(0);
  const canEditInline = usePermission("feature.edit_comps_inline");
  const effectiveEdit = Boolean(edit && canEditInline);

  function copyToClipboard(e, codigo) {
    e.preventDefault();
    e.stopPropagation();
    navigator.clipboard.writeText(codigo);
    alert("Copied Code: " + codigo);
  }

  function championsCodeBuilder(allChampions) {
    const priorityNames = ['TFT13_MissMage', 'TFT13_Viktor', 'TFT13_Warwick'];
    const sortedArray = allChampions.sort((a, b) => {
      if (priorityNames.includes(a.apiName) && priorityNames.includes(b.apiName)) {
        return priorityNames.indexOf(a.apiName) - priorityNames.indexOf(b.apiName);
      }
      if (priorityNames.includes(a.apiName)) return 1;
      if (priorityNames.includes(b.apiName)) return -1;
      return a.apiName.localeCompare(b.apiName);
    });
    const result = { "empty_slot": "00" };
    const sequence = [];
    let i = 0;
    while (sequence.length <= sortedArray.length) {
      let hex = i.toString(16).padStart(2, "0");
      sequence.push(hex);
      i++;
    }
    sortedArray.forEach((item, index) => {
      if (item.apiName !== "TFT13_Rammus") {
        result[item.apiName] = sequence[index + 1];
      }
    });
    return result;
  }

  function generatorCodeBuilder(allChampionsApiName) {
    let sinDuplicados = [...new Set(allChampionsApiName)];
    const championsList = [];
    championsTFT.forEach(({ apiName, traits }) => {
      if (traits.length > 0) {
        championsList.push({ apiName });
      }
    });
    const RulesChampionsCode = championsCodeBuilder(championsList);
    let championsCode = "01";
    for (let i = 0; i < 10; i++) {
      if (sinDuplicados[i]) {
        championsCode = championsCode.concat(RulesChampionsCode[sinDuplicados[i].apiName]);
      } else {
        championsCode = championsCode.concat("00");
      }
    }
    championsCode = championsCode.concat("TFTSet13");
    return championsCode;
  }

  function codeForPBE(allChampionsApiName) {
    // allChampionsApiName es un array de objetos [{apiName: "tft18_krug"}], extraemos el string para que Set funcione
    let apiNamesStrings = allChampionsApiName.map(c => c.apiName);
    let sinDuplicados = [...new Set(apiNamesStrings)];
    let championsCode = "02";
    let cantidadDeCampeones = Math.min(sinDuplicados.length, 10);
    sinDuplicados.slice(0, 10).forEach((apiName) => {
      championsCode = championsCode.concat(codeOfChampions[apiName] || "");
    });
    let espaciosVacios = 10 - cantidadDeCampeones;
    if (espaciosVacios > 0) {
      championsCode = championsCode.concat("000".repeat(espaciosVacios));
    }
    championsCode = championsCode.concat(currentVersion === "pbe" ? setMutatorPBE : setMutatorLatest);
    return championsCode;
  }

  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => {
    setIsMounted(true);
  }, []);

  const [openForEdit, setOpenForEdit] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const activeEditId = useStore(compActiveId);
  const showFormForEdit = activeEditId === comp.id;
  const containerRef = useRef(null);
  const dificultadEspañol = {
    Easy: "Fácil",
    Medium: "Medio",
    Hard: "Difícil",
  };

  const infographicCategoriesEspañol = {
    "Roll Lv5": "Rolear Lv5",
    "Roll Lv6": "Rolear Lv6",
    "Roll Lv7": "Rolear Lv7",
    "Roll Lv8": "Rolear Lv8",
    "Roll Lv8 y Lv9": "Rolear Lv8 y Lv9",
    "Roll Lv9": "Rolear Lv9",
    "Roll Lv10": "Rolear Lv10",
  };

  useEffect(() => {
    // Si esta es la tarjeta que el usuario acaba de clickear (para abrirla o cerrarla)
    const targetId = sessionStorage.getItem("tft-target-id");

    if (targetId === comp.id.toString()) {
      const restoreAndAdjust = async () => {
        const savedOffset = sessionStorage.getItem("tft-target-offset");

        if (savedOffset && containerRef.current) {
          // Obtenemos la posición absoluta actual del elemento
          const elementAbsoluteTop = containerRef.current.getBoundingClientRect().top + window.scrollY;

          // Ajustamos el scroll al instante para que el elemento aparezca en el mismo lugar exacto de la pantalla
          const html = document.documentElement;
          const originalScrollBehavior = html.style.scrollBehavior;
          html.style.scrollBehavior = "auto";
          window.scrollTo(0, elementAbsoluteTop - parseFloat(savedOffset));
          html.style.scrollBehavior = originalScrollBehavior;

          // Limpiamos los datos guardados
          sessionStorage.removeItem("tft-target-offset");
          sessionStorage.removeItem("tft-target-id");
        }

        // Si se está abriendo (isActive), animamos hacia su posición final debajo del header
        if (isActive) {
          setTimeout(() => {
            if (!containerRef.current) return;

            const headerHtml = document.getElementsByClassName("bodyHeader");
            const headerHeight = headerHtml[0] ? headerHtml[0].clientHeight : 80;

            const finalPosition = containerRef.current.getBoundingClientRect().top + window.scrollY;

            window.scrollTo({
              top: finalPosition - headerHeight - 15,
              behavior: "smooth"
            });
          }, 250); // Tiempo para que termine la transición de Astro
        }
      };

      restoreAndAdjust();
    } else if (isActive) {
      // Caso de carga directa o desde otro enlace (como el CampeonImgInTierList)
      const tierlistScroll = sessionStorage.getItem("tft-tierlist-scroll");
      if (tierlistScroll) {
        // Restauramos instantáneamente el scroll de la página anterior para que no haya salto visual
        const html = document.documentElement;
        const originalScrollBehavior = html.style.scrollBehavior;
        html.style.scrollBehavior = "auto";
        window.scrollTo(0, parseFloat(tierlistScroll));
        html.style.scrollBehavior = originalScrollBehavior;
        sessionStorage.removeItem("tft-tierlist-scroll");
      }

      setTimeout(() => {
        if (!containerRef.current || preventScroll) return;

        const headerHtml = document.getElementsByClassName("bodyHeader");
        const headerHeight = headerHtml[0] ? headerHtml[0].clientHeight : 80;

        const finalPosition = containerRef.current.getBoundingClientRect().top + window.scrollY;

        window.scrollTo({
          top: finalPosition - headerHeight - 15,
          behavior: "smooth"
        });
      }, 500); // Un poco más de tiempo para asegurar que todo haya cargado
    }
  }, [isActive, comp.id]);

  const handleToggle = async (e) => {
    e.preventDefault();

    if (expandInline) {
      setLocalIsActive(!localIsActive);
      return;
    }

    try {
      if (containerRef.current) {
        // Guardar siempre a qué distancia de la pantalla estaba este elemento al hacer click
        // y guardar el ID para saber cuál tarjeta debe reajustar el scroll en la siguiente página
        const offsetTop = containerRef.current.getBoundingClientRect().top;
        sessionStorage.setItem("tft-target-offset", offsetTop.toString());
        sessionStorage.setItem("tft-target-id", comp.id.toString());
      }
    } catch (err) {
      console.warn("No se pudo usar sessionStorage en handleToggle:", err);
    }

    const targetUrl = isActive
      ? "/tft/meta-comps-tier-list-teamfight-tactics"
      : `/tft/meta-comps-tier-list-teamfight-tactics/${comp.urlSEO}`;

    try {
      await navigate(targetUrl, {
        scroll: false
      });
    } catch (err) {
      console.error("Error con Astro navigate:", err);
      window.location.href = targetUrl; // Fallback navigation
    }
  };

  const handleToggleCardContainer = (e) => {
    // Ignorar el click si se hizo sobre un botón, un enlace, una imagen (campeones/items) o el contenedor de la imagen
    if (
      e.target.closest('button') ||
      e.target.closest('a') ||
      e.target.closest('img') ||
      e.target.closest(`.${style.championImageWrapper}`)
    ) {
      return;
    }
    handleToggle(e);
  };

  const deleteComp = ({ id, tier, version }) => {
    let password = prompt('Write DELETE to continue');
    if (password === "DELETE") {
      let token;
      if (import.meta.env.SSR) {
        token = import.meta.env.TOKEN_META;
      } else {
        token = import.meta.env.PUBLIC_TOKEN_META;
      }
      fetch(composMetaJSON, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ id, tier, version }), // Se envía la versión
      })
        .then(response => response.json())
        .then(data => {
          if (data.status === 'success') {
            alert(`ID: ${id} eliminado correctamente`);
            console.log('ID eliminado correctamente:', data.message);
          } else {
            console.error('Error al eliminar el ID:', data.message);
          }
        })
        .catch(error => {
          console.error('Error:', error);
        });
    }
  }

  // Mapear, parsear y filtrar campeones usando store en cliente o ssrAssets en SSR/primer pintado (evita esperar a getDataTFT.php)
  const canResolveAssets = isMounted || Boolean(ssrAssets);
  const campeones = !canResolveAssets ? [] : (comp?.posicionamiento?.[activeTableroIndex]?.tablero || []).map((data) => {
    const storeChamp = isMounted ? championsTFT?.find(champ => champ?.apiName === data.apiNameCampeon) : null;
    const rawChamp = storeChamp || ssrAssets?.champions?.[data.apiNameCampeon];

    // Si no encuentra al campeón ni en la store ni en ssrAssets, retornamos null
    if (!rawChamp) {
      return null;
    }

    // Conservamos todos los datos del campeón para que el tooltip muestre habilidad, rasgos y desbloqueo
    const campeon = {
      ...rawChamp,
      name: rawChamp.name,
      apiName: rawChamp.apiName,
      cost: rawChamp.cost,
      tileIcon: rawChamp.tileIcon
    };

    // se consigue ahora los items de los campeones por tablero.apiNameItemsDelCampeon que es un array de apiNames de items
    let itemsData = (data.apiNameItemsDelCampeon || []).map(item => {
      const storeItem = isMounted ? allItemsTFT?.find(rawItem => rawItem.apiName === item) : null;
      return storeItem || ssrAssets?.items?.[item] || null;
    }).filter(Boolean);
    // Si el campeón está en la lista de excluidos, no lo agregamos
    if (EXCLUDED_API_NAMES.includes(data.apiNameCampeon)) {
      return null;
    }
    return {
      campeon: campeon,
      items: itemsData,
      estrellas: data?.estrella || 1
    };
  })
    .filter(Boolean) // Omitir campeones excluidos o no encontrados (los null)
    .sort((a, b) => {
      const costDiff = (a?.campeon?.cost || 0) - (b?.campeon?.cost || 0);
      if (costDiff !== 0) return costDiff;
      // Sort alphabetically by apiName as secondary criteria to match TFT client expectations
      const apiA = a?.campeon?.apiName || "";
      const apiB = b?.campeon?.apiName || "";
      return apiA.localeCompare(apiB);
    });

  const allChampionsApiName = campeones.map(({ campeon }) => {
    return { apiName: campeon.apiName }
  });

  const compSetNumber = String(
    comp?.set_number || (currentVersion === "pbe" ? setNumberPBE : setNumberLatest)
  );
  const compPatchVersion =
    currentVersion === "pbe" ? constantes?.MetaCompVersionPBE : constantes?.MetaCompVersion;
  const metaChampData = (championsTFT || []).find(
    (c) => c.apiName === comp?.campeonMeta?.apiNameCampeon
  );
  const captureSplashSrc = metaChampData?.icon
    ? (metaChampData.icon.startsWith("http")
        ? metaChampData.icon.toLowerCase().replace(".tex", ".png")
        : getLocalTftImage(metaChampData.icon, "champions/icon", compSetNumber))
    : metaChampData?.tileIcon
      ? getLocalTftImage(metaChampData.tileIcon, "champions/tileIcon", compSetNumber)
      : "";

  return (
    <div 
      ref={containerRef} 
      className={`${style.container} ${isInfografia ? style.containerInfografia : ''} ${compactInfografia ? style.containerInfografiaCompact : ''} ${isDownloading ? 'isDownloadingCapture' : ''}`}
      style={isDownloading ? { padding: '20px 16px', aspectRatio:"4 / 5", boxSizing:"border-box" } : {}}
    >
      <div className={style.cardContainer} onClick={edit? null : handleToggleCardContainer}>
        <div className={`${style.leftContainer} ${isInfografia ? style.leftContainerInfografia : ''} ${!isInfografia && edit ? style.leftContainerFullWidth : ""}`}>

          {/* Hero Banner exclusivo para la descarga PNG con splash del campeonMeta */}
          {isDownloading && !isInfografia ? (
            <div className={`${style.captureHeroBanner} ${style[`captureTier-${comp?.tier}`] || ''}`}>
              {captureSplashSrc && (
                <img
                  src={captureSplashSrc}
                  alt={metaChampData?.name || comp?.nombre}
                  className={style.captureHeroSplash}
                  crossOrigin="anonymous"
                />
              )}
              <div className={style.captureHeroOverlay} />
              <div className={style.captureHeroContent}>
                <span className={style.captureHeroEyebrow}>
                  TFT SET {compSetNumber}{compPatchVersion ? ` · parche ${compPatchVersion}` : ""}
                </span>
                <div className={style.captureHeroTitleRow}>
                  <span className={`${style.captureHeroTier} ${style[`tier-card-${comp?.tier}`]}`}>
                    {comp?.tier}
                  </span>
                  <span className={style.captureHeroTitle}>{comp?.nombre}</span>
                </div>
                <div className={style.captureHeroPills}>
                  {comp?.dificultad && (
                    <span className={`${style.captureHeroPill} ${style?.[`dificultad-${comp?.dificultad}`]}`}>
                      {comp?.dificultad?.toUpperCase()}
                    </span>
                  )}
                  {comp?.categoria && (
                    <span className={`${style.captureHeroPill} ${style.shadowCategory}`}>
                      {comp?.categoria?.toUpperCase()}
                    </span>
                  )}
                  {comp?.infographicCategory && (
                    <span className={`${style.captureHeroPill} ${style.infographicCategory}`}>
                      {comp?.infographicCategory?.toUpperCase()}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className={style.header}>

              <div className={style.tierContainer}>
                <span className={`${style.tierNumber} ${style[`tier-card-${comp?.tier}`]}`}>{comp?.tier}</span>
              </div>
              <div className={style.nameContainer}>
                {isIndividual && <h2>
                  {comp?.nombre}
                </h2>}
                {!isIndividual && !h4Title && <h3>
                  {numeracion ? numeracion +". ": ""}{comp?.nombre}
                </h3>}
                {!isIndividual && h4Title && <h4 style={{ marginBlockEnd: "0px", marginBlockStart: "0px" }}>
                  {numeracion ? numeracion +". ": ""}{comp?.nombre}
                </h4>}
              </div>

              <div className={style.headerControls}>
                
                {
                  comp?.dificultad && (
                    <span className={`${style.dificultad} ${style?.[`dificultad-${comp?.dificultad}`]}`}>{comp?.dificultad?.toUpperCase()}</span>
                  )
                }
                {
                  comp?.categoria && (
                    <span className={style.shadowCategory}>{comp?.categoria?.toUpperCase()}</span>
                  )
                }
                {
                  comp?.infographicCategory && (
                    <span className={style.infographicCategory}>{comp?.infographicCategory?.toUpperCase()}</span>
                  )
                }
                {
                  hideRightContainer && (
                    <button 
                      className={`${style.buttonLink} ${style.buttonLinkCopy} hideForCapture`} 
                      style={{width:"fit-content", fontSize: "12px", padding: "8px"}}
                      onClick={(e) => copyToClipboard(e, buildTeamPlannerCode(allChampionsApiName))}
                      title="Copiar código de campeones"
                    >
                      📋 Copiar Código
                    </button>
                  )
                }
              </div>
            </div>
          )}
          {(!isInfografia && !isIndividual) && <p className={`${style.tipSeo} hideForCapture`}>{comp.tipSEO}</p>}

          <div
            className={`${style.championsContainer} ${isInfografia ? style.championsContainerInfografia : ''}`}
            style={
              isInfografia
                ? {
                    gridTemplateColumns: `repeat(${Math.max(
                      compactInfografia ? 10 : 9,
                      campeones.length
                    )}, minmax(0, 1fr))`,
                  }
                : undefined
            }
          >
            {
              campeones.length > 0 ? (
                campeones.map((data, index) => {
                  return (
                    <div key={`champInit-${index}`} className={style.championContainer}>
                      {/* <Tooltip type="campeon" campeon={championsTFT.find(c => c.apiName === data?.campeon?.apiName)}>  */}
                      <div className={`${style.championImgItems}`}>
                        <ImgCampeon championData={data?.campeon} items={data?.items} stars={data?.estrellas} richTooltip={true} />
                        {/* {data?.estrellas == 3 && <img src="/tft/assets/3-estrellas.webp" className={style.champThreeStars} alt="3-estrellas"></img>}
                        <div className={`${style.championImageWrapper} ${style[`champSquareCost${data?.campeon?.coste}`]}`}>

                            <img
                              className={style.championImg}
                              src={data?.campeon?.img}
                              alt={data?.campeon?.nombre}
                              crossOrigin="anonymous"
                              loading="lazy"
                              decoding="async"
                              ></img>
                        </div>
                        <div className={style.championInfo}>
                          <span className={style.championName}>{data?.campeon?.nombre}</span>
                        </div>
                        */}

                      </div>
                      {
                        data?.items.length > 0 &&
                        <div className={style.itemsContainer}>
                          {
                            data?.items?.map((item, index) => (
                              <div key={index} className={style.itemContainer}>
                                <ImgItem  item={item} />
                              </div>
                            ))
                          }
                        </div>
                      }
                    </div>
                  )
                })
              ) : (
                Array.from({ length: 9 }).map((_, index) => (
                  <div key={`skeleton-${index}`} className={style.championContainer}>
                    <div className={`${style.championImgItems}`}>
                      <ImgCampeon championData={null} />
                    </div>
                  </div>
                ))
              )
            }

          </div>
        </div>
        {
          (!isInfografia && !hideRightContainer) &&
          <div className={`${style.rightContainer} ${!isInfografia ? "hideForCapture" : ""}`}>
            {
              effectiveEdit ? (
                <div className={`${style.btnAdmins} ${!isInfografia ? "hideForCapture" : ""}`}>

                  <button onClick={() => setOpenForEdit(!openForEdit)}>{isActive ? "TFT Meta" : `${comp?.urlSEO?.replace("-", " ")?.toUpperCase()} TFT`}</button>
                  <button onClick={(e) => copyToClipboard(e, buildTeamPlannerCode(allChampionsApiName))}>Copiar Código</button>
                  <button onClick={() => {
                    if (showFormForEdit) {
                      compActiveId.set(null);
                    } else {
                      compActiveId.set(comp.id);
                    }
                  }}>
                    {showFormForEdit ? "Cerrar Edición" : "Editar"}
                  </button>
                  <button onClick={() => deleteComp({ id: comp.id, tier: comp.tier, version: comp.version || "latest" })}>
                    Eliminar
                  </button>
                  <button
                    onClick={async () => {
                      setIsDownloading(true);
                      setTimeout(async () => {
                        await CapturarImagen({
                          backgroundRef: containerRef,
                          nombre: `TFT_MetaComp_${comp.tier}_${comp.urlSEO}`,
                        });
                        setIsDownloading(false);
                      }, 100);
                    }}
                  >
                    Descargar
                  </button>
                </div>
              ) : (
                <div className={`${style.btnAdmins} ${!isInfografia ? "hideForCapture" : ""}`}>
                 
                  {!hideToggleButton && (
                    <a
                      href={expandInline ? "#" : (isActive ? "/tft/meta-comps-tier-list-teamfight-tactics" : `/tft/meta-comps-tier-list-teamfight-tactics/${comp.urlSEO}`)}
                      className={style.buttonLink}
                      onClick={handleToggle}
                    >
                      {expandInline 
                        ? ((localIsActive || isActive) ? "OCULTAR ⬆" : `${comp?.urlSEO?.replace("-", " ")?.toUpperCase()} TFT ⬇`)
                        : (isActive ? "TFT Meta ⬆" : `${comp?.urlSEO?.replace("-", " ")?.toUpperCase()} TFT ⬇`)
                      }
                    </a>
                  )}
                  <button 
                    className={`${style.buttonLink} ${style.buttonLinkCopy}`} 
                    onClick={(e) => copyToClipboard(e, buildTeamPlannerCode(allChampionsApiName))}
                    title="Copiar código de campeones"
                  >
                    📋 Copiar Código
                  </button>
                </div>
              )
            }
          </div>}
      </div>
      {(isActive || openForEdit || localIsActive) && (
        <div className={style.detailsWrapper}>
          {/* <GuiaFreeTFTMeta comp={composTestB?.S?.[0]} isInfografia={false} edit={false} /> */}
          <GuiaFreeTFTMeta comp={comp} isInfografia={isInfografia} edit={edit} isIndividual={isIndividual} activeTableroIndex={activeTableroIndex} setActiveTableroIndex={setActiveTableroIndex} />
        </div>
      )}
      {showFormForEdit &&
      <>
          <FormularioVisualTFT compo={comp} />
      </>
      }

    </div>
  )
}

export default CardsCompos;