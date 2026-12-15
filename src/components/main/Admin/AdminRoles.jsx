import React, { useEffect, useMemo, useState } from "react";
import { useStore } from "@nanostores/react";
import { $user, $superAdmin } from "@stores/auth";
import { RBAC_API_URL, refreshPermissions } from "@stores/permissions";
import { PERMISSION_GROUPS } from "@utils/permissionsCatalog.js";
import style from "./css/AdminRoles.module.css";

const AdminRoles = () => {
  const user = useStore($user);
  const superAdmin = useStore($superAdmin);

  const [subTab, setSubTab] = useState("roles"); // roles | routes | users
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const [roles, setRoles] = useState([]);
  const [routeRules, setRouteRules] = useState([]);
  const [userAssignments, setUserAssignments] = useState({});

  // Estado editor de rol
  const [selectedRoleId, setSelectedRoleId] = useState(null); // number | "new"
  const [roleForm, setRoleForm] = useState({
    id: 0,
    slug: "",
    nombre: "",
    descripcion: "",
    es_sistema: false,
    permissions: [],
  });
  const [permSearch, setPermSearch] = useState("");

  // Estado editor de rutas restringidas
  const [routeForm, setRouteForm] = useState({
    id: 0,
    route_pattern: "",
    label: "",
    match_type: "prefix",
    activo: true,
    allowed_role_ids: [],
  });

  // Estado búsqueda y asignación de usuarios
  const [userQuery, setUserQuery] = useState("");
  const [searchedUsers, setSearchedUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [editingUserEmail, setEditingUserEmail] = useState("");
  const [editingUserRoleIds, setEditingUserRoleIds] = useState([]);

  const adminHeaders = useMemo(
    () => ({
      "Content-Type": "application/json",
      "X-Admin-Email": user?.email || "",
    }),
    [user?.email]
  );

  const notify = (type, text) => {
    setFeedback({ type, text });
    if (text) {
      setTimeout(() => {
        setFeedback((prev) => (prev.text === text ? { type: "", text: "" } : prev));
      }, 4500);
    }
  };

  const loadBootstrap = async () => {
    if (!user?.email) return;
    setLoading(true);
    try {
      const res = await fetch(
        `${RBAC_API_URL}?action=bootstrap&admin_email=${encodeURIComponent(user.email)}`,
        { headers: { "X-Admin-Email": user.email } }
      );
      const data = await res.json();
      if (!data?.success) {
        notify("error", data?.message || "No se pudo cargar la configuración de roles.");
        return;
      }
      const nextRoles = Array.isArray(data.roles) ? data.roles : [];
      setRoles(nextRoles);
      setRouteRules(Array.isArray(data.route_rules) ? data.route_rules : []);
      setUserAssignments(data.user_assignments || {});

      if (nextRoles.length > 0 && !selectedRoleId) {
        const firstEditable = nextRoles.find((r) => r.slug !== "superAdmin") || nextRoles[0];
        selectRoleForEdit(firstEditable);
      }
    } catch (err) {
      console.error("Error cargando RBAC bootstrap:", err);
      notify("error", "Error de conexión al cargar admin_roles.php (verifica que esté subido en GoDaddy).");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (superAdmin && user?.email) {
      loadBootstrap();
    }
  }, [superAdmin, user?.email]);

  const selectRoleForEdit = (role) => {
    if (!role) return;
    setSelectedRoleId(role.id);
    setRoleForm({
      id: role.id,
      slug: role.slug || "",
      nombre: role.nombre || "",
      descripcion: role.descripcion || "",
      es_sistema: Boolean(role.es_sistema),
      permissions: Array.isArray(role.permissions) ? [...role.permissions] : [],
    });
  };

  const startNewRole = () => {
    setSelectedRoleId("new");
    setRoleForm({
      id: 0,
      slug: "",
      nombre: "",
      descripcion: "",
      es_sistema: false,
      permissions: ["page.perfil", "perfil.datos"],
    });
  };

  const toggleRolePermission = (permKey) => {
    if (roleForm.slug === "superAdmin") return;
    setRoleForm((prev) => {
      const has = prev.permissions.includes(permKey);
      return {
        ...prev,
        permissions: has
          ? prev.permissions.filter((p) => p !== permKey)
          : [...prev.permissions, permKey],
      };
    });
  };

  const setGroupPermissions = (keys, enable) => {
    if (roleForm.slug === "superAdmin") return;
    setRoleForm((prev) => {
      const set = new Set(prev.permissions);
      keys.forEach((k) => {
        if (enable) set.add(k);
        else set.delete(k);
      });
      return { ...prev, permissions: Array.from(set) };
    });
  };

  const handleSaveRole = async (e) => {
    e.preventDefault();
    if (!roleForm.nombre.trim()) {
      notify("error", "Ingresa un nombre para el rol.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(RBAC_API_URL, {
        method: "POST",
        headers: adminHeaders,
        body: JSON.stringify({
          action: "save_role",
          id: roleForm.id,
          slug: roleForm.slug,
          nombre: roleForm.nombre,
          descripcion: roleForm.descripcion,
          permissions: roleForm.permissions,
        }),
      });
      const data = await res.json();
      if (!data?.success) {
        notify("error", data?.message || "No se pudo guardar el rol.");
        return;
      }
      const nextRoles = Array.isArray(data.roles) ? data.roles : [];
      setRoles(nextRoles);
      const saved = nextRoles.find((r) => r.id === data.role_id);
      if (saved) selectRoleForEdit(saved);
      await refreshPermissions({ force: true });
      notify("success", `Rol "${roleForm.nombre}" guardado correctamente.`);
    } catch (err) {
      notify("error", "Error de red al guardar el rol.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRole = async (role) => {
    if (role.es_sistema) return;
    if (!confirm(`¿Eliminar el rol personalizado "${role.nombre}"? Se quitará a todos los usuarios asignados.`)) {
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(RBAC_API_URL, {
        method: "POST",
        headers: adminHeaders,
        body: JSON.stringify({ action: "delete_role", id: role.id }),
      });
      const data = await res.json();
      if (!data?.success) {
        notify("error", data?.message || "No se pudo eliminar el rol.");
        return;
      }
      const nextRoles = Array.isArray(data.roles) ? data.roles : [];
      setRoles(nextRoles);
      if (selectedRoleId === role.id && nextRoles.length > 0) {
        selectRoleForEdit(nextRoles[0]);
      }
      await refreshPermissions({ force: true });
      notify("success", `Rol "${role.nombre}" eliminado.`);
    } catch {
      notify("error", "Error de red al eliminar el rol.");
    } finally {
      setSaving(false);
    }
  };

  // Rutas restringidas
  const resetRouteForm = () => {
    setRouteForm({
      id: 0,
      route_pattern: "",
      label: "",
      match_type: "prefix",
      activo: true,
      allowed_role_ids: [],
    });
  };

  const editRouteRule = (rule) => {
    const allowedIds = roles
      .filter((r) => Array.isArray(r.permissions) && r.permissions.includes(rule.permission_key))
      .map((r) => r.id);
    setRouteForm({
      id: rule.id,
      route_pattern: rule.route_pattern,
      label: rule.label,
      match_type: rule.match_type || "prefix",
      activo: Boolean(rule.activo),
      allowed_role_ids: allowedIds,
    });
  };

  const toggleRouteRole = (roleId) => {
    setRouteForm((prev) => {
      const has = prev.allowed_role_ids.includes(roleId);
      return {
        ...prev,
        allowed_role_ids: has
          ? prev.allowed_role_ids.filter((id) => id !== roleId)
          : [...prev.allowed_role_ids, roleId],
      };
    });
  };

  const handleSaveRouteRule = async (e) => {
    e.preventDefault();
    if (!routeForm.route_pattern.trim()) {
      notify("error", "Ingresa la ruta a restringir (ej. /tft/builder).");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(RBAC_API_URL, {
        method: "POST",
        headers: adminHeaders,
        body: JSON.stringify({
          action: "save_route_rule",
          ...routeForm,
        }),
      });
      const data = await res.json();
      if (!data?.success) {
        notify("error", data?.message || "No se pudo guardar la ruta.");
        return;
      }
      setRoles(Array.isArray(data.roles) ? data.roles : roles);
      setRouteRules(Array.isArray(data.route_rules) ? data.route_rules : routeRules);
      resetRouteForm();
      await refreshPermissions({ force: true });
      notify("success", "Regla de página restringida guardada correctamente.");
    } catch {
      notify("error", "Error de red al guardar la regla de ruta.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRouteRule = async (rule) => {
    if (!confirm(`¿Quitar la restricción de la ruta "${rule.route_pattern}"? Volverá a ser accesible normalmente.`)) {
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(RBAC_API_URL, {
        method: "POST",
        headers: adminHeaders,
        body: JSON.stringify({ action: "delete_route_rule", id: rule.id }),
      });
      const data = await res.json();
      if (!data?.success) {
        notify("error", data?.message || "No se pudo eliminar la regla.");
        return;
      }
      setRoles(Array.isArray(data.roles) ? data.roles : roles);
      setRouteRules(Array.isArray(data.route_rules) ? data.route_rules : routeRules);
      await refreshPermissions({ force: true });
      notify("success", `Restricción de "${rule.route_pattern}" eliminada.`);
    } catch {
      notify("error", "Error de red al eliminar la regla.");
    } finally {
      setSaving(false);
    }
  };

  // Búsqueda y asignación de roles a usuarios
  const handleSearchUsers = async (query = userQuery) => {
    setLoadingUsers(true);
    try {
      const res = await fetch(
        `${RBAC_API_URL}?action=search_users&q=${encodeURIComponent(query)}&admin_email=${encodeURIComponent(user?.email || "")}`,
        { headers: { "X-Admin-Email": user?.email || "" } }
      );
      const data = await res.json();
      if (data?.success && Array.isArray(data.users)) {
        setSearchedUsers(data.users);
      }
    } catch {
      notify("error", "Error buscando usuarios.");
    } finally {
      setLoadingUsers(false);
    }
  };

  useEffect(() => {
    if (subTab === "users" && searchedUsers.length === 0 && superAdmin) {
      handleSearchUsers("");
    }
  }, [subTab]);

  const startAssignUser = (email) => {
    const cleanEmail = String(email || "").toLowerCase();
    setEditingUserEmail(cleanEmail);
    const current = userAssignments[cleanEmail] || [];
    setEditingUserRoleIds(current.map((r) => r.role_id));
  };

  const toggleEditingUserRole = (roleId) => {
    setEditingUserRoleIds((prev) =>
      prev.includes(roleId) ? prev.filter((id) => id !== roleId) : [...prev, roleId]
    );
  };

  const handleSaveUserRoles = async () => {
    if (!editingUserEmail) return;
    setSaving(true);
    try {
      const res = await fetch(RBAC_API_URL, {
        method: "POST",
        headers: adminHeaders,
        body: JSON.stringify({
          action: "assign_user_roles",
          user_email: editingUserEmail,
          role_ids: editingUserRoleIds,
        }),
      });
      const data = await res.json();
      if (!data?.success) {
        notify("error", data?.message || "No se pudieron guardar los roles del usuario.");
        return;
      }
      const mapped = roles
        .filter((r) => editingUserRoleIds.includes(r.id))
        .map((r) => ({ role_id: r.id, slug: r.slug, nombre: r.nombre }));
      setUserAssignments((prev) => {
        const next = { ...prev };
        if (mapped.length > 0) next[editingUserEmail] = mapped;
        else delete next[editingUserEmail];
        return next;
      });
      await refreshPermissions({ force: true });
      notify("success", `Roles actualizados para ${editingUserEmail}.`);
      setEditingUserEmail("");
    } catch {
      notify("error", "Error de red al guardar los roles del usuario.");
    } finally {
      setSaving(false);
    }
  };

  // Grupos de permisos incluyendo las rutas dinámicas creadas por el superAdmin
  const allPermissionGroups = useMemo(() => {
    const groups = [...PERMISSION_GROUPS];
    if (routeRules.length > 0) {
      groups.unshift({
        id: "dynamic_routes",
        title: "Rutas / Páginas Restringidas (Dinámicas)",
        description: "Páginas configuradas en la pestaña 'Páginas Restringidas'.",
        items: routeRules.map((rr) => ({
          key: rr.permission_key,
          label: `${rr.label} (${rr.route_pattern})`,
        })),
      });
    }
    const q = permSearch.trim().toLowerCase();
    if (!q) return groups;
    return groups
      .map((g) => ({
        ...g,
        items: g.items.filter(
          (it) =>
            it.label.toLowerCase().includes(q) || it.key.toLowerCase().includes(q)
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [routeRules, permSearch]);

  if (!superAdmin) {
    return (
      <div className={style.wrapper}>
        <p className={style.errorBanner}>Solo el superAdmin tiene acceso a Roles y Permisos.</p>
      </div>
    );
  }

  return (
    <div className={style.wrapper}>
      <div className={style.topHeader}>
        <div>
          <h2>🛡️ Roles, Permisos y Acceso a Páginas</h2>
          <p>
            Crea roles personalizados, define exactamente qué puede ver cada rol en{" "}
            <code>/perfil</code>, <code>Admin</code> y restringe cualquier página del sitio sin tocar código.
          </p>
        </div>
        <button type="button" className={style.btnRefresh} onClick={loadBootstrap} disabled={loading}>
          🔄 Recargar
        </button>
      </div>

      {feedback.text && (
        <div
          className={
            feedback.type === "error" ? style.errorBanner : style.successBanner
          }
        >
          {feedback.text}
        </div>
      )}

      {/* Sub-navegación */}
      <div className={style.subTabs}>
        <button
          type="button"
          className={`${style.subTabBtn} ${subTab === "roles" ? style.subTabActive : ""}`}
          onClick={() => setSubTab("roles")}
        >
          🛡️ Roles y Permisos ({roles.length})
        </button>
        <button
          type="button"
          className={`${style.subTabBtn} ${subTab === "routes" ? style.subTabActive : ""}`}
          onClick={() => setSubTab("routes")}
        >
          🔒 Páginas Restringidas ({routeRules.length})
        </button>
        <button
          type="button"
          className={`${style.subTabBtn} ${subTab === "users" ? style.subTabActive : ""}`}
          onClick={() => setSubTab("users")}
        >
          👥 Asignar Roles a Usuarios ({Object.keys(userAssignments).length})
        </button>
      </div>

      {loading ? (
        <div className={style.loadingBox}>Cargando configuración de roles y permisos...</div>
      ) : (
        <>
          {/* ==================== TAB 1: ROLES Y PERMISOS ==================== */}
          {subTab === "roles" && (
            <div className={style.rolesGrid}>
              <aside className={style.rolesSidebar}>
                <div className={style.sidebarHead}>
                  <h3>Roles</h3>
                  <button type="button" className={style.btnNewRole} onClick={startNewRole}>
                    + Nuevo Rol
                  </button>
                </div>
                <div className={style.rolesList}>
                  {roles.map((r) => (
                    <div
                      key={r.id}
                      className={`${style.roleListItem} ${
                        selectedRoleId === r.id ? style.roleListItemActive : ""
                      }`}
                      onClick={() => selectRoleForEdit(r)}
                    >
                      <div className={style.roleListMeta}>
                        <strong>{r.nombre}</strong>
                        <span>{r.slug}</span>
                      </div>
                      <div className={style.roleListBadges}>
                        {r.es_sistema ? (
                          <span className={style.badgeSystem}>Sistema</span>
                        ) : (
                          <button
                            type="button"
                            className={style.btnDeleteMini}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteRole(r);
                            }}
                            title="Eliminar rol personalizado"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </aside>

              <form className={style.roleEditor} onSubmit={handleSaveRole}>
                <div className={style.editorHeader}>
                  <h3>
                    {selectedRoleId === "new"
                      ? "Crear Nuevo Rol Personalizado"
                      : `Editar Rol: ${roleForm.nombre}`}
                  </h3>
                  <button
                    type="submit"
                    className={style.btnSave}
                    disabled={saving || roleForm.slug === "superAdmin"}
                  >
                    {saving ? "Guardando..." : "Guardar Permisos"}
                  </button>
                </div>

                {roleForm.slug === "superAdmin" && (
                  <div className={style.infoNote}>
                    <strong>Super Admin</strong> tiene acceso total garantizado (<code>*</code>) a todas las páginas, secciones y botones para evitar bloqueos accidentales.
                  </div>
                )}

                <div className={style.formRow}>
                  <label className={style.field}>
                    <span>Nombre del Rol</span>
                    <input
                      type="text"
                      value={roleForm.nombre}
                      onChange={(e) => setRoleForm({ ...roleForm, nombre: e.target.value })}
                      placeholder="Ej. Editor TFT"
                      disabled={roleForm.slug === "superAdmin"}
                    />
                  </label>
                  <label className={style.field}>
                    <span>Identificador (slug)</span>
                    <input
                      type="text"
                      value={roleForm.slug}
                      onChange={(e) => setRoleForm({ ...roleForm, slug: e.target.value })}
                      placeholder="ej. editor_tft"
                      disabled={selectedRoleId !== "new"}
                    />
                  </label>
                </div>

                <label className={style.field}>
                  <span>Descripción</span>
                  <input
                    type="text"
                    value={roleForm.descripcion}
                    onChange={(e) => setRoleForm({ ...roleForm, descripcion: e.target.value })}
                    placeholder="Breve explicación de qué puede hacer este rol"
                    disabled={roleForm.slug === "superAdmin"}
                  />
                </label>

                <div className={style.permSearchRow}>
                  <input
                    type="text"
                    className={style.searchInput}
                    value={permSearch}
                    onChange={(e) => setPermSearch(e.target.value)}
                    placeholder="Filtrar permisos por nombre o clave..."
                  />
                </div>

                <div className={style.permGroupsWrap}>
                  {allPermissionGroups.map((group) => {
                    const groupKeys = group.items.map((it) => it.key);
                    return (
                      <div key={group.id} className={style.permGroupCard}>
                        <div className={style.permGroupHead}>
                          <div>
                            <h4>
                              {group.title}
                              {group.id === "pages" && (
                                <span
                                  className={style.refOnlyBadge}
                                  title="Estos checks son solo referencia. Para bloquear páginas y asignar roles usa la pestaña Páginas Restringidas."
                                >
                                  ⚠️ Solo referencia
                                </span>
                              )}
                            </h4>
                            <span>{group.description}</span>
                          </div>
                          {roleForm.slug !== "superAdmin" && (
                            <div className={style.groupQuickBtns}>
                              <button
                                type="button"
                                onClick={() => setGroupPermissions(groupKeys, true)}
                              >
                                Todo
                              </button>
                              <button
                                type="button"
                                onClick={() => setGroupPermissions(groupKeys, false)}
                              >
                                Ninguno
                              </button>
                            </div>
                          )}
                        </div>
                        {group.id === "pages" && (
                          <div className={style.refOnlyNotice}>
                            <span>
                              ⚠️ <strong>Aviso:</strong> estos checks son solo de referencia y <strong>no bloquean páginas</strong>. Para restringir una página y elegir qué roles tienen acceso, ve a <strong>🔒 Páginas Restringidas</strong>.
                            </span>
                            <button
                              type="button"
                              className={style.btnGoRoutes}
                              onClick={() => setSubTab("routes")}
                            >
                              Ir a Páginas Restringidas →
                            </button>
                          </div>
                        )}
                        <div className={style.permItemsGrid}>
                          {group.items.map((item) => {
                            const checked =
                              roleForm.slug === "superAdmin" ||
                              roleForm.permissions.includes(item.key);
                            return (
                              <label key={item.key} className={style.permCheck}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={roleForm.slug === "superAdmin"}
                                  onChange={() => toggleRolePermission(item.key)}
                                />
                                <div>
                                  <span className={style.permLabel}>{item.label}</span>
                                  <code className={style.permCode}>{item.key}</code>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </form>
            </div>
          )}

          {/* ==================== TAB 2: PÁGINAS RESTRINGIDAS ==================== */}
          {subTab === "routes" && (
            <div className={style.routesLayout}>
              <form className={style.routeFormCard} onSubmit={handleSaveRouteRule}>
                <h3>{routeForm.id ? "Editar Página Restringida" : "Restringir una Página del Sitio"}</h3>
                <p className={style.helperText}>
                  Cualquier ruta que agregues aquí quedará protegida automáticamente en todo el sitio (incluso páginas nuevas que crees en el futuro). Solo los roles marcados podrán entrar (<strong>superAdmin siempre tiene acceso</strong>).
                </p>

                <div className={style.formRow}>
                  <label className={style.field}>
                    <span>Ruta URL (empieza con /)</span>
                    <input
                      type="text"
                      value={routeForm.route_pattern}
                      onChange={(e) => setRouteForm({ ...routeForm, route_pattern: e.target.value })}
                      placeholder="Ej. /tft/builder o /tft/mi-pagina-nueva"
                    />
                  </label>
                  <label className={style.field}>
                    <span>Nombre visible</span>
                    <input
                      type="text"
                      value={routeForm.label}
                      onChange={(e) => setRouteForm({ ...routeForm, label: e.target.value })}
                      placeholder="Ej. Team Builder TFT"
                    />
                  </label>
                  <label className={style.field}>
                    <span>Coincidencia</span>
                    <select
                      value={routeForm.match_type}
                      onChange={(e) => setRouteForm({ ...routeForm, match_type: e.target.value })}
                    >
                      <option value="prefix">Prefijo (incluye subrutas)</option>
                      <option value="exact">Exacta (solo esta URL)</option>
                    </select>
                  </label>
                </div>

                <div className={style.routeRolesPick}>
                  <span className={style.routeRolesLabel}>Roles autorizados para entrar a esta página:</span>
                  <div className={style.rolePillsRow}>
                    {roles
                      .filter((r) => r.slug !== "superAdmin")
                      .map((r) => {
                        const active = routeForm.allowed_role_ids.includes(r.id);
                        return (
                          <button
                            key={r.id}
                            type="button"
                            className={`${style.rolePillBtn} ${active ? style.rolePillActive : ""}`}
                            onClick={() => toggleRouteRole(r.id)}
                          >
                            {active ? "✓ " : "+ "}
                            {r.nombre}
                          </button>
                        );
                      })}
                  </div>
                </div>

                <div className={style.routeFormActions}>
                  {routeForm.id > 0 && (
                    <button type="button" className={style.btnCancel} onClick={resetRouteForm}>
                      Cancelar edición
                    </button>
                  )}
                  <button type="submit" className={style.btnSave} disabled={saving}>
                    {saving ? "Guardando..." : routeForm.id ? "Actualizar Restricción" : "Guardar Restricción"}
                  </button>
                </div>
              </form>

              <div className={style.routesListCard}>
                <h3>Páginas con restricción activa ({routeRules.length})</h3>
                {routeRules.length === 0 ? (
                  <p className={style.emptyHint}>
                    Todavía no restringiste ninguna página personalizada. Todas las páginas públicas siguen abiertas normalmente.
                  </p>
                ) : (
                  <div className={style.routesTable}>
                    {routeRules.map((rr) => {
                      const allowedRoles = roles.filter(
                        (r) =>
                          r.slug === "superAdmin" ||
                          (Array.isArray(r.permissions) && r.permissions.includes(rr.permission_key))
                      );
                      return (
                        <div key={rr.id} className={style.routeRow}>
                          <div className={style.routeRowInfo}>
                            <div className={style.routePathLine}>
                              <code>{rr.route_pattern}</code>
                              <span className={style.matchBadge}>
                                {rr.match_type === "exact" ? "Exacta" : "Prefijo"}
                              </span>
                            </div>
                            <span className={style.routeLabelText}>{rr.label}</span>
                            <div className={style.routeAllowedTags}>
                              {allowedRoles.map((r) => (
                                <span key={r.id} className={style.allowedTag}>
                                  {r.nombre}
                                </span>
                              ))}
                            </div>
                          </div>
                          <div className={style.routeRowActions}>
                            <button
                              type="button"
                              className={style.btnEditMini}
                              onClick={() => editRouteRule(rr)}
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              className={style.btnDeleteMini}
                              onClick={() => handleDeleteRouteRule(rr)}
                            >
                              Eliminar
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ==================== TAB 3: ASIGNAR ROLES A USUARIOS ==================== */}
          {subTab === "users" && (
            <div className={style.usersLayout}>
              <div className={style.userSearchBar}>
                <input
                  type="text"
                  className={style.searchInput}
                  value={userQuery}
                  onChange={(e) => setUserQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleSearchUsers(userQuery);
                  }}
                  placeholder="Buscar usuario por email o nombre..."
                />
                <button
                  type="button"
                  className={style.btnSave}
                  onClick={() => handleSearchUsers(userQuery)}
                  disabled={loadingUsers}
                >
                  {loadingUsers ? "Buscando..." : "Buscar"}
                </button>
              </div>

              {editingUserEmail && (
                <div className={style.assignBox}>
                  <h4>Asignar roles a: <code>{editingUserEmail}</code></h4>
                  <p className={style.helperText}>
                    Los roles automáticos (<code>usuario</code>, <code>master_plan</code>, <code>admin</code>, <code>superAdmin</code>) se detectan solos; aquí puedes sumar roles personalizados o extras.
                  </p>
                  <div className={style.rolePillsRow}>
                    {roles
                      .filter((r) => r.slug !== "invitado" && r.slug !== "superAdmin")
                      .map((r) => {
                        const active = editingUserRoleIds.includes(r.id);
                        return (
                          <button
                            key={r.id}
                            type="button"
                            className={`${style.rolePillBtn} ${active ? style.rolePillActive : ""}`}
                            onClick={() => toggleEditingUserRole(r.id)}
                          >
                            {active ? "✓ " : "+ "}
                            {r.nombre}
                          </button>
                        );
                      })}
                  </div>
                  <div className={style.routeFormActions}>
                    <button
                      type="button"
                      className={style.btnCancel}
                      onClick={() => setEditingUserEmail("")}
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      className={style.btnSave}
                      onClick={handleSaveUserRoles}
                      disabled={saving}
                    >
                      {saving ? "Guardando..." : "Guardar Roles del Usuario"}
                    </button>
                  </div>
                </div>
              )}

              <div className={style.usersList}>
                {searchedUsers.map((u) => {
                  const extraRoles = userAssignments[u.email] || [];
                  return (
                    <div key={u.email} className={style.userRow}>
                      <div className={style.userMeta}>
                        <strong>{u.nombre || "Sin nombre"}</strong>
                        <span>{u.email}</span>
                        <div className={style.routeAllowedTags}>
                          {u.super_admin && <span className={style.tagSuper}>SuperAdmin</span>}
                          {u.admin && !u.super_admin && <span className={style.tagAdmin}>Admin</span>}
                          {u.master_plan && <span className={style.tagMp}>Master Plan</span>}
                          {extraRoles.map((er) => (
                            <span key={er.role_id} className={style.allowedTag}>
                              {er.nombre}
                            </span>
                          ))}
                        </div>
                      </div>
                      <button
                        type="button"
                        className={style.btnEditMini}
                        onClick={() => startAssignUser(u.email)}
                      >
                        Asignar Roles
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default AdminRoles;
