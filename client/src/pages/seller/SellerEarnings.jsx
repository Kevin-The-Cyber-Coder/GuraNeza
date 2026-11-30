import { payoutsAPI } from '../../services/api';
import { Loader, ErrorState } from '../../components/Common';
import { PageHeader, useResource } from '../../components/ResourcePanel';
import { formatRWF } from '../../utils/helpers';

const Stat = ({ label, value }) => (
  <div className="admin-card" style={{ padding: 18 }}>
    <div style={{ color: '#6b7280', fontSize: 13 }}>{label}</div>
    <div style={{ fontSize: 24, fontWeight: 700, marginTop: 6 }}>{value}</div>
  </div>
);

const SellerEarnings = () => {
  const { data, loading, error, load } = useResource(() => payoutsAPI.earnings());
  const e = data?.earnings;
  return (
    <div className="admin-page">
      <PageHeader eyebrow="Finance" title="Earnings" description="Earnings are calculated from real delivered orders for your products, minus the active commission policy. No payment provider transfer is performed here." />
      {loading ? <Loader label="Loading earnings..." /> : error ? <ErrorState message={error} onRetry={load} /> : e ? (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 16 }}>
            <Stat label="Gross delivered sales" value={formatRWF(e.gross, e.currency)} />
            <Stat label="Commission rate" value={`${e.commissionRatePercent}%`} />
            <Stat label="Commission" value={formatRWF(e.commission, e.currency)} />
            <Stat label="Net earnings" value={formatRWF(e.net, e.currency)} />
            <Stat label="Reserved / paid out" value={formatRWF(e.reserved, e.currency)} />
            <Stat label="Available for payout" value={formatRWF(e.available, e.currency)} />
          </div>
          <div className="admin-card" style={{ padding: 18 }}>
            <p style={{ margin: 0, color: '#4b5563' }}>Delivered orders counted: <strong>{e.deliveredOrderCount}</strong>. Pending/approved payouts reserve balance until finalized.</p>
          </div>
        </>
      ) : null}
    </div>
  );
};

export default SellerEarnings;
