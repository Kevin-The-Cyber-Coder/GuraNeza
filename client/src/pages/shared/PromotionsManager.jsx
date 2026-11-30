import { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { promotionsAPI } from '../../services/api';
import { ConfirmDialog, StatusBadge } from '../../components/Common';
import { PageHeader, ResourcePanel, pickList, useResource } from '../../components/ResourcePanel';
import { useToast } from '../../context/ToastContext';
import { formatDate } from '../../utils/helpers';

const emptyForm = {
  code: '',
  type: 'percentage',
  value: '',
  description: '',
  startsAt: '',
  endsAt: '',
  usageLimit: '',
  active: true,
};

const toInputDate = (value) => (value ? new Date(value).toISOString().slice(0, 16) : '');
const toIsoDate = (value) => (value ? new Date(value).toISOString() : undefined);

const PromotionForm = ({ initial, busy, onSubmit, onCancel }) => {
  const [form, setForm] = useState(initial
    ? {
        ...emptyForm,
        ...initial,
        startsAt: toInputDate(initial.startsAt),
        endsAt: toInputDate(initial.endsAt),
        active: initial.active ?? initial.status === 'active',
      }
    : emptyForm);
  const change = (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    setForm((prev) => ({ ...prev, [event.target.name]: value }));
  };

  const submit = (event) => {
    event.preventDefault();
    onSubmit({
      ...form,
      value: Number(form.value),
      usageLimit: form.usageLimit === '' ? undefined : Number(form.usageLimit),
      startsAt: toIsoDate(form.startsAt),
      endsAt: toIsoDate(form.endsAt),
    });
  };

  return (
    <form className="admin-card phase-form" onSubmit={submit}>
      <div className="admin-card__head">
        <div><h3>{initial ? 'Edit promotion' : 'New promotion'}</h3><p>Values are saved to the marketplace promotion record.</p></div>
      </div>
      <div className="form-grid">
        <label className="field"><span>Code</span><input name="code" value={form.code} onChange={change} minLength={2} required placeholder="e.g. WELCOME10" /></label>
        <label className="field"><span>Type</span>
          <select name="type" value={form.type} onChange={change} required>
            <option value="percentage">percentage</option>
            <option value="fixed">fixed</option>
            <option value="coupon">coupon</option>
          </select>
        </label>
        <label className="field"><span>Value</span><input name="value" type="number" min="0" step="0.01" value={form.value} onChange={change} required /></label>
        <label className="field"><span>Usage limit</span><input name="usageLimit" type="number" min="1" value={form.usageLimit} onChange={change} placeholder="Optional" /></label>
        <label className="field"><span>Starts at</span><input name="startsAt" type="datetime-local" value={form.startsAt} onChange={change} /></label>
        <label className="field"><span>Ends at</span><input name="endsAt" type="datetime-local" value={form.endsAt} onChange={change} /></label>
        <label className="field field--full"><span>Description</span><textarea name="description" rows={3} value={form.description} onChange={change} /></label>
        <label className="checkbox-row field--full"><input type="checkbox" name="active" checked={!!form.active} onChange={change} /> Active</label>
      </div>
      <div className="phase-form__actions">
        {onCancel && <button type="button" className="btn btn--outline btn--sm" onClick={onCancel}>Cancel</button>}
        <button type="submit" className="btn btn--primary btn--sm" disabled={busy}>{busy ? 'Saving...' : initial ? 'Save changes' : 'Create promotion'}</button>
      </div>
    </form>
  );
};

const PromotionsManager = ({ mode = 'admin', kind = 'promotions' }) => {
  const toast = useToast();
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const [validation, setValidation] = useState({ code: '', items: '[]', subtotal: '', result: null });
  const [validating, setValidating] = useState(false);

  const list = useResource(() => promotionsAPI.all(), []);
  const active = useResource(() => promotionsAPI.active(), []);
  const promotions = pickList(list.data, ['promotions']);
  const activePromotions = pickList(active.data, ['promotions']);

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

  const save = (form) => {
    const payload = { ...form };
    if (editing) delete payload.code;
    run(
      () => (editing ? promotionsAPI.update(editing._id, payload) : promotionsAPI.create(payload)),
      editing ? 'Promotion updated' : 'Promotion created',
      () => { setEditing(null); setShowForm(false); list.load(); active.load(); }
    );
  };

  const remove = () => run(
    () => promotionsAPI.remove(deleting._id),
    'Promotion deleted',
    () => { setDeleting(null); list.load(); active.load(); }
  );

  const validateCode = (event) => {
    event.preventDefault();
    let items;
    try {
      items = JSON.parse(validation.items);
    } catch {
      toast('Items must be valid JSON', 'error');
      return;
    }
    setValidating(true);
    promotionsAPI.validate({ code: validation.code.trim(), items, subtotal: Number(validation.subtotal) })
      .then((data) => setValidation((prev) => ({ ...prev, result: data })))
      .catch((error) => toast(error?.message || 'Could not validate code', 'error'))
      .finally(() => setValidating(false));
  };

  const isCoupon = kind === 'coupons';
  const statusOf = (item) => item?.status || (item?.active ? 'active' : 'inactive');

  return (
    <div className="phase-stack">
      <PageHeader
        eyebrow={mode === 'admin' ? 'Platform growth' : 'Shop growth'}
        title={isCoupon ? 'Coupons' : 'Promotions'}
        description={isCoupon ? 'Manage discount codes and check how they apply to a basket.' : 'Manage promotional campaigns for the marketplace.'}
        actions={
          <button type="button" className="btn btn--primary btn--sm" onClick={() => { setEditing(null); setShowForm((v) => !v); }}>
            {showForm ? 'Close form' : 'New promotion'}
          </button>
        }
      />

      {(showForm || editing) && (
        <PromotionForm
          key={editing?._id || 'new'}
          initial={editing}
          busy={busy}
          onSubmit={save}
          onCancel={() => { setEditing(null); setShowForm(false); }}
        />
      )}

      <ResourcePanel
        eyebrow="Campaigns"
        title={isCoupon ? 'Discount codes' : 'All promotions'}
        loading={list.loading}
        error={list.error}
        onRetry={list.load}
        onRefresh={list.load}
        items={promotions}
        emptyMessage="No promotions have been created yet."
        columns={[
          { key: 'code', label: 'Code', render: (p) => <strong>{p.code || '—'}</strong> },
          { key: 'type', label: 'Type', render: (p) => p.type || '—' },
          { key: 'value', label: 'Value', render: (p) => p.value ?? '—' },
          { key: 'window', label: 'Window', render: (p) => p.startsAt || p.endsAt ? `${p.startsAt ? formatDate(p.startsAt) : '—'} → ${p.endsAt ? formatDate(p.endsAt) : '—'}` : '—' },
          { key: 'status', label: 'Status', render: (p) => <StatusBadge status={statusOf(p)} /> },
          {
            key: 'actions',
            label: 'Actions',
            render: (p) => (
              <div className="resource-actions">
                <button type="button" className="btn btn--outline btn--sm" onClick={() => { setEditing(p); setShowForm(true); }}><Pencil size={13} /> Edit</button>
                <button type="button" className="btn btn--danger btn--sm" onClick={() => setDeleting(p)}><Trash2 size={13} /> Delete</button>
              </div>
            ),
          },
        ]}
      />

      <ResourcePanel
        eyebrow="Live now"
        title="Active promotions"
        loading={active.loading}
        error={active.error}
        onRetry={active.load}
        onRefresh={active.load}
        items={activePromotions}
        emptyMessage="No promotions are active right now."
        columns={[
          { key: 'code', label: 'Code', render: (p) => <strong>{p.code || '—'}</strong> },
          { key: 'type', label: 'Type', render: (p) => p.type || '—' },
          { key: 'value', label: 'Value', render: (p) => p.value ?? '—' },
          { key: 'endsAt', label: 'Ends', render: (p) => p.endsAt ? formatDate(p.endsAt) : '—' },
        ]}
      />

      {isCoupon && (
        <form className="admin-card phase-form" onSubmit={validateCode}>
          <div className="admin-card__head"><div><h3>Validate a code</h3><p>Check a code against a basket using the live validation endpoint.</p></div></div>
          <div className="form-grid">
            <label className="field"><span>Code</span><input value={validation.code} onChange={(e) => setValidation((p) => ({ ...p, code: e.target.value }))} required /></label>
            <label className="field"><span>Subtotal</span><input type="number" min="0" step="0.01" value={validation.subtotal} onChange={(e) => setValidation((p) => ({ ...p, subtotal: e.target.value }))} required /></label>
            <label className="field field--full"><span>Items (JSON)</span><textarea rows={3} value={validation.items} onChange={(e) => setValidation((p) => ({ ...p, items: e.target.value }))} required /></label>
          </div>
          <div className="phase-form__actions"><button type="submit" className="btn btn--primary btn--sm" disabled={validating}>{validating ? 'Checking...' : 'Validate code'}</button></div>
          {validation.result && <pre className="json-result">{JSON.stringify(validation.result, null, 2)}</pre>}
        </form>
      )}

      <ConfirmDialog
        open={!!deleting}
        title="Delete promotion"
        message={`Delete ${deleting?.code || 'this promotion'}? This cannot be undone.`}
        tone="danger"
        confirmLabel="Delete"
        loading={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={remove}
      />
    </div>
  );
};

export default PromotionsManager;
