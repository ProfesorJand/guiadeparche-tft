import React, { useEffect, lazy, Suspense, useState, Component } from 'react';
import { $user, $admin, $superAdmin, logOut, $activeTab, setActiveTab, setUser, refreshUserData } from "@stores/auth";
import { useStore } from "@nanostores/react";
import styles from './PerfilUsuario.module.css';
import { fetchAndSortComps, composMetaPBEJSON, composMetaPBETestJSON, addRestCompsFetch } from "@stores/dataTFT";
import { countryCodes } from '../../utils/countries';

const AdminPanel = lazy(() =>
  import("@components/main/Admin/Admin.jsx").catch((err) => {
    console.warn("Fallo al importar dinámicamente AdminPanel (posible recarga de dependencias en Vite):", err);
    if (typeof window !== 'undefined' && !sessionStorage.getItem('admin_dep_reload')) {
      sessionStorage.setItem('admin_dep_reload', 'true');
      window.location.reload();
    }
    throw err;
  })
);

class AdminErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("Error en panel de administración:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ textAlign: 'center', padding: '3rem 1.5rem', background: 'rgba(18, 24, 44, 0.7)', borderRadius: '14px', border: '1px solid rgba(255, 255, 255, 0.1)' }}>
          <h3 style={{ color: '#f87171', marginBottom: '0.75rem' }}>No se pudo cargar el Panel de Administración</h3>
          <p style={{ color: '#94a3b8', fontSize: '0.9rem', marginBottom: '1.5rem', maxWidth: '500px', margin: '0 auto 1.5rem auto' }}>
            Vite actualizó módulos pre-empaquetados en segundo plano (504 Outdated Dep) o hubo un error de conexión al cargar las dependencias del panel.
          </p>
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined') {
                sessionStorage.removeItem('admin_dep_reload');
                window.location.reload();
              }
            }}
            style={{
              padding: '0.65rem 1.35rem',
              background: 'linear-gradient(135deg, #6b2273 0%, #3b1d60 100%)',
              color: '#ffffff',
              border: '1px solid #c084fc',
              borderRadius: '8px',
              cursor: 'pointer',
              fontWeight: 600
            }}
          >
            🔄 Recargar Panel
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const PerfilUsuario = () => {
  const user = useStore($user);
  const admin = useStore($admin);
  const superAdmin = useStore($superAdmin);
  const activeTab = useStore($activeTab);
  
  const [phoneCode, setPhoneCode] = useState('+54');
  const [phone, setPhone] = useState('');
  const [isSavingPhone, setIsSavingPhone] = useState(false);
  const [phoneError, setPhoneError] = useState('');

  const [newsletter, setNewsletter] = useState(user?.newsletter !== 0 && user?.newsletter !== "0");
  const [isSavingNewsletter, setIsSavingNewsletter] = useState(false);
  const [activePlanFeatures, setActivePlanFeatures] = useState([]);
  const [isClaimingSub, setIsClaimingSub] = useState(false);

  // Estado de cuenta Riot Games (RSO)
  const [riotAccount, setRiotAccount] = useState(null);
  const [riotLoading, setRiotLoading] = useState(false);
  const [riotUnlinking, setRiotUnlinking] = useState(false);
  const [riotNotice, setRiotNotice] = useState({ type: '', text: '' });

  const fetchRiotStatus = async (emailToCheck) => {
    if (!emailToCheck) {
      setRiotAccount(null);
      return;
    }
    setRiotLoading(true);
    try {
      const res = await fetch(
        `https://api.guiadeparche.com/riot/status.php?email=${encodeURIComponent(
          emailToCheck
        )}&_t=${Date.now()}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const data = await res.json();
        setRiotAccount(data?.linked && data?.account ? data.account : null);
      }
    } catch {
      // Silencioso si el endpoint aún no se subió
    } finally {
      setRiotLoading(false);
    }
  };

  useEffect(() => {
    if (user?.email) {
      fetchRiotStatus(user.email);
    }
  }, [user?.email, activeTab]);

  const handleConnectRiot = (forceSwitch = false) => {
    if (!user?.email) return;
    const origin = window.location.origin;
    const switchParam = forceSwitch ? '&switch=1' : '';
    const loginUrl = `https://api.guiadeparche.com/riot/login.php?email=${encodeURIComponent(
      user.email
    )}&return_to=${encodeURIComponent('/perfil?tab=riot')}&origin=${encodeURIComponent(
      origin
    )}${switchParam}`;
    window.location.href = loginUrl;
  };

  const handleUnlinkRiot = async () => {
    if (!user?.email) return;
    if (!window.confirm('¿Seguro que deseas desvincular tu cuenta de Riot Games?')) return;
    setRiotUnlinking(true);
    try {
      const res = await fetch('https://api.guiadeparche.com/riot/unlink.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: user.email }),
      });
      const data = await res.json();
      if (data?.success) {
        setRiotAccount(null);
        setRiotNotice({ type: 'success', text: 'Cuenta de Riot Games desvinculada correctamente.' });
      }
    } catch {
      setRiotNotice({ type: 'error', text: 'No se pudo desvincular la cuenta. Intenta de nuevo.' });
    } finally {
      setRiotUnlinking(false);
    }
  };

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('twitch_linked') === 'success') {
      const claimStatus = urlParams.get('claim');
      if (claimStatus === 'success') {
        alert(`¡Felicidades! Se ha verificado tu suscripción a Jupeson y se añadieron 7 días de "MASTER PLAN TFT" a tu cuenta.`);
      } else if (claimStatus === 'already_claimed') {
        alert(`¡Conexión verificada! Ya se te añadieron los 7 días gratis de "MASTER PLAN TFT" este mes.`);
      } else if (claimStatus === 'not_subbed') {
        alert(`¡Conexión verificada! Como recordatorio puedes suscribirte al canal de Twitch de Jupeson para obtener 7 días adicionales de "MASTER PLAN TFT".`);
      } else {
        alert("¡Cuenta de Twitch vinculada exitosamente!");
      }
      
      // Limpiar URL para que no vuelva a salir el alert al recargar
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    // Feedback al regresar desde Riot Sign On (RSO)
    if (urlParams.get('riot_linked') === '1') {
      $activeTab.set('riot');
      setRiotNotice({
        type: 'success',
        text: '¡Cuenta de Riot Games vinculada con éxito! Tu Riot ID y región ya aparecerán en los rankings.',
      });
      if (user?.email) fetchRiotStatus(user.email);
      window.history.replaceState({}, document.title, '/perfil?tab=riot');
    } else if (urlParams.get('riot_error')) {
      $activeTab.set('riot');
      const errCode = urlParams.get('riot_error');
      const errMap = {
        cancelled: 'Cancelaste el inicio de sesión con Riot Games.',
        already_linked: 'Esta cuenta de Riot Games ya está vinculada a otro usuario de Guiadeparche.',
        token_failed: 'Error validando el token con Riot Games. Verifica el Client Secret en el servidor.',
        account_failed: 'No se pudo obtener tu Riot ID desde Riot Games.',
        invalid_state: 'La sesión de vinculación expiró. Vuelve a intentarlo.',
      };
      setRiotNotice({
        type: 'error',
        text: errMap[errCode] || 'No se pudo vincular tu cuenta de Riot Games. Intenta nuevamente.',
      });
      window.history.replaceState({}, document.title, '/perfil?tab=riot');
    }
  }, []);

  // Actualizar datos del usuario cuando la pestaña vuelve a tener foco (ej. vuelve de Twitch)
  useEffect(() => {
    const handleFocus = () => {
      refreshUserData();
    };
    
    window.addEventListener('focus', handleFocus);
    // También escuchamos visibilitychange por mayor compatibilidad
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        handleFocus();
      }
    });

    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
    };
  }, []);

  useEffect(() => {
    const isMasterPlanActive = user?.master_plan == 1 || user?.master_plan === true || user?.master_plan === '1';
    
    if (isMasterPlanActive) {
      fetch("https://api.guiadeparche.com/tft/mercado_pago_mp/planes.php?action=list")
        .then(res => res.json())
        .then(data => {
          if (data && data.success && Array.isArray(data.planes)) {
            let userPlan = data.planes.find(p => p.id == user?.plan_id || p.id == user?.master_plan_id || p.mp_plan_id == user?.mp_plan_id);
            if (!userPlan && data.planes.length > 0) {
              userPlan = data.planes[0]; // Fallback
            }
            
            if (userPlan && userPlan.features) {
              try {
                const parsed = JSON.parse(userPlan.features);
                const featuresList = [];
                if (Array.isArray(parsed)) {
                  parsed.forEach(f => {
                    if (typeof f === 'string') featuresList.push(f);
                    else if (f?.text && f?.enabled !== false) featuresList.push(f.text);
                  });
                }
                setActivePlanFeatures(featuresList);
              } catch(e) {}
            }
          }
        })
        .catch(err => console.error("Error cargando plan features en perfil:", err));
    }
  }, [user]);

  const handleSavePhone = async () => {
    if (!phone) {
      setPhoneError('Por favor ingresa un número');
      return;
    }
    setIsSavingPhone(true);
    setPhoneError('');
    const fullPhone = `${phoneCode} ${phone}`.trim();

    try {
      const response = await fetch('https://api.guiadeparche.com/update-user-info.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: user.email, cel: fullPhone })
      });
      const result = await response.json();
      if (result.status === 'success') {
        setUser({ ...user, cel: fullPhone });
      } else {
        setPhoneError(result.message || 'Error al guardar el teléfono');
      }
    } catch (err) {
      setPhoneError('Error de conexión');
    } finally {
      setIsSavingPhone(false);
    }
  };

  const handleToggleNewsletter = async (e) => {
    const newValue = e.target.checked;
    setNewsletter(newValue);
    setIsSavingNewsletter(true);

    try {
      const response = await fetch('https://api.guiadeparche.com/update-user-info.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: user.email, newsletter: newValue ? 1 : 0 })
      });
      const result = await response.json();
      if (result.status === 'success') {
        setUser({ ...user, newsletter: newValue ? 1 : 0 });
      } else {
        alert(result.message || 'Error al guardar la preferencia');
        setNewsletter(!newValue);
      }
    } catch (err) {
      alert('Error de conexión');
      setNewsletter(!newValue);
    } finally {
      setIsSavingNewsletter(false);
    }
  };

  useEffect(() => {
    const loadData = async () => {
      if (admin || superAdmin) {
        await fetchAndSortComps(composMetaPBETestJSON);
        await addRestCompsFetch(composMetaPBEJSON);
      }
    };
    loadData();

    // Leer el tab desde la URL si existe
    const urlParams = new URLSearchParams(window.location.search);
    const tabParam = urlParams.get('tab');
    if (tabParam) {
      setActiveTab(tabParam);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'logout') {
      logOut();
      window.location.href = `/login?redirect=${window.location.pathname}`; // O redirigir a donde prefieras
    }
  }, [activeTab]);

  if (!user) {
    if (typeof window !== 'undefined') {
      window.location.href = `/login?redirect=${window.location.pathname}`;
    }
    return null;
  }

  const renderUserData = () => (
    <div className={styles.tabContent}>
      <div className={styles.contentHeader}>
        <h2>Mis Datos</h2>
        <p>Gestiona tu información personal y de tu cuenta.</p>
      </div>
      <div className={styles.infoGrid}>
        <div className={styles.infoCard}>
          <span className={styles.infoLabel}>Nombre Completo</span>
          <div className={styles.infoValue}>{user.name} {user.surname}</div>
        </div>
        <div className={styles.infoCard}>
          <span className={styles.infoLabel}>Correo Electrónico</span>
          <div className={styles.infoValue}>{user.email}</div>
        </div>
        <div className={styles.infoCard}>
          <span className={styles.infoLabel}>Fecha de Nacimiento</span>
          <div className={styles.infoValue}>{user.dob || 'No especificada'}</div>
        </div>
        <div className={styles.infoCard}>
          <span className={styles.infoLabel}>País</span>
          <div className={styles.infoValue}>{user.pais || 'No especificado'}</div>
        </div>
        <div className={styles.infoCard}>
          <span className={styles.infoLabel}>Teléfono Celular</span>
          {user.cel ? (
            <div className={styles.infoValue}>{user.cel}</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
              <div style={{ display: 'flex', gap: '8px' }}>
                <select
                  value={phoneCode}
                  onChange={(e) => setPhoneCode(e.target.value)}
                  style={{ width: '80px', padding: '5px', borderRadius: '4px', border: '1px solid #ccc' }}
                >
                  {[...countryCodes]
                    .filter((item, index, self) => index === self.findIndex((t) => t.code === item.code))
                    .sort((a, b) => parseInt(a.code.replace(/\D/g, '')) - parseInt(b.code.replace(/\D/g, '')))
                    .map((item) => (
                    <option key={item.code} value={item.code}>
                      {item.code}
                    </option>
                  ))}
                </select>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                  placeholder="Número sin 0 ni 15"
                  style={{ flex: 1, padding: '5px', borderRadius: '4px', border: '1px solid #ccc' }}
                />
              </div>
              {phoneError && <span style={{ color: 'red', fontSize: '0.9em' }}>{phoneError}</span>}
              <button 
                onClick={handleSavePhone}
                disabled={isSavingPhone}
                style={{
                  padding: '6px 12px',
                  backgroundColor: '#4CAF50',
                  color: 'white',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: isSavingPhone ? 'not-allowed' : 'pointer',
                  width: 'fit-content'
                }}
              >
                {isSavingPhone ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          )}
        </div>
        
        <div className={styles.infoCard}>
          <span className={styles.infoLabel}>Suscripción a Correos (Newsletter)</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '10px' }}>
            <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', gap: '8px' }}>
              <input 
                type="checkbox" 
                checked={newsletter} 
                onChange={handleToggleNewsletter} 
                disabled={isSavingNewsletter}
                style={{ width: '20px', height: '20px', cursor: isSavingNewsletter ? 'wait' : 'pointer' }}
              />
              <span style={{ color: newsletter ? '#4CAF50' : '#888', fontWeight: 'bold' }}>
                {newsletter ? 'Activado (Recibirás novedades)' : 'Desactivado (No recibirás correos)'}
              </span>
            </label>
            {isSavingNewsletter && <span style={{fontSize: '0.85rem', color: '#a0a6b8'}}>Guardando...</span>}
          </div>
        </div>


        {/* Sección Streamers */}
        {(user?.is_streamer == 1 || user?.is_streamer === true || user?.is_streamer === '1' || admin || superAdmin) && (
          <div className={styles.infoCard} style={{ border: '1px solid #7b61ff' }}>
            <span className={styles.infoLabel} style={{ color: '#7b61ff' }}>Panel de Streamer (Publicidad GP)</span>
            <p style={{ fontSize: '0.9rem', color: '#ccc', margin: '10px 0' }}>
              Vincula tu cuenta de Twitch para permitir que el mensaje de publicidad se envíe a tu chat en tu nombre cuando se muestre el anuncio en tu OBS.
            </p>

            {(user?.twitch_linked == 1 || user?.twitch_linked === true || user?.twitch_linked === '1') ? (
              <div style={{ marginTop: '15px' }}>
                <span style={{ color: '#4CAF50', fontSize: '0.9rem', display: 'block', marginBottom: '10px', fontWeight: 'bold' }}>
                  ✓ Cuenta de Twitch vinculada exitosamente.
                </span>
                <button 
                  onClick={() => {
                    const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
                    window.location.href = `https://api.guiadeparche.com/publicidad/twitch_streamer_oauth.php?login=1&user_email=${user.email}${isLocal ? '&local=1' : ''}`;
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#9146FF',
                    textDecoration: 'underline',
                    cursor: 'pointer',
                    padding: 0,
                    fontSize: '0.85rem'
                  }}
                >
                  Actualizar conexión / permisos de Twitch
                </button>
              </div>
            ) : (
              <>
                <button 
                  onClick={() => {
                    const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
                    window.location.href = `https://api.guiadeparche.com/publicidad/twitch_streamer_oauth.php?login=1&user_email=${user.email}${isLocal ? '&local=1' : ''}`;
                  }}
                  style={{
                    padding: '8px 16px',
                    backgroundColor: '#9146FF',
                    color: 'white',
                    border: 'none',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontWeight: 'bold',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    width: 'fit-content'
                  }}
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z"/>
                  </svg>
                  Vincular con Twitch
                </button>
                {window.location.search.includes('twitch_linked=success') && (
                  <span style={{ color: '#4CAF50', fontSize: '0.9rem', display: 'block', marginTop: '8px', fontWeight: 'bold' }}>
                    ¡Cuenta de Twitch vinculada correctamente!
                  </span>
                )}
              </>
            )}
          </div>
        )}

      </div>
    </div>
  );

  const renderMasterPlan = () => {
    const isMasterPlanActive = user?.master_plan == 1 || user?.master_plan === true || user?.master_plan === '1';
    
    return (
      <div className={styles.tabContent}>
        <div className={styles.contentHeader}>
          <h2>TFT Master Plan</h2>
          <p>Estado: {isMasterPlanActive ? '✅ Activo' : '✅ Pre-registrado'}</p>
        </div>
        <p>Beneficios {isMasterPlanActive ? 'activos' : 'exclusivos'}:</p>
        <ul>
          {isMasterPlanActive ? (
            activePlanFeatures.length > 0 ? (
              activePlanFeatures.map((feat, idx) => (
                <li key={idx} style={{marginBottom: "0px"}}>{feat}</li>
              ))
            ) : (
              <>
                <li>Acceso completo a composiciones prémium</li>
                <li>Filtros avanzados en la Tier List</li>
                <li>Prioridad en actualizaciones del Meta</li>
                <li>Rol exclusivo en nuestro servidor de Discord VIP</li>
              </>
            )
          ) : (
            <>
              <li>Acceso anticipado a herramientas de TFT</li>
              <li>Notificación prioritaria de lanzamiento</li>
              <li>Ofertas exclusivas de lanzamiento para miembros</li>
              <li>Actualizaciones y noticias del proyecto</li>
            </>
          )}
        </ul>

        {!isMasterPlanActive && (
          <div style={{ marginTop: '20px', marginBottom: '20px' }}>
            <a 
              href="/tft/master-plan"
              style={{
                display: 'inline-block',
                padding: '12px 24px',
                background: 'linear-gradient(135deg, #00C9FF 0%, #92FE9D 100%)',
                color: '#000',
                textDecoration: 'none',
                fontWeight: 'bold',
                borderRadius: '8px',
                fontSize: '1rem',
                boxShadow: '0 4px 6px rgba(0,0,0,0.2)'
              }}
            >
              ¡Ya disponible Master Plan!
            </a>
          </div>
        )}

        {/* Sección Twitch para Master Plan */}
        <div className={styles.infoCard} style={{ border: '1px solid #9146FF', marginTop: '30px' }}>
          <span className={styles.infoLabel} style={{ color: '#9146FF' }}>Regalo por Suscripción en Twitch</span>
          <p style={{ fontSize: '0.9rem', color: '#ccc', margin: '10px 0' }}>
            Si estás suscrito al canal de Twitch de <strong>jupeson</strong>, puedes reclamar 7 días de Master Plan gratis cada mes.
          </p>
          
          {(user?.twitch_linked == 1 || user?.twitch_linked === true || user?.twitch_linked === '1') ? (
            <div style={{ marginTop: '15px' }}>
              <span style={{ color: '#4CAF50', fontSize: '0.9rem', display: 'block', marginBottom: '10px', fontWeight: 'bold' }}>
                ✓ Cuenta de Twitch vinculada exitosamente.
              </span>
              <p style={{ fontSize: '0.85rem', color: '#a0a6b8' }}>
                Tu suscripción se validará automáticamente. Si te suscribes, recibirás los 7 días de beneficio al instante.
              </p>
              <button 
                onClick={() => {
                  const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
                  window.location.href = `https://api.guiadeparche.com/publicidad/twitch_streamer_oauth.php?login=1&user_email=${user.email}${isLocal ? '&local=1' : ''}`;
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#9146FF',
                  textDecoration: 'underline',
                  cursor: 'pointer',
                  padding: 0,
                  fontSize: '0.8rem',
                  marginTop: '5px'
                }}
              >
                ¿No te llegó el premio por renovación automática? Haz clic aquí para verificar manualmente.
              </button>
            </div>
          ) : (
            <>
              <p style={{ fontSize: '0.9rem', color: '#f5e020ff', marginBottom: '10px', fontWeight: 'bold' }}>
                ¡Vincula tu cuenta de Twitch para reclamar!
              </p>
              <button 
                onClick={() => {
                  const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
                  window.location.href = `https://api.guiadeparche.com/publicidad/twitch_streamer_oauth.php?login=1&user_email=${user.email}${isLocal ? '&local=1' : ''}`;
                }}
                style={{
                  padding: '8px 16px',
                  backgroundColor: '#9146FF',
                  color: 'white',
                  border: 'none',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontWeight: 'bold',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  width: 'fit-content'
                }}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z"/>
                </svg>
                Vincular con Twitch
              </button>
            </>
          )}
        </div>

        {/* Sección Discord */}
        {isMasterPlanActive && (
        <div className={styles.infoCard} style={{ border: '1px solid #5865F2', marginTop: '30px' }}>
          <span className={styles.infoLabel} style={{ color: '#5865F2' }}>Comunidad de Discord</span>
          <p style={{ fontSize: '0.9rem', color: '#ccc', margin: '10px 0' }}>
            Vincula tu cuenta de Discord. Si tienes una suscripción activa a Master Plan, recibirás automáticamente un rol exclusivo en nuestro servidor.
          </p>
          
          {(user?.discord_role_active == 1 || user?.discord_role_active === '1') ? (
            <div style={{ marginTop: '15px' }}>
              <span style={{ color: '#4CAF50', fontSize: '0.9rem', display: 'block', marginBottom: '10px', fontWeight: 'bold' }}>
                ✓ Cuenta vinculada exitosamente.
              </span>
              <a 
                target="_blank"
                rel="noopener noreferrer"
                href="https://discord.com/channels/1544108504522956915/1545178413625647214"
                style={{
                  display: 'inline-block',
                  padding: '8px 16px',
                  backgroundColor: '#5865F2',
                  color: 'white',
                  textDecoration: 'none',
                  borderRadius: '6px',
                  fontWeight: 'bold',
                }}
              >
                Ir a Soporte - Master Plan
              </a>
            </div>
          ) : (
            <>
              <button 
                onClick={() => {
                  const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
                  window.location.href = `https://api.guiadeparche.com/discord/discord_oauth.php?login=1&user_email=${user.email}${isLocal ? '&local=1' : ''}&redirect=/perfil`;
                }}
                style={{
                  padding: '8px 16px',
                  backgroundColor: '#5865F2',
                  color: 'white',
                  border: 'none',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontWeight: 'bold',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  width: 'fit-content'
                }}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189z"/>
                </svg>
                Vincular con Discord
              </button>
              {window.location.search.includes('discord_linked=success') && (
                <span style={{ color: '#4CAF50', fontSize: '0.9rem', display: 'block', marginTop: '8px', fontWeight: 'bold' }}>
                  ¡Cuenta de Discord vinculada correctamente!
                </span>
              )}
            </>
          )}
        </div>
        )}
      </div>
    );
  };

  const renderRiotAccount = () => {
    const iconUrl =
      riotAccount?.profile_icon_id != null
        ? `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/profile-icons/${riotAccount.profile_icon_id}.jpg`
        : null;

    return (
      <div className={styles.tabContent}>
        <div className={styles.contentHeader}>
          <h2>Conexión con Riot Games</h2>
          <p>
            Vincula tu cuenta oficial mediante Riot Sign On (RSO) para mostrar tu Riot ID y región verificados en los rankings de TFT.
          </p>
        </div>

        {riotNotice.text && (
          <div
            className={`${styles.riotAlert} ${
              riotNotice.type === 'error' ? styles.riotAlertError : styles.riotAlertSuccess
            }`}
          >
            <span>{riotNotice.type === 'error' ? '⚠️' : '✅'}</span>
            <span>{riotNotice.text}</span>
          </div>
        )}

        <div className={styles.riotHeroCard}>
          <div className={styles.riotHeroGlow} aria-hidden="true" />

          {riotLoading ? (
            <div className={styles.riotLoadingBox}>
              <div className={styles.loadingSpinner} />
              <span>Consultando tu cuenta de Riot Games...</span>
            </div>
          ) : riotAccount ? (
            <div className={styles.riotLinkedWrap}>
              <div className={styles.riotSummonerRow}>
                <div className={styles.riotAvatarWrap}>
                  {iconUrl ? (
                    <img
                      src={iconUrl}
                      alt={riotAccount.riot_id}
                      className={styles.riotAvatarImg}
                    />
                  ) : (
                    <span className={styles.riotAvatarFallback}>
                      {(riotAccount.game_name || 'R').charAt(0).toUpperCase()}
                    </span>
                  )}
                  {riotAccount.summoner_level && (
                    <span className={styles.riotLevelPill}>{riotAccount.summoner_level}</span>
                  )}
                </div>

                <div className={styles.riotIdentityCol}>
                  <span className={styles.riotVerifiedBadge}>● CUENTA VERIFICADA POR RIOT</span>
                  <div className={styles.riotIdLine}>
                    <strong className={styles.riotGameName}>{riotAccount.game_name}</strong>
                    {riotAccount.tag_line && (
                      <span className={styles.riotTagLine}>#{riotAccount.tag_line}</span>
                    )}
                    {riotAccount.region && (
                      <span className={styles.riotRegionBadge}>{riotAccount.region}</span>
                    )}
                  </div>
                  <p className={styles.riotLinkedSub}>
                    Tu invocador y región ya aparecen automáticamente en el ranking y tarjetas de TFT Skills Test.
                  </p>
                </div>
              </div>

              <div className={styles.riotLinkedActions}>
                <button
                  type="button"
                  onClick={() => handleConnectRiot(true)}
                  className={styles.riotSwitchBtn}
                  title="Inicia sesión en Riot con otra cuenta para reemplazar la actual"
                >
                  🔄 Cambiar cuenta de Riot
                </button>
                <button
                  type="button"
                  onClick={handleUnlinkRiot}
                  disabled={riotUnlinking}
                  className={styles.riotUnlinkBtn}
                >
                  {riotUnlinking ? 'Desvinculando...' : 'Desvincular cuenta'}
                </button>
              </div>
            </div>
          ) : (
            <div className={styles.riotUnlinkedWrap}>
              <div className={styles.riotBrandPill}>
                <span className={styles.riotDot} />
                RIOT SIGN ON (OFICIAL)
              </div>

              <h3 className={styles.riotHeroTitle}>Conecta tu cuenta de Riot Games</h3>
              <p className={styles.riotHeroDesc}>
                Autoriza tu cuenta de forma segura directamente en Riot Games sin compartir tu contraseña con terceros.
              </p>

              <div className={styles.riotPerksGrid}>
                <div className={styles.riotPerkItem}>
                  <span className={styles.riotPerkIcon}>🏆</span>
                  <div>
                    <strong>Ranking con tu Riot ID</strong>
                    <p>Muestra tu Nombre#TAG y región en TFT Skills Test.</p>
                  </div>
                </div>
                <div className={styles.riotPerkItem}>
                  <span className={styles.riotPerkIcon}>🌎</span>
                  <div>
                    <strong>Región automática</strong>
                    <p>Detecta tu servidor (LAS, LAN, NA, EUW, BR) al instante.</p>
                  </div>
                </div>
                <div className={styles.riotPerkItem}>
                  <span className={styles.riotPerkIcon}>🔒</span>
                  <div>
                    <strong>100% Verificado</strong>
                    <p>Conexión oficial OAuth 2.0 aprobada por Riot Games.</p>
                  </div>
                </div>
              </div>

              <button
                type="button"
                className={styles.riotPrimaryBtn}
                onClick={() => handleConnectRiot(false)}
              >
                CONECTAR CON RIOT GAMES
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className={styles.profileContainer}>
      <main className={styles.contentArea}>
        {activeTab === 'data' && renderUserData()}
        {activeTab === 'master-plan' && renderMasterPlan()}
        {activeTab === 'publicidad_gp' && <PublicidadGPTab user={user} styles={styles} />}
        {activeTab === 'riot' && renderRiotAccount()}
        {activeTab === 'admin' && (
          <AdminErrorBoundary>
            <Suspense fallback={<div className={styles.loadingSpinner}>Cargando panel de administración...</div>}>
              <AdminPanel />
            </Suspense>
          </AdminErrorBoundary>
        )}
        {activeTab === 'logout' && <p>Cerrando sesión...</p>}
      </main>
    </div>
  );
};

const PublicidadGPTab = ({ user, styles }) => {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await fetch(`https://api.guiadeparche.com/publicidad/publicidad_api.php?action=streamer_stats&email=${user.email}`);
        const data = await res.json();
        if (data.status === 'success') {
          setStats(data.data);
        }
      } catch (err) {
        console.error("Error fetching stats:", err);
      } finally {
        setLoading(false);
      }
    };
    if (user?.email) {
      fetchStats();
    }
  }, [user]);

  return (
    <div className={styles.tabContent}>
      <div className={styles.contentHeader}>
        <h2>Publicidad GP</h2>
        <p>Revisa tus estadísticas y ganancias generadas por mostrar publicidad en tu stream.</p>
      </div>

      {loading ? (
        <div className={styles.loadingSpinner}>Cargando estadísticas...</div>
      ) : !stats ? (
        <p>No se encontraron datos.</p>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px', marginBottom: '30px' }}>
            <div className={styles.infoCard} style={{ textAlign: 'center', border: '1px solid #4CAF50' }}>
              <span className={styles.infoLabel} style={{ color: '#4CAF50' }}>Ganancias Totales</span>
              <div style={{ fontSize: '2rem', fontWeight: 'bold', color: '#fff' }}>${stats.total_earned} USD</div>
            </div>
            <div className={styles.infoCard} style={{ textAlign: 'center', border: '1px solid #7b61ff' }}>
              <span className={styles.infoLabel} style={{ color: '#7b61ff' }}>Impresiones Totales</span>
              <div style={{ fontSize: '2rem', fontWeight: 'bold', color: '#fff' }}>{stats.total_impressions}</div>
            </div>
            <div className={styles.infoCard} style={{ textAlign: 'center', border: '1px solid #ff9800' }}>
              <span className={styles.infoLabel} style={{ color: '#ff9800' }}>Espectadores Impactados</span>
              <div style={{ fontSize: '2rem', fontWeight: 'bold', color: '#fff' }}>{stats.total_viewers}</div>
            </div>
          </div>

          <h3>Historial de Impresiones</h3>
          {stats.impressions && stats.impressions.length > 0 ? (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '10px' }}>
                <thead>
                  <tr style={{ background: 'rgba(255,255,255,0.1)', textAlign: 'left' }}>
                    <th style={{ padding: '10px', borderBottom: '1px solid #444', color: '#ccc' }}>Fecha/Hora</th>
                    <th style={{ padding: '10px', borderBottom: '1px solid #444', color: '#ccc' }}>Campaña</th>
                    <th style={{ padding: '10px', borderBottom: '1px solid #444', color: '#ccc' }}>Viewers (Twitch)</th>
                    <th style={{ padding: '10px', borderBottom: '1px solid #444', color: '#ccc' }}>Generado</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.impressions.map((imp, idx) => (
                    <tr key={idx} style={{ borderBottom: '1px solid #333' }}>
                      <td style={{ padding: '10px', color: '#fff' }}>{new Date(imp.timestamp).toLocaleString()}</td>
                      <td style={{ padding: '10px', color: '#fff' }}>{imp.campaign}</td>
                      <td style={{ padding: '10px', color: '#fff' }}>{imp.twitch_viewers}</td>
                      <td style={{ padding: '10px', color: '#4CAF50', fontWeight: 'bold' }}>${imp.earned} USD</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p style={{ color: '#aaa' }}>Aún no hay impresiones registradas.</p>
          )}
        </>
      )}
    </div>
  );
};

export default PerfilUsuario;