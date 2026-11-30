import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { CheckCircle2, Package, Truck, Mail, ArrowRight, MapPin } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ordersAPI } from '../services/api';
import { formatRWF, formatDate } from '../utils/helpers';

const STORAGE_KEY = 'guraneza_order_success';

const readSavedOrder = () => {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null');
  } catch {
    return null;
  }
};

const OrderSuccess = () => {
  const { orderNumber } = useParams();
  const { state } = useLocation();
  const { isAuthenticated } = useAuth();
  const [order, setOrder] = useState(state?.order || null);

  useEffect(() => {
    let cancelled = false;
    const incoming = state?.order;

    if (incoming) {
      // Keep just enough non-sensitive detail to restore the page after a refresh.
      try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
          orderNumber: incoming.orderNumber || orderNumber,
          id: incoming._id || null,
          email: incoming.customer?.email || null,
        }));
      } catch { /* non-blocking */ }
      setOrder(incoming);
      return undefined;
    }

    const saved = readSavedOrder();
    const record = saved?.orderNumber === orderNumber ? saved : null;
    if (!record) return undefined;

    const load = async () => {
      try {
        let data;
        if (isAuthenticated && record.id) {
          data = await ordersAPI.get(record.id);
        } else if (record.email) {
          data = await ordersAPI.track({ orderNumber: record.orderNumber, email: record.email });
        } else if (isAuthenticated) {
          const list = await ordersAPI.mine();
          const match = (list.orders || []).find((o) => o.orderNumber === record.orderNumber);
          if (match) data = { order: match };
        }
        if (!cancelled && data?.order) setOrder(data.order);
      } catch {
        // Without verifiable details we only show the order number.
      }
    };
    load();
    return () => { cancelled = true; };
  }, [orderNumber, state, isAuthenticated]);

  const total = Number(order?.pricing?.total);
  const hasRealTotal = Number.isFinite(total) && total > 0;
  const itemCount = order?.items?.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0) || 0;

  return (
    <div className="container page-section success-page">
      <div className="success-card">
        <div className="success-card__icon"><CheckCircle2 size={54} /></div>
        <span className="eyebrow">Order confirmed</span>
        <h1>Thank you for shopping with GuraNeza!</h1>
        <p>Your order has been placed successfully. We will get it ready and deliver it to you in Kigali as soon as possible.</p>

        <div className="success-card__number">
          <span>Order number</span>
          <strong>{orderNumber}</strong>
        </div>

        {order && (
          <div className="success-card__details">
            {itemCount > 0 && (
              <div><Package size={19} /><span><small>Items</small><strong>{itemCount} product{itemCount === 1 ? '' : 's'}</strong></span></div>
            )}
            {order.shipping?.city && (
              <div><Truck size={19} /><span><small>Delivery to</small><strong>{order.shipping.city}, {order.shipping.country || 'Rwanda'}</strong></span></div>
            )}
            {order.shipping?.address && (
              <div><MapPin size={19} /><span><small>Address</small><strong>{order.shipping.address}</strong></span></div>
            )}
            {order.customer?.email && (
              <div><Mail size={19} /><span><small>Confirmation sent to</small><strong>{order.customer.email}</strong></span></div>
            )}
          </div>
        )}

        {hasRealTotal && (
          <div className="success-card__total">
            <span>Order total</span>
            <strong>{formatRWF(total)}</strong>
            <small>{order.createdAt ? formatDate(order.createdAt) : ''}</small>
          </div>
        )}

        <div className="success-card__actions">
          <Link to="/track-order" className="btn btn--primary btn--lg">Track this order <ArrowRight size={17} /></Link>
          <Link to="/shop" className="btn btn--outline btn--lg">Keep shopping</Link>
        </div>
        <p className="success-card__footnote">Questions? <Link to="/contact">Contact our team</Link> and we will be happy to help.</p>
      </div>
    </div>
  );
};

export default OrderSuccess;
