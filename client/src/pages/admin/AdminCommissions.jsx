import { useState } from 'react';
import { Pencil, Trash2, Plus } from 'lucide-react';
import { commissionsAPI } from '../../services/api';
import { ConfirmDialog, StatusBadge } from '../../components/Common';
import { PageHeader, ResourcePanel, pickList, useResource } from '../../components/ResourcePanel';
import { useToast } from '../../context/ToastContext';

const empty = { scope: 'platform', seller: '', ratePercent: 0, active: true, notes: '' };

const Form = ({ initial, busy, onSubmit, onCancel }) => {
  const [form, setForm] = useState(initial ? { ...empty, ...initial, seller: initial.seller?._id || initial.seller || '' } : empty);
  const change = (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((p) => ({ ...p, [e.target.name]: value }));
  };
  return (
    <form className="resource-form" onSubmit={(e) => { e.preventDefault(); onSubmit({ ...form, ratePercent: Number(form.ratePercent), seller: form.scope === 'seller' ? form.seller : null }); }}>
      <label>Scope<select name="scope" value={form.scope} onChange={change}><option value="platform">Platform</option><option value="seller">Seller</option></select></label>
      {form.scope === 'seller' && <label>Seller ID<input name="seller" value={form.seller} onChange={change} placeholder="Seller user ID" required /></label>}
      <label>Rate (%)<input name="ratePercent" type="number" min="0" max="100" step="0.01" value={form.ratePercent} onChange={change} required /></label>
      <label>Notes<input name="notes" value={form.notes} onChange={change} maxLength={500} /></label>
      <label className="resource-form__check"><input type="checkbox" name="active" checked={form.active} onChange={change} /> Active</label>
      <div className="resource-form__actions">
        <button type="button" className="btn btn--outline" onClick={onCancel} disabled={busy}>Cancel</button>
        <button type="submit" className="btn btn--primary" disabled={busy}>{busy ? 'Saving...' : 'Save'}</button>
      </div>
    </form>
  );
};

const AdminCommissions = () => {
  const toast = useToast();
  const { data, loading, error, load } = useResource(() => commissionsAPI.list());
  const [editing, setEditing] = useState(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const items = pickList(data, ['policies']);

  const save = async (payload) => {
    setBusy(true);
    try {
      if (editing?._id) await commissionsAPI.update(editing._id, payload);
      else await commissionsAPI.create(payload);
      toast.success(editing ? 'Policy updated' : 'Policy created');
      setEditing(null); setCreating(false); load();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  const remove = async () => {
    setBusy(true);
    try { await commissionsAPI.remove(confirm._id); toast.success('Policy deleted'); setConfirm(null); load(); }
    catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="admin-page">
      <PageHeader eyebrow="Finance" title="Commission Policies" description="Configure platform and seller commission rates. Changes are audited and applied to earnings calculations." actions={<button className="btn btn--primary" onClick={() => { setCreating(true); setEditing(null); }}><Plus size={16} /> New policy</button>} />
      {(creating || editing) && <div className="admin-card" style={{ padding: 20, marginBottom: 16 }}><h3 style={{ marginTop: 0 }}>{editing ? 'Edit policy' : 'Create policy'}</h3><Form initial={editing} busy={busy} onSubmit={save} onCancel={() => { setCreating(false); setEditing(null); }} /></div>}
      <ResourcePanel title="Policies" loading={loading} error={error} onRetry={load} onRefresh={load} items={items} emptyTitle="No commission policies" emptyMessage="Create a platform policy to start calculating commissions from real delivered orders." columns={[
        { key: 'scope', label: 'Scope', render: (p) => <StatusBadge status={p.scope} /> },
        { key: 'seller', label: 'Seller', render: (p) => p.scope === 'seller' ? (p.seller?.name || p.seller?.email || String(p.seller || '—')) : 'Platform default' },
        { key: 'ratePercent', label: 'Rate', render: (p) => `${p.ratePercent}%` },
        { key: 'active', label: 'Active', render: (p) => p.active ? 'Yes' : 'No' },
        { key: 'notes', label: 'Notes', render: (p) => p.notes || '—' },
        { key: 'actions', label: 'Actions', render: (p) => <div style={{ display: 'flex', gap: 8 }}><button className="btn btn--outline btn--sm" onClick={() => { setEditing(p); setCreating(false); }}><Pencil size={14} /></button><button className="btn btn--outline btn--sm" onClick={() => setConfirm(p)}><Trash2 size={14} /></button></div> },
      ]} />
      <ConfirmDialog open={Boolean(confirm)} title="Delete policy" message="Delete this commission policy? Earnings will fall back to the next active policy." onConfirm={remove} onCancel={() => setConfirm(null)} loading={busy} />
    </div>
  );
};

export default AdminCommissions;
