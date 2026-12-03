import { useState } from 'react';
import { Pencil, Trash2, Plus } from 'lucide-react';
import { advertisementsAPI } from '../../services/api';
import { ConfirmDialog, StatusBadge } from '../../components/Common';
import { PageHeader, ResourcePanel, pickList, useResource } from '../../components/ResourcePanel';
import { useToast } from '../../context/ToastContext';
import { formatDate } from '../../utils/helpers';

const empty = { title: '', imageUrl: '', linkUrl: '', placement: 'home_banner', active: true, startsAt: '', endsAt: '' };
const toInput = (v) => (v ? new Date(v).toISOString().slice(0, 16) : '');
const toIso = (v) => (v ? new Date(v).toISOString() : null);

const Form = ({ initial, busy, onSubmit, onCancel }) => {
  const [form, setForm] = useState(initial ? { ...empty, ...initial, startsAt: toInput(initial.startsAt), endsAt: toInput(initial.endsAt) } : empty);
  const change = (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((p) => ({ ...p, [e.target.name]: value }));
  };
  return (
    <form className="resource-form" onSubmit={(e) => { e.preventDefault(); onSubmit({ ...form, startsAt: toIso(form.startsAt), endsAt: toIso(form.endsAt) }); }}>
      <label>Title<input name="title" value={form.title} onChange={change} required maxLength={140} /></label>
      <label>Image URL<input name="imageUrl" value={form.imageUrl} onChange={change} placeholder="https://..." /></label>
      <label>Link URL<input name="linkUrl" value={form.linkUrl} onChange={change} placeholder="https://..." /></label>
      <label>Placement<select name="placement" value={form.placement} onChange={change}><option value="home_hero">Home hero</option><option value="home_banner">Home banner</option><option value="shop_sidebar">Shop sidebar</option></select></label>
      <label>Starts at<input type="datetime-local" name="startsAt" value={form.startsAt} onChange={change} /></label>
      <label>Ends at<input type="datetime-local" name="endsAt" value={form.endsAt} onChange={change} /></label>
      <label className="resource-form__check"><input type="checkbox" name="active" checked={form.active} onChange={change} /> Active</label>
      <div className="resource-form__actions"><button type="button" className="btn btn--outline" onClick={onCancel} disabled={busy}>Cancel</button><button type="submit" className="btn btn--primary" disabled={busy}>{busy ? 'Saving...' : 'Save'}</button></div>
    </form>
  );
};

const AdminAdvertisements = () => {
  const toast = useToast();
  const { data, loading, error, load } = useResource(() => advertisementsAPI.admin());
  const [editing, setEditing] = useState(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const items = pickList(data, ['advertisements']);

  const save = async (payload) => {
    setBusy(true);
    try {
      if (editing?._id) await advertisementsAPI.update(editing._id, payload);
      else await advertisementsAPI.create(payload);
      toast.success(editing ? 'Advertisement updated' : 'Advertisement created');
      setEditing(null); setCreating(false); load();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true);
    try { await advertisementsAPI.remove(confirm._id); toast.success('Advertisement deleted'); setConfirm(null); load(); }
    catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="admin-page">
      <PageHeader eyebrow="Marketing" title="Advertisements" description="Manage real advertisement records. Only active, in-window ads are exposed by the public endpoint." actions={<button className="btn btn--primary" onClick={() => { setCreating(true); setEditing(null); }}><Plus size={16} /> New ad</button>} />
      {(creating || editing) && <div className="admin-card" style={{ padding: 20, marginBottom: 16 }}><h3 style={{ marginTop: 0 }}>{editing ? 'Edit advertisement' : 'Create advertisement'}</h3><Form initial={editing} busy={busy} onSubmit={save} onCancel={() => { setCreating(false); setEditing(null); }} /></div>}
      <ResourcePanel title="Advertisements" loading={loading} error={error} onRetry={load} onRefresh={load} items={items} emptyTitle="No advertisements" emptyMessage="No advertisement records have been created yet." columns={[
        { key: 'title', label: 'Title' },
        { key: 'placement', label: 'Placement' },
        { key: 'active', label: 'Status', render: (a) => <StatusBadge status={a.live ? 'active' : a.active ? 'scheduled' : 'inactive'} /> },
        { key: 'startsAt', label: 'Starts', render: (a) => a.startsAt ? formatDate(a.startsAt) : '—' },
        { key: 'endsAt', label: 'Ends', render: (a) => a.endsAt ? formatDate(a.endsAt) : '—' },
        { key: 'actions', label: 'Actions', render: (a) => <div style={{ display: 'flex', gap: 8 }}><button className="btn btn--outline btn--sm" onClick={() => { setEditing(a); setCreating(false); }}><Pencil size={14} /></button><button className="btn btn--outline btn--sm" onClick={() => setConfirm(a)}><Trash2 size={14} /></button></div> },
      ]} />
      <ConfirmDialog open={Boolean(confirm)} title="Delete advertisement" message="Delete this advertisement record?" onConfirm={remove} onCancel={() => setConfirm(null)} loading={busy} />
    </div>
  );
};

export default AdminAdvertisements;
