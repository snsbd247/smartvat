import axios from 'axios'

// Default to the API under the app's base path (e.g. "/irlvat/api").
const defaultBaseUrl = `${import.meta.env.BASE_URL.replace(/\/+$/, '')}/api`

// The auth token lives only in an httpOnly cookie set by the server, so page
// scripts can never read it. localStorage keeps just a non-secret "signed in"
// hint (to skip the login screen on reload) and the active company id.
export const SESSION_KEY = 'erp_signed_in'
export const COMPANY_KEY = 'erp_company'

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? defaultBaseUrl,
  // The server honours the auth cookie only with this header (CSRF guard).
  headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
  withCredentials: true,
})

api.interceptors.request.use((config) => {
  try {
    const company = localStorage.getItem(COMPANY_KEY)
    if (company) config.headers['X-Company-Id'] = company
  } catch {
    /* localStorage may be unavailable (private mode) */
  }
  return config
})

// On an expired/invalid session, drop the hint and bounce to the login screen.
api.interceptors.response.use(
  (res) => res,
  (error) => {
    const status = error?.response?.status
    const isLoginCall = String(error?.config?.url ?? '').includes('/auth/login')
    if (status === 401 && !isLoginCall) {
      sessionStore.clear()
      const base = import.meta.env.BASE_URL.replace(/\/+$/, '')
      if (!window.location.pathname.endsWith('/login')) {
        window.location.assign(`${base}/login`)
      }
    }
    return Promise.reject(error)
  },
)

// ---- types ----
export interface Company {
  id: number
  code: string
  name: string
  is_default?: boolean
}
export interface LoginResponse {
  user: { id: number; name: string; email: string; username: string | null }
  companies: Company[]
}
export interface Executive {
  revenue: string
  expense: string
  net_profit: string
  receivables: string
  payables: string
  vds_payable: string
  stock_value: string
  cash_bank: string
  pending_approvals: number
  vat_unmapped: number
}

// ---- auth ----
export type LoginResult = LoginResponse | { two_factor_required: true }
export async function login(loginId: string, password: string, code?: string): Promise<LoginResult> {
  const { data } = await api.post<LoginResult>('/auth/login', {
    login: loginId,
    password,
    ...(code ? { code } : {}),
  })
  return data
}

export async function logout(): Promise<void> {
  try {
    await api.post('/auth/logout')
  } catch {
    /* ignore — the session hint is cleared locally regardless */
  }
}

export interface Me {
  id: number
  name: string
  email: string
  username: string | null
  roles: string[]
  permissions: string[]
}

export async function fetchMe(): Promise<Me> {
  const { data } = await api.get<Me>('/auth/me')
  return data
}

export async function fetchCompanies(): Promise<Company[]> {
  const { data } = await api.get<{ data: Company[] }>('/companies')
  // CompanyResource collection is wrapped in { data: [...] }
  return (data as unknown as { data: Company[] }).data ?? (data as unknown as Company[])
}

export async function fetchModules(): Promise<string[]> {
  const { data } = await api.get<{ modules: string[] }>('/company/modules')
  return data.modules
}

export async function fetchExecutive(): Promise<Executive> {
  const { data } = await api.get<Executive>('/mis/executive')
  return data
}

export interface DashboardData {
  business_type: 'manufacturing' | 'trading' | 'service'
  kpis: Executive & {
    total_sales: string
    local_sales: string
    export_sales: string
    total_purchase: string
    local_purchase: string
    import_purchase: string
    production_output: string
  }
  sales_purchase_trend: { month: string; sales: string; purchase: string }[]
  production_output: { product: string; qty: string }[]
  inventory_top: { item: string; value: string; pct: string }[]
  sales_by_category: { category: string; amount: string; pct: string }[]
  top_customers: { name: string; type: string; amount: string }[]
  recent_transactions: { date: string; type: string; doc_no: string; amount: string; status: string }[]
  pending_approvals: { type: string; id: number; number: string; amount: string | null }[]
}

export async function fetchDashboard(): Promise<DashboardData> {
  const { data } = await api.get<DashboardData>('/mis/dashboard')
  return data
}

// session helpers (no secrets: the token itself is in an httpOnly cookie)
export const sessionStore = {
  isSignedIn: () => {
    try {
      return localStorage.getItem(SESSION_KEY) === '1'
    } catch {
      return false
    }
  },
  markSignedIn: (companyId?: number) => {
    try {
      localStorage.setItem(SESSION_KEY, '1')
      if (companyId != null) localStorage.setItem(COMPANY_KEY, String(companyId))
    } catch {
      /* ignore */
    }
  },
  setCompany: (companyId: number) => {
    try {
      localStorage.setItem(COMPANY_KEY, String(companyId))
    } catch {
      /* ignore */
    }
  },
  getCompany: () => {
    try {
      return localStorage.getItem(COMPANY_KEY)
    } catch {
      return null
    }
  },
  clear: () => {
    try {
      localStorage.removeItem(SESSION_KEY)
      localStorage.removeItem(COMPANY_KEY)
      localStorage.removeItem('erp_token') // left by older versions
    } catch {
      /* ignore */
    }
  },
}
