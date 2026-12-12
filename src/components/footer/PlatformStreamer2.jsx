import { useEffect, useState } from 'react';
import { useStore } from '@nanostores/react';
import { STREAMERS, STREAMERS_LIVE_BTN, SHOW_TWITCH_EMBED } from '@stores/menuFiltradoAdmin';
import {
  currentStreamer,
  isStreamerOnline,
  liveBtnStreamer,
  isLiveBtnOnline,
} from '@stores/streamers';
import Twitch from '@components/embed/Twitch2';
import Kick from '@components/embed/Kick2';
import loadingSpinner from 'src/assets/loading-180-v2.svg';
import gpLogo from 'src/assets/GP_logo.png';

const loadTwitchScript = () => {
  return new Promise((resolve, reject) => {
    if (window.Twitch?.Embed) return resolve();

    const existing = document.querySelector('script[src="https://embed.twitch.tv/embed/v1.js"]');
    if (existing) {
      existing.onload = resolve;
      existing.onerror = reject;
      return;
    }

    const script = document.createElement("script");
    script.src = "https://embed.twitch.tv/embed/v1.js";
    script.async = true;
    script.onload = resolve;
    script.onerror = reject;
    document.body.appendChild(script);
  });
};

const PlatformStreamer = () => {
  const footerStreamers = useStore(STREAMERS);
  const liveBtnStreamers = useStore(STREAMERS_LIVE_BTN);
  const showTwitchEmbed = useStore(SHOW_TWITCH_EMBED);
  const streamer = useStore(currentStreamer);
  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(false);

  useEffect(() => {
    let timeoutId;
    let isMounted = true;

    // Normalizar listas eliminando placeholders vacíos
    const validFooterList = (Array.isArray(footerStreamers) ? footerStreamers : []).filter(
      (s) => s && s.name && s.name.trim() !== ''
    );
    const validLiveList = (
      Array.isArray(liveBtnStreamers) && liveBtnStreamers.length > 0
        ? liveBtnStreamers
        : validFooterList
    ).filter((s) => s && s.name && s.name.trim() !== '');

    const checkOnlineCached = async (s, cacheMap) => {
      const key = `${String(s.platform || '').toLowerCase()}:${String(s.name || '').toLowerCase()}`;
      if (cacheMap.has(key)) return cacheMap.get(key);
      let online = false;
      if (s.platform === 'kick') {
        online = await isKickOnline(s.name);
      } else if (s.platform === 'twitch') {
        online = await isTwitchOnline(s.name);
      }
      cacheMap.set(key, online);
      return online;
    };

    const findFirstOnline = async (list, cacheMap) => {
      for (const s of list) {
        if (!isMounted) return null;
        const online = await checkOnlineCached(s, cacheMap);
        if (online) return { name: s.name, platform: s.platform };
      }
      return null;
    };

    const checkAllPriorities = async () => {
      if (!isMounted) return;

      if (validFooterList.length === 0 && validLiveList.length === 0) {
        timeoutId = setTimeout(() => {
          if (isMounted) checkAllPriorities();
        }, 5000);
        return;
      }

      const statusCache = new Map();
      const [winnerFooter, winnerLiveBtn] = await Promise.all([
        findFirstOnline(validFooterList, statusCache),
        findFirstOnline(validLiveList, statusCache),
      ]);

      if (!isMounted) return;

      // 1. Actualizar estado del Embed del Footer
      if (winnerFooter) {
        currentStreamer.set(winnerFooter);
        isStreamerOnline.set(true);
        setIsOnline(true);
      } else {
        currentStreamer.set(validFooterList[0] || { name: 'jupeson', platform: 'twitch' });
        isStreamerOnline.set(false);
        setIsOnline(false);
      }

      // 2. Actualizar estado del Botón "¡En vivo!" del Header
      if (winnerLiveBtn) {
        liveBtnStreamer.set(winnerLiveBtn);
        isLiveBtnOnline.set(true);
      } else {
        liveBtnStreamer.set(validLiveList[0] || { name: 'jupeson', platform: 'twitch' });
        isLiveBtnOnline.set(false);
      }

      setLoading(false);

      // Revisar de nuevo en 5 minutos si hay alguien online, o en 3 minutos si están todos offline
      const nextDelay = winnerFooter || winnerLiveBtn ? 300000 : 180000;
      timeoutId = setTimeout(() => {
        if (isMounted) checkAllPriorities();
      }, nextDelay);
    };

    loadTwitchScript().then(() => {
      checkAllPriorities();
    });

    return () => {
      isMounted = false;
      clearTimeout(timeoutId);
    };
  }, [footerStreamers, liveBtnStreamers]);

  if (!isOnline) {

    return (
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', height: '100%', background: '#111', padding: '1rem', textAlign: 'center' }}>
        <img src={gpLogo.src} alt="Offline" style={{ maxWidth: '100px', opacity: 0.8, marginBottom: '1rem' }} />
        <h3 style={{ color: '#fff', margin: '0 0 0.5rem 0' }}>¡Streamers Offline!</h3>
        <p style={{ color: '#aaa', margin: '0 0 1rem 0', fontSize: '0.9rem' }}>Visita el canal de Jupeson</p>
        <a 
          href="https://twitch.tv/jupeson" 
          target="_blank" 
          rel="noopener noreferrer"
          style={{
            display: 'inline-block',
            padding: '8px 16px',
            backgroundColor:  '#9146FF',
            color:'#fff',
            textDecoration: 'none',
            borderRadius: '4px',
            fontWeight: 'bold',
            transition: 'opacity 0.2s'
          }}
        >
          Ver en Twitch
        </a>
      </div>
    );
  }
  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
        <img src={loadingSpinner.src} alt="Loading..." style={{ width: '60px', height: '60px' }} />
      </div>
    );
  }

  // Controlado desde Admin → Streamer (ShowTwitchEmbed en constantes.json)
  if (streamer?.platform === "twitch") {
    if (showTwitchEmbed) {
      return <Twitch name={streamer.name} />;
    } else {
      // Si no queremos el embed, mostramos la tarjeta indicando que está en vivo
      return (
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', height: '100%', background: '#111', padding: '1rem', textAlign: 'center' }}>
          <img src={gpLogo.src} alt="Live" style={{ maxWidth: '100px', opacity: 0.8, marginBottom: '1rem' }} />
          <h3 style={{ color: '#ffcc00', margin: '0 0 0.5rem 0' }}>¡{streamer.name} está en vivo en Twitch!</h3>
          <p style={{ color: '#aaa', margin: '0 0 1rem 0', fontSize: '0.9rem' }}>Visita su canal para verlo ahora</p>
          <a 
            href={`https://twitch.tv/${streamer.name}`} 
            target="_blank" 
            rel="noopener noreferrer"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '8px 16px',
              backgroundColor:  '#9146FF',
              color:'#fff',
              textDecoration: 'none',
              borderRadius: '4px',
              fontWeight: 'bold',
              transition: 'opacity 0.2s'
            }}
          >
            <div style={{ width: '10px', height: '10px', backgroundColor: '#fff', borderRadius: '50%', animation: 'pulse-red 1.5s infinite' }}></div>
            Ver en Twitch
          </a>
          <style>{`
            @keyframes pulse-red {
              0% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(255, 255, 255, 0.7); }
              70% { transform: scale(1); box-shadow: 0 0 0 6px rgba(255, 255, 255, 0); }
              100% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(255, 255, 255, 0); }
            }
          `}</style>
        </div>
      );
    }
  }

  if (streamer?.platform === "kick") {
    return <Kick name={streamer.name} />;
  }

  // Fallback
  if (showTwitchEmbed) {
    return <Twitch name="jupeson" />;
  } else {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', height: '100%', background: '#111', padding: '1rem', textAlign: 'center' }}>
        <img src={gpLogo.src} alt="Offline" style={{ maxWidth: '100px', opacity: 0.8, marginBottom: '1rem' }} />
        <h3 style={{ color: '#fff', margin: '0 0 0.5rem 0' }}>¡Streamers Offline!</h3>
        <p style={{ color: '#aaa', margin: '0 0 1rem 0', fontSize: '0.9rem' }}>Visita el canal de Jupeson</p>
        <a 
          href="https://twitch.tv/jupeson" 
          target="_blank" 
          rel="noopener noreferrer"
          style={{
            display: 'inline-block',
            padding: '8px 16px',
            backgroundColor:  '#9146FF',
            color:'#fff',
            textDecoration: 'none',
            borderRadius: '4px',
            fontWeight: 'bold',
            transition: 'opacity 0.2s'
          }}
        >
          Ver en Twitch
        </a>
      </div>
    );
  }
};

export default PlatformStreamer;

async function getClientIdToken() {
  const res = await fetch(`https://api.guiadeparche.com/twitch/get-twitch-token.php`);
  const data = await res.json();
  return data
}

// 🔍 Utilidades de comprobación

async function isKickOnline(username) {
  try {
    const res = await fetch(`https://kick.com/api/v2/channels/${username}`);
    const data = await res.json();
    return data?.livestream !== null;
  } catch {
    return false;
  }
}

async function isTwitchOnline(username) {
  try {
    const body = [
      {
        operationName: 'StreamMetadata',
        variables: { channelLogin: username },
        extensions: {
            persistedQuery: {
                version: 1,
                sha256Hash: "1c719a40e481453e5c48d9bb585d971b8b372f8ebb105b17076722264dfa5b3e"
            }
        }
      }
    ];

    const res = await fetch("https://gql.twitch.tv/gql", {
      method: "POST",
      headers: {
        "Client-Id": "kimne78kx3ncx6brgo4mv6wki5h1ko" // Client ID global web público
      },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    // Si la data user.stream no es null, está online
    return data[0]?.data?.user?.stream !== null;
  } catch (error) {
    return false;
  }
}

