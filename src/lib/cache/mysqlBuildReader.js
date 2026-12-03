/**
 * Lector directo de MySQL (solo en Node/SSR durante `astro build`) para evitar bloqueos HTTP 403
 * de Imunify360 en GitHub Actions. Usa las credenciales de entorno DB_HOST, DB_PORT, DB_NAME,
 * DB_USER y DB_PASSWORD (ya configuradas en .github/workflows/deploy.yml).
 */

let poolPromise = null;
let poolInstance = null;
let mysqlFailedGlobally = false;

export const hasMysqlEnv = () => {
  if (typeof window !== 'undefined' || typeof process === 'undefined') return false;
  if (mysqlFailedGlobally) return false;
  return Boolean(process.env?.DB_HOST && process.env?.DB_USER && process.env?.DB_NAME);
};

const getMysqlPool = async () => {
  if (!hasMysqlEnv()) return null;
  if (poolInstance) return poolInstance;
  if (poolPromise) return poolPromise;

  poolPromise = (async () => {
    try {
      const mysql = await import('mysql2/promise');
      const pool = mysql.createPool({
        host: process.env.DB_HOST,
        port: Number(process.env.DB_PORT || 3306),
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD || '',
        database: process.env.DB_NAME,
        charset: 'utf8mb4',
        waitForConnections: true,
        connectionLimit: 4,
        connectTimeout: 7000,
      });

      // Probar la conexión una sola vez para fallar rápido si Remote MySQL no está habilitado
      const conn = await pool.getConnection();
      conn.release();

      poolInstance = pool;

      // Cerrar el pool al finalizar el proceso de build para que Node no quede colgado
      if (typeof process !== 'undefined' && process.once) {
        process.once('beforeExit', async () => {
          try {
            await pool.end();
          } catch {
            // ignorar
          }
        });
      }

      console.log('🗄️ Conexión directa a MySQL establecida para build (sin pasar por WAF/Imunify360).');
      return poolInstance;
    } catch (err) {
      mysqlFailedGlobally = true;
      console.warn(
        `⚠️ No se pudo conectar directo a MySQL (${err.code || err.message}). Se usará la API HTTP como respaldo.`
      );
      return null;
    } finally {
      poolPromise = null;
    }
  })();

  return poolPromise;
};

const parseMaybeJson = (val) => {
  if (typeof val !== 'string') return val;
  const trimmed = val.trim();
  if (
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'))
  ) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return val;
    }
  }
  return val;
};

const normalizeDbRow = (row) => {
  if (!row || typeof row !== 'object') return row;
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    out[k] = parseMaybeJson(v);
  }
  return out;
};

const isSafeTableName = (name) => /^[a-zA-Z0-9_]+$/.test(String(name || ''));

/**
 * Lee todas las composiciones directamente de `composiciones_tft`
 */
export async function queryComposFromMysql() {
  const pool = await getMysqlPool();
  if (!pool) return null;

  try {
    const [rows] = await pool.query('SELECT * FROM `composiciones_tft`');
    if (!Array.isArray(rows)) return null;

    return rows.map((rawRow) => {
      const parsed = normalizeDbRow(rawRow);
      // Si existe una columna JSON anidada (`datos` o `data` o `compo_json`), expandirla preservando columnas planas
      const nested =
        (parsed.datos && typeof parsed.datos === 'object' && !Array.isArray(parsed.datos) && parsed.datos) ||
        (parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data) && parsed.data) ||
        (parsed.compo_json && typeof parsed.compo_json === 'object' && !Array.isArray(parsed.compo_json) && parsed.compo_json) ||
        null;

      const merged = nested ? { ...nested, ...parsed } : parsed;
      return {
        ...merged,
        ocultar: Boolean(Number(merged.ocultar) === 1 || merged.ocultar === true),
        posicion: Number(merged.posicion || 0),
      };
    });
  } catch (err) {
    console.warn('⚠️ Error leyendo composiciones_tft desde MySQL:', err.message);
    return null;
  }
}

/**
 * Lee cualquier tabla de entidades meta (campeones_tft, traits_TFT_set_19, items_tft_set_19, etc.)
 */
export async function queryMetaEntidadesFromMysql(tableName) {
  if (!isSafeTableName(tableName)) return null;
  const pool = await getMysqlPool();
  if (!pool) return null;

  try {
    const [rows] = await pool.query(`SELECT * FROM \`${tableName}\``);
    return Array.isArray(rows) ? rows.map(normalizeDbRow) : [];
  } catch (err) {
    // Si la tabla no existe aún, no romper el build
    if (err.code === 'ER_NO_SUCH_TABLE') return [];
    console.warn(`⚠️ Error leyendo tabla ${tableName} desde MySQL:`, err.message);
    return null;
  }
}

/**
 * Lee campeones, rasgos e ítems de un set concreto directamente desde MySQL
 */
export async function querySetDataFromMysql(setNumber) {
  const key = String(setNumber || '').replace(/[^0-9]/g, '');
  if (!key) return null;
  const pool = await getMysqlPool();
  if (!pool) return null;

  const trySelect = async (sql, params = []) => {
    try {
      const [rows] = await pool.query(sql, params);
      return Array.isArray(rows) ? rows.map(normalizeDbRow) : [];
    } catch {
      return [];
    }
  };

  let champions = await trySelect(`SELECT * FROM \`campeones_tft_set_${key}\``);
  if (champions.length === 0) {
    champions = await trySelect(
      'SELECT * FROM `campeones_tft` WHERE `tft_set` = ? OR LOWER(`apiName`) LIKE ?',
      [key, `tft${key}_%`]
    );
  }

  let traits = await trySelect(`SELECT * FROM \`traits_TFT_set_${key}\``);
  if (traits.length === 0) {
    traits = await trySelect(`SELECT * FROM \`traits_tft_set_${key}\``);
  }

  let items = await trySelect(`SELECT * FROM \`items_tft_set_${key}\``);
  if (items.length === 0) {
    items = await trySelect('SELECT * FROM `items_tft`');
  }

  if (champions.length === 0 && traits.length === 0 && items.length === 0) {
    return null;
  }

  return { champions, traits, items };
}

/**
 * Obtiene la fecha de última actualización de una tabla desde information_schema / updated_at
 */
export async function queryLastUpdateFromMysql(tableName = 'composiciones_tft') {
  if (!isSafeTableName(tableName)) return null;
  const pool = await getMysqlPool();
  if (!pool) return null;

  try {
    const [rows] = await pool.query(
      'SELECT UPDATE_TIME FROM information_schema.tables WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? LIMIT 1',
      [process.env.DB_NAME, tableName]
    );
    const updateTime = rows?.[0]?.UPDATE_TIME;
    if (updateTime) {
      const date = new Date(updateTime);
      if (!Number.isNaN(date.getTime())) {
        return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
      }
    }
  } catch {
    // ignorar
  }
  return null;
}

/**
 * Lee las reglas de exclusión SEO (`gsc_excluded_rules`) directamente desde MySQL
 */
export async function queryExcludedSeoRulesFromMysql() {
  const pool = await getMysqlPool();
  if (!pool) return null;

  try {
    const [rows] = await pool.query(
      'SELECT pattern, match_type FROM `gsc_excluded_rules` ORDER BY id ASC'
    );
    return Array.isArray(rows) && rows.length > 0 ? rows : null;
  } catch {
    return null;
  }
}

/**
 * Lee la configuración y slides activos del Slider de Inicio (`home_slider_config` y `home_sliders`)
 */
export async function queryHomeSliderFromMysql() {
  const pool = await getMysqlPool();
  if (!pool) return null;

  try {
    const [cfgRows] = await pool.query(
      'SELECT activo, diseno, intervalo_ms, pausa_hover, mostrar_flechas, mostrar_indicadores FROM `home_slider_config` WHERE id = 1 LIMIT 1'
    );
    const [slideRows] = await pool.query(
      'SELECT id, titulo, subtitulo, badge, imagen_pc, imagen_mobile, btn1_texto, btn1_url, btn1_target, btn2_texto, btn2_url, btn2_target, activo, orden FROM `home_sliders` WHERE activo = 1 ORDER BY orden ASC, id ASC'
    );
    return {
      config: cfgRows?.[0] || null,
      slides: Array.isArray(slideRows) ? slideRows : [],
    };
  } catch {
    return null;
  }
}

/**
 * Lee el parche activo y el historial de parches/hotfixes TFT (`tft_parches` y `tft_parche_cambios`)
 */
export async function queryPatchNotesFromMysql() {
  const pool = await getMysqlPool();
  if (!pool) return null;

  try {
    const [historyRows] = await pool.query(`
      SELECT
        p.*,
        COUNT(c.id) AS total_cards,
        SUM(CASE WHEN c.tendencia = 'buff' THEN 1 ELSE 0 END) AS total_buffs,
        SUM(CASE WHEN c.tendencia = 'nerf' THEN 1 ELSE 0 END) AS total_nerfs,
        SUM(CASE WHEN c.tendencia = 'ajuste' THEN 1 ELSE 0 END) AS total_ajustes,
        SUM(CASE WHEN c.tendencia IN ('nuevo', 'eliminado') THEN 1 ELSE 0 END) AS total_nuevos
      FROM tft_parches p
      LEFT JOIN tft_parche_cambios c ON c.parche_id = p.id
      WHERE p.publicado = 1
      GROUP BY p.id
      ORDER BY p.es_actual DESC, COALESCE(p.fecha_publicacion, DATE(p.created_at)) DESC, p.id DESC
    `);

    if (!Array.isArray(historyRows) || historyRows.length === 0) {
      return { patch: null, history: [] };
    }

    const formatRow = (row) => ({
      id: Number(row.id),
      version: String(row.version),
      set_number: String(row.set_number || '19'),
      tipo: String(row.tipo || 'parche'),
      titulo: String(row.titulo || ''),
      resumen_intro: String(row.resumen_intro || ''),
      video_youtube: String(row.video_youtube || ''),
      fuente_url: String(row.fuente_url || ''),
      fecha_publicacion: row.fecha_publicacion ? String(row.fecha_publicacion).slice(0, 10) : null,
      publicado: Number(row.publicado) === 1,
      es_actual: Number(row.es_actual) === 1,
      stats: {
        total: Number(row.total_cards || 0),
        buffs: Number(row.total_buffs || 0),
        nerfs: Number(row.total_nerfs || 0),
        ajustes: Number(row.total_ajustes || 0),
        nuevos: Number(row.total_nuevos || 0),
      },
    });

    const history = historyRows.map(formatRow);
    const active = history[0];

    const [changeRows] = await pool.query(
      'SELECT * FROM tft_parche_cambios WHERE parche_id = ? ORDER BY orden ASC, id ASC',
      [active.id]
    );

    const cards = (changeRows || []).map((row) => {
      let cambios = [];
      try {
        const parsed = JSON.parse(row.cambios_json || '[]');
        if (Array.isArray(parsed)) cambios = parsed;
      } catch {
        cambios = [];
      }
      return {
        id: Number(row.id),
        parche_id: Number(row.parche_id),
        categoria: String(row.categoria || 'campeon'),
        entidad_api_name: String(row.entidad_api_name || ''),
        entidad_nombre: String(row.entidad_nombre || ''),
        tendencia: String(row.tendencia || 'ajuste'),
        cambios,
        comentario_jupeson: String(row.comentario_jupeson || ''),
        orden: Number(row.orden || 0),
      };
    });

    return {
      patch: { ...active, cards },
      history,
    };
  } catch {
    return null;
  }
}
