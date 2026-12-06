import React, { useState, useEffect, useRef } from 'react';
import { useStore } from "@nanostores/react";
import { $user, setUser } from "../../../stores/auth";
import style from './css/SuscripcionesMP.module.css';

// URL de la API PHP que conecta con MySQL en el servidor GoDaddy
const API_URL = "https://api.guiadeparche.com/tft/mercado_pago_mp/planes.php";

/**
 * ============================================================================
 * COMPONENTE FRONTEND: SUSCRIPCIONES DE MERCADO PAGO DESDE BASE DE DATOS
 * ============================================================================
 * Carga los planes configurados por el Admin desde MySQL (GoDaddy) y permite
 * a los usuarios suscribirse al Master Plan a través de Mercado Pago.
 */
const SuscripcionesMP = () => {
  const user = useStore($user);
  const captureLock = useRef(false);
  const urlCouponApplied = useRef(false);
  const [planes, setPlanes] = useState([]);
  const [loadingPlanes, setLoadingPlanes] = useState(true);
  const [loadingPlanId, setLoadingPlanId] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");

  // Estado para los cupones por plan (map de planId -> data)
  const [couponStates, setCouponStates] = useState({});

  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedPlanForPayment, setSelectedPlanForPayment] = useState(null);
  const [cryptoLoading, setCryptoLoading] = useState(false);
  const [paypalLoading, setPayPalLoading] = useState(false);
  const [showBinanceStep, setShowBinanceStep] = useState(false);
  const [binanceInfo, setBinanceInfo] = useState({ binance_email: "eljupe@gmail.com", binance_pay_id: "" });
  const [binanceOrderId, setBinanceOrderId] = useState("");
  const [binancePayerInfo, setBinancePayerInfo] = useState("");
  const [binanceLoading, setBinanceLoading] = useState(false);
  const [binanceFeedback, setBinanceFeedback] = useState({ type: "", text: "" });
  const [copiedField, setCopiedField] = useState("");
  const [showBinanceHelp, setShowBinanceHelp] = useState(false);

  // Lógica Fundador
  // Validamos si la primera vez que tuvo master plan es menor al 2 de octubre de 2026
  const isFounder = user?.first_time_master_plan && new Date(user.first_time_master_plan) < new Date('2026-10-02T00:00:00Z');

  // Detección de país para determinar si se muestran precios en ARS o USD
  // 1. Si el usuario está autenticado, manda su país registrado en la BD.
  // 2. Si no está autenticado, detectamos por la zona horaria del navegador si está en Argentina.
  const isArgentinaTimezone = () => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      return tz.includes("Argentina") || tz.includes("Buenos_Aires");
    } catch (e) {
      return false;
    }
  };

  const isInternational = user 
    ? (user.pais?.trim().toLowerCase() !== 'argentina') 
    : !isArgentinaTimezone();

  useEffect(() => {
    fetchPlanes();
  }, []);

  // Pre-llenar el cupón FUNDADOR para los fundadores
  useEffect(() => {
    if (isFounder && planes.length > 0) {
      setCouponStates(prev => {
        const newStates = { ...prev };
        let changed = false;
        planes.forEach(plan => {
          if (plan.tipo_plan === 'pago_unico') {
            if (!newStates[plan.id]) {
              newStates[plan.id] = { code: 'FUNDADOR', status: 'idle', errorMsg: '' };
              changed = true;
            } else if (newStates[plan.id].status === 'idle' && !newStates[plan.id].code) {
              newStates[plan.id].code = 'FUNDADOR';
              changed = true;
            }
          }
        });
        return changed ? newStates : prev;
      });
    }
  }, [isFounder, planes]);

  useEffect(() => {
    const handleGlobalCoupon = (e) => {
      const code = e.detail;
      if (!code || planes.length === 0) return;

      planes.forEach(plan => {
        applyCouponDirect(plan, code);
      });
    };

    window.addEventListener('apply-global-coupon', handleGlobalCoupon);

    if (planes.length > 0 && !urlCouponApplied.current) {
      const params = new URLSearchParams(window.location.search);
      const urlCoupon = params.get('coupon');
      if (urlCoupon) {
        urlCouponApplied.current = true;
        planes.forEach(plan => {
          applyCouponDirect(plan, urlCoupon);
        });
      }
    }

    return () => window.removeEventListener('apply-global-coupon', handleGlobalCoupon);
  }, [planes]);

  const fetchPlanes = async () => {
    setLoadingPlanes(true);
    setErrorMsg("");
    try {
      const res = await fetch(`${API_URL}?action=list`);
      const data = await res.json();
      if (data && data.success && Array.isArray(data.planes)) {
        setPlanes(data.planes);
      } else {
        throw new Error(data?.message || "No se pudo obtener la lista de planes.");
      }
    } catch (err) {
      console.error("❌ Error cargando planes de suscripción desde MySQL:", err);
      setErrorMsg("No se pudieron cargar las suscripciones en este momento. Intenta de nuevo más tarde.");
    } finally {
      setLoadingPlanes(false);
    }
  };

  /**
   * Genera texto de periodicidad natural a partir de los datos de MySQL
   */
  const getPeriodText = (plan) => {
    if (plan.tipo_plan === "pago_unico") {
      return `(Pago Único)`;
    }

    const freq = parseInt(plan.frequency || 1, 10);
    const type = (plan.frequency_type || "months").toLowerCase();
    if (type === "months") {
      if (freq === 1) return "/ mes";
      if (freq === 12) return "/ año";
      return `/ cada ${freq} meses`;
    }
    if (type === "days") {
      if (freq === 1) return "/ día";
      return `/ cada ${freq} días`;
    }
    return `/ ${type}`;
  };

  /**
   * Genera el texto del Badge (Etiqueta superior)
   * Prioriza el badge_text guardado en tu base de datos MySQL si fue ingresado por el Admin.
   */
  const getBadgeText = (plan) => {
    if (plan.badge_text && plan.badge_text.trim() !== '') {
      return plan.badge_text.trim();
    }
    const trial = parseInt(plan.free_trial_days || 0, 10);
    if (trial > 0) return `🎁 ${trial} DÍAS GRATIS`;
    const freq = parseInt(plan.frequency || 1, 10);
    const type = (plan.frequency_type || "months").toLowerCase();
    if (type === "months" && freq === 12) return "💎 AHORRO ANUAL";
    return null;
  };

  /**
   * Lista dinámica y completa de características para cada plan
   */
  const getFeaturesForPlan = (plan) => {
    const features = [];

    // Feature dinámico: Días de prueba
    if (plan.free_trial_days && parseInt(plan.free_trial_days, 10) > 0) {
      features.push({
        text: `🎁 ${plan.free_trial_days} días de prueba totalmente gratis`,
        enabled: true
      });
    }

    // Features personalizados de la base de datos
    if (plan.features) {
      try {
        const parsedFeatures = JSON.parse(plan.features);
        if (Array.isArray(parsedFeatures)) {
          parsedFeatures.forEach(feat => {
            if (typeof feat === 'string' && feat.trim() !== "") {
              features.push({ text: feat, enabled: true });
            } else if (typeof feat === 'object' && feat !== null && feat.text && feat.text.trim() !== "") {
              if (feat.enabled !== false) {
                features.push({ text: feat.text, enabled: true });
              }
            }
          });
        }
      } catch (e) {
        console.error("Error parseando features del plan", e);
      }
    } else {
      // Fallback si la columna está vacía o el JSON falla (compatibilidad)
      features.push(
        { text: "Acceso ilimitado al Master Plan TFT", enabled: true },
      );
    }

    // Feature dinámico: Métodos de pago permitidos
    if (plan.payment_types_allowed && plan.payment_types_allowed.trim() !== '') {
      features.push({
        text: `Métodos de pago habilitados: ${plan.payment_types_allowed === 'credit_card' ? 'Solo Crédito' : 'Solo Débito'}`,
        enabled: true
      });
    }

    return features;
  };

  useEffect(() => {
    console.log("1. useEffect ejecutado.");

    // Corregir el bug de Mercado Pago que pone doble "?" en la URL
    let fixSearch = window.location.search.replace("?preapproval_id=", "&preapproval_id=");

    const params = new URLSearchParams(fixSearch);
    const preapproval_id = params.get('preapproval_id');
    const payment_id = params.get('payment_id');
    const status = params.get('status');
    const paypal_token = params.get('token');
    const payer_id = params.get('PayerID');

    console.log("2. ID de la URL:", { preapproval_id, payment_id, status, paypal_token, payer_id });
    console.log("3. Datos del usuario en este momento:", user);

    if (preapproval_id && user && user.email) {
      console.log("4. Todo en orden, llamando a GoDaddy para vincular SUSCRIPCIÓN:", preapproval_id);
      fetch("https://api.guiadeparche.com/tft/mercado_pago_mp/vincular_suscripcion.php", {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_email: user.email,
          preapproval_id: preapproval_id
        })
      })
        .then(async res => {
          const text = await res.text();
          return JSON.parse(text);
        })
        .then(data => {
          if (data.success) {
            // Refrescar los datos reales desde la base de datos
            fetch("https://api.guiadeparche.com/verify-user.php", {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email: user.email })
            })
              .then(res => res.json())
              .then(verifyData => {
                if (verifyData.status === 'success' && verifyData.user) {
                  setUser(verifyData.user); // Actualiza el localStorage y el estado
                }
                alert("¡Suscripción Exitosa! Tu acceso al Master Plan ha sido activado en tu cuenta.");
                window.history.replaceState({}, document.title, window.location.pathname);
                window.location.reload();
              });
          } else {
            alert("Hubo un error al activar en la Base de Datos: " + data.message);
          }
        })
        .catch(e => console.error("Error fatal al vincular suscripción:", e));
    }
    else if (payment_id && status === 'approved' && user && user.email) {
      console.log("4. Todo en orden, llamando a GoDaddy para vincular PAGO ÚNICO:", payment_id);
      fetch("https://api.guiadeparche.com/tft/mercado_pago_mp/vincular_pago_unico.php", {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_email: user.email,
          payment_id: payment_id
        })
      })
        .then(async res => {
          const text = await res.text();
          return JSON.parse(text);
        })
        .then(data => {
          if (data.success) {
            // Refrescar los datos reales desde la base de datos
            fetch("https://api.guiadeparche.com/verify-user.php", {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email: user.email })
            })
              .then(res => res.json())
              .then(verifyData => {
                if (verifyData.status === 'success' && verifyData.user) {
                  setUser(verifyData.user); // Actualiza el localStorage y el estado
                }
                alert("¡Pago Exitoso! Los días de acceso al Master Plan han sido añadidos a tu cuenta.");
                window.history.replaceState({}, document.title, window.location.pathname);
                window.location.reload();
              });
          } else {
            alert("Hubo un error al activar el pago en la Base de Datos: " + data.message);
          }
        })
        .catch(e => console.error("Error fatal al vincular pago único:", e));
    }
    else if (paypal_token && payer_id && user && user.email) {
      if (captureLock.current) {
        console.log("🔒 Petición doble bloqueada por el candado anti-spam.");
        return;
      }
      captureLock.current = true;
      console.log("4. Todo en orden, llamando a GoDaddy para capturar PAYPAL:", paypal_token);
      fetch("https://api.guiadeparche.com/tft/paypal/capturar_pago_paypal.php", {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: paypal_token })
      })
        .then(async res => {
          const text = await res.text();
          return JSON.parse(text);
        })
        .then(data => {
          if (data.success) {
            // Refrescar los datos reales desde la base de datos
            fetch("https://api.guiadeparche.com/verify-user.php", {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email: user.email })
            })
              .then(res => res.json())
              .then(verifyData => {
                if (verifyData.status === 'success' && verifyData.user) {
                  setUser(verifyData.user); // Actualiza el localStorage y el estado
                }
                alert("¡Pago con PayPal Exitoso! Tu Master Plan ha sido activado/extendido.");
                window.history.replaceState({}, document.title, window.location.pathname);
                window.location.reload();
              });
          } else {
            alert("Hubo un error al procesar el pago de PayPal: " + data.message);
          }
        })
        .catch(e => console.error("Error fatal al capturar pago PayPal:", e));
    }
    else if (preapproval_id || payment_id || paypal_token) {
      console.log("⚠️ Hay un ID en la URL pero el usuario aún no tiene sesión cargada.");
    }
  }, [user]);


  const handleSubscribe = async (plan) => {
    if (!user) {
      const currentPath = encodeURIComponent(window.location.pathname);
      window.location.href = `/login?redirect=${currentPath}`;
      return;
    }

    if (!plan.mp_plan_id) {
      alert("⚠️ Este plan aún no tiene un ID válido.");
      return;
    }

    setSelectedPlanForPayment(plan);
    setShowPaymentModal(true);
  };

  const handleMercadoPagoPayment = async () => {
    const plan = selectedPlanForPayment;
    if (!plan) return;

    setLoadingPlanId(plan.id);
    try {
      console.log(`🚀 Redirigiendo a pago de Mercado Pago: ${plan.reason}`);

      let checkoutUrl = "";
      if (plan.tipo_plan === 'pago_unico') {
        const cState = couponStates[plan.id];
        const codigoCupon = (cState && cState.status === 'success') ? cState.code : "";

        const res = await fetch("https://api.guiadeparche.com/tft/mercado_pago_mp/generar_pago_unico.php", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user_email: user.email,
            plan_id: plan.id,
            codigo: codigoCupon
          })
        });

        const data = await res.json();
        if (data.success && data.pref_id) {
          checkoutUrl = `https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=${data.pref_id}`;
        } else {
          alert("Error al iniciar el pago: " + (data.message || "No se pudo generar el link."));
          setLoadingPlanId(null);
          return;
        }
      } else {
        checkoutUrl = `https://www.mercadopago.com.ar/subscriptions/checkout?preapproval_plan_id=${plan.mp_plan_id}`;
      }

      const finalUrl = checkoutUrl.includes('?')
        ? `${checkoutUrl}&payer_email=${encodeURIComponent(user.email)}`
        : `${checkoutUrl}?payer_email=${encodeURIComponent(user.email)}`;

      window.location.href = finalUrl;
    } catch (error) {
      console.error("❌ Error de red al procesar Mercado Pago:", error);
      alert("Hubo un error de conexión al iniciar la suscripción. Por favor intenta de nuevo.");
      setLoadingPlanId(null);
    }
  };

  const handleCryptoPayment = async () => {
    const plan = selectedPlanForPayment;
    if (!plan) return;

    setCryptoLoading(true);
    try {
      console.log(`🚀 Redirigiendo a pago Cripto (NOWPayments): ${plan.reason}`);

      const cState = couponStates[plan.id];
      const codigoCupon = (cState && cState.status === 'success') ? cState.code : "";

      const res = await fetch("https://api.guiadeparche.com/tft/cripto/generar_pago_cripto.php", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_email: user.email,
          plan_id: plan.id,
          codigo: codigoCupon
        })
      });

      const data = await res.json();
      if (data.success && data.invoice_url) {
        window.location.href = data.invoice_url;
      } else {
        alert("Error al iniciar el pago con cripto: " + (data.message || "No se pudo generar la factura."));
      }
    } catch (error) {
      console.error("❌ Error de red al procesar Cripto:", error);
      alert("Hubo un error de conexión con la pasarela cripto. Por favor intenta de nuevo.");
    } finally {
      setCryptoLoading(false);
    }
  };

  const handlePayPalPayment = async () => {
    const plan = selectedPlanForPayment;
    if (!plan) return;

    setPayPalLoading(true);
    try {
      console.log(`🚀 Redirigiendo a pago PayPal: ${plan.reason}`);

      const cState = couponStates[plan.id];
      const codigoCupon = (cState && cState.status === 'success') ? cState.code : "";

      const res = await fetch("https://api.guiadeparche.com/tft/paypal/generar_pago_paypal.php", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_email: user.email,
          plan_id: plan.id,
          codigo: codigoCupon,
          return_url: window.location.href.split('?')[0]
        })
      });

      const data = await res.json();
      if (data.success && data.invoice_url) {
        window.location.href = data.invoice_url;
      } else {
        alert("Error al iniciar el pago con PayPal: " + (data.message || "No se pudo generar la orden."));
      }
    } catch (error) {
      console.error("❌ Error de red al procesar PayPal:", error);
      alert("Hubo un error de conexión con la pasarela de PayPal. Por favor intenta de nuevo.");
    } finally {
      setPayPalLoading(false);
    }
  };

  const getFinalUsdPrice = (plan) => {
    if (!plan) return 0;
    const baseUsd = parseFloat(plan.amount_usd || 0);
    const cState = couponStates[plan.id];
    if (cState && cState.status === "success" && cState.discountData?.discountPct) {
      return Math.round(baseUsd * (1 - cState.discountData.discountPct / 100) * 100) / 100;
    }
    return baseUsd;
  };

  const handleOpenBinanceStep = async () => {
    setShowBinanceStep(true);
    setBinanceFeedback({ type: "", text: "" });
    try {
      const res = await fetch("https://api.guiadeparche.com/tft/binance/registrar_pago_binance.php");
      if (res.ok) {
        const data = await res.json();
        if (data?.success) {
          setBinanceInfo({
            binance_email: data.binance_email || "eljupe@gmail.com",
            binance_pay_id: data.binance_pay_id || "",
          });
        }
      }
    } catch {
      // Mantiene los valores por defecto si aún no se subió el PHP
    }
  };

  const handleCopyBinanceValue = (key, value) => {
    if (!value || typeof navigator === "undefined" || !navigator.clipboard) return;
    navigator.clipboard.writeText(value);
    setCopiedField(key);
    setTimeout(() => setCopiedField(""), 2000);
  };

  const handleSubmitBinancePayment = async (e) => {
    e.preventDefault();
    const plan = selectedPlanForPayment;
    if (!plan || !user?.email) return;

    const cleanOrder = binanceOrderId.trim();
    if (!cleanOrder) {
      setBinanceFeedback({
        type: "error",
        text: "Por favor pega el Order ID / ID de Orden de tu transferencia de Binance Pay.",
      });
      return;
    }

    setBinanceLoading(true);
    setBinanceFeedback({ type: "", text: "" });
    try {
      const cState = couponStates[plan.id];
      const codigoCupon = cState && cState.status === "success" ? cState.code : "";

      const res = await fetch("https://api.guiadeparche.com/tft/binance/registrar_pago_binance.php", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_email: user.email,
          plan_id: plan.id,
          codigo: codigoCupon,
          binance_order_id: cleanOrder,
          binance_payer_info: binancePayerInfo.trim(),
        }),
      });

      const data = await res.json();
      if (data?.success) {
        setBinanceFeedback({
          type: "success",
          text: data.message || "¡Pago reportado con éxito! Verificaremos tu transferencia en breve.",
        });
        setBinanceOrderId("");
        setBinancePayerInfo("");

        if (data.auto_activated) {
          try {
            const verifyRes = await fetch("https://api.guiadeparche.com/verify-user.php", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ email: user.email }),
            });
            const verifyData = await verifyRes.json();
            if (verifyData?.status === "success" && verifyData?.user) {
              setUser(verifyData.user);
            }
          } catch {
            // Ignorar error de refresh
          }
        }
      } else {
        setBinanceFeedback({
          type: "error",
          text: data?.message || "No se pudo registrar el pago. Intenta nuevamente.",
        });
      }
    } catch {
      setBinanceFeedback({
        type: "error",
        text: "Error de conexión con el servidor al confirmar tu pago de Binance.",
      });
    } finally {
      setBinanceLoading(false);
    }
  };

  const handleClosePaymentModal = () => {
    setShowPaymentModal(false);
    setShowBinanceStep(false);
    setShowBinanceHelp(false);
    setBinanceFeedback({ type: "", text: "" });
  };

  const handleCouponCodeChange = (planId, code) => {
    setCouponStates(prev => ({
      ...prev,
      [planId]: {
        ...(prev[planId] || { status: 'idle', discountData: null, errorMsg: '' }),
        code: code.toUpperCase(),
        status: 'idle', // reset status on typing
        errorMsg: ''
      }
    }));
  };

  const handleApplyCoupon = async (plan) => {
    const cState = couponStates[plan.id];
    if (!cState || !cState.code || !cState.code.trim()) return;
    await applyCouponDirect(plan, cState.code);
  };

  const applyCouponDirect = async (plan, code) => {
    setCouponStates(prev => ({
      ...prev,
      [plan.id]: { ...prev[plan.id], code: code.toUpperCase(), status: 'loading', errorMsg: '' }
    }));

    try {
      const res = await fetch("https://api.guiadeparche.com/tft/mercado_pago_mp/aplicar_cupon.php", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          codigo: code.trim(),
          plan_id: plan.id,
          user_email: user?.email || ""
        })
      });

      const data = await res.json();

      if (data.success) {
        setCouponStates(prev => ({
          ...prev,
          [plan.id]: {
            ...prev[plan.id],
            code: code.toUpperCase(),
            status: 'success',
            discountData: {
              originalPrice: plan.amount,
              newPrice: data.nuevo_precio,
              discountPct: data.porcentaje_descuento,
              newPrefId: data.nuevo_pref_id
            }
          }
        }));
      } else {
        setCouponStates(prev => ({
          ...prev,
          [plan.id]: {
            ...prev[plan.id],
            code: code.toUpperCase(),
            status: 'error',
            errorMsg: data.message || "Cupón inválido o expirado"
          }
        }));
      }
    } catch (err) {
      setCouponStates(prev => ({
        ...prev,
        [plan.id]: {
          ...prev[plan.id],
          code: code.toUpperCase(),
          status: 'error',
          errorMsg: "Error de conexión al validar cupón"
        }
      }));
    }
  };

  return (
    <div className={style.container} id="suscripciones-section">
      <div className={style.header}>
        <h2 className={style.title}>Elige tu Master Plan</h2>
      </div>

      {isFounder && (
        <div style={{ backgroundColor: 'rgba(255, 215, 0, 0.1)', border: '1px solid #ffd700', color: '#ffd700', padding: '15px', borderRadius: '8px', marginBottom: '20px', textAlign: 'center' }}>
          <strong>¡Bienvenido de nuevo, fundador!</strong><br />
          Gracias por confiar en Master Plan desde el principio. Como fundador, tienes un 50 % de descuento permanente en todos los planes.
        </div>
      )}

      {loadingPlanes ? (
        <div className={style.loadingContainer}>
          <div className={style.loadingSpinner}></div>
          <span>Cargando planes de suscripción desde tu servidor...</span>
        </div>
      ) : errorMsg ? (
        <div className={style.emptyState}>
          <h3>⚠️ No pudimos cargar los planes</h3>
          <p className={style.emptySub}>{errorMsg}</p>
        </div>
      ) : planes.length === 0 ? (
        <div className={style.emptyState}>
          <h3>Aún no hay planes publicados</h3>
          {/* <p className={style.emptySub}>
            Ve al panel de administración de Mercado Pago en tu servidor para crear tu primer plan de suscripción y aquí aparecerá automáticamente.
          </p> */}
        </div>
      ) : (
        <>
          {user?.master_plan == 1 && (
            <div style={{ backgroundColor: 'rgba(0, 255, 136, 0.1)', border: '1px solid #00ff88', color: '#00ff88', padding: '15px', borderRadius: '8px', marginBottom: '20px', textAlign: 'center' }}>
              <strong>¡Ya tienes una suscripción activa al Master Plan!</strong><br />
              Puedes gestionar tu suscripción desde tu panel de perfil.
            </div>
          )}
          <div className={style.grid}>
            {planes.filter(plan => {
              const mesesAcumulados = user?.acumulativo_mercadopago_meses || 0;
              // Si ya alcanzó o superó los 4 meses, ocultar planes promocionales (meses para que solo muestre planes ó subscripciones sin descuentos de meses)
              if (mesesAcumulados >= 4 && parseInt(plan.promo_months || 0, 10) > 0) {
                return false;
              }
              return true;
            }).map((plan, index) => {
              const isFeatured = !!(plan.badge_text && plan.badge_text.trim() !== '');
              const isLoading = loadingPlanId === plan.id;
              const badgeText = getBadgeText(plan);
              const features = getFeaturesForPlan(plan);
              const priceFormatted = parseFloat(plan.amount || 0).toLocaleString('es-AR', {
                minimumFractionDigits: 0,
                maximumFractionDigits: 2
              });

              // Cálculo para precio regular anterior (tachado) y porcentaje de descuento automático
              const basePrice = plan.amount_base;
              const hasDiscount = basePrice && parseFloat(basePrice) > parseFloat(plan.amount);
              const oldPriceFormatted = hasDiscount
                ? parseFloat(basePrice).toLocaleString('es-AR', {
                  minimumFractionDigits: 0,
                  maximumFractionDigits: 2
                })
                : null;
              const discountPct = hasDiscount
                ? Math.round(((parseFloat(basePrice) - parseFloat(plan.amount)) / parseFloat(basePrice)) * 100)
                : 0;

              return (
                <div
                  key={plan.id}
                  className={`${style.card} ${isFeatured ? style.cardFeatured : ''}`}
                >
                  {badgeText && (
                    <span className={style.badge}>{badgeText}</span>
                  )}

                  <h3 className={style.planName}>{plan.reason}</h3>


                  <div className={style.priceContainer} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '8px' }}>

                    {!isInternational ? (
                      <>
                        {/* Old price ARS + etiqueta de descuento a la derecha */}
                        {(couponStates[plan.id]?.status === 'success' || hasDiscount) && (
                          <div className={style.oldPriceRow}>
                            <span className={style.oldPrice} style={{ marginRight: 0, color: '#a0a6b8' }}>
                              ${oldPriceFormatted} ARS
                            </span>
                            {hasDiscount && (
                              <span className={style.discountLabel}>
                                🏷️ -{discountPct}% OFF
                              </span>
                            )}
                          </div>
                        )}

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                          <span className={style.price}>
                            {couponStates[plan.id]?.status === 'success' ? (
                              <>
                                ${parseFloat(couponStates[plan.id].discountData.newPrice).toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} <span style={{ fontSize: '1.2rem', fontWeight: '600', color: '#a0a6b8' }}>ARS</span>
                              </>
                            ) : (
                              <>
                                ${priceFormatted} <span style={{ fontSize: '1.2rem', fontWeight: '600', color: '#a0a6b8' }}>ARS</span>
                              </>
                            )}
                          </span>
                          <span className={style.period} style={{ color: '#a0a6b8', fontSize: '0.95rem' }}>{getPeriodText(plan)}</span>
                        </div>

                      </>
                    ) : (
                      <>
                        {(couponStates[plan.id]?.status === 'success' || (plan.amount_usd_base && parseFloat(plan.amount_usd_base) > parseFloat(plan.amount_usd))) && (
                          <div className={style.oldPriceRow}>
                            <span className={style.oldPrice} style={{ marginRight: 0, color: '#a0a6b8' }}>
                              ${parseFloat(plan.amount_usd_base || plan.amount_usd).toLocaleString('en-US', { minimumFractionDigits: 2 })} USD
                            </span>
                            {hasDiscount && (
                              <span className={style.discountLabel}>
                                🏷️ -{discountPct}% OFF
                              </span>
                            )}
                          </div>
                        )}

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                          <span className={style.price} style={{ color: '#f0b90b' }}>
                            {couponStates[plan.id]?.status === 'success' ? (
                              <>
                                ${(parseFloat(plan.amount_usd) * (1 - (couponStates[plan.id].discountData.discountPct / 100))).toLocaleString('en-US', { minimumFractionDigits: 2 })} <span style={{ fontSize: '1.2rem', fontWeight: '600', color: '#f0b90b' }}>USD</span>
                              </>
                            ) : (
                              <>
                                ${parseFloat(plan.amount_usd).toLocaleString('en-US', { minimumFractionDigits: 2 })} <span style={{ fontSize: '1.2rem', fontWeight: '600', color: '#f0b90b' }}>USD</span>
                              </>
                            )}
                          </span>
                          <span className={style.period} style={{ color: '#a0a6b8', fontSize: '0.95rem' }}>{getPeriodText(plan)}</span>
                        </div>
                      </>
                    )}
                  </div>

                  <ul className={style.featuresList}>
                    {features.map((feature, i) => (
                      <li key={i} className={style.featureItem} style={!feature.enabled ? { opacity: 0.5 } : {}}>
                        <span className={style.featureIcon} style={!feature.enabled ? { color: '#ff5555' } : {}}>
                          {feature.enabled ? '✓' : '✕'}
                        </span>
                        <span style={!feature.enabled ? { textDecoration: 'line-through' } : {}}>{feature.text}</span>
                      </li>
                    ))}
                  </ul>

                  {plan.tipo_plan === 'pago_unico' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: "10px" }}>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <input
                          type="text"
                          placeholder="CUPÓN"
                          value={couponStates[plan.id]?.code || ''}
                          onChange={(e) => handleCouponCodeChange(plan.id, e.target.value)}
                          style={{ flex: 1, background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.2)', color: '#fff', padding: '8px 12px', borderRadius: '8px', textTransform: 'uppercase', outline: 'none' }}
                          disabled={couponStates[plan.id]?.status === 'loading' || couponStates[plan.id]?.status === 'success'}
                        />
                        <button
                          onClick={() => handleApplyCoupon(plan)}
                          style={{ flex: 1, background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.2)', color: '#fff', padding: '0 12px', borderRadius: '8px', cursor: (couponStates[plan.id]?.status === 'loading' || couponStates[plan.id]?.status === 'success' || !couponStates[plan.id]?.code) ? 'not-allowed' : 'pointer', opacity: (couponStates[plan.id]?.status === 'loading' || couponStates[plan.id]?.status === 'success' || !couponStates[plan.id]?.code) ? 0.6 : 1 }}
                          disabled={couponStates[plan.id]?.status === 'loading' || couponStates[plan.id]?.status === 'success' || !couponStates[plan.id]?.code}
                        >
                          {couponStates[plan.id]?.status === 'loading' ? '⏳' : 'Aplicar'}
                        </button>
                      </div>
                      {couponStates[plan.id]?.status === 'error' && (
                        <div style={{ color: '#ff5555', fontSize: '0.8rem', marginTop: '2px' }}>⚠️ {couponStates[plan.id]?.errorMsg}</div>
                      )}
                      {couponStates[plan.id]?.status === 'success' && (
                        <div style={{ color: '#00ff88', fontSize: '0.85rem', marginTop: '2px', background: 'rgba(0,255,136,0.1)', padding: '6px', borderRadius: '6px' }}>
                          ✅ ¡Cupón aplicado! El total ahora es {isInternational ? (
                            <strong>${(parseFloat(plan.amount_usd || 0) * (1 - (couponStates[plan.id].discountData.discountPct / 100))).toLocaleString('en-US', { minimumFractionDigits: 2 })} USD</strong>
                          ) : (
                            <><strong>${parseFloat(couponStates[plan.id]?.discountData?.newPrice).toLocaleString('es-AR')} ARS</strong> o <strong>${(parseFloat(plan.amount_usd || 0) * (1 - (couponStates[plan.id].discountData.discountPct / 100))).toLocaleString('en-US', { minimumFractionDigits: 2 })} USD</strong></>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => {
                      if (!user || !user.email) {
                        const appliedCoupon = couponStates[plan.id]?.status === 'success' ? couponStates[plan.id].code : null;
                        const redirectUrl = appliedCoupon
                          ? `/tft/master-plan?coupon=${appliedCoupon}`
                          : `/tft/master-plan`;
                        window.location.href = `/login?redirect=${encodeURIComponent(redirectUrl)}`;
                        return;
                      }
                      handleSubscribe(plan);
                    }}
                    className={`${style.button} ${isFeatured ? style.buttonPrimary : style.buttonSecondary
                      }`}
                  >
                    {isLoading ? (
                      <span className={style.loadingSpinner}></span>
                    ) : (
                      `Activar Master Plan ${couponStates[plan.id]?.status === 'success' ? `(Dcto. Aplicado)` : ''}`
                    )}
                  </button>
                </div>
              );
            })}
            {/* MODAL DE PAGO */}
            {showPaymentModal && selectedPlanForPayment && (
              <div className={style.modalOverlay} onClick={handleClosePaymentModal}>
                <div className={style.modalContent} onClick={e => e.stopPropagation()}>
                  <button className={style.modalCloseBtn} onClick={handleClosePaymentModal}>×</button>

                  {!showBinanceStep ? (
                    <>
                      <h3 className={style.modalTitle}>Método de Pago</h3>
                      <p className={style.modalSubtitle}>
                        Estás a punto de adquirir el <strong>{selectedPlanForPayment.reason}</strong>.
                        <br />
                        Elige cómo deseas pagar:
                      </p>

                      <div style={{ marginTop: '20px', display: 'flex', flexDirection: 'column', gap: '10px' }}>

                        {/* Botón de Mercado Pago (Solo si es de Argentina) */}
                        {user?.pais?.trim().toLowerCase() === 'argentina' && (
                          <button
                            className={style.btnMP}
                            onClick={handleMercadoPagoPayment}
                            disabled={loadingPlanId === selectedPlanForPayment.id || cryptoLoading}
                          >
                            {loadingPlanId === selectedPlanForPayment.id ? (
                              <span className={style.loadingSpinner}></span>
                            ) : (
                              <>
                                <img src="/assets/icon-mercadopago.webp" alt="Mercado Pago" style={{ height: '24px', width: 'auto', objectFit: 'contain', display: 'block' }} />
                                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  Pagar ${couponStates[selectedPlanForPayment.id]?.status === 'success' ? parseFloat(couponStates[selectedPlanForPayment.id].discountData.newPrice).toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 }) : parseFloat(selectedPlanForPayment.amount).toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} ARS
                                  con Mercado Pago
                                </span>
                              </>
                            )}
                          </button>
                        )}

                        {/* Botón de Binance Pay (Internacional - USDT) */}
                        <button
                          type="button"
                          className={style.btnBinance}
                          onClick={handleOpenBinanceStep}
                          disabled={loadingPlanId === selectedPlanForPayment.id || paypalLoading}
                        >
                          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22Z" fill="#1E2329"/>
                            <path d="M12 6.5L14.9 9.4L13.45 10.85L12 9.4L10.55 10.85L9.1 9.4L12 6.5ZM6.5 12L7.95 10.55L9.4 12L7.95 13.45L6.5 12ZM12 17.5L9.1 14.6L10.55 13.15L12 14.6L13.45 13.15L14.9 14.6L12 17.5ZM14.6 12L16.05 10.55L17.5 12L16.05 13.45L14.6 12ZM12 10.55L13.45 12L12 13.45L10.55 12L12 10.55Z" fill="#F0B90B"/>
                          </svg>
                          <span>
                            Pagar ${getFinalUsdPrice(selectedPlanForPayment).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} USDT con Binance Pay
                          </span>
                        </button>

                        {/* Botón de PayPal (Internacional) - DESACTIVADO TEMPORALMENTE
                        <button
                          className={style.btnPayPal}
                          onClick={handlePayPalPayment}
                          disabled={loadingPlanId === selectedPlanForPayment.id || paypalLoading}
                        >
                          {paypalLoading ? (
                            <span className={style.loadingSpinner}></span>
                          ) : (
                            <>
                              <img src="/assets/icon-paypal.webp" alt="PayPal" style={{ height: '24px', width: 'auto', objectFit: 'contain', display: 'block' }} />
                              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                Pagar ${couponStates[selectedPlanForPayment.id]?.status === 'success' ? (parseFloat(selectedPlanForPayment.amount_usd) * (1 - (couponStates[selectedPlanForPayment.id].discountData.discountPct / 100))).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 }) : parseFloat(selectedPlanForPayment.amount_usd).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} USD
                                con PayPal
                              </span>
                            </>
                          )}
                        </button>
                        */}
                      </div>
                    </>
                  ) : (
                    <div className={style.binancePanel}>
                      <button
                        type="button"
                        className={style.binanceBackBtn}
                        onClick={() => {
                          setShowBinanceStep(false);
                          setShowBinanceHelp(false);
                          setBinanceFeedback({ type: "", text: "" });
                        }}
                      >
                        ← Volver a métodos de pago
                      </button>

                      <div className={style.binanceTitleRow}>
                        <h3 className={style.modalTitle}>Pagar con Binance Pay (USDT)</h3>
                        <div
                          className={style.binanceHelpWrap}
                          onMouseEnter={() => setShowBinanceHelp(true)}
                          onMouseLeave={() => setShowBinanceHelp(false)}
                        >
                          <button
                            type="button"
                            className={style.binanceHelpBtn}
                            onClick={() => setShowBinanceHelp((prev) => !prev)}
                            aria-label="¿Cómo pagar con Binance Pay?"
                            title="¿Cómo pagar con Binance Pay?"
                          >
                            ?
                          </button>
                          {showBinanceHelp && (
                            <div className={style.binanceHelpPopover}>
                              <div className={style.binanceHelpTitle}>¿Cómo pagar con Binance Pay?</div>
                              <ol className={style.binanceHelpList}>
                                <li>
                                  Abre tu app de Binance → <strong>Pay</strong> → <strong>Enviar</strong> → elige{" "}
                                  <strong>Correo electrónico</strong> y pega{" "}
                                  <strong>{binanceInfo.binance_email}</strong>.
                                </li>
                                <li>
                                  Envía exactamente{" "}
                                  <strong>${getFinalUsdPrice(selectedPlanForPayment).toFixed(2)} USDT</strong>{" "}
                                  (0% comisión).
                                </li>
                                <li>
                                  Al finalizar, copia el número de <strong>Order ID / ID de orden</strong> del comprobante{" "}
                                  <span>(o búscalo en Binance → Pay → Historial)</span> y pégalo en el campo de abajo.
                                </li>
                                <li>
                                  Al presionar <strong>Confirmar Pago</strong>, tu pago será revisado por los administradores y, una vez verificado, te notificaremos por correo que tu <strong>Master Plan</strong> ya está activo.
                                </li>
                              </ol>
                            </div>
                          )}
                        </div>
                      </div>

                      <p className={style.binanceSubtitle}>
                        Envía exactamente{" "}
                        <strong>
                          ${getFinalUsdPrice(selectedPlanForPayment).toFixed(2)} USDT
                        </strong>{" "}
                        por <strong>Binance Pay</strong> (0% comisión) y luego <strong>pega tu ID de Orden abajo</strong> para activar tu plan.
                      </p>

                      <div className={style.binanceAccountBox}>
                        <div className={style.binanceCopyRow}>
                          <div>
                            <span className={style.binanceFieldLabel}>Correo Binance Pay</span>
                            <div className={style.binanceFieldValue}>{binanceInfo.binance_email}</div>
                          </div>
                          <button
                            type="button"
                            className={style.binanceCopyBtn}
                            onClick={() => handleCopyBinanceValue("email", binanceInfo.binance_email)}
                          >
                            {copiedField === "email" ? "✓ Copiado" : "Copiar"}
                          </button>
                        </div>

                        {binanceInfo.binance_pay_id && (
                          <div className={style.binanceCopyRow}>
                            <div>
                              <span className={style.binanceFieldLabel}>Binance Pay ID</span>
                              <div className={style.binanceFieldValue}>{binanceInfo.binance_pay_id}</div>
                            </div>
                            <button
                              type="button"
                              className={style.binanceCopyBtn}
                              onClick={() => handleCopyBinanceValue("payId", binanceInfo.binance_pay_id)}
                            >
                              {copiedField === "payId" ? "✓ Copiado" : "Copiar"}
                            </button>
                          </div>
                        )}

                        <div className={style.binanceTargetAccount}>
                          Cuenta de Guiadeparche a activar: <strong>{user?.email}</strong>
                        </div>
                      </div>

                      <form onSubmit={handleSubmitBinancePayment} className={style.binanceForm}>
                        <label className={style.binanceLabel}>
                          <span className={style.binanceLabelWithHelp}>
                            <span>Order ID / ID de Orden de Binance Pay *</span>
                            <button
                              type="button"
                              className={style.binanceHelpInlineLink}
                              onClick={() => setShowBinanceHelp((prev) => !prev)}
                            >
                              ¿Dónde lo encuentro?
                            </button>
                          </span>
                          <input
                            type="text"
                            value={binanceOrderId}
                            onChange={(e) => setBinanceOrderId(e.target.value)}
                            placeholder="Una vez pagado, pega aquí el ID (Ej: 348912345678901234)"
                            className={style.binanceInput}
                            required
                          />
                        </label>

                        <label className={style.binanceLabel}>
                          <span>Tu correo o alias de Binance (opcional)</span>
                          <input
                            type="text"
                            value={binancePayerInfo}
                            onChange={(e) => setBinancePayerInfo(e.target.value)}
                            placeholder="Si pagas desde otro correo distinto al de la web"
                            className={style.binanceInput}
                          />
                        </label>

                        {binanceFeedback.text && (
                          <div
                            className={
                              binanceFeedback.type === "success"
                                ? style.binanceFeedbackSuccess
                                : style.binanceFeedbackError
                            }
                          >
                            {binanceFeedback.text}
                          </div>
                        )}

                        <button
                          type="submit"
                          className={style.binanceSubmitBtn}
                          disabled={binanceLoading}
                        >
                          {binanceLoading ? "Verificando y enviando..." : "✅ Ya pagué — Confirmar Pago"}
                        </button>

                        <a
                          href="https://discord.com/channels/1544108504522956915/1548781576177848330"
                          target="_blank"
                          rel="noopener noreferrer"
                          className={style.binanceSupportBtn}
                        >
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                            <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/>
                          </svg>
                          <span>¿Necesitas ayuda? Soporte en Discord</span>
                        </a>
                      </form>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default SuscripcionesMP;

