import { Link } from 'react-router-dom';
import { ordersAPI } from '../../services/api';
import { StatusBadge } from '../../components/Common';
import { PageHeader, ResourcePanel, pickList, useResource } from '../../components/ResourcePanel';
import { formatRWF, formatDate } from '../../utils/helpers';

const CustomerTrack = () => {
  const { data, loading, error, load } = useResource(() => ordersAPI.mine());
  const items = pickList(data, ['orders']);
  return (
    <div className="admin-page">
      <PageHeader eyebrow="Account" title="Order Tracking" description="Track your real orders and their current status. For public order-number lookup, use the Track Order page." actions={<Link className="btn btn--outline" to="/track-order">Public track order</Link>} />
      <ResourcePanel title="Your orders" loading={loading} error={error} onRetry={load} onRefresh={load} items={items} emptyTitle="No orders yet" emptyMessage="When you place orders, their status will appear here." columns={[
        { key: 'orderNumber', label: 'Order', render: (o) => <Link to={`/orders/${o._id}`}>{o.orderNumber}</Link> },
        { key: 'status', label: 'Status', render: (o) => <StatusBadge status={o.status} /> },
        { key: 'total', label: 'Total', render: (o) => formatRWF(o.pricing?.total || o.total || 0) },
        { key: 'createdAt', label: 'Placed', render: (o) => formatDate(o.createdAt) },
      ]} />
    </div>
  );
};

export default CustomerTrack;
