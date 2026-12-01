import MiniInfoComp from "@components/TFT/MiniInfoComp.jsx";
import { useStore  } from "@nanostores/react";
import { useEffect,useState} from "react";
import { MetaComps as compos, loadCompsMeta, isLoadingDataTFTFromApi } from "src/stores/menuFiltradoAdmin.js";
import {constantesJSON, metaCompsTFT, constantesTFT, versionTFT, setNumberPBE, setNumberLatest} from "@stores/dataTFT.js"
import LogoGuiadeparche from "@components/logo/LogoGuiadeparche";
import  CardCompos from "@components/TFT/CardsCompos.jsx";
import style from "./css/InfografiaTFTComps.module.css";

const InfografiaTFTComps = ({backgroundRef, compsSelected, setTituloInfografiaTFT, tituloInfografiaTFT, logoMovilnet, logoGuiadeparche, webInfografia = false}) =>{
  const colorDificulty= {Easy:"green",Medium:"orange",Hard:"red"}
  const composMeta = useStore(metaCompsTFT);
  const [composInInfographic, setComposInInfographic] = useState([]);
  // const [constantes, setConstantes] = useState({});
  const currentVersion = useStore(versionTFT);
  const constantes = useStore(constantesTFT);

  // useEffect(() => {
  //   // Obtener las constantes actuales
  //   const fetchConstantes = async () => {
  //     try {
  //       const response = await fetch(constantesJSON,{cache:"no-cache"});
  //       const data = await response.json();
  //       setConstantes(data);
  //     } catch (error) {
  //       console.error("Error obteniendo constantes:", error);
  //     }
  //   };

  //   fetchConstantes();
  // }, []);

  const heightContainers = {
    header: "8%",
    body: "82%",
    footer: "10%",
  }

useEffect(() => {
  if (!composMeta) return;

  // 1️⃣ Aplanamos todos los tiers en un solo array
  const todos = composMeta.flat();

  // 2️⃣ Filtramos solo los que tengan isInInfographic === true
  const filtrados = todos.filter(c => c.isInInfographic === true);
  console.log({filtrados})

  // 3️⃣ Nos quedamos con los primeros 10
  const cantidadDeCompos = filtrados.slice(0, 4);

  setComposInInfographic(cantidadDeCompos);
}, [composMeta]);
      


  return (
    <div ref={backgroundRef} className={style.container}>
      {/* Background */}
      <div className={style.backgroundContainer}>
        <img 
          className={style.backgroundImage}
          src="/tft/sets/17/backgroundWrapperSet17.webp" 
          alt="Fondo Infografía TFT" 
          loading="lazy"/>
      </div>
      
      {/* header */}
      <div className={style.header}>
        {/* logo */}
        <img 
          className={style.headerLogo}
          src="/tft/assets/t-logo.png"
          alt="Logo Infografía TFT"
          loading="lazy"/>
        {/* titulo */}
        <span className={style.title}>{tituloInfografiaTFT}</span>
        {/* version */}
        <span className={style.version}>{currentVersion === "pbe" ? constantes?.MetaCompVersionPBE : constantes?.MetaCompVersion}</span>
      </div>

      {/* compos metas (máximo 5 para respetar el lienzo 4:5 sin chocar con el footer) */}
      {(() => {
        const visibleComps = (compsSelected || []).slice(0, 5);
        const isCompact = visibleComps.length >= 5;
        return (
          <div className={`${style.body} ${isCompact ? style.bodyCompact : ''}`}>
            {visibleComps.map((compo, i) => (
              <CardCompos
                key={compo?.id || i}
                comp={composMeta.find((comp) => comp.id === compo.id)}
                numeracion={i + 1}
                isInfografia={true}
                compactInfografia={isCompact}
                edit={false}
              />
            ))}
          </div>
        );
      })()}

      {/* Footer */}
      <div className={style.footer}>
        {/* 1. Logo Movilnet */}
        {
          logoMovilnet && 
          <div className={style.logoWrapper}>
          <img 
            src="/tft/assets/logoMovilnet-e-letras-blancas.png" 
            alt="Sponsor" 
            className={style.logoImage}
          />
        </div>}
        {/* 2. Logo Jupeson */}
        <div className={style.logoWrapper}>
          <img 
            src="/tft/assets/Jupeson_LOGO_Sin_Publicidad.png" 
            alt="Logo" 
            className={style.logoImage}
          />
        </div>
        {/* 3. Logo Set TFT */}
        <div className={style.logoWrapper}>
          <img 
            src={`/tft/sets/${currentVersion === "pbe" ? setNumberPBE : setNumberLatest}/logo2.${currentVersion === "pbe" ? "webp" : "webp"}`}
            alt="Logo" 
            className={style.logoImage}
          />
        </div>
        {/* 4. Logo Guiadeparche */}
        {
          logoGuiadeparche && 
          <div className={style.logoWrapper}>
            {/* <LogoGuiadeparche mostrarTexto={true} styles={{maxHeight:"80%"}}/> */}
            <img 
            src={`/web/logoGPHorizontal.webp`}
            alt="Logo" 
            className={style.logoImage}
          />
          </div>
        }
      </div>
    </div>
  )

}

export default InfografiaTFTComps