import React, { useEffect, useState } from "react";
import { useStore } from "@nanostores/react";
import { $user, $superAdmin } from "@stores/auth";
import {
  $rbacData,
  $rbacLoaded,
  $userPermissions,
  normalizePathname,
} from "@stores/permissions";
import style from "./css/RoutePermissionGuard.module.css";

const RoutePermissionGuard = () => {
  const user = useStore($user);
  const superAdmin = useStore($superAdmin);
  const rbacData = useStore($rbacData);
  const rbacLoaded = useStore($rbacLoaded);
  const perms = useStore($userPermissions);
  const [pathname, setPathname] = useState(() =>
    typeof window !== "undefined" ? window.location.pathname : "/"
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncPath = () => setPathname(window.location.pathname);
    syncPath();
    document.addEventListener("astro:page-load", syncPath);
    window.addEventListener("popstate", syncPath);
    return () => {
      document.removeEventListener("astro:page-load", syncPath);
      window.removeEventListener("popstate", syncPath);
    };
  }, []);

  // superAdmin siempre tiene acceso total; nunca bloquear /login
  if (superAdmin || perms.has("*")) return null;
  if (!rbacLoaded) return null;

  const cleanPath = normalizePathname(pathname);
  if (cleanPath === "/login") return null;

  const rules = Array.isArray(rbacData?.route_rules) ? rbacData.route_rules : [];
  const matchedRule = rules.find((rule) => {
    if (!rule || rule.activo === false) return false;
    const pattern = normalizePathname(rule.route_pattern);
    if (rule.match_type === "exact") {
      return cleanPath === pattern;
    }
    return cleanPath === pattern || cleanPath.startsWith(pattern + "/");
  });

  if (!matchedRule) return null;
  if (perms.has(matchedRule.permission_key)) return null;

  // Verificar si el rol master_plan tiene acceso a esta ruta para mostrar CTA adecuado
  const mpPerms = rbacData?.role_permissions?.master_plan || [];
  const masterPlanAllows = mpPerms.includes(matchedRule.permission_key);

  const loginUrl = `/login?redirect=${encodeURIComponent(pathname)}`;

  return (
    <div className={style.overlay} role="dialog" aria-modal="true">
      <div className={style.card}>
        <div className={style.lockIcon}>🔒</div>
        <h2 className={style.title}>
          {!user
            ? "Inicia sesión para continuar"
            : masterPlanAllows
              ? "Contenido exclusivo de Master Plan"
              : "Acceso restringido"}
        </h2>
        <p className={style.desc}>
          {!user
            ? `La página "${matchedRule.label}" requiere una cuenta autorizada.`
            : masterPlanAllows
              ? `Necesitas tener activo el TFT Master Plan (o un rol autorizado) para acceder a "${matchedRule.label}".`
              : `Tu cuenta no tiene permisos suficientes para ver "${matchedRule.label}".`}
        </p>

        <div className={style.actions}>
          {!user && (
            <a href={loginUrl} className={style.btnPrimary}>
              Iniciar Sesión
            </a>
          )}
          {user && masterPlanAllows && (
            <a href="/tft/master-plan" className={style.btnPrimary}>
              Ver TFT Master Plan
            </a>
          )}
          <a href="/" className={style.btnSecondary}>
            Volver al inicio
          </a>
        </div>
      </div>
    </div>
  );
};

export default RoutePermissionGuard;
