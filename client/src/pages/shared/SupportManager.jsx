import { useState } from 'react';
import { Send } from 'lucide-react';
import { supportAPI } from '../../services/api';
import { EmptyState, ErrorState, Loader, StatusBadge } from '../../components/Common';
import { PageHeader, ResourcePanel, pickList, useResource } from '../../components/ResourcePanel';
import { useToast } from '../../context/ToastContext';
import { formatDate } from '../../utils/helpers';

const statusOf = (ticket) => ticket?.status || 'open';

const SupportManager = ({ mode = 'customer' }) => {
  const toast = useToast();
  const [selectedId, setSelectedId] = useState(null);
  const [newTicket, setNewTicket] = useState({ subject: '', message: '' });
  const [reply, setReply] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const list = useResource(() => (mode === 'admin' ? supportAPI.all() : supportAPI.mine()), [mode]);
  const detail = useResource(() => (selectedId ? supportAPI.get(selectedId) : Promise.resolve(null)), [selectedId]);

  const tickets = pickList(list.data, ['tickets']);
  const ticket = detail.data?.ticket || detail.data;
  const messages = pickList(ticket, ['messages']);

  const run = async (action, fallback, onDone) => {
    setBusy(true);
    try {
      const result = await action();
      toast(result?.message || fallback);
      onDone?.();
    } catch (error) {
      toast(error?.message || 'Action failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const openTicket = (item) => {
    setSelectedId(item._id);
    setStatus(statusOf(item));
    setReply('');
  };

  const createTicket = (event) => {
    event.preventDefault();
    run(
      () => supportAPI.create({ subject: newTicket.subject.trim(), message: newTicket.message.trim() }),
      'Support request submitted',
      () => { setNewTicket({ subject: '', message: '' }); list.load(); }
    );
  };

  const sendReply = (event) => {
    event.preventDefault();
    if (!selectedId || !reply.trim()) return;
    run(
      () => supportAPI.addMessage(selectedId, reply.trim()),
      'Message added',
      () => { setReply(''); detail.load(); list.load(); }
    );
  };

  const applyStatus = () => {
    if (!selectedId || !status) return;
    run(
      () => supportAPI.updateStatus(selectedId, status),
      'Ticket status updated',
      () => { detail.load(); list.load(); }
    );
  };

  return (
    <div className="phase-stack">
      <PageHeader
        eyebrow="Help desk"
        title={mode === 'admin' ? 'Support tickets' : 'Support'}
        description={mode === 'admin' ? 'Review and resolve all marketplace support requests.' : 'Create and follow up on your own support requests.'}
      />

      {mode !== 'admin' && (
        <form className="admin-card phase-form" onSubmit={createTicket}>
          <div className="admin-card__head"><div><h3>New support request</h3><p>Tell us what you need help with.</p></div></div>
          <div className="form-grid">
            <label className="field field--full"><span>Subject</span><input name="subject" value={newTicket.subject} onChange={(e) => setNewTicket((p) => ({ ...p, subject: e.target.value }))} minLength={3} required placeholder="Brief summary" /></label>
            <label className="field field--full"><span>Message</span><textarea name="message" rows={4} value={newTicket.message} onChange={(e) => setNewTicket((p) => ({ ...p, message: e.target.value }))} minLength={5} required placeholder="Describe your issue" /></label>
          </div>
          <div className="phase-form__actions">
            <button type="submit" className="btn btn--primary btn--sm" disabled={busy}>{busy ? 'Submitting...' : 'Submit request'}</button>
          </div>
        </form>
      )}

      <ResourcePanel
        eyebrow="Requests"
        title={mode === 'admin' ? 'All tickets' : 'My tickets'}
        loading={list.loading}
        error={list.error}
        onRetry={list.load}
        onRefresh={list.load}
        items={tickets}
        keyField={(item) => item?._id || item?.id}
        columns={[
          { key: 'subject', label: 'Subject', render: (t) => <strong>{t.subject || t.title || '—'}</strong> },
          { key: 'requester', label: 'Requester', render: (t) => t.user?.name || t.customer?.name || t.email || '—' },
          { key: 'status', label: 'Status', render: (t) => <StatusBadge status={statusOf(t)} /> },
          { key: 'createdAt', label: 'Created', render: (t) => formatDate(t.createdAt) },
          {
            key: 'open',
            label: '',
            render: (t) => (
              <button type="button" className="btn btn--outline btn--sm" onClick={() => openTicket(t)} disabled={selectedId === t._id}>
                {selectedId === t._id ? 'Opened' : 'Open'}
              </button>
            ),
          },
        ]}
        emptyMessage="No support tickets have been created yet."
      />

      {selectedId && (
        <section className="admin-card phase-detail">
          <div className="admin-card__head">
            <div>
              <span className="eyebrow">Conversation</span>
              <h3>{ticket?.subject || ticket?.title || 'Ticket'}</h3>
              {ticket?.status && <p>Status: {ticket.status}</p>}
            </div>
            <div className="resource-panel__head-actions">
              {mode === 'admin' && (
                <>
                  <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Ticket status">
                    <option value="">Select status</option>
                    <option value="open">open</option>
                    <option value="in_progress">in_progress</option>
                    <option value="resolved">resolved</option>
                    <option value="closed">closed</option>
                  </select>
                  <button type="button" className="btn btn--primary btn--sm" onClick={applyStatus} disabled={busy || !status}>Update status</button>
                </>
              )}
              <button type="button" className="btn btn--outline btn--sm" onClick={() => setSelectedId(null)}>Close</button>
            </div>
          </div>

          {detail.loading ? <Loader label="Loading conversation..." /> : detail.error ? (
            <ErrorState message={detail.error} onRetry={detail.load} />
          ) : !ticket ? (
            <EmptyState title="No records yet" message="This ticket could not be loaded." />
          ) : (
            <>
              <div className="thread-list">
                {ticket.message && (
                  <div className="thread-item">
                    <strong>Initial request</strong>
                    <p>{ticket.message}</p>
                    <small>{formatDate(ticket.createdAt)}</small>
                  </div>
                )}
                {messages.map((entry, i) => (
                  <div className="thread-item" key={entry._id || i}>
                    <strong>{entry.user?.name || entry.author?.name || entry.from || 'Message'}</strong>
                    <p>{entry.text || entry.message || entry.body || '—'}</p>
                    <small>{formatDate(entry.createdAt)}</small>
                  </div>
                ))}
                {!ticket.message && messages.length === 0 && (
                  <EmptyState title="No records yet" message="No messages have been added to this ticket." />
                )}
              </div>
              <form className="thread-compose" onSubmit={sendReply}>
                <label className="field"><span>Add a message</span><textarea rows={3} value={reply} onChange={(e) => setReply(e.target.value)} minLength={2} required placeholder="Write your message" /></label>
                <button type="submit" className="btn btn--primary btn--sm" disabled={busy || !reply.trim()}><Send size={14} /> Send message</button>
              </form>
            </>
          )}
        </section>
      )}
    </div>
  );
};

export default SupportManager;
