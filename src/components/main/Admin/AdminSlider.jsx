import React, { useEffect, useMemo, useState } from 'react';
import { useStore } from '@nanostores/react';
import style from './css/AdminSlider.module.css';
import HomeSlider from '@components/slider/HomeSlider.jsx';
import { $user } from '@stores/auth';
import {
  DEFAULT_SLIDER_CONFIG,
  SLIDER_API_URL,
  SLIDER_DESIGNS,
  SLIDER_GALLERY_URL,
  SLIDER_UPLOAD_URL,
} from '@stores/slider';

const EMPTY_SLIDE_FORM = {
  id: null,
  titulo: '',
  subtitulo: '',
  badge: '',
  imagen_pc: '',
  imagen_mobile: '',
  btn1_texto: '',
  btn1_url: '',
  btn1_target: '_self',
  btn2_texto: '',
  btn2_url: '',
  btn2_target: '_self',
  activo: 1,
};

const SPEED_PRESETS = [
  { label: '3s', ms: 3000 },
  { label: '5s', ms: 5000 },
  { label: '7s', ms: 7000 },
  { label: '10s', ms: 10000 },
  { label: '15s', ms: 15000 },
];

// Slides de ejemplo para que puedas probar los 4 diseños y PC/Mobile antes de subir los tuyos
const SAMPLE_PREVIEW_SLIDES = [
  {
    id: 'sample-1',
    badge: 'NUEVO SET 19',
    titulo: 'Domina el Meta del Set 19 de TFT',
    subtitulo: 'Composiciones actualizadas, campeones, rasgos e ítems recomendados por jugadores Challenger.',
    imagen_pc: '/tft/assets/portada.jpeg',
    imagen_mobile: '/tft/assets/portada.jpeg',
    btn1_texto: 'Ver Meta Comps',
    btn1_url: '/tft/meta-comps-tier-list-teamfight-tactics/',
    btn1_target: '_self',
    btn2_texto: 'Explorar Set 19',
    btn2_url: '/tft/set/19',
    btn2_target: '_self',
    activo: 1,
  },
  {
    id: 'sample-2',
    badge: 'MASTER PLAN',
    titulo: 'Sube de Rango con TFT Master Plan',
    subtitulo: 'Aprende economía, cuándo pivotear y cómo leer cada lobby como un jugador Challenger.',
    imagen_pc: '/lol/portada.webp',
    imagen_mobile: '/lol/portada.webp',
    btn1_texto: 'Conocer Master Plan',
    btn1_url: '/tft/master-plan',
    btn1_target: '_self',
    btn2_texto: 'Guías Gratis',
    btn2_url: '/tft/como-jugar/',
    btn2_target: '_self',
    activo: 1,
  },
];

/**
 * Optimiza y redimensiona la imagen en el navegador a WebP antes de subirla a GoDaddy
 * para que la primera imagen del slider (LCP) cargue al instante en PC y Mobile.
 */
const optimizeImageToWebp = (file, maxWidth = 1600, quality = 0.86) =>
  new Promise((resolve) => {
    if (!file || typeof window === 'undefined' || !file.type.startsWith('image/')) {
      resolve(file);
      return;
    }
    const img = new window.Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = img.width > maxWidth ? maxWidth / img.width : 1;
      const targetW = Math.round(img.width * scale);
      const targetH = Math.round(img.height * scale);

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          const baseName = file.name.replace(/\.[^.]+$/, '');
          const webpFile = new File([blob], `${baseName}.webp`, { type: 'image/webp' });
          resolve(webpFile);
        },
        'image/webp',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });

/**
 * Panel Admin → Slider.
 * Gestiona el slider de la página de inicio: 4 diseños, velocidad, subida de imágenes a GoDaddy
 * y previsualización en vivo PC y Mobile.
 */
const AdminSlider = () => {
  const user = useStore($user);
  const [config, setConfig] = useState(DEFAULT_SLIDER_CONFIG);
  const [slides, setSlides] = useState([]);
  const [form, setForm] = useState(EMPTY_SLIDE_FORM);
  const [previewDevice, setPreviewDevice] = useState('desktop'); // 'desktop' | 'mobile'
  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [savingSlide, setSavingSlide] = useState(false);
  const [uploadingField, setUploadingField] = useState(null); // 'pc' | 'mobile' | null
  const [feedback, setFeedback] = useState({ text: '', type: 'info' });

  // Gestor de Galería y Carpetas en GoDaddy (/slider/uploads/...)
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [galleryTarget, setGalleryTarget] = useState('pc'); // 'pc' | 'mobile'
  const [selectedFolder, setSelectedFolder] = useState('raiz');
  const [galleryFolders, setGalleryFolders] = useState([]);
  const [galleryImages, setGalleryImages] = useState([]);
  const [galleryPath, setGalleryPath] = useState('/slider/uploads/');
  const [galleryLoading, setGalleryLoading] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);

  const adminEmail = user?.email || user?.correo || '';

  const showFeedback = (text, type = 'info') => {
    setFeedback({ text, type });
    setTimeout(() => {
      setFeedback((prev) => (prev.text === text ? { text: '', type: 'info' } : prev));
    }, 5000);
  };

  const fetchSliderData = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${SLIDER_API_URL}?all=1`, { cache: 'no-store' });
      const data = await res.json();
      if (data?.success) {
        setConfig({ ...DEFAULT_SLIDER_CONFIG, ...(data.config || {}) });
        setSlides(Array.isArray(data.slides) ? data.slides : []);
      }
    } catch (err) {
      showFeedback('No se pudo cargar la configuración del slider desde la API.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSliderData();
    fetchGalleryFolder('raiz');
  }, []);

  // Cargar carpetas e imágenes de una carpeta específica en GoDaddy
  const fetchGalleryFolder = async (folder = selectedFolder) => {
    setGalleryLoading(true);
    try {
      const q = folder && folder !== 'raiz' ? `?folder=${encodeURIComponent(folder)}` : '';
      const res = await fetch(`${SLIDER_GALLERY_URL}${q}`, { cache: 'no-store' });
      const data = await res.json();
      if (data?.success) {
        setSelectedFolder(data.current_folder || 'raiz');
        setGalleryPath(data.current_path || '/slider/uploads/');
        setGalleryFolders(Array.isArray(data.carpetas) ? data.carpetas : []);
        setGalleryImages(Array.isArray(data.imagenes) ? data.imagenes : []);
      }
    } catch {
      showFeedback('No se pudo cargar la galería de imágenes desde GoDaddy.', 'error');
    } finally {
      setGalleryLoading(false);
    }
  };

  const openGalleryModal = (target) => {
    setGalleryTarget(target);
    setGalleryOpen(true);
    fetchGalleryFolder(selectedFolder);
  };

  const handleCreateFolder = async () => {
    const clean = newFolderName.trim();
    if (!clean) return;
    setCreatingFolder(true);
    try {
      const res = await fetch(SLIDER_GALLERY_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(adminEmail ? { 'X-Admin-Email': adminEmail } : {}),
        },
        body: JSON.stringify({
          action: 'crear_carpeta',
          folder_name: clean,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || 'No se pudo crear la carpeta.');
      }
      setNewFolderName('');
      const createdFolder = data.folder || 'raiz';
      showFeedback(data.message || `Carpeta "${createdFolder}" lista.`, 'success');
      await fetchGalleryFolder(createdFolder);
    } catch (err) {
      showFeedback(err.message || 'Error al crear la carpeta.', 'error');
    } finally {
      setCreatingFolder(false);
    }
  };

  const handleDeleteGalleryImage = async (imgItem) => {
    if (!window.confirm(`¿Eliminar "${imgItem.filename}" del servidor GoDaddy?`)) return;
    try {
      const res = await fetch(SLIDER_GALLERY_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(adminEmail ? { 'X-Admin-Email': adminEmail } : {}),
        },
        body: JSON.stringify({
          action: 'eliminar_imagen',
          folder: imgItem.folder || selectedFolder,
          filename: imgItem.filename,
        }),
      });
      const data = await res.json();
      if (data?.success) {
        showFeedback('Imagen eliminada del servidor.', 'success');
        await fetchGalleryFolder(selectedFolder);
      } else {
        showFeedback(data?.message || 'No se pudo eliminar la imagen.', 'error');
      }
    } catch {
      showFeedback('Error al eliminar la imagen.', 'error');
    }
  };

  // Subir imagen desde PC a GoDaddy dentro de la carpeta elegida (optimizada a WebP automáticamente)
  const handleUploadImage = async (e, tipo, folderOverride = null) => {
    const rawFile = e.target.files?.[0];
    e.target.value = '';
    if (!rawFile) return;

    const targetFolder = folderOverride || selectedFolder || 'raiz';
    setUploadingField(tipo);
    try {
      const maxWidth = tipo === 'mobile' ? 900 : 1600;
      const optimizedFile = await optimizeImageToWebp(rawFile, maxWidth, 0.86);

      const formData = new FormData();
      formData.append('imagen', optimizedFile);
      formData.append('tipo', tipo);
      formData.append('folder', targetFolder);

      const res = await fetch(SLIDER_UPLOAD_URL, {
        method: 'POST',
        headers: adminEmail ? { 'X-Admin-Email': adminEmail } : undefined,
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data?.success || !data?.url) {
        throw new Error(data?.message || 'Error al subir la imagen a GoDaddy.');
      }

      setForm((prev) => ({
        ...prev,
        [tipo === 'mobile' ? 'imagen_mobile' : 'imagen_pc']: data.url,
      }));
      await fetchGalleryFolder(targetFolder);
      showFeedback(
        `Imagen ${tipo === 'mobile' ? 'Mobile' : 'PC'} guardada en /slider/uploads/${targetFolder === 'raiz' ? '' : `${targetFolder}/`}.`,
        'success'
      );
    } catch (err) {
      showFeedback(err.message || 'Error al subir la imagen.', 'error');
    } finally {
      setUploadingField(null);
    }
  };

  // Guardar configuración global (diseño, velocidad, visibilidad)
  const handleSaveConfig = async () => {
    setSavingConfig(true);
    try {
      const res = await fetch(SLIDER_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(adminEmail ? { 'X-Admin-Email': adminEmail } : {}),
        },
        body: JSON.stringify({
          action: 'save_config',
          admin_email: adminEmail,
          ...config,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || 'No se pudo guardar la configuración.');
      }
      setConfig({ ...DEFAULT_SLIDER_CONFIG, ...(data.config || config) });
      showFeedback('Configuración del slider guardada correctamente.', 'success');
    } catch (err) {
      showFeedback(err.message || 'Error guardando configuración.', 'error');
    } finally {
      setSavingConfig(false);
    }
  };

  // Crear o actualizar slide
  const handleSaveSlide = async (e) => {
    e.preventDefault();
    if (!form.imagen_pc.trim()) {
      showFeedback('Debes subir o pegar la URL de la imagen principal (PC).', 'error');
      return;
    }

    setSavingSlide(true);
    try {
      const isEdit = Boolean(form.id);
      const res = await fetch(SLIDER_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(adminEmail ? { 'X-Admin-Email': adminEmail } : {}),
        },
        body: JSON.stringify({
          action: isEdit ? 'update' : 'create',
          admin_email: adminEmail,
          ...form,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || 'Error al guardar el slide.');
      }
      if (Array.isArray(data.slides)) setSlides(data.slides);
      setForm(EMPTY_SLIDE_FORM);
      showFeedback(isEdit ? 'Slide actualizado correctamente.' : 'Slide creado correctamente.', 'success');
    } catch (err) {
      showFeedback(err.message || 'Error al guardar el slide.', 'error');
    } finally {
      setSavingSlide(false);
    }
  };

  const handleDeleteSlide = async (slide) => {
    if (!window.confirm(`¿Eliminar el slide "${slide.titulo || `#${slide.id}`}"?`)) return;
    try {
      const res = await fetch(SLIDER_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(adminEmail ? { 'X-Admin-Email': adminEmail } : {}),
        },
        body: JSON.stringify({
          action: 'delete',
          admin_email: adminEmail,
          id: slide.id,
        }),
      });
      const data = await res.json();
      if (data?.success && Array.isArray(data.slides)) {
        setSlides(data.slides);
        if (form.id === slide.id) setForm(EMPTY_SLIDE_FORM);
        showFeedback('Slide eliminado.', 'success');
      }
    } catch {
      showFeedback('Error al eliminar el slide.', 'error');
    }
  };

  const handleToggleSlideActive = async (slide) => {
    try {
      const res = await fetch(SLIDER_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(adminEmail ? { 'X-Admin-Email': adminEmail } : {}),
        },
        body: JSON.stringify({
          action: 'update',
          admin_email: adminEmail,
          ...slide,
          activo: slide.activo ? 0 : 1,
        }),
      });
      const data = await res.json();
      if (data?.success && Array.isArray(data.slides)) {
        setSlides(data.slides);
      }
    } catch {
      showFeedback('Error al cambiar estado del slide.', 'error');
    }
  };

  const handleMoveSlide = async (index, delta) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= slides.length) return;
    const reordered = [...slides];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    setSlides(reordered);

    try {
      await fetch(SLIDER_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(adminEmail ? { 'X-Admin-Email': adminEmail } : {}),
        },
        body: JSON.stringify({
          action: 'reorder',
          admin_email: adminEmail,
          order: reordered.map((s) => s.id),
        }),
      });
    } catch {
      showFeedback('Error al guardar el nuevo orden.', 'error');
    }
  };

  // Combinar slides activos con el borrador actual para previsualizar cambios al instante
  const { previewSlides, isUsingSamples } = useMemo(() => {
    const activeSaved = slides.filter((s) => Number(s.activo) === 1);
    const hasDraftImg = Boolean(form.imagen_pc?.trim());

    if (form.id) {
      const list = activeSaved.map((s) => (s.id === form.id ? { ...s, ...form } : s));
      return { previewSlides: list.length > 0 ? list : [form], isUsingSamples: false };
    }

    if (hasDraftImg) {
      return {
        previewSlides: [{ ...form, id: 'draft-preview' }, ...activeSaved],
        isUsingSamples: false,
      };
    }

    if (activeSaved.length > 0) {
      return { previewSlides: activeSaved, isUsingSamples: false };
    }

    return { previewSlides: SAMPLE_PREVIEW_SLIDES, isUsingSamples: true };
  }, [slides, form]);

  const intervalSeconds = Math.round((Number(config.intervalo_ms) || 5000) / 1000);

  return (
    <div className={style.container}>
      <div className={style.headerRow}>
        <div className={style.titleGroup}>
          <h2>🎞️ Gestor de Slider de Inicio</h2>
          <p className={style.subtitle}>
            Crea sliders con 2 botones configurables, 4 diseños responsivos, subida directa a GoDaddy (WebP optimizado) y vista previa PC/Mobile.
          </p>
        </div>
        <button type="button" className={style.secondaryBtn} onClick={fetchSliderData} disabled={loading}>
          🔄 {loading ? 'Cargando...' : 'Recargar'}
        </button>
      </div>

      {feedback.text && (
        <div
          className={`${style.feedbackBanner} ${
            feedback.type === 'success'
              ? style.feedbackSuccess
              : feedback.type === 'error'
                ? style.feedbackError
                : style.feedbackInfo
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            className={style.miniBtn}
            onClick={() => setFeedback({ text: '', type: 'info' })}
          >
            ✕
          </button>
        </div>
      )}

      {/* 1. CONFIGURACIÓN GLOBAL Y 4 DISEÑOS */}
      <div className={style.card}>
        <div className={style.cardHeader}>
          <h3 className={style.cardTitle}>1. Diseño y Velocidad del Slider</h3>
          <button
            type="button"
            className={style.primaryBtn}
            onClick={handleSaveConfig}
            disabled={savingConfig}
          >
            {savingConfig ? 'Guardando...' : '💾 Guardar Configuración'}
          </button>
        </div>

        <div className={style.designsGrid}>
          {SLIDER_DESIGNS.map((d) => (
            <button
              key={d.id}
              type="button"
              className={`${style.designCardBtn} ${
                config.diseno === d.id ? style.designCardActive : ''
              }`}
              onClick={() => setConfig((prev) => ({ ...prev, diseno: d.id }))}
            >
              <span className={style.designCardName}>{d.nombre}</span>
              <span className={style.designCardDesc}>{d.descripcion}</span>
            </button>
          ))}
        </div>

        <div className={style.configRow}>
          <div className={style.fieldGroup}>
            <span className={style.fieldLabel}>Tiempo entre slides (Velocidad)</span>
            <div className={style.rangeRow}>
              <input
                type="range"
                min={2}
                max={20}
                step={1}
                value={intervalSeconds}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, intervalo_ms: Number(e.target.value) * 1000 }))
                }
                className={style.rangeInput}
              />
              <span className={style.rangeValue}>{intervalSeconds}s</span>
              <div className={style.pillGroup}>
                {SPEED_PRESETS.map((p) => (
                  <button
                    key={p.ms}
                    type="button"
                    className={`${style.pillBtn} ${
                      Number(config.intervalo_ms) === p.ms ? style.pillBtnActive : ''
                    }`}
                    onClick={() => setConfig((prev) => ({ ...prev, intervalo_ms: p.ms }))}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className={style.fieldGroup}>
            <span className={style.fieldLabel}>Opciones</span>
            <div className={style.pillGroup}>
              <label className={style.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={Number(config.activo) === 1}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, activo: e.target.checked ? 1 : 0 }))
                  }
                />
                <span>Slider activo en inicio</span>
              </label>
              <label className={style.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={Number(config.pausa_hover) === 1}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, pausa_hover: e.target.checked ? 1 : 0 }))
                  }
                />
                <span>Pausar al pasar mouse</span>
              </label>
              <label className={style.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={Number(config.mostrar_flechas) === 1}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, mostrar_flechas: e.target.checked ? 1 : 0 }))
                  }
                />
                <span>Flechas</span>
              </label>
              <label className={style.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={Number(config.mostrar_indicadores) === 1}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      mostrar_indicadores: e.target.checked ? 1 : 0,
                    }))
                  }
                />
                <span>Indicadores</span>
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* 2. PREVISUALIZACIÓN EN VIVO PC Y MOBILE */}
      <div className={style.card}>
        <div className={style.previewToolbar}>
          <h3 className={style.cardTitle}>2. Previsualización en Vivo</h3>
          <div className={style.pillGroup}>
            {isUsingSamples && (
              <span className={style.sampleHint}>Vista de ejemplo (crea tu primer slide abajo)</span>
            )}
            <button
              type="button"
              className={`${style.pillBtn} ${
                previewDevice === 'desktop' ? style.pillBtnActive : ''
              }`}
              onClick={() => setPreviewDevice('desktop')}
            >
              🖥️ Vista PC
            </button>
            <button
              type="button"
              className={`${style.pillBtn} ${
                previewDevice === 'mobile' ? style.pillBtnActive : ''
              }`}
              onClick={() => setPreviewDevice('mobile')}
            >
              📱 Vista Mobile (390px)
            </button>
          </div>
        </div>

        <div className={style.previewStage}>
          {previewDevice === 'desktop' ? (
            <div className={style.previewDesktopFrame}>
              <HomeSlider
                initialSlides={previewSlides}
                initialConfig={config}
                previewMode="desktop"
              />
            </div>
          ) : (
            <div className={style.previewMobileFrame}>
              <div className={style.mobileNotch} />
              <HomeSlider
                initialSlides={previewSlides}
                initialConfig={config}
                previewMode="mobile"
              />
            </div>
          )}
        </div>
      </div>

      {/* 3. CREAR / EDITAR SLIDE */}
      <form className={style.card} onSubmit={handleSaveSlide}>
        <div className={style.cardHeader}>
          <h3 className={style.cardTitle}>
            {form.id ? `3. Editando Slide #${form.id}` : '3. Crear Nuevo Slide'}
          </h3>
          {form.id && (
            <button
              type="button"
              className={style.secondaryBtn}
              onClick={() => setForm(EMPTY_SLIDE_FORM)}
            >
              Cancelar edición
            </button>
          )}
        </div>

        <div className={style.formGrid}>
          {/* Imagen PC */}
          <div className={style.uploadBox}>
            <span className={style.fieldLabel}>Imagen Principal (Obligatoria · Recomendado 16:9, ej. 1280×720 o 1920×1080)</span>
            <span className={style.folderPathTag}>📁 Destino actual: {galleryPath}</span>
            <div className={style.uploadActionsRow}>
              <button
                type="button"
                className={style.galleryOpenBtn}
                onClick={() => openGalleryModal('pc')}
              >
                🗂️ Galería / Carpetas
              </button>
              <label className={style.uploadLabelBtn}>
                <span>{uploadingField === 'pc' ? 'Subiendo a GoDaddy...' : '📤 Subir desde PC'}</span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingField !== null}
                  onChange={(e) => handleUploadImage(e, 'pc')}
                />
              </label>
            </div>
            <input
              type="text"
              className={style.textInput}
              placeholder="https://api.guiadeparche.com/slider/uploads/..."
              value={form.imagen_pc}
              onChange={(e) => setForm((prev) => ({ ...prev, imagen_pc: e.target.value }))}
            />
            {form.imagen_pc && (
              <img src={form.imagen_pc} alt="Vista previa PC" className={style.uploadThumb} />
            )}
          </div>

          {/* Imagen Mobile */}
          <div className={style.uploadBox}>
            <span className={style.fieldLabel}>Imagen Mobile (Opcional · En Split Neón la misma 16:9 se ve completa)</span>
            <span className={style.folderPathTag}>📁 Destino actual: {galleryPath}</span>
            <div className={style.uploadActionsRow}>
              <button
                type="button"
                className={style.galleryOpenBtn}
                onClick={() => openGalleryModal('mobile')}
              >
                🗂️ Galería / Carpetas
              </button>
              <label className={style.uploadLabelBtn}>
                <span>
                  {uploadingField === 'mobile' ? 'Subiendo a GoDaddy...' : '📱 Subir Mobile desde PC'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingField !== null}
                  onChange={(e) => handleUploadImage(e, 'mobile')}
                />
              </label>
              {form.imagen_mobile && (
                <button
                  type="button"
                  className={style.miniBtn}
                  onClick={() => setForm((prev) => ({ ...prev, imagen_mobile: '' }))}
                >
                  Usar imagen PC
                </button>
              )}
            </div>
            <input
              type="text"
              className={style.textInput}
              placeholder="Si queda vacío, usará la imagen PC en móviles"
              value={form.imagen_mobile}
              onChange={(e) => setForm((prev) => ({ ...prev, imagen_mobile: e.target.value }))}
            />
            {form.imagen_mobile && (
              <img src={form.imagen_mobile} alt="Vista previa Mobile" className={style.uploadThumb} />
            )}
          </div>

          {/* Botón 1 */}
          <div className={style.buttonConfigBox}>
            <span className={style.buttonConfigTitle}>Botón 1 (Principal)</span>
            <input
              type="text"
              className={style.textInput}
              placeholder="Texto del Botón 1 (ej. Ver Meta TFT)"
              value={form.btn1_texto}
              onChange={(e) => setForm((prev) => ({ ...prev, btn1_texto: e.target.value }))}
            />
            <input
              type="text"
              className={style.textInput}
              placeholder="URL (ej. /tft/meta-comps-tier-list-teamfight-tactics/)"
              value={form.btn1_url}
              onChange={(e) => setForm((prev) => ({ ...prev, btn1_url: e.target.value }))}
            />
            <select
              className={style.selectInput}
              value={form.btn1_target}
              onChange={(e) => setForm((prev) => ({ ...prev, btn1_target: e.target.value }))}
            >
              <option value="_self">Target: Misma pestaña (_self)</option>
              <option value="_blank">Target: Nueva pestaña (_blank)</option>
            </select>
          </div>

          {/* Botón 2 */}
          <div className={style.buttonConfigBox}>
            <span className={style.buttonConfigTitle}>Botón 2 (Secundario)</span>
            <input
              type="text"
              className={style.textInput}
              placeholder="Texto del Botón 2 (ej. Explorar Set 19)"
              value={form.btn2_texto}
              onChange={(e) => setForm((prev) => ({ ...prev, btn2_texto: e.target.value }))}
            />
            <input
              type="text"
              className={style.textInput}
              placeholder="URL (ej. /tft/set/19)"
              value={form.btn2_url}
              onChange={(e) => setForm((prev) => ({ ...prev, btn2_url: e.target.value }))}
            />
            <select
              className={style.selectInput}
              value={form.btn2_target}
              onChange={(e) => setForm((prev) => ({ ...prev, btn2_target: e.target.value }))}
            >
              <option value="_self">Target: Misma pestaña (_self)</option>
              <option value="_blank">Target: Nueva pestaña (_blank)</option>
            </select>
          </div>

          {/* Campos de texto opcionales (especialmente útiles en Diseños 2, 3 y 4) */}
          <div className={style.fieldGroup}>
            <span className={style.fieldLabel}>Etiqueta / Badge (Opcional)</span>
            <input
              type="text"
              className={style.textInput}
              placeholder="Ej. NUEVO PARCHE / SET 19"
              value={form.badge}
              onChange={(e) => setForm((prev) => ({ ...prev, badge: e.target.value }))}
            />
          </div>

          <div className={style.fieldGroup}>
            <span className={style.fieldLabel}>Título (Opcional)</span>
            <input
              type="text"
              className={style.textInput}
              placeholder="Ej. Mejores Composiciones del Set 19"
              value={form.titulo}
              onChange={(e) => setForm((prev) => ({ ...prev, titulo: e.target.value }))}
            />
          </div>

          <div className={`${style.fieldGroup} ${style.fullSpan}`}>
            <span className={style.fieldLabel}>Subtítulo / Descripción breve (Opcional)</span>
            <input
              type="text"
              className={style.textInput}
              placeholder="Texto breve opcional (ideal para los diseños Hero Glass, Split Neón y Cinemático)"
              value={form.subtitulo}
              onChange={(e) => setForm((prev) => ({ ...prev, subtitulo: e.target.value }))}
            />
          </div>
        </div>

        <div className={style.btnActionsRow}>
          <label className={style.checkboxLabel}>
            <input
              type="checkbox"
              checked={Number(form.activo) === 1}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, activo: e.target.checked ? 1 : 0 }))
              }
            />
            <span>Slide activo</span>
          </label>

          <button
            type="submit"
            className={style.primaryBtn}
            disabled={savingSlide || uploadingField !== null}
          >
            {savingSlide
              ? 'Guardando...'
              : form.id
                ? '💾 Actualizar Slide'
                : '➕ Guardar Nuevo Slide'}
          </button>
        </div>
      </form>

      {/* 4. LISTA DE SLIDES GUARDADOS */}
      <div className={style.card}>
        <div className={style.cardHeader}>
          <h3 className={style.cardTitle}>4. Slides Guardados ({slides.length})</h3>
        </div>

        {slides.length === 0 ? (
          <p className={style.subtitle}>Aún no hay slides guardados en la base de datos.</p>
        ) : (
          <div className={style.slidesList}>
            {slides.map((s, idx) => (
              <div
                key={s.id}
                className={`${style.slideListItem} ${
                  Number(s.activo) === 0 ? style.slideListItemInactive : ''
                }`}
              >
                <img
                  src={s.imagen_pc || s.imagen_mobile}
                  alt={s.titulo || `Slide ${idx + 1}`}
                  className={style.slideListThumb}
                />
                <div className={style.slideListInfo}>
                  <span className={style.slideListTitle}>
                    #{idx + 1} · {s.titulo || s.btn1_texto || `Slide ${s.id}`}{' '}
                    {Number(s.activo) === 0 ? '(Oculto)' : ''}
                  </span>
                  <span className={style.slideListMeta}>
                    {s.btn1_texto ? `Botón 1: "${s.btn1_texto}" (${s.btn1_target})` : 'Sin Botón 1'} ·{' '}
                    {s.btn2_texto ? `Botón 2: "${s.btn2_texto}" (${s.btn2_target})` : 'Sin Botón 2'}
                  </span>
                </div>
                <div className={style.slideListActions}>
                  <button
                    type="button"
                    className={style.miniBtn}
                    disabled={idx === 0}
                    onClick={() => handleMoveSlide(idx, -1)}
                    title="Subir orden"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className={style.miniBtn}
                    disabled={idx === slides.length - 1}
                    onClick={() => handleMoveSlide(idx, 1)}
                    title="Bajar orden"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className={style.miniBtn}
                    onClick={() => handleToggleSlideActive(s)}
                  >
                    {Number(s.activo) === 1 ? '👁️ Ocultar' : '👁️ Activar'}
                  </button>
                  <button
                    type="button"
                    className={style.miniBtn}
                    onClick={() => setForm({ ...EMPTY_SLIDE_FORM, ...s })}
                  >
                    ✏️ Editar
                  </button>
                  <button
                    type="button"
                    className={`${style.miniBtn} ${style.miniBtnDanger}`}
                    onClick={() => handleDeleteSlide(s)}
                  >
                    🗑️
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {/* MODAL GESTOR DE GALERÍA Y CARPETAS EN GODADDY */}
      {galleryOpen && (
        <div
          className={style.modalBackdrop}
          onClick={() => setGalleryOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Gestor de Galería y Carpetas del Slider"
        >
          <div className={style.modalBox} onClick={(e) => e.stopPropagation()}>
            <div className={style.modalHeader}>
              <div>
                <h3 className={style.cardTitle}>
                  🗂️ Galería del Slider ({galleryTarget === 'mobile' ? 'Imagen Mobile' : 'Imagen Principal PC'})
                </h3>
                <span className={style.folderPathTag}>
                  Ruta en GoDaddy: <strong>{galleryPath}</strong>
                </span>
              </div>
              <button
                type="button"
                className={style.miniBtn}
                onClick={() => setGalleryOpen(false)}
              >
                ✕ Cerrar
              </button>
            </div>

            {/* Navegación de Carpetas + Crear Nueva Carpeta */}
            <div className={style.folderControlsBar}>
              <div className={style.pillGroup}>
                <button
                  type="button"
                  className={`${style.pillBtn} ${
                    selectedFolder === 'raiz' ? style.pillBtnActive : ''
                  }`}
                  onClick={() => fetchGalleryFolder('raiz')}
                >
                  📁 Raíz
                </button>
                {galleryFolders.map((fName) => (
                  <button
                    key={fName}
                    type="button"
                    className={`${style.pillBtn} ${
                      selectedFolder === fName ? style.pillBtnActive : ''
                    }`}
                    onClick={() => fetchGalleryFolder(fName)}
                  >
                    📂 {fName}
                  </button>
                ))}
              </div>

              <div className={style.newFolderRow}>
                <input
                  type="text"
                  className={style.textInput}
                  placeholder="Nueva carpeta (ej. set-19, torneos)"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleCreateFolder();
                    }
                  }}
                />
                <button
                  type="button"
                  className={style.secondaryBtn}
                  onClick={handleCreateFolder}
                  disabled={creatingFolder || !newFolderName.trim()}
                >
                  {creatingFolder ? 'Creando...' : '+ Crear Carpeta'}
                </button>
              </div>
            </div>

            {/* Subir directamente a esta carpeta */}
            <div className={style.modalUploadRow}>
              <label className={style.uploadLabelBtn}>
                <span>
                  {uploadingField
                    ? 'Subiendo a GoDaddy...'
                    : `📤 Subir desde PC a "${selectedFolder}"`}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingField !== null}
                  onChange={async (e) => {
                    await handleUploadImage(e, galleryTarget, selectedFolder);
                  }}
                />
              </label>
              <span className={style.subtitle}>
                Haz clic en cualquier imagen para elegirla como{' '}
                <strong>{galleryTarget === 'mobile' ? 'Imagen Mobile' : 'Imagen PC'}</strong>.
              </span>
            </div>

            {/* Cuadrícula de imágenes en la carpeta */}
            <div className={style.galleryGridWrap}>
              {galleryLoading ? (
                <p className={style.subtitle}>Cargando imágenes de {galleryPath}...</p>
              ) : galleryImages.length === 0 ? (
                <p className={style.subtitle}>
                  Esta carpeta aún no tiene imágenes. Sube una desde tu PC con el botón azul de arriba.
                </p>
              ) : (
                <div className={style.galleryGrid}>
                  {galleryImages.map((imgItem) => {
                    const isSelected =
                      (galleryTarget === 'mobile' ? form.imagen_mobile : form.imagen_pc) ===
                      imgItem.url;
                    const sizeKb = Math.max(1, Math.round((imgItem.size || 0) / 1024));
                    return (
                      <div
                        key={imgItem.url}
                        className={`${style.galleryItemCard} ${
                          isSelected ? style.galleryItemSelected : ''
                        }`}
                      >
                        <button
                          type="button"
                          className={style.gallerySelectBtn}
                          onClick={() => {
                            setForm((prev) => ({
                              ...prev,
                              [galleryTarget === 'mobile' ? 'imagen_mobile' : 'imagen_pc']:
                                imgItem.url,
                            }));
                            setGalleryOpen(false);
                          }}
                        >
                          <img
                            src={imgItem.url}
                            alt={imgItem.filename}
                            className={style.galleryThumbImg}
                            loading="lazy"
                          />
                          <div className={style.galleryItemMeta}>
                            <span className={style.galleryItemName} title={imgItem.filename}>
                              {imgItem.filename}
                            </span>
                            <span className={style.galleryItemSize}>{sizeKb} KB</span>
                          </div>
                        </button>
                        <button
                          type="button"
                          className={style.galleryDeleteBtn}
                          onClick={() => handleDeleteGalleryImage(imgItem)}
                          title="Eliminar imagen del servidor"
                        >
                          🗑️
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminSlider;
