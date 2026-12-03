import { useState } from 'react';
import { payoutsAPI } from '../../services/api';
import { StatusBadge } from '../../components/Common';
import { PageHeader, ResourcePanel, pickList, useResource } from '../../components/ResourcePanel';
import { useToast } from '../../context/ToastContext';
import { formatRWF, formatDate } from '../../utils/helpers';

const nextStatuses = { pending: ['approved', 'rejected'], approved: ['paid', 'rejected'] };

const AdminPayouts = () => {
  const toast = useToast();
  const { data, loading, error, load } = useResource(() => payoutsAPI.all());
  const [busyId, setBusyId] = useState('');
  const [notes, setNotes] = useState({});
  const items = pickList(data, ['payouts']);

  const update = async (id, status) => {
    setBusyId(id + status);
    try {
      await payoutsAPI.updateStatus(id, { status, adminNote: notes[id] || '' });
      toast.success(`Payout ${status}`);
      load();
    } catch (e) { toast.error(e.message); } finally { setBusyId(''); }
  };

  return (
    <div className="admin-page">
      <PageHeader eyebrow="Finance" title="Payouts" description="Review seller payout requests. Status changes are audited. No automatic money transfer is performed." />
      <ResourcePanel title="Payout requests" loading={loading} error={error} onRetry={load} onRefresh={load} items={items} emptyTitle="No payout requests" emptyMessage="Seller payout requests will appear here when submitted." columns={[
        { key: 'seller', label: 'Seller', render: (p) => p.seller?.name || p.seller?.email || '—' },
        { key: 'amount', label: 'Amount', render: (p) => formatRWF(p.amount, p.currency || 'RWF') },
        { key: 'status', label: 'Status', render: (p) => <StatusBadge status={p.status} /> },
        { key: 'createdAt', label: 'Requested', render: (p) => formatDate(p.createdAt) },
        { key: 'note', label: 'Seller note', render: (p) => p.note || '—' },
        { key: 'actions', label: 'Action', render: (p) => {
          const opts = nextStatuses[p.status] || [];
          if (!opts.length) return p.adminNote || 'Finalized';
          return (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <input style={{ width: 160 }} placeholder="Admin note" value={notes[p._id] || ''} onChange={(e) => setNotes((n) => ({ ...n, [p._id]: e.target.value }))} />
              {opts.map((s) => <button key={s} className="btn btn--outline btn--sm" disabled={busyId === p._id + s} onClick={() => update(p._id, s)}>{s}</button>)}
            </div>
          );
        } },
      ]} />
    </div>
  );
};

export default AdminPayouts;
