import { useState } from 'react';
import { Send } from 'lucide-react';
import { contactsAPI } from '../../services/api';
import { StatusBadge } from '../../components/Common';
import { PageHeader, ResourcePanel, pickList, useResource } from '../../components/ResourcePanel';
import { useToast } from '../../context/ToastContext';
import { formatDate, truncate } from '../../utils/helpers';

const SellerInquiries = () => {
  const toast = useToast();
  const [selected, setSelected] = useState(null);
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);

  const list = useResource(() => contactsAPI.all({ limit: 50 }), []);
  const inquiries = pickList(list.data, ['contacts']);

  const sendReply = async (event) => {
    event.preventDefault();
    if (!reply.trim()) return;
    setBusy(true);
    try {
      const result = await contactsAPI.update(selected._id, { status: 'Replied', reply: reply.trim() });
      toast(result?.message || 'Reply saved');
      setReply('');
      setSelected(null);
      list.load();
    } catch (error) {
      toast(error?.message || 'Could not save reply', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="phase-stack">
      <PageHeader eyebrow="Customers" title="Customer inquiries" description="Messages submitted through the public contact form." />

      <ResourcePanel
        eyebrow="Inbox"
        title="Inquiries"
        loading={list.loading}
        error={list.error}
        onRetry={list.load}
        onRefresh={list.load}
        items={inquiries}
        emptyMessage="No customer inquiries have been submitted yet."
        columns={[
          { key: 'subject', label: 'Subject', render: (c) => <strong>{c.subject || '—'}</strong> },
          { key: 'from', label: 'From', render: (c) => c.name || c.email || '—' },
          { key: 'message', label: 'Message', render: (c) => truncate(c.message, 80) || '—' },
          { key: 'status', label: 'Status', render: (c) => <StatusBadge status={c.status || 'New'} /> },
          { key: 'date', label: 'Received', render: (c) => c.createdAt ? formatDate(c.createdAt) : '—' },
          {
            key: 'open',
            label: '',
            render: (c) => (
              <button type="button" className="btn btn--outline btn--sm" onClick={() => { setSelected(c); setReply(c.reply || ''); }}>
                {selected?._id === c._id ? 'Opened' : 'Open'}
              </button>
            ),
          },
        ]}
      />

      {selected && (
        <section className="admin-card phase-detail">
          <div className="admin-card__head">
            <div><span className="eyebrow">Inquiry</span><h3>{selected.subject || 'Message'}</h3><p>{selected.name || selected.email || ''}</p></div>
            <button type="button" className="btn btn--outline btn--sm" onClick={() => setSelected(null)}>Close</button>
          </div>
          <div className="contact-modal__message">{selected.message || '—'}</div>
          {selected.reply && <div className="contact-modal__previous"><strong>Previous reply</strong><p>{selected.reply}</p></div>}
          <form className="thread-compose" onSubmit={sendReply}>
            <label className="field"><span>Reply note</span><textarea rows={3} value={reply} onChange={(e) => setReply(e.target.value)} minLength={2} required /></label>
            <button type="submit" className="btn btn--primary btn--sm" disabled={busy || !reply.trim()}><Send size={14} /> {busy ? 'Saving...' : 'Save reply'}</button>
          </form>
        </section>
      )}
    </div>
  );
};

export default SellerInquiries;
