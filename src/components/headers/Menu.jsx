import style from "./Menu.module.css";
import { useEffect, useState } from "react";

const SubmenuList = ({ items, currentPath, fullPath, level = 2, isMobile = false, isOpen = false, parentLink = "", parentNombre = "" }) => {
  if (!items || items.length === 0) return null;

  return (
    <ul
      className={[
        style.submenu,
        level > 1 && !isMobile ? style.scrollableSubmenu : "",
        isMobile ? style.mobileSubmenu : "",
        isMobile && isOpen ? style.mobileSubmenuOpen : "",
      ]
        .join(" ")
        .trim()}
    >
      {isMobile && parentLink && parentNombre && (
        <li className={style.submenuLi}>
          <a
            className={[style.submenuItem, style.mobileParentLink, fullPath === parentLink ? style.active : ""].join(" ")}
            href={parentLink}
          >
            Ver {parentNombre}
          </a>
        </li>
      )}
      {items.map((item, index) => (
        <li key={index} className={style.submenuLi}>
          <a
            className={[style.submenuItem, fullPath === item.link ? style.active : ""].join(" ")}
            href={item.link}
          >
            {item.nombre}
            {item.submenus && item.submenus.length > 0 && <span className={style.arrow}>▶</span>}
          </a>
          <SubmenuList
            items={item.submenus}
            currentPath={currentPath}
            fullPath={fullPath}
            level={level + 1}
            isMobile={isMobile}
            isOpen={isOpen}
          />
        </li>
      ))}
    </ul>
  );
};

const Menu = ({ link, linkPrincipal, nombre, submenus = [], img = "", onlyAdmin = false, isMobile = false }) => {
  const [currentPath, setCurrentPath] = useState("");
  const [fullPath, setFullPath] = useState("");
  const [admin, setAdmin] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const hasSubmenus = Array.isArray(submenus) && submenus.length > 0;

  useEffect(() => {
    setCurrentPath(window.location.pathname.split("/")[1]);
    setFullPath(window.location.pathname);
    const user = localStorage.getItem("user") || "";
    setAdmin(!!user);
  }, []);

  if (!admin && onlyAdmin) {
    return null;
  }

  const handleMobileToggle = (e) => {
    if (isMobile && hasSubmenus) {
      e.preventDefault();
      e.stopPropagation();
      setMobileOpen((prev) => !prev);
    }
  };

  return (
    <div className={`${style.menuContainer} ${isMobile ? style.menuContainerMobile : ""}`}>
      <a
        className={[
          style.menuItem,
          currentPath === linkPrincipal ? style.active : "",
          img ? style.menuImgContainer : "",
          isMobile ? style.menuItemMobile : "",
        ]
          .join(" ")
          .trim()}
        href={link}
        target="_self"
        onClick={handleMobileToggle}
        aria-expanded={isMobile && hasSubmenus ? mobileOpen : undefined}
      >
        {img ? <img src={img} alt={nombre} className={style.menuImg} /> : nombre}
        {hasSubmenus && (
          <span className={`${style.caret} ${mobileOpen ? style.caretOpen : ""}`}>▾</span>
        )}
      </a>

      <SubmenuList
        items={submenus}
        currentPath={currentPath}
        fullPath={fullPath}
        isMobile={isMobile}
        isOpen={mobileOpen}
        parentLink={link}
        parentNombre={nombre}
      />
    </div>
  );
};

export default Menu;