import React from 'react'
import { useHeaderContext } from '../context/HeaderContext'

/**
 * Per-page title/subtitle/actions bar, rendered once by Layout inside the
 * content column. Pages register their content via usePageHeader().
 */
export default function Header() {
  const { header } = useHeaderContext()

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
.topbar { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 22px; flex-wrap: wrap; gap: 12px; }
.topbar h1 { margin: 0; font-size: 24px; color: var(--navy); }
.topbar-sub { margin: 4px 0 0; color: #8a8fa3; font-size: 13.5px; }
.topbar-right { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
      `}</style>
      <header className="topbar">
        <div>
          <h1>{header.title}</h1>
          {header.subtitle && <p className="topbar-sub">{header.subtitle}</p>}
        </div>
        <div className="topbar-right">
          {header.actions}
        </div>
      </header>
    </>
  )
}
