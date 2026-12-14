import { api } from './api'

export interface Paginated<T> {
  data: T[]
  total?: number
}

export interface Product {
  id: number
  code: string
  name: string
  type: string
  base_uom: string
  costing_method: string
  status: string
}
export interface Party {
  id: number
  code: string
  name: string
  status: string
}
export interface Warehouse {
  id: number
  code: string
  name: string
}
export interface StockRow {
  product_id: number
  warehouse_id: number
  qty: string
  value: string
  avg_cost: string
}

const list = async <T>(url: string): Promise<T[]> => {
  const { data } = await api.get<Paginated<T>>(url)
  return data.data ?? (data as unknown as T[])
}

export const Products = {
  list: () => list<Product>('/products?per_page=100'),
  create: (body: Partial<Product>) => api.post('/products', body).then((r) => r.data),
}
export type ProfileLine = Record<string, string | null>
export type ProfileDoc = { id: number; number: string; date?: string | null; status?: string; lines?: ProfileLine[] } & Record<string, unknown>
export interface PartyProfile {
  party: Record<string, string | number | null>
  summary: Record<string, string> & { counts: Record<string, number> }
  [list: string]: unknown
}
export const Profiles = {
  customer: (id: number, from?: string, to?: string) =>
    api.get<PartyProfile>(`/customers/${id}/profile`, { params: { from: from || undefined, to: to || undefined } }).then((r) => r.data),
  supplier: (id: number, from?: string, to?: string) =>
    api.get<PartyProfile>(`/suppliers/${id}/profile`, { params: { from: from || undefined, to: to || undefined } }).then((r) => r.data),
}
export const Suppliers = {
  list: () => list<Party>('/suppliers?per_page=100'),
  create: (body: Partial<Party>) => api.post('/suppliers', body).then((r) => r.data),
}
export const Customers = {
  list: () => list<Party>('/customers?per_page=100'),
  create: (body: Partial<Party>) => api.post('/customers', body).then((r) => r.data),
}
export const Warehouses = {
  list: () => list<Warehouse>('/warehouses?per_page=100'),
  create: (b: Record<string, string>) => api.post('/warehouses', b).then((r) => r.data),
}

export interface Factory { id: number; code: string; name: string; address: string | null; status: string }
export const Factories = {
  list: () => list<Factory>('/factories?per_page=100'),
  create: (b: Record<string, string>) => api.post('/factories', b).then((r) => r.data),
}

export interface AppUser { id: number; name: string; email: string; username: string | null; status: string }
export const Users = {
  list: async (): Promise<AppUser[]> => {
    const { data } = await api.get<AppUser[]>('/users')
    return Array.isArray(data) ? data : (data as unknown as { data: AppUser[] }).data
  },
  create: (b: Record<string, string>) => api.post('/users', b).then((r) => r.data),
}

export interface CompanyConfig {
  primary_business_type: string | null
  business_types: string[]
  modules: { module_key: string; enabled: boolean }[]
}
export const Company = {
  config: () => api.get<CompanyConfig>('/company/config').then((r) => r.data),
  update: (b: { business_types: string[]; primary_business_type?: string; industry_template?: string }) =>
    api.put('/company/config', b).then((r) => r.data),
}

export interface BackupHealth {
  api: string
  database: string
  last_successful_backup: string | null
  last_backup_verified: boolean
  failed_last_24h: number
}
export interface BackupJob {
  id: number
  filename: string
  status: string
  verified: boolean
  size: number
  finished_at: string | null
}
export interface DriveConfig { enabled: boolean; folder_id: string | null; credentials_set: boolean }
export const Backup = {
  health: () => api.get<BackupHealth>('/backup/health').then((r) => r.data),
  jobs: () => api.get<BackupJob[]>('/backup/jobs').then((r) => r.data),
  run: () => api.post('/backup/run', {}).then((r) => r.data),
  driveConfig: () => api.get<DriveConfig>('/backup/drive-config').then((r) => r.data),
  saveDriveConfig: (b: { enabled: boolean; folder_id?: string; credentials_json?: string }) =>
    api.put('/backup/drive-config', b).then((r) => r.data),
}
export const Inventory = {
  stock: async (): Promise<StockRow[]> => {
    const { data } = await api.get<{ data: StockRow[] }>('/inventory/stock')
    return data.data
  },
  goodsReceipt: (body: {
    supplier_id: number
    warehouse_id: number
    supplier_challan_no?: string
    supplier_challan_date?: string
    reference?: string
    lines: { product_id: number; qty: number; unit_cost: number }[]
  }) => api.post('/goods-receipts', body).then((r) => r.data),
  issue: (body: { warehouse_id: number; lines: { product_id: number; qty: number }[] }) =>
    api.post('/inventory/issues', body).then((r) => r.data),
  transfer: (body: { warehouse_id: number; to_warehouse_id: number; lines: { product_id: number; qty: number }[] }) =>
    api.post('/inventory/transfers', body).then((r) => r.data),
  adjustment: (body: { warehouse_id: number; lines: { product_id: number; qty: number; unit_cost?: number }[] }) =>
    api.post('/inventory/adjustments', body).then((r) => r.data),
  ledger: (params: { product_id?: number; warehouse_id?: number }) =>
    api.get<{ data: Record<string, string>[] }>('/inventory/ledger', { params }).then((r) => r.data.data),
  physicalCount: (body: { warehouse_id: number; note?: string; lines: { product_id: number; counted_qty: number }[] }) =>
    api.post('/inventory/physical-count', body).then((r) => r.data),
}
export interface SalesInvoiceRow {
  id: number
  inv_no: string
  kind: string
  currency: string
  date: string
  subtotal: string
  sd_total: string
  vat_total: string
  total: string
  status: string
  customer?: { id: number; code: string; name: string }
}
export interface SalesInvoiceLineDetail {
  id: number
  description: string | null
  qty: string
  unit_price: string
  line_total: string
  sd_rate: string
  sd_amount: string
  vat_rate: string
  vat_amount: string
  product?: { id: number; code: string; name: string; base_uom: string } | null
}
export interface SalesInvoiceDetail {
  invoice: SalesInvoiceRow & {
    exchange_rate: string
    created_at: string
    customer: { name: string; address?: string | null; bin?: string | null; vat_reg_no?: string | null }
    lines: SalesInvoiceLineDetail[]
  }
  seller: { name: string; address: string | null; bin: string | null; phone: string | null }
}
export interface VatReturnSummary {
  period: { from: string; to: string }
  sales: { treatment: string; value: string; sd: string; vat: string; lines: number }[]
  output: { sd: string; vat: string }
  credit_notes: { count: number; value: string; sd: string; vat: string }
  purchases: { value: string; input_vat: string; non_rebatable_vat: string }
  debit_notes: { count: number; value: string; vat: string }
  net: { output_vat: string; input_vat: string; vat_payable: string; sd_payable: string }
}
export interface TaxLine {
  product_id: number
  qty: number
  unit_price: number
  line_total: number
  sd_rate?: number
  vat_rate?: number
}

export const Sales = {
  invoice: (body: {
    customer_id: number
    kind?: string
    currency?: string
    exchange_rate?: number
    lines: TaxLine[]
  }) => api.post('/sales-invoices', body).then((r) => r.data),
  invoices: () => api.get<SalesInvoiceRow[]>('/sales-invoices').then((r) => r.data),
  invoiceDetail: (id: number) => api.get<SalesInvoiceDetail>(`/sales-invoices/${id}`).then((r) => r.data),
  vatReturnSummary: (from: string, to: string) =>
    api.get<VatReturnSummary>('/vat/return-summary', { params: { from, to } }).then((r) => r.data),
  exportReceipt: (body: {
    customer_id: number
    fc_amount: number
    realization_rate: number
    invoice_rate: number
    received_in_account_id: number
  }) => api.post('/customer-receipts', { ...body, kind: 'export' }).then((r) => r.data),
  challan: (body: {
    customer_id: number
    warehouse_id: number
    sales_invoice_id?: number
    lines: { product_id: number; qty: number }[]
  }) => api.post('/delivery-challans', body).then((r) => r.data),
  receipt: (body: { customer_id: number; amount: number; received_in_account_id: number }) =>
    api.post('/customer-receipts', body).then((r) => r.data),
  ledger: (customerId: number) => api.get(`/customers/${customerId}/ledger`).then((r) => r.data),
  returnGoods: (body: {
    customer_id: number
    warehouse_id: number
    sales_invoice_id?: number
    lines: { product_id: number; qty: number; unit_price?: number; sd_rate?: number; vat_rate?: number }[]
  }) =>
    api.post('/sales-returns', body).then((r) => r.data),
}

export interface Account {
  id: number
  code: string
  name: string
  type: string
  normal_balance: string
}
export const Accounts = {
  list: async (): Promise<Account[]> => {
    const { data } = await api.get<Account[]>('/accounting/accounts')
    return Array.isArray(data) ? data : (data as unknown as { data: Account[] }).data
  },
  create: (body: Record<string, string>) => api.post('/accounting/accounts', body).then((r) => r.data),
  cashBook: (id: number) =>
    api.get<{ account: string; balance: string; rows: { date: string; entry_no: string; narration: string | null; debit: string; credit: string; balance: string }[] }>(
      `/accounting/accounts/${id}/cash-book`,
    ).then((r) => r.data),
  periods: () =>
    api.get<AccountingPeriod[]>('/accounting/periods').then((r) => (Array.isArray(r.data) ? r.data : (r.data as unknown as { data: AccountingPeriod[] }).data)),
  setPeriodStatus: (id: number, status: 'open' | 'closed') =>
    api.patch(`/accounting/periods/${id}/status`, { status }).then((r) => r.data),
}
export interface AccountingPeriod {
  id: number
  name: string
  start_date: string
  end_date: string
  status: string
  fiscal_year?: string | number
}

export const Import = {
  create: (body: {
    supplier_id: number
    warehouse_id: number
    currency: string
    exchange_rate: number
    lines: { product_id: number; qty: number; fc_unit_price: number; weight?: number }[]
    charges: { type: string; fc_amount: number; allocation_basis: string; recoverable?: boolean }[]
  }) => api.post('/import-shipments', body).then((r) => r.data),
  preview: (id: number) =>
    api.get<{ landed_total: string; goods_bc_total: string; nonrecoverable_total: string; lines: Record<string, string>[] }>(
      `/import-shipments/${id}/landed-cost`,
    ).then((r) => r.data),
  receive: (id: number) => api.post(`/import-shipments/${id}/receive`, {}).then((r) => r.data),
}
export interface AgingData {
  rows: { party: string; current: string; d30: string; d60: string; d90: string; older: string; total: string }[]
  totals: { current: string; d30: string; d60: string; d90: string; older: string; total: string }
}
export const Aging = {
  receivable: () => api.get<AgingData>('/accounting/aging-receivable').then((r) => r.data),
  payable: () => api.get<AgingData>('/accounting/aging-payable').then((r) => r.data),
}

export const ProductReports = {
  profit: () => api.get<{ rows: { product: string; qty_sold: string; revenue: string; est_cost: string; profit: string; margin_pct: string }[] }>('/mis/profit-by-product').then((r) => r.data.rows),
  movement: () => api.get<{ rows: { product: string; in_qty: string; in_value: string; out_qty: string; out_value: string; net_qty: string }[] }>('/mis/stock-movement').then((r) => r.data.rows),
}

export interface SalesOrderLine { id?: number; product_id: number | null; description?: string | null; qty: string | number; unit_price: string | number; line_total: string | number }
export interface SalesOrderRow {
  id: number
  so_no: string
  customer_id: number
  kind: string
  status: 'quotation' | 'confirmed' | 'invoiced' | 'cancelled'
  date: string
  total: string
  reference: string | null
  lines: SalesOrderLine[]
}
export const SalesOrders = {
  list: (status?: 'quotation' | 'confirmed' | 'invoiced' | 'cancelled') =>
    api.get<SalesOrderRow[]>(`/sales-orders${status ? `?status=${status}` : ''}`).then((r) => r.data),
  create: (body: {
    customer_id: number
    status: 'quotation' | 'confirmed'
    reference?: string
    lines: { product_id: number | null; qty: number; unit_price: number; line_total: number }[]
  }) => api.post('/sales-orders', body).then((r) => r.data),
  confirm: (id: number) => api.post(`/sales-orders/${id}/confirm`, {}).then((r) => r.data),
  invoice: (id: number) => api.post(`/sales-orders/${id}/invoice`, {}).then((r) => r.data),
}
export const OpeningBalances = {
  stock: (b: { warehouse_id: number; date?: string; lines: { product_id: number; qty: number; unit_cost: number }[] }) =>
    api.post('/accounting/opening-stock', b).then((r) => r.data),
  accounts: (b: { date?: string; lines: { account_id: number; debit?: number; credit?: number }[] }) =>
    api.post('/accounting/opening-accounts', b).then((r) => r.data),
}
export const Journals = {
  create: (body: {
    date: string
    narration?: string
    lines: { account_id: number; debit?: number; credit?: number }[]
  }) => api.post('/accounting/journals', body).then((r) => r.data),
}
export interface CostCenter { id: number; code: string; name: string }
export const CostCenters = {
  list: () => api.get<CostCenter[]>('/accounting/cost-centers').then((r) => r.data),
  create: (b: Record<string, string>) => api.post('/accounting/cost-centers', b).then((r) => r.data),
}
export const FundTransfers = {
  create: (b: { from_account_id: number; to_account_id: number; amount: number; narration?: string }) =>
    api.post('/accounting/fund-transfers', b).then((r) => r.data),
}

export interface BankLine { id: number; date: string; entry_no: string; narration: string | null; debit: string; credit: string }
export const BankRec = {
  unreconciled: (accountId: number) => api.get<BankLine[]>(`/accounting/accounts/${accountId}/unreconciled`).then((r) => r.data),
  reconcile: (b: { account_id: number; statement_date: string; statement_balance: number; line_ids: number[] }) =>
    api.post('/accounting/bank-reconciliations', b).then((r) => r.data),
}

export interface BudgetRow { id: number; name: string; status: string }
export const Budgets = {
  list: () => api.get<BudgetRow[]>('/accounting/budgets').then((r) => r.data),
  create: (b: { name: string; lines: { account_id: number; amount: number }[] }) =>
    api.post('/accounting/budgets', b).then((r) => r.data),
  vsActual: (id: number) =>
    api.get<{ rows: { account: string; budget: string; actual: string; variance: string }[] }>(`/accounting/budgets/${id}/vs-actual`).then((r) => r.data.rows),
}

export interface ExpenseRow { id: number; expense_no: string; date: string; amount: string; narration: string | null }
export const Expenses = {
  list: () => api.get<ExpenseRow[]>('/accounting/expenses').then((r) => r.data),
  create: (b: { expense_account_id: number; paid_from_account_id: number; amount: number; narration?: string; cost_center_id?: number }) =>
    api.post('/accounting/expenses', b).then((r) => r.data),
}

export const PurchaseApi = {
  order: (body: { supplier_id: number; lines: { product_id: number; qty: number; unit_price: number }[] }) =>
    api.post('/purchase-orders', body).then((r) => r.data),
  invoice: (body: {
    supplier_id: number
    type: string
    lines: { product_id?: number; account_id?: number; line_total: number; vat_rate?: number; vat_rebatable?: boolean }[]
  }) => api.post('/purchase-invoices', body).then((r) => r.data),
  payment: (body: { supplier_id: number; amount: number; paid_from_account_id: number }) =>
    api.post('/supplier-payments', body).then((r) => r.data),
  returnGoods: (body: { supplier_id: number; warehouse_id: number; lines: { product_id: number; qty: number; vat_rate?: number }[] }) =>
    api.post('/purchase-returns', body).then((r) => r.data),
  ledger: (supplierId: number) => api.get(`/suppliers/${supplierId}/ledger`).then((r) => r.data),
}

export interface ReportDef {
  title: string
  subtitle?: string | null
  columns: { key: string; label: string; align?: string }[]
  rows: Record<string, string | number>[]
}
export interface VatRate { id: number; code: string; rate: string; effective_from: string | null }
export interface VatNote {
  id: number
  code: string
  title: string
  subform: string | null
  form_part: string | null
  sort_order: number
  legal_ref: string | null
  verification_status: string
  verified_by: number | null
  verified_at: string | null
}
export interface Mushak91Amounts { value: string; sd: string; vat: string }
export interface Mushak91Form {
  taxpayer: { name: string | null; bin: string | null; address: string | null; phone: string | null; email: string | null }
  period: { from: string; to: string }
  status: 'ready' | 'draft'
  issues: string[]
  parts: {
    part: string
    notes: (Mushak91Amounts & { id: number; code: string; title: string; subform: string | null; legal_ref: string | null; verified: boolean; count: number })[]
    totals: Mushak91Amounts
  }[]
  review_required: Mushak91Amounts & { count: number }
  ledger: { output_vat: string; input_vat: string; vat_payable: string; sd_payable: string; sd_output: string; non_rebatable_vat: string }
}
export interface VatVerificationQueue {
  notes: { id: number; code: string; title: string; form_part: string | null; legal_ref: string | null }[]
  mappings: { id: number; transaction_type_code: string; tax_treatment_code: string; vat_return_note_id: number }[]
  review_required_lines: number
}
export interface VatMapping {
  id: number
  transaction_type_code: string
  tax_treatment_code: string
  vat_rate_code: string | null
  vat_return_note_id: number
  approval_status: string
  verification_status: string
}
export const Vat = {
  rates: () => api.get<VatRate[]>('/vat/rates').then((r) => r.data),
  createRate: (b: Record<string, string>) => api.post('/vat/rates', b).then((r) => r.data),
  notes: () => api.get<VatNote[]>('/vat/notes').then((r) => r.data),
  createNote: (b: Record<string, string>) => api.post('/vat/notes', b).then((r) => r.data),
  updateNote: (id: number, b: Record<string, unknown>) => api.patch(`/vat/notes/${id}`, b).then((r) => r.data),
  verifyNote: (id: number) => api.patch(`/vat/notes/${id}/verify`).then((r) => r.data),
  returnForm: (from: string, to: string) =>
    api.get<Mushak91Form>('/vat/return-form', { params: { from, to } }).then((r) => r.data),
  verificationQueue: () => api.get<VatVerificationQueue>('/vat/verification-queue').then((r) => r.data),
  mappings: () => api.get<VatMapping[]>('/vat/mappings').then((r) => r.data),
  createMapping: (b: Record<string, unknown>) => api.post('/vat/mappings', b).then((r) => r.data),
  approveMapping: (id: number, verificationRef?: string) =>
    api.patch(`/vat/mappings/${id}/approve`, verificationRef ? { verification_ref: verificationRef } : {}).then((r) => r.data),
  classify: (b: Record<string, unknown>) => api.post('/vat/classify', b).then((r) => r.data),
  unmapped: () => api.get<{ rows: Record<string, string>[] }>('/vat/unmapped').then((r) => r.data.rows),
  types: () => api.get<{ id: number; code: string; name: string }[]>('/vat/transaction-types').then((r) => r.data),
  createType: (b: Record<string, string>) => api.post('/vat/transaction-types', b).then((r) => r.data),
  treatments: () => api.get<{ id: number; code: string; name: string }[]>('/vat/tax-treatments').then((r) => r.data),
  createTreatment: (b: Record<string, string>) => api.post('/vat/tax-treatments', b).then((r) => r.data),
}

export interface PriceDeclarationRow {
  id: number
  decl_no: string
  product_id: number
  declared_price: string
  purchase_value: string | null
  effective_from: string
  status: 'draft' | 'approved'
  product?: { id: number; code: string; name: string }
}
export const PriceDeclarations = {
  list: () => api.get<PriceDeclarationRow[]>('/vat/price-declarations').then((r) => r.data),
  /** product_id -> current approved, effective declared price. */
  async currentMap(): Promise<Record<number, number>> {
    const rows = await api.get<PriceDeclarationRow[]>('/vat/price-declarations').then((r) => r.data)
    const today = new Date().toISOString().slice(0, 10)
    const map: Record<number, { price: number; eff: string }> = {}
    for (const r of rows) {
      if (r.status !== 'approved') continue
      if (r.effective_from > today) continue
      const prev = map[r.product_id]
      if (!prev || r.effective_from > prev.eff) map[r.product_id] = { price: Number(r.declared_price), eff: r.effective_from }
    }
    return Object.fromEntries(Object.entries(map).map(([k, v]) => [Number(k), v.price]))
  },
  create: (b: { product_id: number; declared_price: number; purchase_value?: number; effective_from?: string; note?: string }) =>
    api.post('/vat/price-declarations', b).then((r) => r.data),
  approve: (id: number) => api.patch(`/vat/price-declarations/${id}/approve`, {}).then((r) => r.data),
}

export interface VdsRule { id: number; service_category: string; rate: string; approval_status: string; verification_status: string }
export const Vds = {
  rules: () => api.get<VdsRule[]>('/vds/rules').then((r) => r.data),
  createRule: (b: Record<string, string>) => api.post('/vds/rules', b).then((r) => r.data),
  approveRule: (id: number) => api.patch(`/vds/rules/${id}/approve`).then((r) => r.data),
  deduct: (b: { supplier_id: number; service_category: string; base_amount: number }) =>
    api.post('/vds/deductions', b).then((r) => r.data),
  deposit: (b: { amount: number; paid_from_account_id: number }) => api.post('/vds/deposits', b).then((r) => r.data),
  reconciliation: () => api.get<{ deducted: string; deposited: string; payable: string }>('/vds/reconciliation').then((r) => r.data),
  deductions: () => api.get<{ id: number; deduction_no: string; service_category: string; base_amount: string; rate: string; vds_amount: string; status: string; date: string }[]>('/vds/deductions').then((r) => r.data),
  certificate: (id: number) => api.post(`/vds/deductions/${id}/certificate`, {}).then((r) => r.data),
}

export interface Bom { id: number; bom_no: string; product_id: number; version: number; output_qty: string }
export interface ProductionOrder {
  id: number
  order_no: string
  product_id: number
  planned_qty: string
  produced_qty: string
  scrap_qty: string
  wip_value: string
  produced_cost: string
  date: string
  planned_start_date: string | null
  planned_end_date: string | null
  status: string
}
export const Production = {
  boms: () => api.get<Bom[]>('/boms').then((r) => r.data),
  createBom: (b: {
    product_id: number
    output_qty: number
    lines: { component_product_id: number; qty: number }[]
  }) => api.post('/boms', b).then((r) => r.data),
  orders: () => api.get<ProductionOrder[]>('/production-orders').then((r) => r.data),
  createOrder: (b: { product_id: number; bom_id?: number; warehouse_id: number; planned_qty: number; planned_start_date?: string; planned_end_date?: string }) =>
    api.post('/production-orders', b).then((r) => r.data),
  issue: (id: number) => api.post(`/production-orders/${id}/issue`, {}).then((r) => r.data),
  receive: (id: number, qty: number, scrap_qty = 0) =>
    api.post(`/production-orders/${id}/receive`, { qty, scrap_qty }).then((r) => r.data),
  qcList: () => api.get<ProductionQcRow[]>('/production-qc').then((r) => r.data),
  recordQc: (orderId: number, b: { inspected_qty: number; passed_qty: number; rejected_qty?: number; inspector?: string; notes?: string }) =>
    api.post(`/production-orders/${orderId}/qc`, b).then((r) => r.data),
}
export interface ProductionQcRow {
  id: number
  qc_no: string
  production_order_id: number
  date: string
  inspected_qty: string
  passed_qty: string
  rejected_qty: string
  inspector: string | null
  result: 'pass' | 'partial' | 'fail'
  notes: string | null
  order?: { id: number; order_no: string }
}

export interface AssetCategory { id: number; code: string; name: string; useful_life_months: number }
export interface FixedAsset {
  id: number
  asset_no: string
  name: string
  cost: string
  accumulated_depreciation: string
  book_value: string
  status: string
}
export const FixedAssets = {
  categories: () => api.get<AssetCategory[]>('/asset-categories').then((r) => r.data),
  createCategory: (b: Record<string, string>) => api.post('/asset-categories', b).then((r) => r.data),
  assets: async (): Promise<FixedAsset[]> => {
    const { data } = await api.get<{ data: FixedAsset[] }>('/fixed-assets')
    return data.data ?? (data as unknown as FixedAsset[])
  },
  acquire: (b: Record<string, string | number>) => api.post('/fixed-assets', b).then((r) => r.data),
  runDepreciation: () => api.post('/fixed-assets/run-depreciation', {}).then((r) => r.data),
  dispose: (id: number, b: { proceeds: number; received_account_id: number }) =>
    api.post(`/fixed-assets/${id}/dispose`, b).then((r) => r.data),
  transfer: (id: number, b: { to_location?: string; to_custodian?: string; note?: string }) =>
    api.post(`/fixed-assets/${id}/transfer`, b).then((r) => r.data),
  revalue: (id: number, b: { book_value: number }) =>
    api.post(`/fixed-assets/${id}/revalue`, b).then((r) => r.data),
  maintenance: (id: number, b: { amount: number; paid_from_account_id: number; description?: string }) =>
    api.post(`/fixed-assets/${id}/maintenance`, b).then((r) => r.data),
}

export interface ActivityLog {
  id: number
  event: string
  user: string | null
  auditable_type: string
  auditable_id: number | null
  ip_address: string | null
  created_at: string | null
}
export interface RolesMatrix { roles: { name: string; permissions: string[] }[]; permissions: string[] }
export const System = {
  activityLogs: () => api.get<ActivityLog[]>('/security/activity-logs').then((r) => r.data),
  loginHistory: () => api.get<ActivityLog[]>('/security/login-history').then((r) => r.data),
  roles: () => api.get<string[]>('/security/roles').then((r) => r.data),
  permissions: () => api.get<string[]>('/security/permissions').then((r) => r.data),
  rolesMatrix: () => api.get<RolesMatrix>('/security/roles-matrix').then((r) => r.data),
  setRolePermissions: (role: string, permissions: string[]) =>
    api.put(`/security/roles/${role}/permissions`, { permissions }).then((r) => r.data),
  createRole: (name: string) => api.post('/security/roles', { name }).then((r) => r.data),
}

export interface Me {
  id: number
  name: string
  email: string
  username: string | null
  roles?: string[]
  two_factor_enabled?: boolean
  companies?: { id: number; code: string; name: string }[]
}
export const Profile = {
  me: () => api.get<Me>('/auth/me').then((r) => r.data),
  changePassword: (b: { current_password: string; password: string; password_confirmation: string }) =>
    api.post('/auth/change-password', b).then((r) => r.data),
  forgotPassword: (email: string) => api.post('/auth/forgot-password', { email }).then((r) => r.data),
  resetPassword: (b: { token: string; email: string; password: string; password_confirmation: string }) =>
    api.post('/auth/reset-password', b).then((r) => r.data),
  enable2fa: (password: string) => api.post<{ secret: string; otpauth_uri: string }>('/auth/2fa/enable', { password }).then((r) => r.data),
  confirm2fa: (code: string) => api.post('/auth/2fa/confirm', { code }).then((r) => r.data),
  disable2fa: (password: string) => api.post('/auth/2fa/disable', { password }).then((r) => r.data),
}

export interface Contract { id: number; contract_no: string; customer_id: number; processing_rate: string; scrap_ownership: string }
export interface JobWorkOrderRow {
  id: number
  order_no: string
  customer_id: number
  manufacturing_contract_id: number | null
  product_id: number | null
  planned_qty: string
  status: string
}
export type JwLine = { product_id: number; qty: number }
export type JwMeta = { date?: string; customer_challan_no?: string; vehicle_no?: string; note?: string }
export interface JwDocument {
  id: number
  doc_no: string
  type: 'receipt' | 'consumption' | 'output' | 'delivery'
  date: string
  customer_challan_no: string | null
  vehicle_no: string | null
  note: string | null
  lines: { id: number; direction: 'in' | 'out'; qty: string; product: { id: number; code: string; name: string; base_uom?: string } }[]
}
export interface JwBalance { customer_id: number; product_id: number; customer: string | null; product: string | null; received: string; consumed: string; produced: string; delivered: string; balance: string }
export interface ProcessingInvoiceRow { id: number; invoice_no: string; customer_id: number; job_work_order_id: number | null; date: string; qty: string; rate: string; amount: string; vat_amount: string; total: string }
export const JobWork = {
  contracts: () => api.get<Contract[]>('/job-work/contracts').then((r) => r.data),
  createContract: (b: Record<string, string>) => api.post('/job-work/contracts', b).then((r) => r.data),
  orders: () => api.get<JobWorkOrderRow[]>('/job-work/orders').then((r) => r.data),
  createOrder: (b: Record<string, string | number>) => api.post('/job-work/orders', b).then((r) => r.data),
  receiveMaterial: (orderId: number, lines: JwLine[], meta: JwMeta = {}) =>
    api.post<{ document: JwDocument }>(`/job-work/orders/${orderId}/receive-material`, { ...meta, lines }).then((r) => r.data),
  consumeMaterial: (orderId: number, lines: JwLine[], meta: JwMeta = {}) =>
    api.post<{ document: JwDocument }>(`/job-work/orders/${orderId}/consume-material`, { ...meta, lines }).then((r) => r.data),
  output: (orderId: number, output: JwLine[], consumed: JwLine[], meta: JwMeta = {}) =>
    api.post<{ document: JwDocument }>(`/job-work/orders/${orderId}/output`, { ...meta, output, consumed }).then((r) => r.data),
  deliver: (orderId: number, lines: JwLine[], meta: JwMeta = {}) =>
    api.post<{ document: JwDocument }>(`/job-work/orders/${orderId}/deliver`, { ...meta, lines }).then((r) => r.data),
  complete: (orderId: number) => api.post(`/job-work/orders/${orderId}/complete`).then((r) => r.data),
  documents: (orderId: number) =>
    api.get<{ order: JobWorkOrderRow; documents: JwDocument[]; balances: JwBalance[] }>(`/job-work/orders/${orderId}/documents`).then((r) => r.data),
  document: (id: number) =>
    api.get<{ document: JwDocument & { customer: { name: string; address: string | null; bin: string | null }; order: JobWorkOrderRow }; seller: { name: string; address: string | null; bin: string | null; phone: string | null } }>(`/job-work/documents/${id}`).then((r) => r.data),
  processingInvoices: () => api.get<ProcessingInvoiceRow[]>('/job-work/processing-invoices').then((r) => r.data),
  processingInvoice: (b: { customer_id: number; job_work_order_id?: number; qty: number; rate?: number; vat_rate?: number; description?: string }) =>
    api.post('/job-work/processing-invoices', b).then((r) => r.data),
  reconciliation: () => api.get<{ rows: JwBalance[] }>('/job-work/material-reconciliation').then((r) => r.data.rows),
}

export interface Approval {
  id: number
  type: string
  document_no: string | null
  amount: string | null
  status: 'pending' | 'approved' | 'rejected'
  note: string | null
  requested_by: string | null
  acted_by: string | null
  acted_at: string | null
}
export const Approvals = {
  list: (status: 'pending' | 'approved' | 'rejected' = 'pending') =>
    api.get<Approval[]>(`/approvals?status=${status}`).then((r) => r.data),
  approve: (id: number) => api.post(`/approvals/${id}/approve`, {}).then((r) => r.data),
  reject: (id: number, note?: string) => api.post(`/approvals/${id}/reject`, { note }).then((r) => r.data),
}

export interface AppNotification {
  id: number
  type: string
  title: string
  message: string | null
  link: string | null
  read_at: string | null
  created_at: string | null
}
export const Notify = {
  list: () => api.get<AppNotification[]>('/notifications').then((r) => r.data),
  unreadCount: () => api.get<{ count: number }>('/notifications/unread-count').then((r) => r.data.count),
  markRead: (id: number) => api.post(`/notifications/${id}/read`, {}).then((r) => r.data),
  markAllRead: () => api.post('/notifications/read-all', {}).then((r) => r.data),
}

export type TradeRow = Record<string, string | number | null> & { id: number; status: string }
export const Trade = {
  finance: {
    list: () => api.get<TradeRow[]>('/trade/finance').then((r) => r.data),
    create: (b: Record<string, unknown>) => api.post('/trade/finance', b).then((r) => r.data),
    status: (id: number, status: string) => api.patch(`/trade/finance/${id}/status`, { status }).then((r) => r.data),
  },
  shipments: {
    list: () => api.get<TradeRow[]>('/trade/shipments').then((r) => r.data),
    create: (b: Record<string, unknown>) => api.post('/trade/shipments', b).then((r) => r.data),
    status: (id: number, status: string) => api.patch(`/trade/shipments/${id}/status`, { status }).then((r) => r.data),
  },
  exportDocs: {
    list: () => api.get<TradeRow[]>('/trade/export-documents').then((r) => r.data),
    create: (b: Record<string, unknown>) => api.post('/trade/export-documents', b).then((r) => r.data),
    status: (id: number, status: string) => api.patch(`/trade/export-documents/${id}/status`, { status }).then((r) => r.data),
  },
}

export interface ImportResult { entity: string; created: number; skipped: number; errors: { row: number; message: string }[] }
export const BulkImport = {
  template: (entity: string) => api.get<{ entity: string; header: string }>(`/imports/${entity}/template`).then((r) => r.data.header),
  run: (entity: string, csv: string) => api.post<ImportResult>(`/imports/${entity}`, { csv }).then((r) => r.data),
}

export const Settings = {
  get: <T = Record<string, unknown>>(group: string) =>
    api.get<{ group: string; payload: T }>(`/settings/${group}`).then((r) => r.data.payload),
  put: <T = Record<string, unknown>>(group: string, payload: T) =>
    api.put<{ group: string; payload: T }>(`/settings/${group}`, { payload }).then((r) => r.data.payload),
}

export interface DocRow {
  id: number
  title: string
  filename: string
  mime: string
  size: number
  category: string | null
  version: number
  group_key: string | null
  attachable_type: string | null
  attachable_id: number | null
  uploaded_by: string | null
  created_at: string | null
}
export const Documents = {
  list: (params?: { attachable_type?: string; attachable_id?: number }) =>
    api.get<DocRow[]>('/documents', { params }).then((r) => r.data),
  versions: (id: number) => api.get<DocRow[]>(`/documents/${id}/versions`).then((r) => r.data),
  upload: (file: File, meta: { title?: string; category?: string; replaces?: number; attachable_type?: string; attachable_id?: number }) => {
    const fd = new FormData()
    fd.append('file', file)
    if (meta.title) fd.append('title', meta.title)
    if (meta.category) fd.append('category', meta.category)
    if (meta.replaces) fd.append('replaces', String(meta.replaces))
    if (meta.attachable_type) fd.append('attachable_type', meta.attachable_type)
    if (meta.attachable_id) fd.append('attachable_id', String(meta.attachable_id))
    return api.post('/documents', fd, { headers: { 'Content-Type': 'multipart/form-data' } }).then((r) => r.data)
  },
  async download(id: number, filename: string) {
    const res = await api.get(`/documents/${id}`, { responseType: 'blob' })
    const url = URL.createObjectURL(res.data as Blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  },
  remove: (id: number) => api.delete(`/documents/${id}`).then((r) => r.data),
}

export const Reports = {
  list: () => api.get<{ reports: string[] }>('/reports').then((r) => r.data.reports),
  json: (key: string) => api.get<ReportDef>(`/reports/${key}?format=json`).then((r) => r.data),
  async openOrDownload(key: string, format: 'pdf' | 'xlsx') {
    const res = await api.get(`/reports/${key}?format=${format}`, { responseType: 'blob' })
    const url = URL.createObjectURL(res.data as Blob)
    if (format === 'pdf') {
      window.open(url, '_blank')
    } else {
      const a = document.createElement('a')
      a.href = url
      a.download = `${key}.xlsx`
      a.click()
    }
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  },
}
