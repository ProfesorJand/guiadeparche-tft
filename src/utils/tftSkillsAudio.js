// Motor de audio para TFT Skills Test:
// Intenta reproducir los archivos reales exportados de FModel (/tft/assets/sfx/ y /tft/sets/19/audio/vo/)
// y si aún no existen, usa automáticamente el sintetizador Web Audio API (0ms de latencia, compatible con iOS Safari).

let audioCtx = null;
const missingAudioUrls = new Set();
const decodedBufferCache = new Map();
const pendingFetchCache = new Map();

const SFX_FILE_MAP = {
  buy: "/tft/assets/sfx/shop_buy.wav",
  sell: "/tft/assets/sfx/unit_sell.wav",
  starUp2: "/tft/assets/sfx/starup_2star.wav",
  starUp3: "/tft/assets/sfx/starup_3star.wav",
  reroll: "/tft/assets/sfx/reroll.wav",
  xp: "/tft/assets/sfx/buy_exp.wav",
  levelUp: "/tft/assets/sfx/buy_exp.wav",
  shopHint: "/tft/assets/sfx/shop_hint_2star.wav",
  near3StarAlert: "/tft/assets/sfx/shop_hint_3star.wav",
  pickup: "/tft/assets/sfx/unit_pickup.wav",
  drop: "/tft/assets/sfx/unit_drop.wav",
};

const getAudioCtx = () => {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
};

const playTone = (ctx, { freq = 440, endFreq = null, duration = 0.12, type = "sine", gain = 0.14, delay = 0 }) => {
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
  }

  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.linearRampToValueAtTime(gain, now + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(amp);
  amp.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
};

const playDecodedBuffer = (ctx, buffer, volume = 0.8) => {
  const source = ctx.createBufferSource();
  const gainNode = ctx.createGain();
  source.buffer = buffer;
  gainNode.gain.value = Math.max(0, Math.min(1, volume));
  source.connect(gainNode);
  gainNode.connect(ctx.destination);
  source.start(0);
};

const loadAudioBuffer = async (ctx, url) => {
  if (decodedBufferCache.has(url)) return decodedBufferCache.get(url);
  if (pendingFetchCache.has(url)) return pendingFetchCache.get(url);

  const promise = fetch(url)
    .then((res) => {
      if (!res.ok) {
        missingAudioUrls.add(url);
        return null;
      }
      return res.arrayBuffer();
    })
    .then((arr) => (arr ? ctx.decodeAudioData(arr) : null))
    .then((buf) => {
      if (buf) decodedBufferCache.set(url, buf);
      pendingFetchCache.delete(url);
      return buf;
    })
    .catch(() => {
      pendingFetchCache.delete(url);
      return null;
    });

  pendingFetchCache.set(url, promise);
  return promise;
};

const tryPlayAudioFile = (url, volume = 0.8, onFail = null) => {
  if (typeof window === "undefined" || !url || missingAudioUrls.has(url)) {
    if (onFail) onFail();
    return false;
  }

  const ctx = getAudioCtx();
  if (ctx) {
    const cached = decodedBufferCache.get(url);
    if (cached) {
      playDecodedBuffer(ctx, cached, volume);
      return true;
    }

    loadAudioBuffer(ctx, url).then((buf) => {
      if (buf) {
        playDecodedBuffer(ctx, buf, volume);
      } else if (onFail) {
        onFail();
      }
    });
    return true;
  }

  // Fallback a HTMLAudio si AudioContext no está disponible
  try {
    const audio = new Audio(url);
    audio.volume = Math.max(0, Math.min(1, volume));
    audio.addEventListener("error", () => {
      missingAudioUrls.add(url);
      if (onFail) onFail();
    });
    audio.play().catch(() => {});
    return true;
  } catch {
    if (onFail) onFail();
    return false;
  }
};

const playSynthFallback = (name, volume = 0.8) => {
  const ctx = getAudioCtx();
  if (!ctx) return;

  const v = Math.max(0.05, Math.min(1, volume));

  switch (name) {
    case "reroll":
      playTone(ctx, { freq: 340, endFreq: 520, duration: 0.07, type: "triangle", gain: 0.12 * v, delay: 0 });
      playTone(ctx, { freq: 520, endFreq: 680, duration: 0.06, type: "sine", gain: 0.09 * v, delay: 0.04 });
      break;

    case "buy":
      playTone(ctx, { freq: 420, endFreq: 640, duration: 0.08, type: "triangle", gain: 0.14 * v, delay: 0 });
      playTone(ctx, { freq: 880, endFreq: 960, duration: 0.07, type: "sine", gain: 0.08 * v, delay: 0.03 });
      break;

    case "sell":
      playTone(ctx, { freq: 1180, endFreq: 1320, duration: 0.08, type: "sine", gain: 0.11 * v, delay: 0 });
      playTone(ctx, { freq: 1560, endFreq: 1680, duration: 0.1, type: "sine", gain: 0.1 * v, delay: 0.05 });
      break;

    case "xp":
      playTone(ctx, { freq: 392, endFreq: 523, duration: 0.1, type: "triangle", gain: 0.13 * v, delay: 0 });
      break;

    case "levelUp":
      playTone(ctx, { freq: 440, duration: 0.12, type: "triangle", gain: 0.15 * v, delay: 0 });
      playTone(ctx, { freq: 554, duration: 0.12, type: "triangle", gain: 0.15 * v, delay: 0.08 });
      playTone(ctx, { freq: 659, duration: 0.22, type: "triangle", gain: 0.17 * v, delay: 0.16 });
      break;

    case "starUp2":
      playTone(ctx, { freq: 523, duration: 0.11, type: "triangle", gain: 0.16 * v, delay: 0 });
      playTone(ctx, { freq: 659, duration: 0.12, type: "triangle", gain: 0.16 * v, delay: 0.07 });
      playTone(ctx, { freq: 784, duration: 0.22, type: "sine", gain: 0.18 * v, delay: 0.14 });
      break;

    case "starUp3":
      playTone(ctx, { freq: 523, duration: 0.14, type: "triangle", gain: 0.18 * v, delay: 0 });
      playTone(ctx, { freq: 659, duration: 0.14, type: "triangle", gain: 0.18 * v, delay: 0.07 });
      playTone(ctx, { freq: 784, duration: 0.16, type: "triangle", gain: 0.19 * v, delay: 0.14 });
      playTone(ctx, { freq: 1046, duration: 0.38, type: "sine", gain: 0.22 * v, delay: 0.21 });
      playTone(ctx, { freq: 1318, duration: 0.36, type: "sine", gain: 0.12 * v, delay: 0.24 });
      break;

    case "shopHint":
      // Destello sutil al aparecer un campeón de la misión en la tienda
      playTone(ctx, { freq: 784, duration: 0.09, type: "sine", gain: 0.14 * v, delay: 0 });
      playTone(ctx, { freq: 1175, duration: 0.16, type: "sine", gain: 0.15 * v, delay: 0.06 });
      break;

    case "near3StarAlert":
      // Alerta especial: ¡te falta 1 copia para 3 estrellas!
      playTone(ctx, { freq: 1046, duration: 0.11, type: "sine", gain: 0.18 * v, delay: 0 });
      playTone(ctx, { freq: 1318, duration: 0.12, type: "sine", gain: 0.18 * v, delay: 0.08 });
      playTone(ctx, { freq: 1568, duration: 0.24, type: "sine", gain: 0.2 * v, delay: 0.16 });
      break;

    case "benchFull":
      playTone(ctx, { freq: 190, endFreq: 140, duration: 0.14, type: "sawtooth", gain: 0.1 * v, delay: 0 });
      break;

    case "uiHover":
      // Click/tick muy suave al pasar el mouse por una opción del menú
      playTone(ctx, { freq: 680, endFreq: 760, duration: 0.032, type: "sine", gain: 0.06 * v, delay: 0 });
      break;

    case "missionComplete":
      [523, 659, 784, 1046, 1318].forEach((f, idx) => {
        playTone(ctx, { freq: f, duration: idx === 4 ? 0.45 : 0.14, type: "triangle", gain: 0.18 * v, delay: idx * 0.09 });
      });
      break;

    default:
      break;
  }
};

export const playSfx = (name, { muted = false, volume = 0.8 } = {}) => {
  if (muted || volume <= 0) return;
  const fileUrl = SFX_FILE_MAP[name];
  if (fileUrl && !missingAudioUrls.has(fileUrl)) {
    tryPlayAudioFile(fileUrl, volume, () => playSynthFallback(name, volume));
  } else {
    playSynthFallback(name, volume);
  }
};

/**
 * Reproduce la voz (VO) del campeón al subir de estrellas si el archivo fue exportado en
 * /tft/sets/{set}/audio/vo/{champName}_starup.ogg
 */
export const playChampionStarUpVO = (champApiName = "", { setNumber = "19", muted = false, volume = 0.85 } = {}) => {
  if (muted || volume <= 0 || !champApiName) return;
  const cleanSlug = String(champApiName)
    .toLowerCase()
    .replace(/^tft\d+_/i, "")
    .replace(/[^a-z0-9]/g, "");
  if (!cleanSlug) return;
  const voUrl = `/tft/sets/${setNumber}/audio/vo/${cleanSlug}_starup.wav`;
  tryPlayAudioFile(voUrl, volume);
};
