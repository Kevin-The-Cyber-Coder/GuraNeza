import { useState } from 'react';
import { payoutsAPI } from '../../services/api';
import { StatusBadge } from '../../components/Common';
import { PageHeader, ResourcePanel, pickList, useResource } from '../../components/ResourcePanel';
import { useToast } from '../../context/ToastContext';
import { formatRWF, formatDate } from '../../utils/helpers';

const SellerPayouts = () => {
  const toast = useToast();
  const earningsRes = useResource(() => payoutsAPI.earnings());
  const payoutsRes = useResource(() => payoutsAPI.mine());
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const e = earningsRes.data?.earnings;
  const items = pickList(payoutsRes.data, ['payouts']);

  const submit = async (ev) => {
    ev.preventDefault();
    setBusy(true);
    try {
      await payoutsAPI.request({ amount: Number(amount), note });
      toast.success('Payout request submitted');
      setAmount(''); setNote('');
      earningsRes.load(); payoutsRes.load();
    } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  };

  return (
    <div className="admin-page">
      <PageHeader eyebrow="Finance" title="Payouts" description="Request payouts from your available earned balance. Requests are reviewed by admin; no automatic money transfer is performed." />
      <div className="admin-card" style={{ padding: 20, marginBottom: 16 }}>
        <h3 style={{ marginTop: 0 }}>Available balance</h3>
        <p style={{ fontSize: 28, fontWeight: 700, margin: '8px 0' }}>{e ? formatRWF(e.available, e.currency) : '—'}</p>
        <form onSubmit={submit} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end' }}>
          <label>Amount<input type="number" min="1" step="1" value={amount} onChange={(ev) => setAmount(ev.target.value)} required /></label>
          <label style={{ flex: 1, minWidth: 200 }}>Note<input value={note} onChange={(ev) => setNote(ev.target.value)} maxLength={500} /></label>
          <button className="btn btn--primary" disabled={busy || !e || e.available < 1}>{busy ? 'Submitting...' : 'Request payout'}</button>
        </form>
      </div>
      <ResourcePanel title="My payout requests" loading={payoutsRes.loading} error={payoutsRes.error} onRetry={payoutsRes.load} onRefresh={payoutsRes.load} items={items} emptyTitle="No payout requests" emptyMessage="You have not requested any payouts yet." columns={[
        { key: 'amount', label: 'Amount', render: (p) => formatRWF(p.amount, p.currency || 'RWF') },
        { key: 'status', label: 'Status', render: (p) => <StatusBadge status={p.status} /> },
        { key: 'createdAt', label: 'Requested', render: (p) => formatDate(p.createdAt) },
        { key: 'adminNote', label: 'Admin note', render: (p) => p.adminNote || '—' },
      ]} />
    </div>
  );
};

export default SellerPayouts;
