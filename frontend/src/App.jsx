import React from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import Layout from './components/Layout'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Transactions from './pages/Transactions'
import Products from './pages/Products'
import Inventory from './pages/Inventory'
import Staff from './pages/Staff'
import Settings from './pages/Settings'

function RequireAuth({ children }) {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  return children
}

function RequireModule({ module, children }) {
  const { can, permissionsLoaded } = useAuth()
  if (!permissionsLoaded) return null
  if (!can(module, 'view')) {
    return (
      <div style={{ padding: '64px 24px', textAlign: 'center' }}>
        <h2 style={{ color: '#2B3467', fontSize: 18, margin: '0 0 8px' }}>Access restricted</h2>
        <p style={{ color: '#8a8fa3', fontSize: 14, margin: 0 }}>
          You don't have permission to view this page. Ask an admin to grant access if you need it.
        </p>
      </div>
    )
  }
  return children
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        path="/"
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route index element={<RequireModule module="dashboard"><Dashboard /></RequireModule>} />
        <Route path="transactions" element={<RequireModule module="transaction"><Transactions /></RequireModule>} />
        <Route path="products" element={<RequireModule module="product"><Products /></RequireModule>} />
        <Route path="inventory" element={<RequireModule module="inventory"><Inventory /></RequireModule>} />
        <Route path="staff" element={<RequireModule module="staff"><Staff /></RequireModule>} />
        <Route path="settings" element={<RequireModule module="settings"><Settings /></RequireModule>} />
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  )
}