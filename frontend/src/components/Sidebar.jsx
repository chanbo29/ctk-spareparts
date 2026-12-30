import React from 'react'
import { NavLink } from 'react-router-dom'
import { LayoutGrid, ArrowLeftRight, Package, Database, Users, Settings as SettingsIcon, ChevronLeft, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

const menu = [
  { to: '/', label: 'Dashboard', icon: LayoutGrid, end: true, module: 'dashboard' },
  { to: '/transactions', label: 'Transaction', icon: ArrowLeftRight, module: 'transaction' },
  { to: '/products', label: 'Product', icon: Package, module: 'product' },
  { to: '/inventory', label: 'Inventory', icon: Database, module: 'inventory' },
]

const management = [
  { to: '/staff', label: 'Staff', icon: Users, module: 'staff' },
  { to: '/settings', label: 'Settings', icon: SettingsIcon, module: 'settings' },
]

export default function Sidebar({ collapsed, onToggle, mobileOpen, onMobileClose }) {
  const { can, permissionsLoaded } = useAuth()
  // Don't render anything (permission-wise) until we actually know what the user
  // can see — otherwise every link would flash visible for a moment on load, only
  // to disappear once permissions arrive.
  const visibleMenu = permissionsLoaded ? menu.filter((m) => can(m.module, 'view')) : []
  const visibleManagement = permissionsLoaded ? management.filter((m) => can(m.module, 'view')) : []
  return (
    <>
      <style>{`
:root {
  --orange: #EA6C1F;
  --orange-light: #FFF1E6;
  --navy: #2B3467;
  --border: #ECEEF3;
  --bg: #F7F8FB;
  --green: #2ecc71;
  --red: #E74C3C;
}
* { box-sizing: border-box; }
body { margin: 0; font-family: 'Segoe UI', Roboto, 'Kantumruy Pro', 'Noto Sans Khmer', Helvetica, Arial, sans-serif; background: var(--bg); color: #1e2233; }

@keyframes sidebarIn { from { opacity: 0; transform: translateX(-8px); } to { opacity: 1; transform: translateX(0); } }
@keyframes itemIn { from { opacity: 0; transform: translateX(-6px); } to { opacity: 1; transform: translateX(0); } }

.sidebar {
  width: 188px;
  background: #fff;
  border-right: 1px solid var(--border);
  padding: 56px 12px 18px;
  position: relative;
  transition: width .32s cubic-bezier(.4, 0, .2, 1);
  animation: sidebarIn .3s ease-out;
  overflow: hidden;
  will-change: width;
  flex-shrink: 0;
}
.sidebar.collapsed { width: 64px; }

.sidebar-toggle {
  position: absolute; top: 12px; right: 12px; width: 32px; height: 32px; border-radius: 10px;
  background: #FFF3EB; border: 1px solid #FBD9C2; display: flex; align-items: center; justify-content: center;
  cursor: pointer; color: var(--orange); z-index: 5;
  transition: background .18s ease, color .18s ease, border-color .18s ease, transform .18s ease, box-shadow .18s ease, right .32s cubic-bezier(.4, 0, .2, 1);
}
.sidebar.collapsed .sidebar-toggle { right: 16px; }
.sidebar-toggle:hover { background: var(--orange); color: #fff; border-color: var(--orange); box-shadow: 0 4px 12px rgba(234,108,31,.35); }
.sidebar-toggle:active { transform: scale(0.92); }
.sidebar-toggle svg { transition: transform .35s cubic-bezier(.4, 0, .2, 1); }

.sidebar-label {
  font-size: 9.5px; letter-spacing: 1px; color: #b5b9c9; font-weight: 700;
  margin: 16px 8px 7px; white-space: nowrap; overflow: hidden;
  max-height: 20px; opacity: 1;
  transition: opacity .18s ease, max-height .22s ease, margin .22s ease;
}
.sidebar.collapsed .sidebar-label { opacity: 0; max-height: 0; margin: 0; }

.sidebar-section nav { display: flex; flex-direction: column; gap: 2px; }

.nav-item {
  display: flex; align-items: center; gap: 11px; padding: 9px 11px; border-radius: 9px;
  color: #4a4f6a; text-decoration: none; font-size: 13.5px; font-weight: 500;
  transition: background .18s ease, color .18s ease, transform .12s ease, padding .32s cubic-bezier(.4, 0, .2, 1);
  animation: itemIn .3s ease-out backwards;
  position: relative;
}
.sidebar-section:nth-child(1) nav .nav-item:nth-child(1) { animation-delay: .02s; }
.sidebar-section:nth-child(1) nav .nav-item:nth-child(2) { animation-delay: .05s; }
.sidebar-section:nth-child(1) nav .nav-item:nth-child(3) { animation-delay: .08s; }
.sidebar-section:nth-child(1) nav .nav-item:nth-child(4) { animation-delay: .11s; }
.sidebar-section:nth-child(2) nav .nav-item:nth-child(1) { animation-delay: .14s; }
.sidebar-section:nth-child(2) nav .nav-item:nth-child(2) { animation-delay: .17s; }

.nav-item svg { flex-shrink: 0; transition: transform .18s cubic-bezier(.34, 1.56, .64, 1); }
.nav-item:hover svg { transform: scale(1.12); }
.nav-item:hover { background: var(--orange-light); color: var(--orange); transform: translateX(2px); }
.nav-item:active { transform: translateX(2px) scale(.97); }
.nav-item.active { background: var(--orange); color: #fff; box-shadow: 0 4px 12px rgba(234,108,31,.25); }
.nav-item.active:hover { transform: none; }
.sidebar.collapsed .nav-item { justify-content: center; padding: 9px; }
.sidebar.collapsed .nav-item:hover { transform: scale(1.06); }

.nav-item span {
  white-space: nowrap; overflow: hidden; opacity: 1; max-width: 140px;
  transition: opacity .16s ease, max-width .28s cubic-bezier(.4, 0, .2, 1);
}
.sidebar.collapsed .nav-item span { opacity: 0; max-width: 0; }

.sidebar-mobile-close { display: none; }

@media (max-width: 768px) {
  .sidebar {
    position: fixed; top: 0; left: 0; height: 100vh; z-index: 260;
    width: 240px !important; transform: translateX(-100%);
    transition: transform .28s cubic-bezier(.4, 0, .2, 1);
    box-shadow: 0 0 24px rgba(0,0,0,.12);
  }
  .sidebar.mobile-open { transform: translateX(0); }
  .sidebar-toggle { display: none; }
  .sidebar { padding-top: 18px; }
  .sidebar-mobile-close {
    display: flex; align-items: center; justify-content: center; margin-bottom: 8px;
    width: 30px; height: 30px; border-radius: 8px; border: 1px solid var(--border); background: #fff;
    color: #9aa0b4; cursor: pointer;
  }
  .sidebar.collapsed .nav-item span { opacity: 1; max-width: 140px; }
  .sidebar.collapsed .sidebar-label { opacity: 1; max-height: 20px; margin: 16px 8px 7px; }
  .sidebar.collapsed .nav-item { justify-content: flex-start; padding: 9px 11px; }
}
      `}</style>
      <aside className={`sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}>
        <button className="sidebar-mobile-close" onClick={onMobileClose} aria-label="Close menu">
          <X size={16} />
        </button>
        <button className="sidebar-toggle" onClick={onToggle} aria-label="Toggle sidebar" title={collapsed ? 'Open sidebar' : 'Close sidebar'}>
          <ChevronLeft size={18} style={{ transform: collapsed ? 'rotate(180deg)' : 'none' }} />
        </button>

        <div className="sidebar-section">
          <div className="sidebar-label">MENU</div>
          <nav>
            {visibleMenu.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <Icon size={17} />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        {visibleManagement.length > 0 && (
          <div className="sidebar-section">
            <div className="sidebar-label">MANAGEMENT</div>
            <nav>
              {visibleManagement.map(({ to, label, icon: Icon }) => (
                <NavLink key={to} to={to} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                  <Icon size={17} />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
          </div>
        )}
      </aside>
    </>
  )
}
