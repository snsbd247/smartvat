import { useMemo, useState, type ReactNode } from 'react'
import { AuthContext, type AuthState, type AuthUser } from './useAuth'
import {
  type Company,
  login as apiLogin,
  logout as apiLogout,
  sessionStore,
} from '../lib/api'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [signedIn, setSignedIn] = useState<boolean>(() => sessionStore.isSignedIn())
  const [user, setUser] = useState<AuthUser | null>(null)
  const [companies, setCompanies] = useState<Company[]>([])
  const [companyId, setCompanyId] = useState<number | null>(() => {
    const c = sessionStore.getCompany()
    return c ? Number(c) : null
  })

  const value = useMemo<AuthState>(
    () => ({
      isAuthenticated: signedIn,
      user,
      companies,
      companyId,
      login: async (loginId, password, code) => {
        const res = await apiLogin(loginId, password, code)
        if ('two_factor_required' in res) {
          return { twoFactorRequired: true }
        }
        const def = res.companies.find((c) => c.is_default) ?? res.companies[0]
        sessionStore.markSignedIn(def?.id)
        setSignedIn(true)
        setUser(res.user)
        setCompanies(res.companies)
        setCompanyId(def?.id ?? null)
        return { twoFactorRequired: false }
      },
      logout: async () => {
        await apiLogout()
        sessionStore.clear()
        setSignedIn(false)
        setUser(null)
        setCompanies([])
        setCompanyId(null)
      },
      setCompany: (id: number) => {
        sessionStore.setCompany(id)
        setCompanyId(id)
        // Reload so every query re-fetches under the new company context.
        window.location.reload()
      },
    }),
    [signedIn, user, companies, companyId],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
