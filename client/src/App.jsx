import { Routes, Route } from 'react-router-dom';
import Header from './components/Header';
import Footer from './components/Footer';
import ScrollToTop from './components/ScrollToTop';
import AdminRoute from './components/AdminRoute';
import SellerRoute from './components/SellerRoute';
import CustomerRoute from './components/CustomerRoute';
import WelcomeModal from './components/WelcomeModal';
import DashboardPlaceholder from './components/DashboardPlaceholder';

import Home from './pages/Home';
import Shop from './pages/Shop';
import PublicShop from './pages/PublicShop';
import ProductDetail from './pages/ProductDetail';
import ProductReviews from './pages/ProductReviews';
import Cart from './pages/Cart';
import Checkout from './pages/Checkout';
import OrderSuccess from './pages/OrderSuccess';
import Login from './pages/Login';
import Register from './pages/Register';
import MyOrders from './pages/MyOrders';
import OrderDetail from './pages/OrderDetail';
import TrackOrder from './pages/TrackOrder';
import Contact from './pages/Contact';
import BecomeSeller from './pages/BecomeSeller';
import SellerApplicationStatus from './pages/SellerApplicationStatus';
import SellerActivate from './pages/SellerActivate';
import ChangePassword from './pages/ChangePassword';
import NotFound from './pages/NotFound';

import AdminDashboard from './pages/admin/AdminDashboard';
import AdminProducts from './pages/admin/AdminProducts';
import AdminOrders from './pages/admin/AdminOrders';
import AdminContacts from './pages/admin/AdminContacts';
import AdminSellerApplications from './pages/admin/AdminSellerApplications';
import AdminSellers from './pages/admin/AdminSellers';
import AdminShops from './pages/admin/AdminShops';
import AdminCustomers from './pages/admin/AdminCustomers';
import AdminAuditLogs from './pages/admin/AdminAuditLogs';
import AdminNotifications from './pages/admin/AdminNotifications';
import AdminSecurity from './pages/admin/AdminSecurity';
import AdminCategories from './pages/admin/AdminCategories';
import AdminSettings from './pages/admin/AdminSettings';
import AdminAnalytics from './pages/admin/AdminAnalytics';
import AdminPayments from './pages/admin/AdminPayments';
import AdminDelivery from './pages/admin/AdminDelivery';
import AdminCoupons from './pages/admin/AdminCoupons';
import AdminReviews from './pages/admin/AdminReviews';
import AdminAnnouncements from './pages/admin/AdminAnnouncements';
import AdminSubscriptions from './pages/admin/AdminSubscriptions';
import AdminSupport from './pages/admin/AdminSupport';

import SellerDashboard from './pages/seller/SellerDashboard';
import SellerShop from './pages/seller/SellerShop';
import SellerProducts from './pages/seller/SellerProducts';
import SellerOrders from './pages/seller/SellerOrders';
import SellerAnalytics from './pages/seller/SellerAnalytics';
import SellerInventory from './pages/seller/SellerInventory';
import SellerOrderDetail from './pages/seller/SellerOrderDetail';
import SellerCustomers from './pages/seller/SellerCustomers';
import SellerNotifications from './pages/seller/SellerNotifications';
import SellerProfile from './pages/seller/SellerProfile';
import SellerSettings from './pages/seller/SellerSettings';
import SellerAddProduct from './pages/seller/SellerAddProduct';
import SellerReviews from './pages/seller/SellerReviews';
import SellerPromotions from './pages/seller/SellerPromotions';
import SellerCoupons from './pages/seller/SellerCoupons';
import SellerInquiries from './pages/seller/SellerInquiries';
import SellerSupport from './pages/seller/SellerSupport';
import SellerSubscriptions from './pages/seller/SellerSubscriptions';

import CustomerDashboard from './pages/customer/CustomerDashboard';
import CustomerOrders from './pages/customer/CustomerOrders';
import CustomerProfile from './pages/customer/CustomerProfile';
import CustomerPlaceholderPage from './pages/customer/CustomerPlaceholderPage';
import CustomerWishlist from './pages/customer/CustomerWishlist';
import CustomerFavoriteShops from './pages/customer/CustomerFavoriteShops';
import CustomerAddresses from './pages/customer/CustomerAddresses';
import CustomerNotifications from './pages/customer/CustomerNotifications';
import CustomerReviews from './pages/customer/CustomerReviews';
import CustomerSupport from './pages/customer/CustomerSupport';
import CustomerPayments from './pages/customer/CustomerPayments';
import CustomerSettings from './pages/customer/CustomerSettings';

const StoreLayout = ({ children }) => (
  <>
    <Header />
    <main>{children}</main>
    <Footer />
  </>
);

const AdminPlaceholder = ({ title, description }) => (
  <DashboardPlaceholder title={title} description={description} requiredRole="SUPER_ADMIN" />
);

const SellerPlaceholder = ({ title, description }) => (
  <DashboardPlaceholder title={title} description={description} requiredRole="SELLER" />
);

const App = () => (
  <>
    <ScrollToTop />
    <WelcomeModal />
    <Routes>
      {/* Public storefront */}
      <Route path="/" element={<StoreLayout><Home /></StoreLayout>} />
      <Route path="/shop" element={<StoreLayout><Shop /></StoreLayout>} />
      <Route path="/shops/:id" element={<StoreLayout><PublicShop /></StoreLayout>} />
      <Route path="/product/:id" element={<StoreLayout><ProductDetail /></StoreLayout>} />
      <Route path="/product/:id/reviews" element={<StoreLayout><ProductReviews /></StoreLayout>} />
      <Route path="/cart" element={<StoreLayout><Cart /></StoreLayout>} />
      <Route path="/checkout" element={<StoreLayout><Checkout /></StoreLayout>} />
      <Route path="/order-success/:orderNumber" element={<StoreLayout><OrderSuccess /></StoreLayout>} />
      <Route path="/login" element={<StoreLayout><Login /></StoreLayout>} />
      <Route path="/register" element={<StoreLayout><Register /></StoreLayout>} />
      <Route path="/my-orders" element={<StoreLayout><MyOrders /></StoreLayout>} />
      <Route path="/orders/:id" element={<StoreLayout><OrderDetail /></StoreLayout>} />
      <Route path="/track-order" element={<StoreLayout><TrackOrder /></StoreLayout>} />
      <Route path="/contact" element={<StoreLayout><Contact /></StoreLayout>} />
      <Route path="/become-a-seller" element={<StoreLayout><BecomeSeller /></StoreLayout>} />
      <Route path="/seller-application/status" element={<StoreLayout><SellerApplicationStatus /></StoreLayout>} />
      <Route path="/seller/activate" element={<StoreLayout><SellerActivate /></StoreLayout>} />
      <Route path="/change-password" element={<StoreLayout><ChangePassword /></StoreLayout>} />

      {/* Admin area */}
      <Route element={<AdminRoute />}>
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="/admin/seller-applications" element={<AdminSellerApplications />} />
        <Route path="/admin/sellers" element={<AdminSellers />} />
        <Route path="/admin/shops" element={<AdminShops />} />
        <Route path="/admin/customers" element={<AdminCustomers />} />
        <Route path="/admin/products" element={<AdminProducts />} />
        <Route path="/admin/categories" element={<AdminCategories />} />
        <Route path="/admin/orders" element={<AdminOrders />} />
        <Route path="/admin/payments" element={<AdminPayments />} />
        <Route path="/admin/commissions" element={<AdminPlaceholder title="Commissions" description="Commission policy configuration will appear here with auditable workflows." />} />
        <Route path="/admin/payouts" element={<AdminPlaceholder title="Payouts" description="Payout review and authorization workflows will appear here when payout records are implemented." />} />
        <Route path="/admin/delivery" element={<AdminDelivery />} />
        <Route path="/admin/coupons" element={<AdminCoupons />} />
        <Route path="/admin/reviews" element={<AdminReviews />} />
        <Route path="/admin/disputes" element={<AdminPlaceholder title="Disputes" description="Dispute handling workflows will appear here when dispute records are implemented." />} />
        <Route path="/admin/analytics" element={<AdminAnalytics />} />
        <Route path="/admin/advertisements" element={<AdminPlaceholder title="Advertisements" description="Marketplace advertisement management will appear here when ad workflows are implemented." />} />
        <Route path="/admin/notifications" element={<AdminNotifications />} />
        <Route path="/admin/announcements" element={<AdminAnnouncements />} />
        <Route path="/admin/subscriptions" element={<AdminSubscriptions />} />
        <Route path="/admin/support" element={<AdminSupport />} />
        <Route path="/admin/staff" element={<AdminPlaceholder title="Staff and Permissions" description="Staff and permission management will appear here if staff accounts are enabled. No staff accounts exist yet; no mock data is shown." />} />
        <Route path="/admin/audit-logs" element={<AdminAuditLogs />} />
        <Route path="/admin/settings" element={<AdminSettings />} />
        <Route path="/admin/security" element={<AdminSecurity />} />
        <Route path="/admin/contacts" element={<AdminContacts />} />
      </Route>

      {/* Seller area */}
      <Route element={<SellerRoute />}>
        <Route path="/seller" element={<SellerDashboard />} />
        <Route path="/seller/shop" element={<SellerShop />} />
        <Route path="/seller/products" element={<SellerProducts />} />
        <Route path="/seller/products/new" element={<SellerAddProduct />} />
        <Route path="/seller/inventory" element={<SellerInventory />} />
        <Route path="/seller/orders" element={<SellerOrders />} />
        <Route path="/seller/orders/:id" element={<SellerOrderDetail />} />
        <Route path="/seller/analytics" element={<SellerAnalytics />} />
        <Route path="/seller/earnings" element={<SellerPlaceholder title="Earnings" description="Earnings reporting will appear here when financial reporting APIs are implemented." />} />
        <Route path="/seller/payouts" element={<SellerPlaceholder title="Payouts" description="Payout requests and history will appear here when payout APIs are implemented." />} />
        <Route path="/seller/customers" element={<SellerCustomers />} />
        <Route path="/seller/reviews" element={<SellerReviews />} />
        <Route path="/seller/promotions" element={<SellerPromotions />} />
        <Route path="/seller/coupons" element={<SellerCoupons />} />
        <Route path="/seller/inquiries" element={<SellerInquiries />} />
        <Route path="/seller/notifications" element={<SellerNotifications />} />
        <Route path="/seller/staff" element={<SellerPlaceholder title="Staff Management" description="Seller staff management will appear here if staff accounts are enabled." />} />
        <Route path="/seller/settings" element={<SellerSettings />} />
        <Route path="/seller/profile" element={<SellerProfile />} />
        <Route path="/seller/support" element={<SellerSupport />} />
        <Route path="/seller/subscriptions" element={<SellerSubscriptions />} />
      </Route>

      {/* Customer area */}
      <Route element={<CustomerRoute />}>
        <Route path="/account" element={<CustomerDashboard />} />
        <Route path="/account/orders" element={<CustomerOrders />} />
        <Route path="/account/track" element={<CustomerPlaceholderPage title="Order Tracking" description="Track your orders here. For now, use the public Track Order page for order-number tracking." />} />
        <Route path="/account/wishlist" element={<CustomerWishlist />} />
        <Route path="/account/favorite-shops" element={<CustomerFavoriteShops />} />
        <Route path="/account/cart" element={<CustomerPlaceholderPage title="Cart" description="Your cart is available on the storefront. A dashboard cart view will be added when server-side cart APIs are implemented." />} />
        <Route path="/account/addresses" element={<CustomerAddresses />} />
        <Route path="/account/profile" element={<CustomerProfile />} />
        <Route path="/account/notifications" element={<CustomerNotifications />} />
        <Route path="/account/reviews" element={<CustomerReviews />} />
        <Route path="/account/support" element={<CustomerSupport />} />
        <Route path="/account/payments" element={<CustomerPayments />} />
        <Route path="/account/settings" element={<CustomerSettings />} />
      </Route>

      <Route path="*" element={<StoreLayout><NotFound /></StoreLayout>} />
    </Routes>
  </>
);

export default App;
