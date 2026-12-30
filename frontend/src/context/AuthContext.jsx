import React, { createContext, useContext, useEffect, useState } from 'react'
import api from '../api/axios'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem('user')
    return raw ? JSON.parse(raw) : null
  })
  const [permissions, setPermissions] = useState(null)
  const [permissionsLoaded, setPermissionsLoaded] = useState(false)

  const loadPermissions = async () => {
    try {
      const { data } = await api.get('/my-permissions/')
      setPermissions(data)
    } finally {
      setPermissionsLoaded(true)
    }
  }

  // Permissions aren't persisted to localStorage (they can change any time an admin
  // edits the matrix), so re-fetch them whenever there's a logged-in user — both on
  // a fresh login and on a page refresh where `user` was restored from storage.
  useEffect(() => {
    if (user) loadPermissions()
    else setPermissionsLoaded(true)
  }, [user])

  const login = async (username, password) => {
    const { data } = await api.post('/auth/login/', { username, password })
    localStorage.setItem('access_token', data.access)
    localStorage.setItem('refresh_token', data.refresh)
    localStorage.setItem('user', JSON.stringify(data.user))
    setUser(data.user)
    return data.user
  }

  const logout = () => {
    localStorage.clear()
    setUser(null)
    setPermissions(null)
  }

  // Admins always pass, regardless of what the matrix says (matches the backend's
  // own bypass), so an admin is never locked out by their own misconfiguration.
  const can = (module, action = 'view') => {
    if (user?.role === 'admin') return true
    if (!permissions) return false
    return !!permissions[module]?.[`can_${action}`]
  }

  return (
    <AuthContext.Provider value={{ user, login, logout, permissions, permissionsLoaded, can }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}