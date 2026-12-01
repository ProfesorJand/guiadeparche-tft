import React, { useState, useEffect, useRef, useCallback } from 'react';
import style from './css/HomeSlider.module.css';
import { DEFAULT_SLIDER_CONFIG, SLIDER_API_URL } from '@stores/slider';

/**
 * Slider principal de la página de inicio de Guiadeparche.
 * - Soporta 4 diseños: 'classic' | 'hero_glass' | 'split_neon' | 'editorial_cards'.
 * - Optimizado para LCP: la primera imagen carga con fetchPriority="high", loading="eager" y decoding="sync".
 * - Soporta modo de previsualización forzada ('desktop' | 'mobile') para el panel Admin.
 */
const HomeSlider = ({
  initialSlides = [],
  initialConfig = DEFAULT_SLIDER_CONFIG,
  previewMode = null, // null (producción) | 'desktop' | 'mobile'
  forceActiveIndex = null,
}) => {
  const isPreview = previewMode === 'desktop' || previewMode === 'mobile';
  const [slides, setSlides] = useState(Array.isArray(initialSlides) ? initialSlides : []);
  const [config, setConfig] = useState({ ...DEFAULT_SLIDER_CONFIG, ...(initialConfig || {}) });
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartX = useRef(null);

  // En modo preview, reflejar al instante los props del Admin
  useEffect(() => {
    if (isPreview) {
      setSlides(Array.isArray(initialSlides) ? initialSlides : []);
      setConfig({ ...DEFAULT_SLIDER_CONFIG, ...(initialConfig || {}) });
    }
  }, [isPreview, initialSlides, initialConfig]);

  // Permitir saltar a un slide concreto desde el Admin
  useEffect(() => {
    if (typeof forceActiveIndex === 'number' && forceActiveIndex >= 0 && forceActiveIndex < slides.length) {
      setActiveIndex(forceActiveIndex);
    }
  }, [forceActiveIndex, slides.length]);

  // En producción, refrescar silenciosamente desde la API para ver cambios del Admin sin rebuild
  useEffect(() => {
    if (isPreview) return;
    let cancelled = false;
    const refreshFromApi = async () => {
      try {
        const res = await fetch(SLIDER_API_URL, { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled || !data?.success) return;
        if (data.config) setConfig({ ...DEFAULT_SLIDER_CONFIG, ...data.config });
        if (Array.isArray(data.slides)) setSlides(data.slides);
      } catch {
        // Mantener los slides precargados en SSR/build si hay error de red
      }
    };
    refreshFromApi();
    return () => {
      cancelled = true;
    };
  }, [isPreview]);

  // Ajustar índice si se eliminó un slide
  useEffect(() => {
    if (activeIndex >= slides.length && slides.length > 0) {
      setActiveIndex(0);
    }
  }, [slides.length, activeIndex]);

  // Precargar silenciosamente la siguiente imagen para transiciones sin parpadeo
  useEffect(() => {
    if (typeof window === 'undefined' || slides.length <= 1) return;
    const nextIdx = (activeIndex + 1) % slides.length;
    const nextSlide = slides[nextIdx];
    const nextSrc =
      previewMode === 'mobile' && nextSlide?.imagen_mobile
        ? nextSlide.imagen_mobile
        : nextSlide?.imagen_pc;
    if (nextSrc) {
      const preloadImg = new window.Image();
      preloadImg.src = nextSrc;
    }
  }, [activeIndex, slides, previewMode]);

  const goNext = useCallback(() => {
    if (slides.length <= 1) return;
    setActiveIndex((prev) => (prev + 1) % slides.length);
  }, [slides.length]);

  const goPrev = useCallback(() => {
    if (slides.length <= 1) return;
    setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length);
  }, [slides.length]);

  // Autoplay configurable
  const intervalMs = Math.max(1500, Number(config.intervalo_ms) || 5000);
  useEffect(() => {
    if (slides.length <= 1) return;
    if (isPaused && Number(config.pausa_hover) === 1) return;
    const timer = setInterval(goNext, intervalMs);
    return () => clearInterval(timer);
  }, [slides.length, isPaused, config.pausa_hover, intervalMs, goNext, activeIndex]);

  if (!isPreview && Number(config.activo) === 0) return null;
  if (!slides || slides.length === 0) return null;

  const design = config.diseno || 'classic';
  const designClass =
    design === 'hero_glass'
      ? style.designHeroGlass
      : design === 'split_neon'
        ? style.designSplitNeon
        : design === 'editorial_cards'
          ? style.designEditorial
          : style.designClassic;

  const handleTouchStart = (e) => {
    touchStartX.current = e.touches?.[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches?.[0]?.clientX ?? touchStartX.current;
    const diff = touchStartX.current - endX;
    if (Math.abs(diff) > 45) {
      if (diff > 0) goNext();
      else goPrev();
    }
    touchStartX.current = null;
  };

  const renderButtons = (slide) => {
    const hasBtn1 = Boolean(slide.btn1_texto && slide.btn1_url);
    const hasBtn2 = Boolean(slide.btn2_texto && slide.btn2_url);
    if (!hasBtn1 && !hasBtn2) return null;

    return (
      <div className={style.ctaButtonsRow}>
        {hasBtn1 && (
          <a
            href={slide.btn1_url}
            target={slide.btn1_target === '_blank' ? '_blank' : '_self'}
            rel={slide.btn1_target === '_blank' ? 'noopener noreferrer' : undefined}
            className={style.ctaBtnPrimary}
            onClick={(e) => isPreview && e.preventDefault()}
          >
            {slide.btn1_texto}
          </a>
        )}
        {hasBtn2 && (
          <a
            href={slide.btn2_url}
            target={slide.btn2_target === '_blank' ? '_blank' : '_self'}
            rel={slide.btn2_target === '_blank' ? 'noopener noreferrer' : undefined}
            className={style.ctaBtnSecondary}
            onClick={(e) => isPreview && e.preventDefault()}
          >
            {slide.btn2_texto}
          </a>
        )}
      </div>
    );
  };

  const renderSlideImage = (slide, idx) => {
    const isFirst = idx === 0;
    const mobileSrc = slide.imagen_mobile?.trim() || '';
    const pcSrc = slide.imagen_pc?.trim() || mobileSrc;

    // En vista previa móvil del Admin, forzar la imagen mobile si existe
    if (previewMode === 'mobile') {
      return (
        <img
          src={mobileSrc || pcSrc}
          alt={slide.titulo || `Slide ${idx + 1}`}
          className={style.slideImg}
          loading={isFirst ? 'eager' : 'lazy'}
          fetchpriority={isFirst ? 'high' : 'auto'}
          decoding={isFirst ? 'sync' : 'async'}
        />
      );
    }

    // En vista previa PC del Admin, forzar imagen PC
    if (previewMode === 'desktop') {
      return (
        <img
          src={pcSrc}
          alt={slide.titulo || `Slide ${idx + 1}`}
          className={style.slideImg}
          loading={isFirst ? 'eager' : 'lazy'}
          fetchpriority={isFirst ? 'high' : 'auto'}
          decoding={isFirst ? 'sync' : 'async'}
        />
      );
    }

    // En producción, <picture> entrega automáticamente la imagen mobile en pantallas <=900px
    return (
      <picture className={style.slidePicture}>
        {mobileSrc && <source media="(max-width: 900px)" srcSet={mobileSrc} />}
        <img
          src={pcSrc}
          alt={slide.titulo || `Slide ${idx + 1}`}
          className={style.slideImg}
          loading={isFirst ? 'eager' : 'lazy'}
          fetchpriority={isFirst ? 'high' : 'auto'}
          decoding={isFirst ? 'sync' : 'async'}
        />
      </picture>
    );
  };

  return (
    <section
      className={`${style.sliderSection} ${isPreview ? style.sliderSectionPreview : ''}`}
      aria-label="Destacados de Guiadeparche"
    >
      <div
        className={`${style.sliderRoot} ${designClass} ${
          previewMode === 'mobile' ? style.forceMobile : ''
        }`}
        style={{ '--slide-duration': `${intervalMs}ms` }}
        onMouseEnter={() => Number(config.pausa_hover) === 1 && setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div className={style.slidesViewport}>
          {slides.map((slide, idx) => {
            const isActive = idx === activeIndex;
            const slideKey = slide.id || `slide-${idx}`;

            return (
              <div
                key={slideKey}
                className={`${style.slideItem} ${isActive ? style.slideItemActive : ''}`}
                aria-hidden={!isActive}
              >
                {/* DISEÑO 3: SPLIT GAMER NEÓN */}
                {design === 'split_neon' ? (
                  <div className={style.splitContainer}>
                    <div className={style.splitLeft}>
                      {slide.badge && <span className={style.badgePill}>{slide.badge}</span>}
                      {slide.titulo && <h2 className={style.slideTitle}>{slide.titulo}</h2>}
                      {slide.subtitulo && <p className={style.slideSubtitle}>{slide.subtitulo}</p>}
                      {renderButtons(slide)}
                    </div>
                    <div className={style.splitRight}>{renderSlideImage(slide, idx)}</div>
                  </div>
                ) : design === 'hero_glass' ? (
                  /* DISEÑO 2: HERO GLASSMORPHISM */
                  <>
                    {renderSlideImage(slide, idx)}
                    <div className={style.glassOverlay}>
                      <div className={style.glassCard}>
                        {slide.badge && <span className={style.badgePill}>{slide.badge}</span>}
                        {slide.titulo && <h2 className={style.slideTitle}>{slide.titulo}</h2>}
                        {slide.subtitulo && <p className={style.slideSubtitle}>{slide.subtitulo}</p>}
                        {renderButtons(slide)}
                      </div>
                    </div>
                  </>
                ) : design === 'editorial_cards' ? (
                  /* DISEÑO 4: CINEMÁTICO CON MINIATURAS */
                  <>
                    {renderSlideImage(slide, idx)}
                    <div className={style.editorialOverlay}>
                      {slide.badge && <span className={style.badgePill}>{slide.badge}</span>}
                      {slide.titulo && <h2 className={style.slideTitle}>{slide.titulo}</h2>}
                      {slide.subtitulo && <p className={style.slideSubtitle}>{slide.subtitulo}</p>}
                      {renderButtons(slide)}
                    </div>
                  </>
                ) : (
                  /* DISEÑO 1: CLÁSICO (IMAGEN + BOTONES) */
                  <>
                    {renderSlideImage(slide, idx)}
                    <div className={style.classicOverlay}>
                      {slide.badge && <span className={style.badgePill}>{slide.badge}</span>}
                      {slide.titulo && <h2 className={style.slideTitle}>{slide.titulo}</h2>}
                      {slide.subtitulo && <p className={style.slideSubtitle}>{slide.subtitulo}</p>}
                      {renderButtons(slide)}
                    </div>
                  </>
                )}
              </div>
            );
          })}

          {/* Flechas laterales */}
          {slides.length > 1 && Number(config.mostrar_flechas) === 1 && (
            <>
              <button
                type="button"
                className={`${style.navArrow} ${style.navArrowPrev}`}
                onClick={goPrev}
                aria-label="Slide anterior"
              >
                ‹
              </button>
              <button
                type="button"
                className={`${style.navArrow} ${style.navArrowNext}`}
                onClick={goNext}
                aria-label="Siguiente slide"
              >
                ›
              </button>
            </>
          )}

          {/* Indicadores tipo píldora (en diseños 1, 2 y 3) */}
          {slides.length > 1 &&
            design !== 'editorial_cards' &&
            Number(config.mostrar_indicadores) === 1 && (
              <div className={style.dotsBar} role="tablist" aria-label="Seleccionar slide">
                {slides.map((s, idx) => (
                  <button
                    key={s.id || `dot-${idx}`}
                    type="button"
                    role="tab"
                    aria-selected={idx === activeIndex}
                    aria-label={`Ir al slide ${idx + 1}`}
                    className={`${style.dotBtn} ${idx === activeIndex ? style.dotBtnActive : ''}`}
                    onClick={() => setActiveIndex(idx)}
                  />
                ))}
              </div>
            )}

          {/* Barra de progreso en Hero Glass y Split Neón */}
          {slides.length > 1 && (design === 'hero_glass' || design === 'split_neon') && (
            <div className={style.progressTrack}>
              <div
                key={`prog-${activeIndex}-${intervalMs}`}
                className={`${style.progressBar} ${isPaused ? style.progressPaused : ''}`}
              />
            </div>
          )}
        </div>

        {/* Tira de miniaturas clicables para el Diseño 4 */}
        {design === 'editorial_cards' && slides.length > 1 && (
          <div className={style.editorialThumbsBar}>
            {slides.map((s, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={s.id || `thumb-${idx}`}
                  type="button"
                  className={`${style.thumbBtn} ${isActive ? style.thumbBtnActive : ''}`}
                  onClick={() => setActiveIndex(idx)}
                >
                  <img
                    src={s.imagen_pc || s.imagen_mobile}
                    alt={s.titulo || `Miniatura ${idx + 1}`}
                    className={style.thumbImg}
                    loading="lazy"
                  />
                  <div className={style.thumbMeta}>
                    <span className={style.thumbIndex}>0{idx + 1}</span>
                    <span className={style.thumbTitle}>
                      {s.titulo || s.btn1_texto || `Slide ${idx + 1}`}
                    </span>
                  </div>
                  {isActive && (
                    <span
                      key={`tprog-${activeIndex}-${intervalMs}`}
                      className={`${style.thumbProgress} ${isPaused ? style.progressPaused : ''}`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};

export default HomeSlider;
