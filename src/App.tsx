import { FAQPage, TermsPage, RefundPolicyPage, ContactPage } from '@/pages/legal/LegalPages';
import RiderLogin from './pages/RiderLogin';
import { NativeSplash } from '@/components/NativeSplash';
import Accounting from "@/pages/accounting/Accounting";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Routes, Route, Navigate } from "react-router-dom";
import { Layout } from "@/components/layout/Layout";
import { ModernLayout } from "@/components/layout/ModernLayout";
import { AuthProvider } from "@/hooks/useAuth";
import { RoleBasedRoute } from "@/components/auth/RoleBasedRoute";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import ResetPassword from "./pages/ResetPassword";
import POS from "./pages/POS";
import POSMain from "./pages/pos/POSMain";
import POSKitchen from "./pages/pos/POSKitchen";
import POSRiderOrders from "./pages/pos/POSRiderOrders";
import MobileSeller from "./pages/MobileSeller";
import CustomerApp from "./pages/CustomerApp";
import MemberPortal from "./pages/MemberPortal";
import TableLanding from "./pages/TableLanding";
import CxLab from "./pages/dev/CxLab";
import NotFound from "./pages/NotFound";
import DigitalReceipt from "./pages/DigitalReceipt";
import FlowLanding from "./pages/flow/FlowLanding";
import FlowPitchDeck from "./pages/flow/FlowPitchDeck";
import FlowOnboarding from "./pages/flow/FlowOnboarding";
import FlowSignup from "./pages/flow/FlowSignup";
import FlowAuthCallback from "./pages/flow/FlowAuthCallback";
import { HomeGate } from "./pages/flow/HomeGate";
import { FlowDetail, FlowPricing, FlowCustomers, FlowAbout } from "./pages/flow/FlowPages";
import AdminDashboard from "./pages/AdminDashboard";
import OrdersManagement from "./pages/OrdersManagement";
import ProfitLoss from "./pages/finance/ProfitLoss";
import CashFlow from "./pages/finance/CashFlow";
import BalanceSheet from "./pages/finance/BalanceSheet";
import OperationalExpenses from "./pages/finance/OperationalExpenses";
import RiderExpenses from "./pages/finance/RiderExpenses";
import { TransactionDetails } from "./pages/TransactionDetails";
import { TransactionsEnhanced } from "./pages/TransactionsEnhanced";
import Branches from "./pages/Branches";
import Riders from "./pages/Riders";
import Inventory from "./pages/Inventory";
import AdminUsers from "./pages/AdminUsers";
import StockTransfer from "./pages/StockTransfer";
import RiderOrders from "./pages/inventory/RiderOrders";
import CustomerManager from "./pages/CustomerManager";
import RiderPerformance from "./pages/RiderPerformance";
import { default as InventoryBranchTransfer } from "./pages/inventory/BranchTransfer";
import PurchasingSimple from "./pages/inventory/PurchasingSimple";
import { SmallBranchStockManagement } from "./components/inventory/SmallBranchStockManagement";
import { LocationAnalytics } from "./pages/analytics/LocationAnalytics";
import CentralKitchenAnalytics from "./pages/analytics/CentralKitchen";
import CashDeposit from "./pages/analytics/CashDeposit";
import WasteManagementPage from "./pages/inventory/WasteManagementPage";
import RawMaterials from "./pages/inventory/RawMaterials";
import CogsCalculator from "./pages/master/CogsCalculator";
import ProcurementInvoice from "./pages/inventory/ProcurementInvoice";
import SalesInvoicing from "./pages/invoicing/SalesInvoicing";
import ModuleAccess from "./pages/settings/ModuleAccess";
import POSQueueDisplay from "./pages/pos/POSQueueDisplay";
import POSCustomerDisplay from "./pages/pos/POSCustomerDisplay";
import POSDashboard from "./pages/pos/POSDashboard";
import POSSettings from "./pages/pos/POSSettings";
import POSReportsPage from "./pages/pos/POSReportsPage";
import POSBackOfficeReports from "./pages/reports/POSBackOfficeReports";
import POSProfitLossPage from "./pages/reports/POSProfitLoss";
import POSTransactionsPage from "./pages/pos/POSTransactionsPage";
import POSCashierPage from "./pages/pos/POSCashierPage";
import StockCardRider from "./pages/inventory/StockCardRider";
import SettingsUserManagement from "./pages/settings/UserManagement";
import SettingsRiderManagement from "./pages/settings/RiderManagement";
import BranchManagement from "./pages/settings/BranchManagement";
import RiderReassignment from "./pages/settings/RiderReassignment";
import FixZeroTransactions from "./pages/settings/FixZeroTransactions";
import AppManagement from "./pages/settings/AppManagement";
import PromoBannerManagement from "./pages/settings/PromoBannerManagement";
import LoyaltyManagement from "./pages/settings/LoyaltyManagement";
import CRMManagement from "./pages/settings/CRMManagement";
import { CRM_ROLES, LOYALTY_ROLES } from "@/lib/crm-navigation";
import CustomerAppSettings from "./pages/settings/CustomerAppSettings";
import SubscriptionPlans from "./pages/settings/SubscriptionPlans";
import TenantManagement from "./pages/settings/TenantManagement";
import VoucherManagement from "./pages/settings/VoucherManagement";
import { BranchHubReportLayout } from "./components/layout/BranchHubReportLayout";
import BranchReportLayout from "./components/layout/BranchReportLayout";
import { BranchHubReportDashboard } from "./components/dashboard/BranchHubReportDashboard";
import CreateMalangBranch from "./pages/CreateMalangBranch";
import ProductManagement from "./pages/master/ProductManagement";
import VariantManagement from "./pages/master/VariantManagement";
import RiderIncome from "./pages/finance/RiderIncome";
import PromoManagement from "./pages/settings/PromoManagement";
import BundleManagement from "./pages/settings/BundleManagement";
import POSBranchConfig from "./pages/settings/POSBranchConfig";
import TableManagement from "./pages/master/TableManagement";
import { TABLE_MANAGEMENT_ROLES } from '@/lib/table-management';

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <TooltipProvider>
        <NativeSplash />
        <Toaster />
        <Sonner />
        <Routes>
            {import.meta.env.DEV && <Route path="/cx-lab" element={<CxLab />} />}
            <Route path="/r/:id" element={<DigitalReceipt />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/faq" element={<FAQPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="/refund-policy" element={<RefundPolicyPage />} />
            <Route path="/kontak" element={<ContactPage />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/landing" element={<FlowLanding />} />
            <Route path="/pitch" element={<FlowPitchDeck />} />
            <Route path="/onboarding" element={<FlowOnboarding />} />
            <Route path="/daftar" element={<FlowSignup />} />
            <Route path="/auth/callback" element={<FlowAuthCallback />} />
            <Route path="/produk/:slug" element={<FlowDetail kind="produk" />} />
            <Route path="/solusi/:slug" element={<FlowDetail kind="solusi" />} />
            <Route path="/harga" element={<FlowPricing />} />
            <Route path="/kisah-customer" element={<FlowCustomers />} />
            <Route path="/tentang" element={<FlowAbout />} />
            <Route path="/" element={
              <HomeGate>
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager', 'finance']}>
                <ModernLayout>
                  <AdminDashboard />
                </ModernLayout>
              </RoleBasedRoute>
              </HomeGate>
            } />
            <Route path="/mobile-seller" element={
              <RoleBasedRoute allowedRoles={['rider', 'sb_rider', 'bh_rider']} redirectTo="/rider-login">
                <MobileSeller />
              </RoleBasedRoute>
            } />
            <Route path="/customer-app" element={
              <CustomerApp />
            } />
            <Route path="/customer" element={<CustomerApp />} />
            <Route path="/c/:slug" element={<MemberPortal />} />
            <Route path="/customer-app/:slug" element={<MemberPortal />} />
            <Route path="/table" element={<TableLanding />} />
            <Route path="/rider-login" element={<RiderLogin />} />
            <Route path="/admin" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager', 'finance']}>
                <ModernLayout>
                  <AdminDashboard />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/analytics/central-kitchen" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager']}>
                <ModernLayout>
                  <CentralKitchenAnalytics />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/analytics/cash-deposit" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager']}>
                <ModernLayout>
                  <CashDeposit />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/pos" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager', 'bh_kasir', 'sb_kasir', '2_Hub_Kasir', '3_SB_Kasir']}>
                <POSMain />
              </RoleBasedRoute>
            } />
            <Route path="/tv" element={<POSQueueDisplay />} />
            <Route path="/tv/:code" element={<POSQueueDisplay />} />
            <Route path="/display" element={<POSCustomerDisplay />} />
            <Route path="/display/:code" element={<POSCustomerDisplay />} />
            <Route path="/kds" element={<POSKitchen kiosk />} />
            <Route path="/pos/dashboard" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager', 'bh_kasir', 'sb_kasir', '2_Hub_Kasir', '3_SB_Kasir']}>
                <POSDashboard />
              </RoleBasedRoute>
            } />
            <Route path="/pos/transactions" element={<RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager', 'bh_kasir', 'sb_kasir', '2_Hub_Kasir', '3_SB_Kasir']}><POSTransactionsPage /></RoleBasedRoute>} />
            <Route path="/pos/reports" element={<RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager', 'bh_kasir', 'sb_kasir', '2_Hub_Kasir', '3_SB_Kasir']}><POSReportsPage /></RoleBasedRoute>} />
            <Route path="/pos/cashier" element={<RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager', 'bh_kasir', 'sb_kasir', '2_Hub_Kasir', '3_SB_Kasir']}><POSCashierPage /></RoleBasedRoute>} />
            <Route path="/pos/settings" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager', 'bh_kasir', 'sb_kasir', '2_Hub_Kasir', '3_SB_Kasir']}>
                <POSSettings />
              </RoleBasedRoute>
            } />
            <Route path="/pos/queue" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager', 'bh_kasir', 'sb_kasir', '2_Hub_Kasir', '3_SB_Kasir', '1_HO_Admin', '2_Hub_Branch_Manager', '3_SB_Branch_Manager']}>
                <POSQueueDisplay />
              </RoleBasedRoute>
            } />
            <Route path="/pos/rider-orders" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager', 'bh_kasir', 'sb_kasir', '2_Hub_Kasir', '3_SB_Kasir']}>
                <POSRiderOrders />
              </RoleBasedRoute>
            } />
            <Route path="/pos/kds" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager', 'bh_kasir', 'sb_kasir', '2_Hub_Kasir', '3_SB_Kasir']}>
                <POSKitchen />
              </RoleBasedRoute>
            } />
            <Route path="/pos-legacy" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager']}>
                <Layout>
                  <POS />
                </Layout>
              </RoleBasedRoute>
            } />
            <Route path="/branches" element={
              <RoleBasedRoute allowedRoles={['ho_admin']}>
                <ModernLayout>
                  <Branches />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/riders" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager']}>
                <ModernLayout>
                  <Riders />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/customers" element={<Navigate to="/settings/app-management/crm" replace />} />
            <Route path="/customers-legacy" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager', 'rider', 'sb_rider', 'bh_rider']}>
                <ModernLayout>
                  <CustomerManager />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/orders-management" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager']}>
                <ModernLayout>
                  <OrdersManagement />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/rider-performance" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager']}>
                <ModernLayout>
                  <RiderPerformance />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/location-analytics" element={
                <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager', 'bh_report']}>
                  <ModernLayout>
                    <LocationAnalytics />
                  </ModernLayout>
                </RoleBasedRoute>
              } />
            <Route path="/finance" element={<Navigate to="/accounting/profit-loss" replace />} />
            <Route path="/finance/profit-loss" element={<Navigate to="/accounting/profit-loss" replace />} />
            <Route path="/finance/cash-flow" element={<Navigate to="/accounting/profit-loss" replace />} />
            <Route path="/finance/balance-sheet" element={<Navigate to="/accounting/trial-balance" replace />} />
            <Route path="/finance/operational-expenses" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager', 'finance']}>
                <ModernLayout>
                  <OperationalExpenses />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/accounting/:tab?" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'ho_owner', 'ho_staff', 'branch_manager', 'sb_branch_manager', 'finance']}>
                <ModernLayout>
                  <Accounting />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/finance/rider-expenses" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager', 'finance']}>
                <ModernLayout>
                  <RiderExpenses />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/transaction-details" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager', 'finance']}>
                <ModernLayout>
                  <TransactionDetails />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/transactions" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager', 'finance']}>
                <ModernLayout>
                  <TransactionsEnhanced />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/inventory" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager']}>
                <ModernLayout>
                  <Inventory />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/sales" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager']}>
                <ModernLayout>
                  <TransactionsEnhanced />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/admin-users" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager']}>
                <ModernLayout>
                  <AdminUsers />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/reports" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager']}>
                <ModernLayout>
                  <TransactionsEnhanced />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/settings" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager']}>
                <ModernLayout>
                  <SettingsUserManagement />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/settings/users" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager']}>
                <ModernLayout>
                  <SettingsUserManagement />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/settings/riders" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager']}>
                <ModernLayout>
                  <SettingsRiderManagement />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/settings/branches" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager']}>
                <ModernLayout>
                  <BranchManagement />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/settings/rider-reassignment" element={
              <RoleBasedRoute allowedRoles={['ho_admin']}>
                <ModernLayout>
                  <RiderReassignment />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/settings/app-management" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', '1_HO_Admin', '1_HO_Owner', '2_Hub_Branch_Manager']}>
                <ModernLayout>
                  <AppManagement />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/settings/app-management/promo-banners" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', '1_HO_Admin', '1_HO_Owner', '2_Hub_Branch_Manager']}>
                <ModernLayout>
                  <PromoBannerManagement />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/settings/app-management/loyalty" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', '1_HO_Admin', '1_HO_Owner', '1_HO_Staff', '2_Hub_Branch_Manager']}>
                <ModernLayout>
                  <LoyaltyManagement />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/crm" element={<Navigate to="/crm/dashboard" replace />} />
            <Route path="/crm/loyalty/:section" element={<RoleBasedRoute allowedRoles={LOYALTY_ROLES}><ModernLayout><LoyaltyManagement /></ModernLayout></RoleBasedRoute>} />
            <Route path="/crm/:section" element={<RoleBasedRoute allowedRoles={CRM_ROLES}><ModernLayout><CRMManagement /></ModernLayout></RoleBasedRoute>} />
            <Route path="/settings/app-management/crm" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'ho_owner', 'branch_manager', 'sb_branch_manager', 'finance', '1_HO_Admin', '1_HO_Owner', '2_Hub_Branch_Manager', '3_SB_Branch_Manager']}>
                <ModernLayout>
                  <CRMManagement />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/settings/app-management/vouchers" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', '1_HO_Admin', '1_HO_Owner', '2_Hub_Branch_Manager']}>
                <ModernLayout>
                  <VoucherManagement />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/settings/tenants" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'ho_owner', '1_HO_Admin', '1_HO_Owner']}>
                <ModernLayout>
                  <TenantManagement />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/settings/app-management/subscriptions" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', '1_HO_Admin', '1_HO_Owner', '2_Hub_Branch_Manager']}>
                <ModernLayout>
                  <SubscriptionPlans />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/settings/app-management/customer-app" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', '1_HO_Admin', '1_HO_Owner', '2_Hub_Branch_Manager']}>
                <ModernLayout>
                  <CustomerAppSettings />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/settings/promo-management" element={
              <RoleBasedRoute allowedRoles={['ho_admin', '1_HO_Admin', '1_HO_Owner']}>
                <ModernLayout>
                  <PromoManagement />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/settings/bundle-management" element={
              <RoleBasedRoute allowedRoles={['ho_admin', '1_HO_Admin', '1_HO_Owner']}>
                <ModernLayout>
                  <BundleManagement />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/settings/pos-branches" element={
              <RoleBasedRoute allowedRoles={['ho_admin', '1_HO_Admin', '1_HO_Owner', 'branch_manager', 'sb_branch_manager', '2_Hub_Branch_Manager', '3_SB_Branch_Manager']}>
                <ModernLayout>
                  <POSBranchConfig />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/settings/fix-transactions" element={
              <RoleBasedRoute allowedRoles={['ho_admin']}>
                <ModernLayout>
                  <FixZeroTransactions />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/help" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager']}>
                <ModernLayout>
                  <AdminUsers />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/inventory/rider-orders" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager']}>
                <ModernLayout>
                  <RiderOrders />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/stock-transfer" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager']}>
                <ModernLayout>
                  <StockTransfer />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/inventory/branch-transfer" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager']}>
                <ModernLayout>
                  <InventoryBranchTransfer />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/inventory/raw-materials" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'ho_owner', 'ho_staff', 'branch_manager', 'sb_branch_manager', '1_HO_Admin', '1_HO_Owner', '1_HO_Staff', '2_Hub_Branch_Manager', '3_SB_Branch_Manager']}>
                <ModernLayout>
                  <RawMaterials />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/master/cogs" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'ho_owner', 'ho_staff', 'branch_manager', 'sb_branch_manager', '1_HO_Admin', '1_HO_Owner', '1_HO_Staff', '2_Hub_Branch_Manager', '3_SB_Branch_Manager']}>
                <ModernLayout>
                  <CogsCalculator />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/master/tables" element={<RoleBasedRoute allowedRoles={TABLE_MANAGEMENT_ROLES}><ModernLayout><TableManagement /></ModernLayout></RoleBasedRoute>} />
            {[
              ['/inventory/procurement', <ProcurementInvoice />],
              ['/invoicing/purchase-orders', <ProcurementInvoice tab="new" />],
              ['/invoicing/purchase-invoices', <ProcurementInvoice tab="debt" />],
              ['/invoicing/suppliers', <ProcurementInvoice tab="supplier" />],
              ['/invoicing/sales', <SalesInvoicing mode="invoice" />],
              ['/invoicing/sales-orders', <SalesInvoicing mode="order" />],
              ['/invoicing/customers', <SalesInvoicing mode="customers" />],
            ].map(([path, el]) => (
              <Route key={path as string} path={path as string} element={
                <RoleBasedRoute allowedRoles={['ho_admin', 'ho_owner', 'ho_staff', 'branch_manager', 'sb_branch_manager', '1_HO_Admin', '1_HO_Owner', '1_HO_Staff', '2_Hub_Branch_Manager', '3_SB_Branch_Manager', 'finance']}>
                  <ModernLayout key={path as string}>{el}</ModernLayout>
                </RoleBasedRoute>
              } />
            ))}
            <Route path="/settings/module-access" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'ho_owner', '1_HO_Admin', '1_HO_Owner']}>
                <ModernLayout>
                  <ModuleAccess />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/inventory/waste-management" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager', '1_HO_Admin', '1_HO_Owner', '2_Hub_Branch_Manager', '3_SB_Branch_Manager']}>
                <ModernLayout>
                  <WasteManagementPage />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/inventory/stock-card-rider" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager', '1_HO_Admin', '1_HO_Owner', '2_Hub_Branch_Manager', '3_SB_Branch_Manager']}>
                <ModernLayout>
                  <StockCardRider />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            
            {/* Small Branch Specific Routes */}
            <Route path="/inventory/purchasing" element={
              <RoleBasedRoute allowedRoles={['sb_branch_manager']}>
                <ModernLayout>
                  <PurchasingSimple />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            
            <Route path="/inventory/small-branch-stock" element={
              <RoleBasedRoute allowedRoles={['sb_branch_manager']}>
                <ModernLayout>
                  <SmallBranchStockManagement />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/reports/pos" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'ho_owner', 'finance', 'branch_manager', 'sb_branch_manager', '1_HO_Admin', '1_HO_Owner', '2_Hub_Branch_Manager', '3_SB_Branch_Manager']}>
                <ModernLayout>
                  <POSBackOfficeReports />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/reports/pos-profit-loss" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'ho_owner', 'finance', 'branch_manager', 'sb_branch_manager', '1_HO_Admin', '1_HO_Owner', '2_Hub_Branch_Manager', '3_SB_Branch_Manager']}>
                <ModernLayout>
                  <POSProfitLossPage />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/reports/sales" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager']}>
                <ModernLayout>
                  <TransactionsEnhanced />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/reports/inventory" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager']}>
                <ModernLayout>
                  <Inventory />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/reports/financial" element={<Navigate to="/accounting/profit-loss" replace />} />
            <Route path="/admin/users" element={
              <RoleBasedRoute allowedRoles={['ho_admin']}>
                <ModernLayout>
                  <AdminUsers />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            <Route path="/admin/create-malang-branch" element={
              <RoleBasedRoute allowedRoles={['ho_admin']}>
                <ModernLayout>
                  <CreateMalangBranch />
                </ModernLayout>
              </RoleBasedRoute>
            } />
            
            <Route path="/branch-report" element={
              <RoleBasedRoute allowedRoles={['sb_report']}>
                <BranchReportLayout />
              </RoleBasedRoute>
            } />
            {/* Branch Hub Report Routes */}
            <Route path="/bh-report-dashboard" element={
              <RoleBasedRoute allowedRoles={['bh_report']}>
                <BranchHubReportLayout>
                  <BranchHubReportDashboard />
                </BranchHubReportLayout>
              </RoleBasedRoute>
            } />
            <Route path="/bh-report-transactions" element={
              <RoleBasedRoute allowedRoles={['bh_report']}>
                <BranchHubReportLayout>
                  <TransactionsEnhanced />
                </BranchHubReportLayout>
              </RoleBasedRoute>
            } />
            <Route path="/bh-report-transaction-details" element={
              <RoleBasedRoute allowedRoles={['bh_report']}>
                <BranchHubReportLayout>
                  <TransactionDetails />
                </BranchHubReportLayout>
              </RoleBasedRoute>
            } />
            <Route path="/bh-report-rider-performance" element={
              <RoleBasedRoute allowedRoles={['bh_report']}>
                <BranchHubReportLayout>
                  <RiderPerformance />
                </BranchHubReportLayout>
              </RoleBasedRoute>
            } />
            <Route path="/bh-report-waste-management" element={
              <RoleBasedRoute allowedRoles={['bh_report']}>
                <BranchHubReportLayout>
                  <WasteManagementPage />
                </BranchHubReportLayout>
              </RoleBasedRoute>
            } />
            <Route path="/bh-report-profit-loss" element={
              <RoleBasedRoute allowedRoles={['bh_report']}>
                <BranchHubReportLayout>
                  <ProfitLoss />
                </BranchHubReportLayout>
              </RoleBasedRoute>
            } />
            <Route path="/bh-report-cash-flow" element={
              <RoleBasedRoute allowedRoles={['bh_report']}>
                <BranchHubReportLayout>
                  <CashFlow />
                </BranchHubReportLayout>
              </RoleBasedRoute>
            } />
            
            {/* Data Master Routes */}
            <Route path="/master/products" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager']}>
                <ModernLayout>
                  <ProductManagement />
                </ModernLayout>
              </RoleBasedRoute>
            } />

            <Route path="/master/variants" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager']}>
                <ModernLayout>
                  <VariantManagement />
                </ModernLayout>
              </RoleBasedRoute>
            } />

            {/* Rider Income */}
            <Route path="/finance/rider-income" element={
              <RoleBasedRoute allowedRoles={['ho_admin', 'branch_manager', 'sb_branch_manager', 'finance']}>
                <ModernLayout>
                  <RiderIncome />
                </ModernLayout>
              </RoleBasedRoute>
            } />

            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
        </Routes>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
