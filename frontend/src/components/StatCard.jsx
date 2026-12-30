import React from 'react'

export default function StatCard({ label, value, icon: Icon, tone = 'orange' }) {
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
.stat-card {
  background: #fff; border: 1px solid var(--border); border-radius: 16px; padding: 20px 22px;
  display: flex; align-items: center; justify-content: space-between;
}
.stat-label { color: #8a8fa3; font-size: 13.5px; margin-bottom: 8px; }
.stat-value { font-size: 28px; font-weight: 800; color: var(--navy); }
.stat-icon { width: 46px; height: 46px; border-radius: 12px; display: flex; align-items: center; justify-content: center; }
.stat-icon.orange { background: var(--orange); color: #fff; }
.stat-icon.orange-outline { background: #fff; border: 2px solid var(--orange); color: var(--orange); }
      `}</style>
      <div className="stat-card">
        <div>
          <div className="stat-label">{label}</div>
          <div className="stat-value">{value}</div>
        </div>
        <div className={`stat-icon ${tone}`}>
          <Icon size={22} />
        </div>
      </div>
    </>
  )
}
