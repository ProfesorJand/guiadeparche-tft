import style from "./css/LogoGuiadeparche.module.css"
const LogoGuiadeparche = ({styles})=>{
  return(
    <>
      <img
       className={style.logoGuiadeparche}
       src="/web/logoGPHorizontal.webp"
       alt="Logo Guiadeparche"
       style={styles}
       ></img>
    </>

  )
}

export default LogoGuiadeparche;