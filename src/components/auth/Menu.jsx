import { useStore } from "@nanostores/react";
import { $superAdmin } from "@stores/auth";
import { $userPermissions } from "@stores/permissions";

const Menu = ({ activeTab, setActiveTab, styles, admin, user }) => {
  const superAdmin = useStore($superAdmin);
  const perms = useStore($userPermissions);

  const can = (permKey, fallbackBool = true) => {
    if (superAdmin || perms.has("*")) return true;
    if (permKey) return perms.has(permKey);
    return fallbackBool;
  };

  const hasAnyAdminPerm =
    superAdmin ||
    perms.has("*") ||
    perms.has("perfil.admin") ||
    Array.from(perms).some((p) => p.startsWith("admin."));

  const isStreamer =
    user?.is_streamer == 1 || user?.is_streamer === true || user?.is_streamer === "1";
  const isTwitchLinked =
    user?.twitch_linked == 1 || user?.twitch_linked === true || user?.twitch_linked === "1";

  const menus = [
    {
      name: "Mis Datos",
      icon: "",
      tab: "data",
      available: true,
      condition: can("perfil.datos", true),
    },
    {
      name: "Master Plan",
      icon: "",
      tab: "master-plan",
      available: true,
      condition: can("perfil.master_plan", true),
    },
    {
      name: "Publicidad GP",
      icon: "",
      tab: "publicidad_gp",
      available: true,
      condition:
        isTwitchLinked && (isStreamer || admin || can("perfil.publicidad_gp", false)),
    },
    {
      name: "Cuenta de Riot",
      icon: "",
      tab: "riot",
      available: can("perfil.riot", false),
      condition: true,
    },
    {
      name: "Admin",
      icon: "",
      tab: "admin",
      available: true,
      condition: admin || hasAnyAdminPerm,
    },
    {
      name: "Cerrar Sesión",
      icon: "",
      tab: "logout",
      color: "red",
      available: true,
      condition: true,
    },
  ];

  return (
    <nav className={styles.menu}>
      {menus.map((menu, index) => {
        if (!menu.condition) return null;
        return (
          <div
            key={index}
            className={`${styles.menuItem} ${activeTab === menu.tab ? styles.menuItemActive : ""} ${
              !menu.available ? styles.menuItemDisabled : ""
            }`}
            onClick={() => (menu.available || admin || superAdmin) && setActiveTab(menu.tab)}
            style={menu.color ? { color: menu.color } : undefined}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
            {menu.name} {!menu.available && " (Proximamente)"}
          </div>
        );
      })}
    </nav>
  );
};

export default Menu;
