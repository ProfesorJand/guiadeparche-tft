import React, { useState, useRef, useEffect } from 'react';
import { useStore } from '@nanostores/react';
import { $user, setUser, $hasMasterPlan } from '../../stores/auth';
import { usePermission } from '@stores/permissions';
import styles from './UserMenu.module.css';
import btnStyles from '../TFT/RegistrarseBTN.module.css';
import StreamerOnlineLight from './StreamerOnlineLight.jsx';

const UserMenu = () => {
  const user = useStore($user);
  const hasMasterPlan = useStore($hasMasterPlan);
  const canAccessMpApp = usePermission('page.master_plan_app');
  const hasMpAccess = hasMasterPlan || canAccessMpApp;
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const getMasterPlanBtn = (isMobile) => {
    let content = <>Accede al <br/> Master Plan</>;
    let link = user && hasMpAccess ? "/tft/master-plan/app" : "/tft/master-plan";

    return (
      <a 
        href={link} 
        className={styles.master_plan_btn} 
      >
        {content}
      </a>
    );
  };

  if (!user) {
    return (
      <div className={styles.user_menu_container}>
        <div className={styles.hide_on_mobile}>
          <StreamerOnlineLight />
        </div>
        {getMasterPlanBtn(false)}
        <a href="/login" className={styles.login_link}>
          <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
            <circle cx="12" cy="7" r="4"></circle>
          </svg>
          <span>Ingresar</span>
        </a>
      </div>
    );
  }

  const toggleMenu = () => setIsOpen(!isOpen);

  return (
    <div className={styles.user_menu_container}>
      <div className={styles.hide_on_mobile}>
        <StreamerOnlineLight />
      </div>
      {getMasterPlanBtn(false)}
      <div 
        className={styles.user_profile} 
        ref={menuRef}
        onMouseEnter={() => setIsOpen(true)}
        onMouseLeave={() => setIsOpen(false)}
      >
      <div className={styles.avatar} onClick={toggleMenu}>
        {user.picture ? (
          <img src={user.picture} alt={user.name} />
        ) : (
          <div className={styles.initials}>{user.name?.charAt(0) || user.email?.charAt(0)}</div>
        )}
      </div>
      <div className={`${styles.dropdown} ${isOpen ? styles.show : ''}`}>
        <div className={styles.user_info}>
          <div className={styles.name}>{user.name}</div>
          <div className={styles.email}>{user.email}</div>
        </div>
        <div className={styles.hr} />
        <button onClick={() => window.location.href = "/perfil"} className={styles.btn}>Mi Perfil</button>
        <button
          onClick={() => {
            setUser(null);
            if (typeof window !== 'undefined' && (window.location.pathname.startsWith('/perfil') || window.location.pathname.startsWith('/admin'))) {
              window.location.href = '/login';
            }
          }}
          className={styles.btn + " " + styles.logout_btn}
        >
          Cerrar Sesión
        </button>
      </div>
    </div>
    </div>
  );
};

export const MasterPlanMobileMenu = () => {
  const user = useStore($user);
  const hasMasterPlan = useStore($hasMasterPlan);
  const canAccessMpApp = usePermission('page.master_plan_app');

  let link = "/tft/master-plan";
  if (user && (hasMasterPlan || canAccessMpApp)) {
    link = "/tft/master-plan/app";
  }

  // Estilos pensados para mezclarse bien con el menú lateral móvil
  return (
    <>
      <a 
        href={link} 
        className={styles.mobile_menu_item}
        style={{ 
          display: 'block', 
          padding: '18px 25px', 
          color: '#00d4ff', 
          fontWeight: 'bold', 
          textDecoration: 'none', 
          borderBottom: '1px solid rgba(255,255,255,0.05)',
          fontSize: '1.1rem'
        }}
      >
        👑 Accede al Master Plan
      </a>
    </>
  );
};

export default UserMenu;
