import { atom } from "nanostores";
import { $user } from "@stores/auth";

export const urlPatchNotesAPI = "https://api.guiadeparche.com/tft/patch_notes.php";

// Estado global de Notas de Parche e Historial (Nanostores)
export const $patchHistory = atom([]);
export const $activePatch = atom(null);
export const $patchLoading = atom(false);
export const $patchError = atom("");

/**
 * Obtiene el correo del administrador actual desde Nanostores o localStorage
 */
const getAdminEmail = () => {
  const storeUser = $user.get();
  if (storeUser?.email || storeUser?.correo) {
    return storeUser.email || storeUser.correo;
  }

  if (typeof window !== "undefined") {
    try {
      const saved = localStorage.getItem("gp_user");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.email || parsed?.correo) {
          return parsed.email || parsed.correo;
        }
      }
    } catch {
      // Ignorar errores de parseo
    }
  }
  return "";
};

/**
 * Construye cabeceras de autenticación para operaciones administrativas
 */
const getAuthHeaders = () => {
  const headers = {};
  const localToken = typeof window !== "undefined" ? localStorage.getItem("token") : null;
  const envToken =
    (typeof import.meta !== "undefined" &&
      (import.meta.env?.PUBLIC_TOKEN_META || import.meta.env?.TOKEN_META)) ||
    "";

  const token = localToken || envToken;
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const email = getAdminEmail();
  if (email) {
    headers["X-Admin-Email"] = email;
  }

  return headers;
};

/**
 * Carga un parche específico (o el parche actual si version está vacío) junto al historial
 */
export const loadPatchByVersion = async (version = "", { includeDrafts = false } = {}) => {
  $patchLoading.set(true);
  $patchError.set("");
  try {
    const params = new URLSearchParams();
    if (version) params.set("version", version);
    if (includeDrafts) params.set("include_drafts", "1");

    const url = `${urlPatchNotesAPI}${params.toString() ? `?${params.toString()}` : ""}`;
    const res = await fetch(url, {
      headers: includeDrafts ? getAuthHeaders() : {},
      cache: "no-cache",
    });
    const data = await res.json();
    if (!data?.success) {
      throw new Error(data?.message || "No se pudo cargar las notas del parche.");
    }

    if (Array.isArray(data.history)) {
      $patchHistory.set(data.history);
    }
    $activePatch.set(data.patch || null);
    return data;
  } catch (err) {
    $patchError.set(err?.message || "Error de conexión al cargar notas del parche.");
    return null;
  } finally {
    $patchLoading.set(false);
  }
};

/**
 * Carga solo el listado del historial de parches y hotfixes
 */
export const loadPatchHistory = async ({ includeDrafts = false } = {}) => {
  try {
    const params = new URLSearchParams({ action: "list" });
    if (includeDrafts) params.set("include_drafts", "1");

    const res = await fetch(`${urlPatchNotesAPI}?${params.toString()}`, {
      headers: includeDrafts ? getAuthHeaders() : {},
      cache: "no-cache",
    });
    const data = await res.json();
    if (data?.success && Array.isArray(data.history)) {
      $patchHistory.set(data.history);
      return data.history;
    }
    return [];
  } catch {
    return [];
  }
};

/**
 * Guarda o actualiza un parche/hotfix con todas sus cards agrupadas
 */
export const savePatchNotes = async (payload) => {
  const headers = {
    "Content-Type": "application/json",
    ...getAuthHeaders(),
  };

  const res = await fetch(urlPatchNotesAPI, {
    method: "POST",
    headers,
    body: JSON.stringify({
      ...payload,
      admin_email: getAdminEmail(),
    }),
  });
  const data = await res.json();
  if (!data?.success) {
    throw new Error(data?.message || "Error al guardar las notas del parche.");
  }

  if (Array.isArray(data.history)) {
    $patchHistory.set(data.history);
  }
  if (data.patch) {
    $activePatch.set(data.patch);
  }
  return data;
};

/**
 * Elimina un parche/hotfix del historial
 */
export const deletePatchNotes = async (id) => {
  const params = new URLSearchParams({ id: String(id), admin_email: getAdminEmail() });
  const res = await fetch(`${urlPatchNotesAPI}?${params.toString()}`, {
    method: "DELETE",
    headers: getAuthHeaders(),
  });
  const data = await res.json();
  if (!data?.success) {
    throw new Error(data?.message || "Error al eliminar el parche.");
  }
  if (Array.isArray(data.history)) {
    $patchHistory.set(data.history);
  }
  return data;
};

/**
 * Descarga y extrae texto limpio de una URL oficial de Riot (vía proxy PHP sin CORS)
 */
export const fetchRiotPatchText = async (riotUrl) => {
  const params = new URLSearchParams({
    action: "fetch_riot",
    url: riotUrl,
    admin_email: getAdminEmail(),
  });
  const res = await fetch(`${urlPatchNotesAPI}?${params.toString()}`, {
    headers: getAuthHeaders(),
  });
  const data = await res.json();
  if (!data?.success) {
    throw new Error(data?.message || "No se pudo extraer texto desde la URL de Riot.");
  }
  return data;
};
