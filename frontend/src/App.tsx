import { Navigate, Route, Routes, useParams } from 'react-router-dom'
import { Suspense, lazy, type ReactNode } from 'react'
import { AppLayout } from './shared/layout/AppLayout'
import { LoginPage } from './modules/auth/LoginPage'
import { ForgotPasswordPage } from './modules/auth/ForgotPasswordPage'
import { ResetPasswordPage } from './modules/auth/ResetPasswordPage'
import { ModulePlaceholder } from './shared/components/ModulePlaceholder'
import { useAuth } from './shared/auth/useAuth'

// Pages load on demand, so the first screen does not download the whole app
// (the dashboard's chart library included).
const DashboardPage = lazy(() => import('./modules/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })))
const ProductsPage = lazy(() => import('./modules/masterdata/ProductsPage').then((m) => ({ default: m.ProductsPage })))
const BulkImportPage = lazy(() => import('./modules/masterdata/BulkImportPage').then((m) => ({ default: m.BulkImportPage })))
const SuppliersPage = lazy(() => import('./modules/masterdata/SuppliersPage').then((m) => ({ default: m.SuppliersPage })))
const PartyProfilePage = lazy(() => import('./modules/masterdata/PartyProfilePage').then((m) => ({ default: m.PartyProfilePage })))
const CustomersPage = lazy(() => import('./modules/masterdata/CustomersPage').then((m) => ({ default: m.CustomersPage })))
const StockOverviewPage = lazy(() => import('./modules/inventory/StockOverviewPage').then((m) => ({ default: m.StockOverviewPage })))
const GoodsReceiptPage = lazy(() => import('./modules/inventory/GoodsReceiptPage').then((m) => ({ default: m.GoodsReceiptPage })))
const SalesInvoicePage = lazy(() => import('./modules/sales/SalesInvoicePage').then((m) => ({ default: m.SalesInvoicePage })))
const SalesOrderPage = lazy(() => import('./modules/sales/SalesOrderPage').then((m) => ({ default: m.SalesOrderPage })))
const DeliveryChallanPage = lazy(() => import('./modules/sales/DeliveryChallanPage').then((m) => ({ default: m.DeliveryChallanPage })))
const CustomerReceiptPage = lazy(() => import('./modules/sales/CustomerReceiptPage').then((m) => ({ default: m.CustomerReceiptPage })))
const CustomerLedgerPage = lazy(() => import('./modules/sales/CustomerLedgerPage').then((m) => ({ default: m.CustomerLedgerPage })))
const PurchaseOrderPage = lazy(() => import('./modules/purchase/PurchaseOrderPage').then((m) => ({ default: m.PurchaseOrderPage })))
const PurchaseInvoicePage = lazy(() => import('./modules/purchase/PurchaseInvoicePage').then((m) => ({ default: m.PurchaseInvoicePage })))
const SupplierPaymentPage = lazy(() => import('./modules/purchase/SupplierPaymentPage').then((m) => ({ default: m.SupplierPaymentPage })))
const SupplierLedgerPage = lazy(() => import('./modules/purchase/SupplierLedgerPage').then((m) => ({ default: m.SupplierLedgerPage })))
const ChartOfAccountsPage = lazy(() => import('./modules/accounting/ChartOfAccountsPage').then((m) => ({ default: m.ChartOfAccountsPage })))
const OpeningBalancesPage = lazy(() => import('./modules/accounting/OpeningBalancesPage').then((m) => ({ default: m.OpeningBalancesPage })))
const JournalEntryPage = lazy(() => import('./modules/accounting/JournalEntryPage').then((m) => ({ default: m.JournalEntryPage })))
const ReportsPage = lazy(() => import('./modules/reports/ReportsPage').then((m) => ({ default: m.ReportsPage })))
const AgingPage = lazy(() => import('./modules/reports/AgingPage').then((m) => ({ default: m.AgingPage })))
const ProfitByProductPage = lazy(() => import('./modules/reports/ProductReportsPage').then((m) => ({ default: m.ProfitByProductPage })))
const StockMovementPage = lazy(() => import('./modules/reports/ProductReportsPage').then((m) => ({ default: m.StockMovementPage })))
const ReportViewPage = lazy(() => import('./modules/reports/ReportViewPage').then((m) => ({ default: m.ReportViewPage })))
const VatRatesPage = lazy(() => import('./modules/vat/VatRatesPage').then((m) => ({ default: m.VatRatesPage })))
const PriceDeclarationPage = lazy(() => import('./modules/vat/PriceDeclarationPage').then((m) => ({ default: m.PriceDeclarationPage })))
const VatNotesPage = lazy(() => import('./modules/vat/VatNotesPage').then((m) => ({ default: m.VatNotesPage })))
const VatMappingsPage = lazy(() => import('./modules/vat/VatMappingsPage').then((m) => ({ default: m.VatMappingsPage })))
const VatClassifyPage = lazy(() => import('./modules/vat/VatClassifyPage').then((m) => ({ default: m.VatClassifyPage })))
const VatUnmappedPage = lazy(() => import('./modules/vat/VatUnmappedPage').then((m) => ({ default: m.VatUnmappedPage })))
const VdsRulesPage = lazy(() => import('./modules/vds/VdsRulesPage').then((m) => ({ default: m.VdsRulesPage })))
const VdsDeductionPage = lazy(() => import('./modules/vds/VdsDeductionPage').then((m) => ({ default: m.VdsDeductionPage })))
const VdsReconPage = lazy(() => import('./modules/vds/VdsReconPage').then((m) => ({ default: m.VdsReconPage })))
const VdsRegisterPage = lazy(() => import('./modules/vds/VdsRegisterPage').then((m) => ({ default: m.VdsRegisterPage })))
const BomsPage = lazy(() => import('./modules/production/BomsPage').then((m) => ({ default: m.BomsPage })))
const ProductionOrdersPage = lazy(() => import('./modules/production/ProductionOrdersPage').then((m) => ({ default: m.ProductionOrdersPage })))
const ProductionWipPage = lazy(() => import('./modules/production/ProductionAnalyticsPage').then((m) => ({ default: m.ProductionWipPage })))
const ProductionCostingPage = lazy(() => import('./modules/production/ProductionAnalyticsPage').then((m) => ({ default: m.ProductionCostingPage })))
const ProductionVariancePage = lazy(() => import('./modules/production/ProductionAnalyticsPage').then((m) => ({ default: m.ProductionVariancePage })))
const ProductionQcPage = lazy(() => import('./modules/production/ProductionQcPage').then((m) => ({ default: m.ProductionQcPage })))
const AssetCategoriesPage = lazy(() => import('./modules/assets/AssetCategoriesPage').then((m) => ({ default: m.AssetCategoriesPage })))
const FixedAssetsPage = lazy(() => import('./modules/assets/FixedAssetsPage').then((m) => ({ default: m.FixedAssetsPage })))
const JobWorkContractsPage = lazy(() => import('./modules/jobwork/JobWorkContractsPage').then((m) => ({ default: m.JobWorkContractsPage })))
const JobWorkOrdersPage = lazy(() => import('./modules/jobwork/JobWorkOrdersPage').then((m) => ({ default: m.JobWorkOrdersPage })))
const ApprovalCenterPage = lazy(() => import('./modules/approvals/ApprovalCenterPage').then((m) => ({ default: m.ApprovalCenterPage })))
const FactoriesPage = lazy(() => import('./modules/organization/FactoriesPage').then((m) => ({ default: m.FactoriesPage })))
const WarehousesPage = lazy(() => import('./modules/organization/WarehousesPage').then((m) => ({ default: m.WarehousesPage })))
const CompanyConfigPage = lazy(() => import('./modules/organization/CompanyConfigPage').then((m) => ({ default: m.CompanyConfigPage })))
const CompanySetupWizard = lazy(() => import('./modules/organization/CompanySetupWizard').then((m) => ({ default: m.CompanySetupWizard })))
const UsersPage = lazy(() => import('./modules/users/UsersPage').then((m) => ({ default: m.UsersPage })))
const BackupHealthPage = lazy(() => import('./modules/backup/BackupHealthPage').then((m) => ({ default: m.BackupHealthPage })))
const DriveSettingsPage = lazy(() => import('./modules/backup/DriveSettingsPage').then((m) => ({ default: m.DriveSettingsPage })))
const PurchaseReturnPage = lazy(() => import('./modules/purchase/PurchaseReturnPage').then((m) => ({ default: m.PurchaseReturnPage })))
const SalesReturnPage = lazy(() => import('./modules/sales/SalesReturnPage').then((m) => ({ default: m.SalesReturnPage })))
const ActivityLogsPage = lazy(() => import('./modules/users/ActivityLogsPage').then((m) => ({ default: m.ActivityLogsPage })))
const LoginHistoryPage = lazy(() => import('./modules/users/ActivityLogsPage').then((m) => ({ default: m.LoginHistoryPage })))
const PermissionsPage = lazy(() => import('./modules/users/RolesPermissionsPage').then((m) => ({ default: m.PermissionsPage })))
const RolePermissionEditor = lazy(() => import('./modules/users/RolePermissionEditor').then((m) => ({ default: m.RolePermissionEditor })))
const ImportShipmentPage = lazy(() => import('./modules/purchase/ImportShipmentPage').then((m) => ({ default: m.ImportShipmentPage })))
const ExportInvoicePage = lazy(() => import('./modules/sales/ExportInvoicePage').then((m) => ({ default: m.ExportInvoicePage })))
const ExportRealizationPage = lazy(() => import('./modules/sales/ExportRealizationPage').then((m) => ({ default: m.ExportRealizationPage })))
const CashBookPage = lazy(() => import('./modules/accounting/CashBookPage').then((m) => ({ default: m.CashBookPage })))
const MaterialIssuePage = lazy(() => import('./modules/inventory/MaterialIssuePage').then((m) => ({ default: m.MaterialIssuePage })))
const StockTransferPage = lazy(() => import('./modules/inventory/StockTransferPage').then((m) => ({ default: m.StockTransferPage })))
const StockAdjustmentPage = lazy(() => import('./modules/inventory/StockAdjustmentPage').then((m) => ({ default: m.StockAdjustmentPage })))
const PhysicalCountPage = lazy(() => import('./modules/inventory/PhysicalCountPage').then((m) => ({ default: m.PhysicalCountPage })))
const StockLedgerPage = lazy(() => import('./modules/inventory/StockLedgerPage').then((m) => ({ default: m.StockLedgerPage })))
const CostCentersPage = lazy(() => import('./modules/accounting/CostCentersPage').then((m) => ({ default: m.CostCentersPage })))
const FundTransferPage = lazy(() => import('./modules/accounting/FundTransferPage').then((m) => ({ default: m.FundTransferPage })))
const ExpensePage = lazy(() => import('./modules/accounting/ExpensePage').then((m) => ({ default: m.ExpensePage })))
const BudgetPage = lazy(() => import('./modules/accounting/BudgetPage').then((m) => ({ default: m.BudgetPage })))
const BankReconciliationPage = lazy(() => import('./modules/accounting/BankReconciliationPage').then((m) => ({ default: m.BankReconciliationPage })))
const TradePage = lazy(() => import('./modules/trade/TradePage').then((m) => ({ default: m.TradePage })))
const PeriodsPage = lazy(() => import('./modules/accounting/PeriodsPage').then((m) => ({ default: m.PeriodsPage })))
const AssetDisposalPage = lazy(() => import('./modules/assets/AssetDisposalPage').then((m) => ({ default: m.AssetDisposalPage })))
const AssetLifecyclePage = lazy(() => import('./modules/assets/AssetLifecyclePage').then((m) => ({ default: m.AssetLifecyclePage })))
const JobWorkReportsPage = lazy(() => import('./modules/jobwork/JobWorkReportsPage').then((m) => ({ default: m.JobWorkReportsPage })))
const VdsReportsPage = lazy(() => import('./modules/vds/VdsReportsPage').then((m) => ({ default: m.VdsReportsPage })))
const NotificationsPage = lazy(() => import('./modules/notifications/NotificationsPage').then((m) => ({ default: m.NotificationsPage })))
const ProfilePage = lazy(() => import('./modules/profile/ProfilePage').then((m) => ({ default: m.ProfilePage })))
const ChangePasswordPage = lazy(() => import('./modules/profile/ChangePasswordPage').then((m) => ({ default: m.ChangePasswordPage })))
const HelpPage = lazy(() => import('./modules/help/HelpPage').then((m) => ({ default: m.HelpPage })))
const SettingsPage = lazy(() => import('./modules/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })))
const ManagedListPage = lazy(() => import('./modules/settings/ManagedListPage').then((m) => ({ default: m.ManagedListPage })))
const VatVersionsPage = lazy(() => import('./modules/settings/VatVersionsPage').then((m) => ({ default: m.VatVersionsPage })))
const WorkflowsPage = lazy(() => import('./modules/settings/WorkflowsPage').then((m) => ({ default: m.WorkflowsPage })))
const TwoFactorPage = lazy(() => import('./modules/settings/TwoFactorPage').then((m) => ({ default: m.TwoFactorPage })))
const DocumentRepositoryPage = lazy(() => import('./modules/documents/DocumentRepositoryPage').then((m) => ({ default: m.DocumentRepositoryPage })))
const DocumentAccessPage = lazy(() => import('./modules/documents/DocumentAccessPage').then((m) => ({ default: m.DocumentAccessPage })))
const SalesInvoicesPage = lazy(() => import('./modules/sales/SalesInvoicesPage').then((m) => ({ default: m.SalesInvoicesPage })))
const Mushak63PrintPage = lazy(() => import('./modules/vat/Mushak63PrintPage').then((m) => ({ default: m.Mushak63PrintPage })))
const JobWorkChallanPrintPage = lazy(() => import('./modules/jobwork/JobWorkChallanPrintPage').then((m) => ({ default: m.JobWorkChallanPrintPage })))
const Mushak91PrintPage = lazy(() => import('./modules/vat/Mushak91PrintPage').then((m) => ({ default: m.Mushak91PrintPage })))
const VatReturnSummaryPage = lazy(() => import('./modules/vat/VatReturnSummaryPage').then((m) => ({ default: m.VatReturnSummaryPage })))

function RequireAuth({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth()
  if (!isAuthenticated) return <Navigate to="/login" replace />
  return <>{children}</>
}

function ReportViewRoute() {
  const { key = 'trial-balance' } = useParams()
  return <ReportViewPage reportKey={key} />
}

function PageLoading() {
  return <div className="p-6 text-sm text-muted">Loading…</div>
}

export default function App() {
  return (
    <Suspense fallback={<PageLoading />}>
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route
        path="/print/mushak-6-3/:id"
        element={
          <RequireAuth>
            <Mushak63PrintPage />
          </RequireAuth>
        }
      />
      <Route
        path="/print/job-work/:id"
        element={
          <RequireAuth>
            <JobWorkChallanPrintPage />
          </RequireAuth>
        }
      />
      <Route
        path="/print/mushak-9-1"
        element={
          <RequireAuth>
            <Mushak91PrintPage />
          </RequireAuth>
        }
      />
      <Route
        path="/*"
        element={
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route index element={<DashboardPage />} />

        {/* Organization */}
        <Route path="organization/company-profile" element={<SettingsPage group="general" />} />
        <Route path="organization/setup-wizard" element={<CompanySetupWizard />} />
        <Route path="organization/factory-branch" element={<FactoriesPage />} />
        <Route path="organization/warehouse" element={<WarehousesPage />} />
        <Route path="organization/financial-year" element={<PeriodsPage mode="view" />} />
        <Route path="organization/configuration" element={<CompanyConfigPage title="Company Configuration" subtitle="Business types drive which modules are enabled (enforced in the backend)" />} />
        <Route path="organization/business-type" element={<CompanyConfigPage title="Business Type & Industry" subtitle="Select the business types that activate each module" />} />

        {/* Users */}
        <Route path="users/users" element={<UsersPage />} />
        <Route path="users/roles" element={<RolePermissionEditor />} />
        <Route path="users/permissions" element={<PermissionsPage />} />
        <Route path="users/access" element={<UsersPage />} />
        <Route path="users/login-history" element={<LoginHistoryPage />} />
        <Route path="users/activity-logs" element={<ActivityLogsPage />} />

        {/* Backup & System Health */}
        <Route path="backup/health" element={<BackupHealthPage view="health" />} />
        <Route path="backup/history" element={<BackupHealthPage view="history" />} />
        <Route path="backup/drive" element={<DriveSettingsPage />} />
        <Route path="backup/retention" element={<BackupHealthPage view="retention" />} />
        <Route path="backup/restore" element={<BackupHealthPage view="restore" />} />
        <Route path="backup/logs" element={<BackupHealthPage view="logs" />} />

        {/* Master data */}
        <Route path="master-data/products" element={<ProductsPage />} />
        <Route path="master-data/bulk-import" element={<BulkImportPage />} />
        <Route path="master-data/uom" element={<ManagedListPage list="uom" />} />
        <Route path="master-data/bom" element={<BomsPage />} />
        <Route path="master-data/suppliers" element={<SuppliersPage />} />
        <Route path="master-data/customers" element={<CustomersPage />} />
        <Route path="master-data/customers/:id" element={<PartyProfilePage kind="customer" />} />
        <Route path="master-data/suppliers/:id" element={<PartyProfilePage kind="supplier" />} />
        <Route path="master-data/tax-codes" element={<VatRatesPage />} />
        <Route path="master-data/currencies" element={<ManagedListPage list="currencies" />} />
        <Route path="master-data/coa" element={<ChartOfAccountsPage />} />
        <Route path="master-data/machines" element={<ManagedListPage list="machines" />} />

        {/* Inventory */}
        <Route path="inventory/overview" element={<StockOverviewPage />} />
        <Route path="inventory/goods-receipt" element={<GoodsReceiptPage />} />
        <Route path="inventory/material-issue" element={<MaterialIssuePage />} />
        <Route path="inventory/transfer" element={<StockTransferPage />} />
        <Route path="inventory/adjustment" element={<StockAdjustmentPage />} />
        <Route path="inventory/ledger" element={<StockLedgerPage />} />
        <Route path="inventory/count" element={<PhysicalCountPage />} />
        <Route path="inventory/valuation" element={<ReportViewPage reportKey="stock-valuation" />} />

        {/* Purchase */}
        <Route path="purchase/po" element={<PurchaseOrderPage />} />
        <Route path="purchase/requisition" element={<PurchaseOrderPage title="Purchase Requisition" subtitle="Raise an internal purchase request (becomes a PO on approval)" />} />
        <Route path="purchase/import" element={<ImportShipmentPage />} />
        <Route path="purchase/grn" element={<GoodsReceiptPage />} />
        <Route path="purchase/invoice" element={<PurchaseInvoicePage />} />
        <Route path="purchase/payment" element={<SupplierPaymentPage />} />
        <Route path="purchase/return" element={<PurchaseReturnPage />} />
        <Route path="purchase/landed-cost" element={<ImportShipmentPage title="Landed Cost Allocation" subtitle="Allocate freight, duty and charges across an import shipment" />} />
        <Route path="purchase/local" element={<SupplierLedgerPage />} />

        {/* Sales */}
        <Route path="sales/quotation" element={<SalesOrderPage mode="quotation" />} />
        <Route path="sales/order" element={<SalesOrderPage mode="order" />} />
        <Route path="sales/invoice" element={<SalesInvoicePage />} />
        <Route path="sales/invoices" element={<SalesInvoicesPage />} />
        <Route path="sales/export" element={<ExportInvoicePage />} />
        <Route path="sales/realization" element={<ExportRealizationPage />} />
        <Route path="sales/challan" element={<DeliveryChallanPage />} />
        <Route path="sales/receipt" element={<CustomerReceiptPage />} />
        <Route path="sales/return" element={<SalesReturnPage />} />
        <Route path="sales/local" element={<CustomerLedgerPage />} />

        {/* Trade & Logistics */}
        <Route path="trade/lc-tt" element={<TradePage kind="finance" />} />
        <Route path="trade/shipments" element={<TradePage kind="shipments" />} />
        <Route path="trade/export-docs" element={<TradePage kind="export-docs" />} />

        {/* Accounting */}
        <Route path="accounting/coa" element={<ChartOfAccountsPage />} />
        <Route path="accounting/opening-balances" element={<OpeningBalancesPage />} />
        <Route path="accounting/journals" element={<JournalEntryPage />} />
        <Route path="accounting/receipts-payments" element={<CashBookPage title="Receipts & Payments" subtitle="Cash/bank account movements — money in and out" />} />
        <Route path="accounting/ledger" element={<CashBookPage title="General Ledger" subtitle="Account ledger with running balance" />} />
        <Route path="accounting/fund-transfer" element={<FundTransferPage />} />
        <Route path="accounting/bank-rec" element={<BankReconciliationPage />} />
        <Route path="accounting/expenses" element={<ExpensePage />} />
        <Route path="accounting/budget" element={<BudgetPage />} />
        <Route path="accounting/period-closing" element={<PeriodsPage mode="manage" />} />
        <Route path="master-data/cost-centres" element={<CostCentersPage />} />
        <Route path="accounting/trial-balance" element={<ReportViewPage reportKey="trial-balance" />} />
        <Route path="accounting/profit-loss" element={<ReportViewPage reportKey="profit-loss" />} />
        <Route path="accounting/balance-sheet" element={<ReportViewPage reportKey="balance-sheet" />} />

        {/* VAT */}
        <Route path="vat/configuration" element={<VatRatesPage />} />
        <Route path="vat/price-declaration" element={<PriceDeclarationPage />} />
        <Route path="vat/catalogue" element={<VatNotesPage />} />
        <Route path="vat/registers" element={<VatMappingsPage />} />
        <Route path="vat/reconciliation" element={<VatUnmappedPage />} />
        <Route path="vat/returns" element={<VatClassifyPage title="VAT Return Preparation" subtitle="Classify period transactions to verified Mushak notes for the return" />} />
        <Route path="vat/mushak-6-3" element={<SalesInvoicesPage />} />
        <Route path="vat/mushak-9-1" element={<VatReturnSummaryPage />} />

        {/* VDS */}
        <Route path="vds/rules" element={<VdsRulesPage />} />
        <Route path="vds/deduction" element={<VdsDeductionPage />} />
        <Route path="vds/register" element={<VdsRegisterPage />} />
        <Route path="vds/certificate" element={<VdsRegisterPage title="Certificate Management" subtitle="Issue and track VDS deduction certificates" />} />
        <Route path="vds/treasury" element={<VdsReconPage title="Treasury Deposit" subtitle="Deposit deducted VDS to the treasury and reconcile" />} />
        <Route path="vds/reconciliation" element={<VdsReconPage />} />
        <Route path="vds/reports" element={<VdsReportsPage />} />

        {/* Production */}
        <Route path="production/bom" element={<BomsPage />} />
        <Route path="production/planning" element={<ProductionOrdersPage focus="planning" />} />
        <Route path="production/orders" element={<ProductionOrdersPage focus="orders" />} />
        <Route path="production/issue" element={<ProductionOrdersPage focus="issue" />} />
        <Route path="production/wip" element={<ProductionWipPage />} />
        <Route path="production/fg-receipt" element={<ProductionOrdersPage focus="fg-receipt" />} />
        <Route path="production/qc" element={<ProductionQcPage />} />
        <Route path="production/costing" element={<ProductionCostingPage />} />
        <Route path="production/variance" element={<ProductionVariancePage />} />

        {/* Fixed Assets */}
        <Route path="assets/register" element={<FixedAssetsPage title="Asset Register" subtitle="All fixed assets with cost, depreciation and book value" />} />
        <Route path="assets/acquisition" element={<FixedAssetsPage title="Asset Acquisition" subtitle="Record a newly acquired fixed asset" />} />
        <Route path="assets/depreciation" element={<FixedAssetsPage title="Depreciation" subtitle="Run straight-line depreciation for the period" />} />
        <Route path="assets/transfer" element={<AssetLifecyclePage action="transfer" />} />
        <Route path="assets/revaluation" element={<AssetLifecyclePage action="revaluation" />} />
        <Route path="assets/maintenance" element={<AssetLifecyclePage action="maintenance" />} />
        <Route path="assets/disposal" element={<AssetDisposalPage />} />
        <Route path="assets/categories" element={<AssetCategoriesPage />} />
        <Route path="assets/reports" element={<ReportsPage />} />

        {/* Job Work */}
        <Route path="job-work/contracts" element={<JobWorkContractsPage />} />
        <Route path="job-work/orders" element={<JobWorkOrdersPage focus="orders" />} />
        <Route path="job-work/material-receipt" element={<JobWorkOrdersPage focus="material-receipt" />} />
        <Route path="job-work/consumption" element={<JobWorkOrdersPage focus="consumption" />} />
        <Route path="job-work/output" element={<JobWorkOrdersPage focus="output" />} />
        <Route path="job-work/delivery" element={<JobWorkOrdersPage focus="delivery" />} />
        <Route path="job-work/processing-fee" element={<JobWorkOrdersPage focus="processing-fee" />} />
        <Route path="job-work/reports" element={<JobWorkReportsPage />} />

        {/* Approval Center */}
        <Route path="approvals/purchase" element={<ApprovalCenterPage kind="purchase" />} />
        <Route path="approvals/sales" element={<ApprovalCenterPage kind="sales" />} />
        <Route path="approvals/payment" element={<ApprovalCenterPage kind="payment" />} />
        <Route path="approvals/journal" element={<ApprovalCenterPage kind="journal" />} />
        <Route path="approvals/production" element={<ApprovalCenterPage kind="production" />} />
        <Route path="approvals/vat" element={<VatUnmappedPage />} />

        {/* Reports hub */}
        <Route path="reports/sales" element={<ProfitByProductPage />} />
        <Route path="reports/purchase" element={<ReportsPage category="purchase" />} />
        <Route path="reports/inventory" element={<StockMovementPage />} />
        <Route path="reports/accounting" element={<ReportsPage category="accounting" />} />
        <Route path="reports/vat-vds" element={<ReportsPage category="vat-vds" />} />
        <Route path="reports/aging" element={<AgingPage />} />
        <Route path="reports/builder" element={<ReportsPage category="all" />} />
        <Route path="reports/view/:key" element={<ReportViewRoute />} />

        {/* Document Center */}
        <Route path="documents/repository" element={<DocumentRepositoryPage />} />
        <Route path="documents/pdf-export" element={<ReportsPage />} />
        <Route path="documents/excel-export" element={<ReportsPage />} />
        <Route path="documents/access" element={<DocumentAccessPage />} />

        {/* Settings & Administration */}
        <Route path="settings/general" element={<SettingsPage group="general" />} />
        <Route path="settings/numbering" element={<SettingsPage group="numbering" />} />
        <Route path="settings/workflows" element={<WorkflowsPage />} />
        <Route path="settings/notifications" element={<SettingsPage group="notifications" />} />
        <Route path="settings/email" element={<SettingsPage group="email" />} />
        <Route path="settings/two-factor" element={<TwoFactorPage />} />
        <Route path="settings/vat-versions" element={<VatVersionsPage />} />
        <Route path="settings/audit-policy" element={<SettingsPage group="audit-policy" />} />

        {/* Account (bottom bar) */}
        <Route path="profile" element={<ProfilePage />} />
        <Route path="change-password" element={<ChangePasswordPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="help" element={<HelpPage />} />

        {/* Everything else: titled placeholder (API ready) */}
        <Route path="*" element={<ModulePlaceholder />} />
      </Route>
    </Routes>
    </Suspense>
  )
}
