// src/stores/streamers.js
import { atom } from 'nanostores';

// Streamer activo para el Embed del Footer
export const currentStreamer = atom({
  name: 'jupeson',
  platform: 'twitch',
});

export const isStreamerOnline = atom(false);

// Streamer activo para el botón "¡En vivo!" del Header (orden de prioridad independiente)
export const liveBtnStreamer = atom({
  name: 'jupeson',
  platform: 'twitch',
});

export const isLiveBtnOnline = atom(false);
