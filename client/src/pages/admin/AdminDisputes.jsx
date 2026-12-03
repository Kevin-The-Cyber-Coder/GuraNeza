import { useState } from 'react';
import { disputesAPI } from '../../services/api';
import { StatusBadge } from '../../components/Common';
import { PageHeader, ResourcePanel, pickList, useResource } from '../../components/ResourcePanel';
import { useToast } from '../../context/ToastContext';
import { formatDate } from '../../utils/helpers';

const STATUSES = ['open', 'under_review', 'resolved', 'rejected', 'closed'];

const AdminDisputes = () => {
  const toast = useToast();
  const { data, loading, error, load } = useResource(() => disputesAPI.mine());
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const items = pickList(data, ['disputes']);

  const open = async (id) => {
    setSelectedId(id); setDetail(null);
    try { const res = await disputesAPI.get(id); setDetail(res.dispute); } catch (e) { toast.error(e.message); }
  };
  const send = async () => {
    if (!msg.trim()) return;
    setBusy(true);
    try { const res = await disputesAPI.message(selectedId, msg.trim()); setDetail(res.dispute); setMsg(''); }
    catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  const setStatus = async (status) => {
    setBusy(true);
    try { const res = await disputesAPI.updateStatus(selectedId, { status, resolution: detail?.resolution || '' }); setDetail(res.dispute); toast.success('Status updated'); load(); }
    catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="admin-page">
      <PageHeader eyebrow="Support" title="Disputes" description="Review customer disputes, communicate with involved parties, and record resolution status." />
      <div style={{ display: 'grid', gridTemplateColumns: detail ? '1fr 1fr' : '1fr', gap: 16 }}>
        <ResourcePanel title="Disputes" loading={loading} error={error} onRetry={load} onRefresh={load} items={items} emptyTitle="No disputes" emptyMessage="No disputes have been submitted." columns={[
          { key: 'order', label: 'Order', render: (d) => d.order?.orderNumber || '—' },
          { key: 'openedBy', label: 'Customer', render: (d) => d.openedBy?.name || '—' },
          { key: 'reason', label: 'Reason' },
          { key: 'status', label: 'Status', render: (d) => <StatusBadge status={d.status} /> },
          { key: 'createdAt', label: 'Created', render: (d) => formatDate(d.createdAt) },
          { key: 'actions', label: '', render: (d) => <button className="btn btn--outline btn--sm" onClick={() => open(d._id)}>View</button> },
        ]} />
        {detail && (
          <div className="admin-card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><h3 style={{ marginTop: 0 }}>Dispute detail</h3><button className="btn btn--outline btn--sm" onClick={() => { setDetail(null); setSelectedId(null); }}>Close</button></div>
            <p><strong>Order:</strong> {detail.order?.orderNumber}</p>
            <p><strong>Reason:</strong> {detail.reason}</p>
            <p><strong>Description:</strong> {detail.description}</p>
            <p><strong>Status:</strong> <StatusBadge status={detail.status} /></p>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '12px 0' }}>{STATUSES.map((s) => <button key={s} className="btn btn--outline btn--sm" disabled={busy || detail.status === s} onClick={() => setStatus(s)}>{s}</button>)}</div>
            <div style={{ maxHeight: 240, overflow: 'auto', border: '1px solid #e5e7eb', padding: 10, borderRadius: 8 }}>
              {(detail.messages || []).length === 0 ? <p style={{ color: '#6b7280' }}>No messages yet.</p> : detail.messages.map((m, i) => <div key={i} style={{ marginBottom: 8 }}><strong>{m.author?.name || m.authorRole}</strong> <span style={{ color: '#6b7280', fontSize: 12 }}>{formatDate(m.createdAt)}</span><div>{m.message}</div></div>)}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              <input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Add admin message" style={{ flex: 1 }} />
              <button className="btn btn--primary btn--sm" disabled={busy} onClick={send}>Send</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminDisputes;
