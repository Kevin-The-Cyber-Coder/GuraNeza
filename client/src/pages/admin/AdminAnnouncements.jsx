import { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { announcementsAPI } from '../../services/api';
import { ConfirmDialog, StatusBadge } from '../../components/Common';
import { PageHeader, ResourcePanel, pickList, useResource } from '../../components/ResourcePanel';
import { useToast } from '../../context/ToastContext';
import { formatDate, truncate } from '../../utils/helpers';

const emptyForm = { title: '', body: '', status: 'published' };

const AnnouncementForm = ({ initial, busy, onSubmit, onCancel }) => {
  const [form, setForm] = useState(initial || emptyForm);
  const change = (event) => setForm((prev) => ({ ...prev, [event.target.name]: event.target.value }));
  return (
    <form className="admin-card phase-form" onSubmit={(event) => { event.preventDefault(); onSubmit(form); }}>
      <div className="admin-card__head"><div><h3>{initial ? 'Edit announcement' : 'New announcement'}</h3></div></div>
      <div className="form-grid">
        <label className="field field--full"><span>Title</span><input name="title" value={form.title} onChange={change} minLength={3} required /></label>
        <label className="field field--full"><span>Message</span><textarea name="body" rows={4} value={form.body} onChange={change} minLength={5} required /></label>
        <label className="field"><span>Status</span>
          <select name="status" value={form.status} onChange={change}>
            <option value="published">published</option>
            <option value="draft">draft</option>
            <option value="archived">archived</option>
          </select>
        </label>
      </div>
      <div className="phase-form__actions">
        {onCancel && <button type="button" className="btn btn--outline btn--sm" onClick={onCancel}>Cancel</button>}
        <button type="submit" className="btn btn--primary btn--sm" disabled={busy}>{busy ? 'Saving...' : initial ? 'Save changes' : 'Publish announcement'}</button>
      </div>
    </form>
  );
};

const AdminAnnouncements = () => {
  const toast = useToast();
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);

  const list = useResource(() => announcementsAPI.admin(), []);
  const publicList = useResource(() => announcementsAPI.list(), []);
  const announcements = pickList(list.data, ['announcements']);
  const published = pickList(publicList.data, ['announcements']);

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

  const save = (form) => run(
    () => (editing ? announcementsAPI.update(editing._id, form) : announcementsAPI.create(form)),
    editing ? 'Announcement updated' : 'Announcement created',
    () => { setEditing(null); setShowForm(false); list.load(); publicList.load(); }
  );

  const remove = () => run(
    () => announcementsAPI.remove(deleting._id),
    'Announcement deleted',
    () => { setDeleting(null); list.load(); publicList.load(); }
  );

  const columns = (allowActions) => [
    { key: 'title', label: 'Title', render: (a) => <strong>{a.title || '—'}</strong> },
    { key: 'body', label: 'Message', render: (a) => truncate(a.body, 90) || '—' },
    { key: 'status', label: 'Status', render: (a) => a.status ? <StatusBadge status={a.status} /> : '—' },
    { key: 'date', label: 'Created', render: (a) => a.createdAt ? formatDate(a.createdAt) : '—' },
    ...(allowActions ? [{
      key: 'actions',
      label: 'Actions',
      render: (a) => (
        <div className="resource-actions">
          <button type="button" className="btn btn--outline btn--sm" onClick={() => { setEditing(a); setShowForm(true); }}><Pencil size={13} /> Edit</button>
          <button type="button" className="btn btn--danger btn--sm" onClick={() => setDeleting(a)}><Trash2 size={13} /> Delete</button>
        </div>
      ),
    }] : []),
  ];

  return (
    <div className="phase-stack">
      <PageHeader
        eyebrow="Platform"
        title="Announcements"
        description="Publish marketplace updates and review what customers currently see."
        actions={
          <button type="button" className="btn btn--primary btn--sm" onClick={() => { setEditing(null); setShowForm((v) => !v); }}>
            {showForm ? 'Close form' : 'New announcement'}
          </button>
        }
      />

      {(showForm || editing) && (
        <AnnouncementForm
          key={editing?._id || 'new-announcement'}
          initial={editing}
          busy={busy}
          onSubmit={save}
          onCancel={() => { setEditing(null); setShowForm(false); }}
        />
      )}

      <ResourcePanel
        eyebrow="Management"
        title="All announcements"
        loading={list.loading}
        error={list.error}
        onRetry={list.load}
        onRefresh={list.load}
        items={announcements}
        emptyMessage="No announcements have been created yet."
        columns={columns(true)}
      />

      <ResourcePanel
        eyebrow="Storefront"
        title="Public announcements"
        loading={publicList.loading}
        error={publicList.error}
        onRetry={publicList.load}
        onRefresh={publicList.load}
        items={published}
        emptyMessage="No announcements are visible to customers yet."
        columns={columns(false)}
      />

      <ConfirmDialog
        open={!!deleting}
        title="Delete announcement"
        message={`Delete ${deleting?.title || 'this announcement'}?`}
        tone="danger"
        confirmLabel="Delete"
        loading={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={remove}
      />
    </div>
  );
};

export default AdminAnnouncements;
