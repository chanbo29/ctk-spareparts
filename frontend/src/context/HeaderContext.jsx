import React, { createContext, useContext, useState, useCallback, useEffect, useMemo } from 'react'

const HeaderContext = createContext(null)

export function HeaderProvider({ children }) {
  const [header, setHeaderState] = useState({ title: '', subtitle: '', actions: null })

  const setHeader = useCallback((next) => {
    setHeaderState((prev) => ({ ...prev, ...next }))
  }, [])

  // Without this, {header, setHeader} is a brand-new object on every render of
  // HeaderProvider — including renders caused by unrelated ancestor state changes
  // (e.g. the sidebar's collapsed toggle) — which would force every consumer of
  // this context (including every page's usePageHeader call) to re-render too.
  const value = useMemo(() => ({ header, setHeader }), [header, setHeader])

  return (
    <HeaderContext.Provider value={value}>
      {children}
    </HeaderContext.Provider>
  )
}

export function useHeaderContext() {
  return useContext(HeaderContext)
}

/**
 * Call from any page to register its title/subtitle/right-side actions
 * with the shared Header. Re-registers whenever the deps you pass change.
 */
export function usePageHeader({ title, subtitle, actions }, deps = []) {
  const { setHeader } = useHeaderContext()
  useEffect(() => {
    setHeader({ title, subtitle, actions })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}