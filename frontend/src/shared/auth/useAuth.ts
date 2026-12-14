import { createContext, useContext } from 'react'
import type { Company } from '../lib/api'

export interface AuthUser {
  id: number
  name: string
  email: string
  username: string | null
}

export interface AuthState {
  isAuthenticated: boolean
  user: AuthUser | null
  companies: Company[]
  companyId: number | null
  login: (loginId: string, password: string, code?: string) => Promise<{ twoFactorRequired: boolean }>
  logout: () => Promise<void>
  setCompany: (companyId: number) => void
}

export const AuthContext = createContext<AuthState | undefined>(undefined)

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
