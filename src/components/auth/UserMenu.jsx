import { useStore } from "@nanostores/react";
import { $admin, $superAdmin, $user, $activeTab, setActiveTab } from "@stores/auth";
import ProfileSummary from "@components/auth/ProfileSummary";
import Menu from "@components/auth/Menu";
import styles from "@components/auth/PerfilUsuario.module.css";

const UserMenu = () => {
  const user = useStore($user);
  const admin = useStore($admin);
  const superAdmin = useStore($superAdmin);
  const activeTab = useStore($activeTab);

  if (!user) return null;

  return (
    <aside className={styles.sidebar}>
      <ProfileSummary user={user} styles={styles} />
      <Menu
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        styles={styles}
        admin={admin || superAdmin}
        user={user}
      />
    </aside>
  );
};

export default UserMenu;
