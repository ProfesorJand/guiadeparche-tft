import React, { useState, useEffect, useMemo } from "react";
import { useStore } from "@nanostores/react";
import { $user } from "@stores/auth";
import style from "./css/AdminUsuarios.module.css";

const API_URL = "https://api.guiadeparche.com/tft/admin_usuarios.php";

const formatFecha = (val) => {
  if (!val || val === "0000-00-00 00:00:00") return "—";
  const d = new Date(val.replace(" ", "T"));
  if (Number.isNaN(d.getTime())) return val;
  return d.toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const AdminUsuarios = () => {
  const user = useStore($user);
  const [users, setUsers] = useState([]);
  const [stats, setStats] = useState(null);
  const [serverNow, setServerNow] = useState("");
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  // Filtros
  const [search, setSearch] = useState("");
  const [filterMp, setFilterMp] = useState("todos"); // todos | inconsistente | activo | vencido | nunca
  const [filterFounder, setFilterFounder] = useState("todos"); // todos | si | no | desincronizado
  const [filterNewsletter, setFilterNewsletter] = useState("todos"); // todos | 1 | 0
  const [sortConfig, setSortConfig] = useState({ key: "is_inconsistent", direction: "desc" });
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 50;

  const fetchUsers = async () => {
    if (!user?.email) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(API_URL, {
        method: "GET",
        headers: {
          "X-Admin-Email": user.email,
        },
      });
      const rawText = await res.text();
      let data = null;
      try {
        data = rawText ? JSON.parse(rawText) : null;
      } catch {
        data = null;
      }
      if (!res.ok || !data?.success) {
        const snippet = rawText ? ` (${rawText.slice(0, 180)})` : " (respuesta vacía del servidor)";
        setError(data?.message || `Error HTTP ${res.status}${snippet}`);
      } else {
        setUsers(data.users || []);
        setStats(data.stats || null);
        setServerNow(data.server_now || "");
      }
    } catch (e) {
      setError("Error de red al consultar usuarios: " + e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, [user?.email]);

  const runPostAction = async (payload, confirmText) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setActionLoading(true);
    setStatusMsg("");
    setError("");
    try {
      const res = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Email": user?.email || "",
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setError(data?.message || "No se pudo completar la acción.");
      } else {
        if (data.message) setStatusMsg(data.message);
        await fetchUsers();
      }
    } catch (e) {
      setError("Error de red: " + e.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleFounder = async (u) => {
    const nextVal = u.isFounder === 1 ? 0 : 1;
    await runPostAction(
      { action: "toggle_founder", user_id: u.id, is_founder: nextVal },
      `¿Cambiar isFounder de ${u.email} a ${nextVal === 1 ? "SÍ (Fundador)" : "NO"}?`
    );
  };

  const handleSort = (key) => {
    setSortConfig((prev) => ({
      key,
      direction: prev.key === key && prev.direction === "desc" ? "asc" : "desc",
    }));
    setCurrentPage(1);
  };

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = users.filter((u) => {
      if (q) {
        const match =
          (u.email || "").toLowerCase().includes(q) ||
          (u.nombre || "").toLowerCase().includes(q) ||
          (u.pais || "").toLowerCase().includes(q) ||
          String(u.id).includes(q);
        if (!match) return false;
      }

      if (filterMp === "inconsistente" && !u.is_inconsistent) return false;
      if (filterMp === "activo" && !u.is_active_mp) return false;
      if (filterMp === "vencido" && !(u.is_expired || (u.first_time_master_plan && !u.is_active_mp))) return false;
      if (filterMp === "nunca" && (u.first_time_master_plan || u.master_plan_expiration_date || u.master_plan === 1)) return false;

      if (filterFounder === "si" && u.isFounder !== 1) return false;
      if (filterFounder === "no" && u.isFounder === 1) return false;
      if (filterFounder === "desincronizado" && !(u.is_founder_by_date && u.isFounder !== 1)) return false;

      if (filterNewsletter === "1" && u.newsletter !== 1) return false;
      if (filterNewsletter === "0" && u.newsletter === 1) return false;

      return true;
    });

    const getSortVal = (u, key) => {
      if (key === "is_inconsistent") return u.is_inconsistent ? 2 : u.is_active_mp ? 1 : 0;
      if (key === "id" || key === "master_plan" || key === "isFounder" || key === "newsletter") {
        return Number(u[key] ?? -1);
      }
      if (
        key === "first_time_master_plan" ||
        key === "last_time_buy_master_plan" ||
        key === "master_plan_expiration_date" ||
        key === "last_founder_email_sent_date"
      ) {
        const v = u[key];
        return v && v !== "0000-00-00 00:00:00" ? new Date(v.replace(" ", "T")).getTime() : 0;
      }
      return String(u[key] || "").toLowerCase();
    };

    list.sort((a, b) => {
      const va = getSortVal(a, sortConfig.key);
      const vb = getSortVal(b, sortConfig.key);
      if (va < vb) return sortConfig.direction === "asc" ? -1 : 1;
      if (va > vb) return sortConfig.direction === "asc" ? 1 : -1;
      return b.id - a.id;
    });

    return list;
  }, [users, search, filterMp, filterFounder, filterNewsletter, sortConfig]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const pageUsers = filteredUsers.slice((safePage - 1) * itemsPerPage, safePage * itemsPerPage);

  return (
    <div className={style.container}>
      <div className={style.headerRow}>
        <div>
          <h2 className={style.title}>Auditoría de Usuarios, Master Plan y Fundadores</h2>
          {serverNow && (
            <p className={style.subtitle}>
              Hora del servidor: <strong>{serverNow}</strong> · Corte fundadores: <code>&lt; 2026-10-02 00:00:00</code>
            </p>
          )}
        </div>
        <div className={style.headerActions}>
          <button
            type="button"
            className={style.btnRefresh}
            onClick={fetchUsers}
            disabled={loading || actionLoading}
          >
            {loading ? "Cargando..." : "🔄 Actualizar"}
          </button>
        </div>
      </div>

      {error && <div className={style.alertError}>❌ {error}</div>}
      {statusMsg && <div className={style.alertSuccess}>✅ {statusMsg}</div>}

      {stats && (
        <>
          <div className={style.statsGrid}>
            <button
              type="button"
              className={style.statCard}
              onClick={() => { setFilterMp("todos"); setFilterFounder("todos"); setFilterNewsletter("todos"); setCurrentPage(1); }}
            >
              <span className={style.statLabel}>Total Usuarios</span>
              <strong className={style.statValue}>{stats.total_usuarios}</strong>
            </button>

            <button
              type="button"
              className={style.statCard}
              onClick={() => { setFilterNewsletter("1"); setFilterMp("todos"); setFilterFounder("todos"); setCurrentPage(1); }}
            >
              <span className={style.statLabel}>Newsletter = 1</span>
              <strong className={`${style.statValue} ${style.textBlue}`}>{stats.con_newsletter}</strong>
              <span className={style.statSub}>Sin newsletter: {stats.sin_newsletter}</span>
            </button>

            <button
              type="button"
              className={style.statCard}
              onClick={() => { setFilterMp("activo"); setCurrentPage(1); }}
            >
              <span className={style.statLabel}>Master Plan Activos</span>
              <strong className={`${style.statValue} ${style.textGreen}`}>{stats.mp_activos}</strong>
            </button>

            <button
              type="button"
              className={`${style.statCard} ${stats.mp_inconsistentes > 0 ? style.statCardDanger : ""}`}
              onClick={() => { setFilterMp("inconsistente"); setCurrentPage(1); }}
            >
              <span className={style.statLabel}>🔴 Vencidos con MP = 1</span>
              <strong className={`${style.statValue} ${stats.mp_inconsistentes > 0 ? style.textRed : style.textGreen}`}>
                {stats.mp_inconsistentes}
              </strong>
              <span className={style.statSub}>Deberían tener master_plan = 0</span>
            </button>

            <button
              type="button"
              className={style.statCard}
              onClick={() => { setFilterFounder("si"); setCurrentPage(1); }}
            >
              <span className={style.statLabel}>⭐ Fundadores (isFounder=1)</span>
              <strong className={`${style.statValue} ${style.textGold}`}>{stats.fundadores_col}</strong>
              <span className={style.statSub}>
                Por fecha: {stats.fundadores_por_fecha} · Con NL: {stats.fundadores_con_newsletter}
              </span>
            </button>
          </div>

          {(stats.mp_inconsistentes > 0 || stats.fundadores_sin_flag > 0 || !stats.has_is_founder_col) && (
            <div className={style.fixBar}>
              {stats.mp_inconsistentes > 0 && (
                <button
                  type="button"
                  className={style.btnDanger}
                  disabled={actionLoading}
                  onClick={() =>
                    runPostAction(
                      { action: "fix_expired_mp" },
                      `Se cambiará master_plan = 0 a los ${stats.mp_inconsistentes} usuarios cuya fecha de expiración ya venció. ¿Continuar?`
                    )
                  }
                >
                  🛠️ Pasar {stats.mp_inconsistentes} vencidos a master_plan = 0
                </button>
              )}

              {(stats.fundadores_sin_flag > 0 || !stats.has_is_founder_col) && (
                <button
                  type="button"
                  className={style.btnGold}
                  disabled={actionLoading}
                  onClick={() =>
                    runPostAction(
                      { action: "sync_founders" },
                      `Esto marcará isFounder = 1 a todos los usuarios con first_time_master_plan < 2026-10-02 (${stats.fundadores_por_fecha} usuarios). ¿Continuar?`
                    )
                  }
                >
                  ⭐ Sincronizar isFounder ({stats.fundadores_sin_flag} pendientes)
                </button>
              )}
            </div>
          )}
        </>
      )}

      <div className={style.filtersRow}>
        <input
          type="text"
          className={style.searchInput}
          placeholder="Buscar por email, nombre, país o ID..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
        />

        <select
          className={style.selectFilter}
          value={filterMp}
          onChange={(e) => { setFilterMp(e.target.value); setCurrentPage(1); }}
        >
          <option value="todos">Master Plan: Todos</option>
          <option value="inconsistente">🔴 Vencido pero MP = 1</option>
          <option value="activo">✅ MP Activo</option>
          <option value="vencido">⏳ Ex-MP / Vencido</option>
          <option value="nunca">Nunca compró MP</option>
        </select>

        <select
          className={style.selectFilter}
          value={filterFounder}
          onChange={(e) => { setFilterFounder(e.target.value); setCurrentPage(1); }}
        >
          <option value="todos">Fundador: Todos</option>
          <option value="si">⭐ Solo Fundadores (isFounder=1)</option>
          <option value="no">No Fundadores (isFounder=0)</option>
          <option value="desincronizado">⚠️ Por fecha sí, isFounder=0</option>
        </select>

        <select
          className={style.selectFilter}
          value={filterNewsletter}
          onChange={(e) => { setFilterNewsletter(e.target.value); setCurrentPage(1); }}
        >
          <option value="todos">Newsletter: Todos</option>
          <option value="1">Suscrito (newsletter = 1)</option>
          <option value="0">No suscrito (0 / NULL)</option>
        </select>
      </div>

      <div className={style.resultsBar}>
        <span>
          Mostrando <strong>{pageUsers.length}</strong> de <strong>{filteredUsers.length}</strong> usuarios filtrados
        </span>
        <div className={style.pagination}>
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
          >
            ◀ Anterior
          </button>
          <span>
            Página {safePage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
          >
            Siguiente ▶
          </button>
        </div>
      </div>

      <div className={style.tableWrapper}>
        <table className={style.table}>
          <thead>
            <tr>
              <th onClick={() => handleSort("id")}>ID</th>
              <th onClick={() => handleSort("email")}>Usuario</th>
              <th onClick={() => handleSort("pais")}>País</th>
              <th onClick={() => handleSort("newsletter")}>Newsletter</th>
              <th onClick={() => handleSort("is_inconsistent")}>Estado Master Plan</th>
              <th onClick={() => handleSort("first_time_master_plan")}>1ª Compra MP</th>
              <th onClick={() => handleSort("last_time_buy_master_plan")}>Última Compra</th>
              <th onClick={() => handleSort("master_plan_expiration_date")}>Culminación MP</th>
              <th onClick={() => handleSort("isFounder")}>Fundador</th>
              <th onClick={() => handleSort("last_founder_email_sent_date")}>Últ. Correo Fundador</th>
            </tr>
          </thead>
          <tbody>
            {pageUsers.length === 0 ? (
              <tr>
                <td colSpan={10} className={style.emptyCell}>
                  {loading ? "Cargando usuarios..." : "No se encontraron usuarios con esos filtros."}
                </td>
              </tr>
            ) : (
              pageUsers.map((u) => (
                <tr key={u.id} className={u.is_inconsistent ? style.rowDanger : ""}>
                  <td>{u.id}</td>
                  <td>
                    <div className={style.userCell}>
                      <strong>{u.email}</strong>
                      <span>{u.nombre || "Sin nombre"}</span>
                    </div>
                  </td>
                  <td>{u.pais || "—"}</td>
                  <td>
                    <span className={`${style.badge} ${u.newsletter === 1 ? style.badgeBlue : style.badgeMuted}`}>
                      {u.newsletter === 1 ? "Sí (1)" : `No (${u.newsletter ?? "NULL"})`}
                    </span>
                  </td>
                  <td>
                    {u.is_inconsistent ? (
                      <span className={`${style.badge} ${style.badgeDanger}`}>
                        🔴 MP=1 PERO VENCIDO
                      </span>
                    ) : u.is_active_mp ? (
                      <span className={`${style.badge} ${style.badgeGreen}`}>
                        ✅ Activo (MP=1)
                      </span>
                    ) : u.is_expired ? (
                      <span className={`${style.badge} ${style.badgeWarn}`}>
                        ⏳ Vencido (MP=0)
                      </span>
                    ) : (
                      <span className={`${style.badge} ${style.badgeMuted}`}>
                        Inactivo (0)
                      </span>
                    )}
                  </td>
                  <td className={style.dateCell}>{formatFecha(u.first_time_master_plan)}</td>
                  <td className={style.dateCell}>{formatFecha(u.last_time_buy_master_plan)}</td>
                  <td className={`${style.dateCell} ${u.is_inconsistent ? style.textRedBold : ""}`}>
                    {formatFecha(u.master_plan_expiration_date)}
                  </td>
                  <td>
                    <button
                      type="button"
                      className={`${style.founderToggle} ${u.isFounder === 1 ? style.founderYes : u.is_founder_by_date ? style.founderWarn : style.founderNo}`}
                      onClick={() => handleToggleFounder(u)}
                      disabled={actionLoading}
                      title="Clic para alternar isFounder en la BD"
                    >
                      {u.isFounder === 1
                        ? "⭐ SÍ (1)"
                        : u.is_founder_by_date
                        ? "⚠️ Fecha sí / Col 0"
                        : "No (0)"}
                    </button>
                  </td>
                  <td className={style.dateCell}>{formatFecha(u.last_founder_email_sent_date)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default AdminUsuarios;
