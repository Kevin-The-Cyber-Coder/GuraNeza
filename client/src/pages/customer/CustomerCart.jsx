import { Link } from 'react-router-dom';
import DashboardPlaceholder from '../../components/DashboardPlaceholder';

const CustomerCart = () => (
  <DashboardPlaceholder
    title="Cart"
    description="Your cart is currently managed on the storefront. A server-backed dashboard cart view will be added when cart APIs are implemented. No mock cart data is shown."
    actions={[<Link key="cart" className="btn btn--primary" to="/cart">Open storefront cart</Link>]}
  />
);

export default CustomerCart;
