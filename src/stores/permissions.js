import { atom, computed } from "nanostores";
import { useStore } from "@nanostores/react";
import { $user, $admin, $superAdmin, $hasMasterPlan } from "@stores/auth";
import { DEFAULT_ROLE_PERMISSIONS } from "@utils/permissionsCatalog.js";

export const RBAC_API_URL = "https://api.guiadeparche.com/tft/admin_roles.php";
const CACHE_KEY = "gp_rbac_cache_v1";

const readSessionCache = () => {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    // Caché válida por 3 minutos en la sesión actual
    if (Date.now() - Number(parsed.ts || 0) > 180000) return null;
    return parsed.data || null;
  } catch {
    return null;
  }
};

const writeSessionCache = (email, data) => {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(
      CACHE_KEY,
      JSON.stringify({ ts: Date.now(), email: email || "", data })
    );
  } catch {
    // ignorar si el navegador restringe sessionStorage
  }
};

const initialCached = readSessionCache();

export const $rbacData = atom(
  initialCached || {
    assigned_roles: [],
    role_permissions: DEFAULT_ROLE_PERMISSIONS,
    route_rules: [],
  }
);

export const $rbacLoaded = atom(Boolean(initialCached));

// Roles efectivos del usuario actual (roles automáticos del sistema + roles personalizados asignados en MySQL)
export const $userRoles = computed(
  [$user, $admin, $superAdmin, $hasMasterPlan, $rbacData],
  (user, admin, superAdmin, hasMasterPlan, rbac) => {
    const roles = new Set();

    if (!user) {
      roles.add("invitado");
    } else {
      roles.add("usuario");
      if (hasMasterPlan) roles.add("master_plan");
      if (
        user.is_streamer == 1 ||
        user.is_streamer === true ||
        user.is_streamer === "1"
      ) {
        roles.add("streamer");
      }
      if (admin) roles.add("admin");
      if (superAdmin) roles.add("superAdmin");
    }

    const assigned = Array.isArray(rbac?.assigned_roles) ? rbac.assigned_roles : [];
    assigned.forEach((slug) => {
      if (slug) roles.add(String(slug));
    });

    return Array.from(roles);
  }
);

// Set de permisos efectivos (unión de todos los roles activos del usuario)
export const $userPermissions = computed(
  [$userRoles, $superAdmin, $rbacData],
  (roles, superAdmin, rbac) => {
    const perms = new Set();
    if (superAdmin || roles.includes("superAdmin")) {
      perms.add("*");
      return perms;
    }

    const rolePermMap =
      rbac?.role_permissions && Object.keys(rbac.role_permissions).length > 0
        ? rbac.role_permissions
        : DEFAULT_ROLE_PERMISSIONS;

    roles.forEach((slug) => {
      const list = rolePermMap[slug] || DEFAULT_ROLE_PERMISSIONS[slug] || [];
      list.forEach((pk) => {
        if (pk) perms.add(pk);
      });
    });

    return perms;
  }
);

export const $routeRules = computed([$rbacData], (rbac) =>
  Array.isArray(rbac?.route_rules) ? rbac.route_rules : []
);

export const hasPermission = (permissionKey) => {
  if (!permissionKey) return true;
  if ($superAdmin.get()) return true;
  const perms = $userPermissions.get();
  return perms.has("*") || perms.has(permissionKey);
};

export const hasAnyPermission = (keys = []) => {
  if (!Array.isArray(keys) || keys.length === 0) return true;
  if ($superAdmin.get()) return true;
  const perms = $userPermissions.get();
  if (perms.has("*")) return true;
  return keys.some((k) => perms.has(k));
};

export const normalizePathname = (pathname = "/") => {
  const clean = String(pathname || "/").toLowerCase().replace(/\/+$/, "");
  return clean || "/";
};

export const getMatchingRouteRule = (pathname) => {
  const rules = $routeRules.get();
  if (!rules || rules.length === 0) return null;
  const cleanPath = normalizePathname(pathname);

  return (
    rules.find((rule) => {
      if (!rule || rule.activo === false) return false;
      const pattern = normalizePathname(rule.route_pattern);
      if (rule.match_type === "exact") {
        return cleanPath === pattern;
      }
      return cleanPath === pattern || cleanPath.startsWith(pattern + "/");
    }) || null
  );
};

export const canAccessRoute = (pathname) => {
  if ($superAdmin.get()) return { allowed: true, rule: null };
  const rule = getMatchingRouteRule(pathname);
  if (!rule) return { allowed: true, rule: null };
  const allowed = hasPermission(rule.permission_key);
  return { allowed, rule };
};

export const usePermission = (permissionKey) => {
  const perms = useStore($userPermissions);
  const superAdmin = useStore($superAdmin);
  if (!permissionKey || superAdmin) return true;
  return perms.has("*") || perms.has(permissionKey);
};

let lastFetchedEmail = null;
let inflightPromise = null;

export const refreshPermissions = async ({ force = false } = {}) => {
  if (typeof window === "undefined") return;
  const email = String($user.get()?.email || "").trim().toLowerCase();

  if (!force && inflightPromise && lastFetchedEmail === email) {
    return inflightPromise;
  }

  lastFetchedEmail = email;
  const url = email
    ? `${RBAC_API_URL}?action=my_permissions&email=${encodeURIComponent(email)}`
    : `${RBAC_API_URL}?action=my_permissions`;

  inflightPromise = fetch(url)
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (data?.success) {
        const nextData = {
          assigned_roles: Array.isArray(data.assigned_roles) ? data.assigned_roles : [],
          role_permissions:
            data.role_permissions && Object.keys(data.role_permissions).length > 0
              ? data.role_permissions
              : DEFAULT_ROLE_PERMISSIONS,
          route_rules: Array.isArray(data.route_rules) ? data.route_rules : [],
        };
        $rbacData.set(nextData);
        writeSessionCache(email, nextData);
      }
      $rbacLoaded.set(true);
    })
    .catch((err) => {
      // Respaldo seguro: mantiene DEFAULT_ROLE_PERMISSIONS si falla la red
      console.warn("No se pudieron cargar permisos RBAC, usando respaldo por defecto:", err?.message || err);
      $rbacLoaded.set(true);
    })
    .finally(() => {
      inflightPromise = null;
    });

  return inflightPromise;
};

// Cargar automáticamente en cliente cuando cambia el usuario logueado
if (typeof window !== "undefined") {
  let prevEmail = "__init__";
  $user.subscribe((u) => {
    const email = String(u?.email || "").trim().toLowerCase();
    if (email !== prevEmail) {
      prevEmail = email;
      refreshPermissions({ force: true });
    }
  });

  // Sincronizar permiso feature.hide_ads en localStorage para que el script inline de Google Ads en los layouts lo lea al instante
  $userPermissions.subscribe((perms) => {
    try {
      const shouldHide = $superAdmin.get() || perms.has("*") || perms.has("feature.hide_ads");
      localStorage.setItem("gp_hide_ads", shouldHide ? "true" : "false");
    } catch {
      // ignorar si localStorage no está disponible
    }
  });
}
