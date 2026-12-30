import React, { useEffect, useMemo, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Sidebar from './Sidebar'
import Header from './Header'
import TopHeader from './TopHeader'
import { HeaderProvider } from '../context/HeaderContext'

export default function Layout() {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  useEffect(() => { setMobileOpen(false) }, [location.pathname])
  // Header subscribes to HeaderContext and Outlet subscribes to router context, so each
  // still updates correctly on its own — this memoization only stops them from ALSO
  // re-rendering every time unrelated Layout state (like `collapsed`) changes.
  const header = useMemo(() => <Header />, [])
  const outlet = useMemo(() => <Outlet />, [])
  return (
    <HeaderProvider>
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
.app-root { display: flex; flex-direction: column; min-height: 100vh; }
.app-shell { display: flex; flex: 1; position: relative; }
.app-main { flex: 1; min-width: 0; padding: 26px 32px; max-width: 100%; transition: padding .32s cubic-bezier(.4, 0, .2, 1); }

.mobile-backdrop { display: none; }

@media (max-width: 768px) {
  .app-main { padding: 16px; }
  .mobile-backdrop {
    display: block; position: fixed; inset: 0; background: rgba(20,22,40,.45); z-index: 250;
    animation: backdropIn .2s ease-out;
  }
  @keyframes backdropIn { from { opacity: 0; } to { opacity: 1; } }

  /* ---- Shared mobile polish (all pages) ---- */
  html, body { overflow-x: hidden; -webkit-text-size-adjust: 100%; }
  body { -webkit-tap-highlight-color: transparent; }
  /* 16px inputs stop iOS Safari from zooming the page when a field is focused */
  input, select, textarea { font-size: 16px !important; }
  button { touch-action: manipulation; }
  /* cards must never be wider than the screen (they had min-width: 320px) */
  .panel, .table-panel { min-width: 0 !important; max-width: 100%; }
  .app-main, .app-main > * { min-width: 0; }
  .app-main { padding-bottom: max(16px, env(safe-area-inset-bottom)); }
  /* page title row: stack title and actions, let actions wrap full width */
  .topbar { flex-direction: column; align-items: stretch !important; gap: 12px; }
  .topbar h1 { font-size: 20px; }
  .topbar-right { flex-wrap: wrap; width: 100%; gap: 8px; }
  .topbar-right > button, .topbar-right > select { flex: 1 1 auto; justify-content: center; }
  /* comfortable touch targets */
  .topbar-right button, .submit-btn-v2, .cancel-btn-v2, .login-btn { min-height: 42px; }
  /* modals: fit the visible viewport (accounts for mobile browser toolbars) */
  .modal, .modal-v2, .view-modal-v3 { width: 94vw !important; max-width: 94vw !important; max-height: 90vh; max-height: 90dvh; }
  .modal-body-v2 { grid-template-columns: 1fr !important; max-height: 60dvh; }
  .modal-footer-v2 { flex-wrap: wrap; }

  /* compact stat cards: one tidy row instead of tall stacked cards */
  .stats-row { grid-template-columns: repeat(auto-fit, minmax(96px, 1fr)) !important; gap: 8px !important; margin-bottom: 12px !important; }
  .stat-card { padding: 12px 12px !important; border-radius: 12px !important; }
  .stat-card:hover { transform: none !important; }
  .stat-icon { display: none !important; }
  .stat-label { font-size: 11.5px !important; margin-bottom: 4px !important; line-height: 1.2; }
  .stat-value { font-size: 20px !important; }
  .stat-delta { display: none; }
  /* bigger tap targets */
  .mobile-menu-btn { width: 42px !important; height: 42px !important; }
  .dd-trigger { min-height: 44px !important; }
  .search-box, .search-box input { min-height: 44px; }
  .row-actions button, .data-table td.actions-col button, .data-table td.row-actions button {
    width: 40px !important; height: 40px !important; min-width: 40px; display: inline-flex; align-items: center; justify-content: center;
  }
  .row-actions, .actions-col > div { gap: 8px !important; }


  /* Export / Report dropdown: open from the button's left edge so it stays on screen */
  .export-menu { left: 0 !important; right: auto !important; min-width: 230px !important; max-width: calc(100vw - 32px); }
  .export-menu button { min-height: 44px; white-space: normal; }
  /* tighter, aligned card rows */
  .data-table td { padding-left: 0 !important; padding-right: 0 !important; padding-top: 8px !important; padding-bottom: 8px !important; }
  .data-table td.actions-col, .data-table td.row-actions { display: block !important; padding-top: 10px !important; }
  .data-table td.actions-col > div, .data-table td.row-actions { display: flex !important; width: 100%; background: transparent !important; padding: 0 !important; }
  .data-table td.actions-col button, .data-table td.row-actions button { flex: 1; width: auto !important; border: 1px solid var(--border) !important; border-radius: 10px !important; background: #fff; }
}
        `}</style>
        <div className="app-root">
          <TopHeader onMenuClick={() => setMobileOpen(true)} />
          <div className="app-shell">
            {mobileOpen && <div className="mobile-backdrop" onClick={() => setMobileOpen(false)} />}
            <Sidebar
              collapsed={collapsed}
              onToggle={() => setCollapsed((c) => !c)}
              mobileOpen={mobileOpen}
              onMobileClose={() => setMobileOpen(false)}
            />
            <main className="app-main">
              {header}
              {outlet}
            </main>
          </div>
        </div>
      </>
    </HeaderProvider>
  )
}
