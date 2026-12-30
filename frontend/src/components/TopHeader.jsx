import React, { useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { User, LogOut, ChevronDown, Mail, ShieldCheck, X, Menu, KeyRound, Eye, EyeOff } from 'lucide-react'
import api from '../api/axios'
import ctkLogo from '../assets/ctk.jpg'
import userIcon from '../assets/user-icon.png'

export default function TopHeader({ onMenuClick }) {
  const { user, logout } = useAuth()

  const [open, setOpen] = useState(false)
  const [closing, setClosing] = useState(false)
  const dropdownRef = useRef(null)

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        closeDropdown()
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const username = user?.username || 'ctk_staff'
  const roleLabel = user?.role ? user.role.charAt(0).toUpperCase() + user.role.slice(1) : 'Staff'

  const closeDropdown = () => {
    setClosing(true)
    setTimeout(() => { setOpen(false); setClosing(false) }, 140)
  }

  const toggleDropdown = () => {
    if (open) closeDropdown()
    else setOpen(true)
  }

  const handleLogout = () => { closeDropdown(); logout() }
  const [accountOpen, setAccountOpen] = useState(false)
  const handleProfile = () => { closeDropdown(); setAccountOpen(true); resetPw() }

  const [pwOpen, setPwOpen] = useState(false)
  const [pwForm, setPwForm] = useState({ current: '', next: '', confirm: '' })
  const [pwShow, setPwShow] = useState(false)
  const [pwError, setPwError] = useState('')
  const [pwMsg, setPwMsg] = useState('')
  const [pwSaving, setPwSaving] = useState(false)
  function resetPw() { setPwOpen(false); setPwForm({ current: '', next: '', confirm: '' }); setPwShow(false); setPwError(''); setPwMsg('') }
  const submitPw = async (e) => {
    e.preventDefault()
    if (pwForm.next.length < 6) return setPwError('New password must be at least 6 characters.')
    if (pwForm.next !== pwForm.confirm) return setPwError('New passwords do not match.')
    setPwSaving(true); setPwError('')
    try {
      await api.post('/auth/change-password/', { current_password: pwForm.current, new_password: pwForm.next })
      resetPw(); setPwMsg('Password changed.')
    } catch (err) {
      setPwError(err.response?.data?.detail || 'Could not change the password.')
    } finally {
      setPwSaving(false)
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
          --text: #1e2233;
          --muted: #8E94A7;
          --red: #E74C3C;
        }
        * { box-sizing: border-box; }
        body { margin: 0; font-family: 'Segoe UI', Roboto, 'Kantumruy Pro', 'Noto Sans Khmer', Helvetica, Arial, sans-serif; background: var(--bg); color: var(--text); }

        .top-header {
          height: 64px; background: #fff; border-bottom: 1px solid var(--border);
          display: flex; align-items: center; justify-content: space-between;
          padding: 0 24px; position: sticky; top: 0; z-index: 100;
        }

        .mobile-menu-btn {
          display: none; border: none; background: none; color: var(--navy); cursor: pointer;
          padding: 6px; margin-right: 4px; border-radius: 8px;
        }
        .mobile-menu-btn:hover { background: var(--bg); }

        /* BRAND */
        .brand { display: flex; align-items: center; gap: 10px; }
        .brand-logo { width: 42px; height: 42px; object-fit: contain; display: block; transition: transform .25s ease; }
        .brand:hover .brand-logo { transform: rotate(-6deg) scale(1.05); }
        .brand-text { display: flex; flex-direction: column; justify-content: center; }
        .brand-title { font-weight: 800; font-size: 15px; line-height: 1; color: var(--navy); }
        .brand-sub { margin-top: 4px; font-size: 9px; letter-spacing: 1px; color: var(--orange); font-weight: 700; }

        /* USER TRIGGER */
        .profile-wrapper { position: relative; }
        .topbar-user {
          display: flex; align-items: center; gap: 10px; padding: 5px 8px 5px 5px;
          border: none; background: transparent; cursor: pointer; border-radius: 30px;
          transition: background .2s ease, box-shadow .2s ease, transform .15s ease;
        }
        .topbar-user:hover { background: var(--orange-light); box-shadow: 0 2px 10px rgba(234,108,31,.12); }
        .topbar-user:active { transform: scale(.97); }
        .hello { text-align: right; }
        .hello-label { font-size: 11px; color: var(--muted); }
        .hello-name { font-size: 13px; font-weight: 700; color: var(--navy); }

        .avatar {
          width: 36px; height: 36px; border-radius: 50%;
          background: var(--orange-light); overflow: hidden;
          display: flex; align-items: center; justify-content: center;
          box-shadow: 0 3px 10px rgba(234,108,31,.25);
          position: relative; flex-shrink: 0;
        }
        .avatar-img { width: 100%; height: 100%; object-fit: cover; display: block; }
        .avatar-ring {
          position: absolute; inset: -3px; border-radius: 50%; border: 2px solid transparent;
          transition: border-color .2s ease;
        }
        .topbar-user:hover .avatar-ring { border-color: rgba(234,108,31,.35); }

        .arrow-chevron { color: #9aa0b4; transition: transform .3s cubic-bezier(.34,1.56,.64,1), color .2s ease; }
        .arrow-chevron.open { transform: rotate(180deg); color: var(--orange); }

        /* DROPDOWN */
        @keyframes dropdownIn {
          from { opacity: 0; transform: translateY(-10px) scale(.92); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes dropdownOut {
          from { opacity: 1; transform: translateY(0) scale(1); }
          to { opacity: 0; transform: translateY(-8px) scale(.94); }
        }
        @keyframes itemRise {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }

        .profile-dropdown {
          position: absolute; top: calc(100% + 10px); right: 0; width: 168px;
          background: #fff; border: 1px solid var(--border); border-radius: 12px;
          box-shadow: 0 12px 28px rgba(35,42,70,.12), 0 3px 10px rgba(35,42,70,.06);
          overflow: hidden; transform-origin: top right; padding: 6px;
          animation: dropdownIn .2s cubic-bezier(.34,1.56,.64,1) forwards;
        }
        .profile-dropdown.closing { animation: dropdownOut .14s ease-in forwards; }

        .dropdown-item {
          width: 100%; border: none; background: transparent; display: flex; align-items: center; gap: 10px;
          padding: 10px 10px; border-radius: 8px; cursor: pointer; text-align: left;
          font-size: 13.5px; font-weight: 500; color: var(--text);
          transition: background .15s ease;
          opacity: 0; animation: itemRise .24s ease-out forwards;
        }
        .dropdown-item svg { color: var(--muted); flex-shrink: 0; }
        .dropdown-item:nth-child(1) { animation-delay: .03s; }
        .dropdown-item:nth-child(2) { animation-delay: .07s; }
        .dropdown-item:hover { background: var(--bg); }

        @media (max-width: 600px) {
          .top-header { padding: 0 14px; }
          .brand-sub { display: none; }
          .hello { display: none; }
          .arrow-chevron { display: none; }
          .profile-dropdown { right: -4px; }
        }

        @media (max-width: 768px) {
          .mobile-menu-btn { display: flex; align-items: center; justify-content: center; }
        }

        /* ACCOUNT MODAL */
        @keyframes accountModalIn {
          from { opacity: 0; transform: scale(.94) translateY(8px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }
        .account-modal-backdrop {
          position: fixed; inset: 0; background: rgba(20,22,40,.5);
          backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
          display: flex; align-items: center; justify-content: center; z-index: 200;
        }
        .account-modal {
          background: #fff; border-radius: 18px; width: 340px; max-width: 90vw;
          padding: 28px 26px 22px; position: relative; text-align: center;
          animation: accountModalIn .18s cubic-bezier(.34,1.56,.64,1);
        }
        .account-modal-close {
          position: absolute; top: 16px; right: 16px; border: none; background: none;
          color: #9aa0b4; cursor: pointer; transition: color .15s ease;
        }
        .account-modal-close:hover { color: var(--orange); }
        .account-modal-avatar {
          width: 64px; height: 64px; border-radius: 50%; margin: 0 auto 12px; overflow: hidden;
          background: var(--orange-light);
          display: flex; align-items: center; justify-content: center;
          box-shadow: 0 6px 18px rgba(234,108,31,.22);
        }
        .account-modal-username { font-size: 16px; font-weight: 800; color: var(--navy); }
        .account-modal-role { font-size: 12px; color: var(--muted); margin-top: 2px; margin-bottom: 18px; }
        .account-modal-field {
          display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 12px;
          background: var(--bg); text-align: left; margin-bottom: 10px;
        }
        .account-modal-field:last-child { margin-bottom: 0; }
        .account-modal-field-icon {
          width: 32px; height: 32px; border-radius: 9px; background: #fff; flex-shrink: 0;
          display: flex; align-items: center; justify-content: center; color: var(--orange);
        }
        .account-modal-field-label { font-size: 10.5px; color: #9aa0b4; text-transform: uppercase; letter-spacing: .3px; }
        .acc-pw-btn { width: 100%; margin-top: 14px; padding: 10px; border: 1.5px solid var(--orange); background: #fff; color: var(--orange); border-radius: 10px; font-weight: 700; font-size: 13px; font-family: inherit; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 7px; transition: background .15s; }
        .acc-pw-btn:hover { background: #FFF1E7; }
        .acc-pw-form { margin-top: 14px; text-align: left; }
        .acc-pw-field { position: relative; margin-bottom: 8px; }
        .acc-pw-field input { width: 100%; box-sizing: border-box; padding: 10px 34px 10px 12px; border: 1px solid #E3E5EE; border-radius: 9px; font-size: 13px; font-family: inherit; outline: none; }
        .acc-pw-field input:focus { border-color: var(--orange); }
        .acc-pw-eye { position: absolute; right: 8px; top: 50%; transform: translateY(-50%); border: none; background: none; color: #9aa0b4; cursor: pointer; display: flex; padding: 4px; }
        .acc-pw-actions { display: flex; gap: 8px; margin-top: 4px; }
        .acc-pw-cancel, .acc-pw-save { flex: 1; padding: 10px; border: none; border-radius: 9px; font-weight: 700; font-size: 12.5px; font-family: inherit; cursor: pointer; }
        .acc-pw-cancel { background: #F0F1F5; color: #6a6f87; }
        .acc-pw-save { background: var(--orange); color: #fff; }
        .acc-pw-save:disabled { opacity: .6; cursor: not-allowed; }
        .acc-pw-err { background: #FDECEA; color: #C0392B; border-radius: 9px; padding: 8px 10px; font-size: 12px; font-weight: 600; margin-bottom: 8px; }
        .acc-pw-ok { background: #E7F7EE; color: #1E9E57; border-radius: 9px; padding: 8px 10px; font-size: 12.5px; font-weight: 600; margin-top: 14px; }
        .account-modal-field-value { font-size: 13.5px; font-weight: 700; color: var(--navy); word-break: break-all; }
      `}</style>

      <header className="top-header">
        <button className="mobile-menu-btn" onClick={onMenuClick} aria-label="Open menu">
          <Menu size={20} />
        </button>
        <div className="brand">
          <img src={ctkLogo} alt="CTK Spare Parts Logo" className="brand-logo" />
          <div className="brand-text">
            <div className="brand-title">CTK</div>
            <div className="brand-sub">SPARE PARTS</div>
          </div>
        </div>

        <div className="profile-wrapper" ref={dropdownRef}>
          <button className="topbar-user" onClick={toggleDropdown} aria-expanded={open}>
            <div className="hello">
              <div className="hello-label">Hello!</div>
              <div className="hello-name">{username}</div>
            </div>
            <div className="avatar">
              <img src={userIcon} alt="User" className="avatar-img" />
              <span className="avatar-ring" />
            </div>
            <ChevronDown size={14} className={`arrow-chevron ${open ? 'open' : ''}`} />
          </button>

          {open && (
            <div className={`profile-dropdown ${closing ? 'closing' : ''}`}>
              <button className="dropdown-item" onClick={handleProfile}>
                <User size={16} />
                <span>Account</span>
              </button>
              <button className="dropdown-item" onClick={handleLogout}>
                <LogOut size={16} />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {accountOpen && (
        <div className="account-modal-backdrop" onClick={() => setAccountOpen(false)}>
          <div className="account-modal" onClick={(e) => e.stopPropagation()}>
            <button className="account-modal-close" onClick={() => setAccountOpen(false)}><X size={16} /></button>
            <div className="account-modal-avatar"><img src={userIcon} alt="User" className="avatar-img" /></div>
            <div className="account-modal-username">{username}</div>
            <div className="account-modal-role">{roleLabel}</div>
            <div className="account-modal-field">
              <div className="account-modal-field-icon"><User size={14} /></div>
              <div>
                <div className="account-modal-field-label">Username</div>
                <div className="account-modal-field-value">{username}</div>
              </div>
            </div>
            <div className="account-modal-field">
              <div className="account-modal-field-icon"><ShieldCheck size={14} /></div>
              <div>
                <div className="account-modal-field-label">Role</div>
                <div className="account-modal-field-value">{roleLabel}</div>
              </div>
            </div>
            <div className="account-modal-field">
              <div className="account-modal-field-icon"><Mail size={14} /></div>
              <div>
                <div className="account-modal-field-label">Email</div>
                <div className="account-modal-field-value">{user?.email || 'No email set'}</div>
              </div>
            </div>
            {pwMsg && <div className="acc-pw-ok">{pwMsg}</div>}
            {!pwOpen ? (
              <button type="button" className="acc-pw-btn" onClick={() => { setPwOpen(true); setPwMsg('') }}>
                <KeyRound size={14} /> Change password
              </button>
            ) : (
              <form className="acc-pw-form" onSubmit={submitPw}>
                {pwError && <div className="acc-pw-err">{pwError}</div>}
                <div className="acc-pw-field">
                  <input type={pwShow ? 'text' : 'password'} placeholder="Current password" autoComplete="current-password" autoFocus
                    value={pwForm.current} onChange={(e) => setPwForm({ ...pwForm, current: e.target.value })} />
                  <button type="button" className="acc-pw-eye" onClick={() => setPwShow((v) => !v)} tabIndex={-1}>
                    {pwShow ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                <div className="acc-pw-field">
                  <input type={pwShow ? 'text' : 'password'} placeholder="New password" autoComplete="new-password"
                    value={pwForm.next} onChange={(e) => setPwForm({ ...pwForm, next: e.target.value })} />
                </div>
                <div className="acc-pw-field">
                  <input type={pwShow ? 'text' : 'password'} placeholder="Confirm new password" autoComplete="new-password"
                    value={pwForm.confirm} onChange={(e) => setPwForm({ ...pwForm, confirm: e.target.value })} />
                </div>
                <div className="acc-pw-actions">
                  <button type="button" className="acc-pw-cancel" onClick={resetPw}>Cancel</button>
                  <button type="submit" className="acc-pw-save" disabled={pwSaving}>{pwSaving ? 'Saving…' : 'Update'}</button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  )
}
