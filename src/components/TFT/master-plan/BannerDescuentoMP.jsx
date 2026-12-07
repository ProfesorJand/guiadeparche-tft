import React, { useState, useEffect, useMemo } from 'react';
import { useStore } from '@nanostores/react';
import { $user, $hasMasterPlan } from '@stores/auth';
import styles from './BannerDescuentoMP.module.css';

const CUPONES_API_URL = 'https://api.guiadeparche.com/tft/mercado_pago_mp/cupones_admin.php?action=list';
const FOUNDER_CUTOFF_MS = new Date('2026-10-02T00:00:00Z').getTime();

// Convierte fechas de MySQL ("YYYY-MM-DD HH:MM:SS" o "YYYY-MM-DD") a timestamp seguro en iOS Safari (horario Argentina -03:00)
const parseExpirationToMs = (rawDate) => {
  if (!rawDate) return null;
  const trimmed = String(rawDate).trim();
  if (!trimmed) return null;

  let iso = trimmed;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    iso = `${trimmed}T23:59:59-03:00`;
  } else if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
    iso = `${trimmed.replace(/\s+/, 'T')}-03:00`;
  }

  const ms = new Date(iso).getTime();
  return Number.isNaN(ms) ? null : ms;
};

const TimeBox = ({ value, label }) => (
  <div className={styles.timeBoxContainer}>
    <div className={styles.timeBoxValue}>
      {value.toString().padStart(2, '0')}
    </div>
    <span className={styles.timeBoxLabel}>{label}</span>
  </div>
);

const BannerDescuentoMP = () => {
  const user = useStore($user);
  const hasMasterPlan = useStore($hasMasterPlan);

  const isFounder = useMemo(() => {
    if (!user) return false;
    if (user.isFounder == 1 || user.is_founder == 1 || user.isFounder === true) {
      return true;
    }
    if (user.first_time_master_plan) {
      const firstMs = new Date(String(user.first_time_master_plan).replace(' ', 'T')).getTime();
      if (!Number.isNaN(firstMs) && firstMs < FOUNDER_CUTOFF_MS) {
        return true;
      }
    }
    return false;
  }, [user]);

  const couponCode = isFounder ? 'FUNDADOR' : 'TOUR40';

  const [cupones, setCupones] = useState([]);
  const [cuponesLoaded, setCuponesLoaded] = useState(false);
  const [timeLeft, setTimeLeft] = useState(null);
  const [isExpired, setIsExpired] = useState(false);
  const [mounted, setMounted] = useState(false);

  // Cargar cupones activos desde la base de datos
  useEffect(() => {
    setMounted(true);
    let cancelled = false;

    fetch(CUPONES_API_URL)
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        if (data?.success && Array.isArray(data.cupones)) {
          setCupones(data.cupones);
        }
        setCuponesLoaded(true);
      })
      .catch((err) => {
        console.error('Error al cargar cupones para BannerDescuentoMP:', err);
        if (!cancelled) setCuponesLoaded(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const activeCoupon = useMemo(() => {
    return cupones.find(
      (c) => String(c.codigo || '').trim().toUpperCase() === couponCode && Number(c.activo) === 1
    ) || null;
  }, [cupones, couponCode]);

  const discountPercent = activeCoupon ? Math.round(Number(activeCoupon.porcentaje_descuento || 0)) : 0;

  // Calcular countdown usando la expiración real del cupón (sin countdown para Fundadores)
  useEffect(() => {
    if (!mounted || !cuponesLoaded) return;

    if (!activeCoupon || discountPercent <= 0) {
      setIsExpired(true);
      setTimeLeft(null);
      return;
    }

    // Los fundadores no tienen fecha límite visible por ahora
    if (isFounder) {
      setIsExpired(false);
      setTimeLeft(null);
      return;
    }

    const targetMs = parseExpirationToMs(activeCoupon.fecha_expiracion);
    if (!targetMs) {
      setIsExpired(false);
      setTimeLeft(null);
      return;
    }

    // Si la fecha es un placeholder muy lejano (ej. año 3000), no mostrar contador
    if (new Date(targetMs).getFullYear() >= 2100) {
      setIsExpired(false);
      setTimeLeft(null);
      return;
    }

    const updateTimer = () => {
      const now = Date.now();
      const distance = targetMs - now;

      if (distance <= 0) {
        setIsExpired(true);
        setTimeLeft(null);
      } else {
        setIsExpired(false);
        const days = Math.floor(distance / (1000 * 60 * 60 * 24));
        const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((distance % (1000 * 60)) / 1000);
        setTimeLeft({ days, hours, minutes, seconds });
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [mounted, cuponesLoaded, activeCoupon, discountPercent, isFounder]);

  if (!mounted || !cuponesLoaded || isExpired || hasMasterPlan || !activeCoupon || discountPercent <= 0) {
    return null;
  }

  const handleBannerClick = () => {
    if (!user) {
      window.location.href = '/login?redirect=' + encodeURIComponent('/tft/master-plan?coupon=' + couponCode);
      return;
    }

    if (window.location.pathname.includes('/tft/master-plan')) {
      const event = new CustomEvent('apply-global-coupon', { detail: couponCode });
      window.dispatchEvent(event);

      const subElement = document.getElementById('suscripciones-section');
      if (subElement) {
        subElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } else {
      window.location.href = '/tft/master-plan?coupon=' + couponCode;
    }
  };

  return (
    <div className={styles.bannerContainer}>
      <div className={styles.bannerInner}>

        {/* Columna 1: Badge TFT Master Plan */}
        <div className={styles.col1}>
          <div className={styles.badge}>
            TFT Master Plan
          </div>
          <span className={styles.badgeText}>
            ¡Ya disponible!
          </span>
        </div>

        {/* Columna 2: Textos Principales */}
        <div className={styles.col2}>
          <span className={styles.promoTitle}>
            🔥 {discountPercent}% DE DESCUENTO DE SALIDA SET 19
          </span>
          <span className={styles.promoSubtitle}>
            Activa tu descuento y empieza a usar el TFT Master Plan
          </span>
        </div>

        {/* Columna 3: Botón */}
        <div className={styles.col3}>
          <button
            onClick={handleBannerClick}
            className={styles.btnActivar}
          >
            [ ACTIVAR MI {discountPercent}% ]
          </button>
        </div>

        {/* Columna 4: Countdown (solo para cupones con fecha límite, oculto para Fundadores) */}
        {!isFounder && timeLeft && (
          <div className={styles.col4}>
            <TimeBox value={timeLeft.days} label="DIAS" />
            <span className={styles.timeSeparator}>:</span>
            <TimeBox value={timeLeft.hours} label="HR" />
            <span className={styles.timeSeparator}>:</span>
            <TimeBox value={timeLeft.minutes} label="MIN" />
            <span className={styles.timeSeparator}>:</span>
            <TimeBox value={timeLeft.seconds} label="SEG" />
          </div>
        )}

      </div>
    </div>
  );
};

export default BannerDescuentoMP;
