import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { User, Lock, Eye, EyeOff, AlertTriangle, Loader2 } from 'lucide-react'
import ctkLogo from '../assets/ctk.jpg'

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(username, password)
      navigate('/')
    } catch (err) {
      setError('Invalid username or password.')
    } finally {
      setLoading(false)
    }
  }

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

.login-screen { min-height: 100vh; display: flex; }

@keyframes fadeSlideIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
@keyframes shapeFloat { 0%, 100% { transform: translate(0, 0) rotate(0deg); } 50% { transform: translate(-10px, 14px) rotate(6deg); } }

.login-brand-panel {
  flex: 1; background: linear-gradient(135deg, var(--orange), #ff9752);
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  color: #fff; padding: 48px; position: relative; overflow: hidden;
}
.login-brand-shape {
  position: absolute; border-radius: 50%; background: rgba(255,255,255,.1);
  animation: shapeFloat 8s ease-in-out infinite;
}
.login-brand-shape.s1 { width: 220px; height: 220px; top: -60px; left: -60px; }
.login-brand-shape.s2 { width: 160px; height: 160px; bottom: -40px; right: -30px; animation-delay: -3s; }
.login-brand-shape.s3 { width: 90px; height: 90px; top: 30%; right: 12%; animation-delay: -5s; }

.login-brand-logo {
  width: 84px; height: 84px; border-radius: 20px; object-fit: contain; background: #fff;
  padding: 10px; box-shadow: 0 12px 32px rgba(0,0,0,.18); margin-bottom: 22px; position: relative; z-index: 1;
  animation: fadeSlideIn .5s ease-out;
}
.login-brand-title { font-size: 26px; font-weight: 800; margin: 0 0 8px; position: relative; z-index: 1; animation: fadeSlideIn .5s ease-out .05s backwards; }
.login-brand-sub { font-size: 14.5px; opacity: .92; margin: 0; max-width: 280px; text-align: center; line-height: 1.6; position: relative; z-index: 1; animation: fadeSlideIn .5s ease-out .1s backwards; }

.login-form-panel { flex: 1; display: flex; align-items: center; justify-content: center; background: #fff; padding: 32px; }
.login-card { width: 360px; max-width: 100%; animation: fadeSlideIn .45s ease-out .1s backwards; }
.login-card-header { margin-bottom: 28px; }
.login-card-header h2 { margin: 0 0 6px; color: var(--navy); font-size: 22px; }
.login-card-header p { margin: 0; color: #9aa0b4; font-size: 13.5px; }

.field { display: flex; flex-direction: column; gap: 6px; margin-bottom: 16px; }
.field label { font-size: 12.5px; color: #6a6f87; font-weight: 600; }
.input-icon-wrap { position: relative; display: flex; align-items: center; }
.input-icon-wrap svg.leading { position: absolute; left: 12px; color: #b5b9c9; pointer-events: none; }
.input-icon-wrap input {
  width: 100%; padding: 11px 12px 11px 38px; border-radius: 10px; border: 1.5px solid var(--border);
  font-size: 14px; outline: none; transition: border-color .15s, box-shadow .15s;
}
.input-icon-wrap input:focus { border-color: var(--orange); box-shadow: 0 0 0 4px rgba(234,108,31,.12); }
.password-toggle-btn {
  position: absolute; right: 10px; border: none; background: none; color: #9aa0b4; cursor: pointer;
  display: flex; align-items: center; justify-content: center; padding: 4px; border-radius: 6px; transition: color .15s;
}
.password-toggle-btn:hover { color: var(--orange); }

.form-error {
  display: flex; align-items: flex-start; gap: 8px; background: #FDECEC; border: 1px solid #F6C6C6;
  color: #B3261E; font-size: 12.5px; padding: 10px 12px; border-radius: 10px; margin-bottom: 16px;
  animation: fadeSlideIn .25s ease-out;
}

.login-btn {
  width: 100%; display: flex; align-items: center; justify-content: center; gap: 8px;
  padding: 12px; border-radius: 10px; font-size: 14px; font-weight: 700; cursor: pointer;
  border: none; background: var(--orange); color: #fff; transition: background .15s, transform .15s;
}
.login-btn:hover:not(:disabled) { background: #d95f16; transform: translateY(-1px); }
.login-btn:active:not(:disabled) { transform: scale(.98); }
.login-btn:disabled { opacity: .75; cursor: not-allowed; }
.login-btn svg.spin { animation: spin 0.8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }

@media (max-width: 768px) {
  .login-screen { flex-direction: column; }
  .login-brand-panel { flex: 0 0 auto; padding: 28px 24px; min-height: 0; }
  .login-brand-shape { display: none; }
  .login-brand-logo { width: 52px; height: 52px; margin-bottom: 12px; }
  .login-brand-title { font-size: 19px; margin: 0; }
  .login-brand-sub { display: none; }
  .login-form-panel { flex: 1; align-items: flex-start; padding: 40px 20px; }
}
      `}</style>
      <div className="login-screen">
        <div className="login-brand-panel">
          <div className="login-brand-shape s1" />
          <div className="login-brand-shape s2" />
          <div className="login-brand-shape s3" />
          <img src={ctkLogo} alt="CTK Spare Parts" className="login-brand-logo" />
          <h1 className="login-brand-title">CTK Spare Parts</h1>
          <p className="login-brand-sub">Track stock, manage transactions, and keep your team on the same page — all in one place.</p>
        </div>

        <div className="login-form-panel">
          <form className="login-card" onSubmit={submit}>
            <div className="login-card-header">
              <h2>Welcome back</h2>
              <p>Sign in to manage inventory and staff</p>
            </div>

            <div className="field">
              <label>Username</label>
              <div className="input-icon-wrap">
                <User size={16} className="leading" />
                <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Enter your username" required autoFocus />
              </div>
            </div>

            <div className="field">
              <label>Password</label>
              <div className="input-icon-wrap">
                <Lock size={16} className="leading" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                  style={{ paddingRight: 38 }}
                />
                <button type="button" className="password-toggle-btn" onClick={() => setShowPassword((v) => !v)} tabIndex={-1}>
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {error && <div className="form-error"><AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />{error}</div>}

            <button className="login-btn" disabled={loading}>
              {loading ? (<><Loader2 size={16} className="spin" /> Signing in…</>) : 'Sign In'}
            </button>
          </form>
        </div>
      </div>
    </>
  )
}
