import { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { addressesAPI } from '../../services/api';
import { ConfirmDialog } from '../../components/Common';
import { PageHeader, ResourcePanel, pickList, useResource } from '../../components/ResourcePanel';
import { useToast } from '../../context/ToastContext';

const emptyForm = { label: '', line1: '', line2: '', city: '', district: '', phone: '', isDefault: false };

const AddressForm = ({ initial, busy, onSubmit, onCancel }) => {
  const [form, setForm] = useState({ ...emptyForm, ...initial });
  const change = (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    setForm((prev) => ({ ...prev, [event.target.name]: value }));
  };
  return (
    <form className="admin-card phase-form" onSubmit={(event) => { event.preventDefault(); onSubmit(form); }}>
      <div className="admin-card__head"><div><h3>{initial ? 'Edit address' : 'Add an address'}</h3></div></div>
      <div className="form-grid">
        <label className="field"><span>Label</span><input name="label" value={form.label} onChange={change} minLength={2} required placeholder="Home, Office..." /></label>
        <label className="field"><span>Phone</span><input name="phone" value={form.phone} onChange={change} minLength={6} required /></label>
        <label className="field field--full"><span>Address line 1</span><input name="line1" value={form.line1} onChange={change} minLength={3} required /></label>
        <label className="field field--full"><span>Address line 2</span><input name="line2" value={form.line2} onChange={change} placeholder="Optional" /></label>
        <label className="field"><span>City</span><input name="city" value={form.city} onChange={change} minLength={2} required /></label>
        <label className="field"><span>District / sector</span><input name="district" value={form.district} onChange={change} /></label>
        <label className="checkbox-row field--full"><input type="checkbox" name="isDefault" checked={!!form.isDefault} onChange={change} /> Set as default address</label>
      </div>
      <div className="phase-form__actions">
        {onCancel && <button type="button" className="btn btn--outline btn--sm" onClick={onCancel}>Cancel</button>}
        <button type="submit" className="btn btn--primary btn--sm" disabled={busy}>{busy ? 'Saving...' : initial ? 'Save address' : 'Add address'}</button>
      </div>
    </form>
  );
};

const CustomerAddresses = () => {
  const toast = useToast();
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);

  const addressesResource = useResource(() => addressesAPI.list(), []);
  const addresses = pickList(addressesResource.data, ['addresses']);

  const run = async (action, message, onDone) => {
    setBusy(true);
    try {
      const result = await action();
      toast(result?.message || message);
      onDone?.();
    } catch (error) {
      toast(error?.message || 'Action failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const save = (form) => run(
    () => (editing ? addressesAPI.update(editing._id, form) : addressesAPI.create(form)),
    editing ? 'Address updated' : 'Address added',
    () => { setEditing(null); setShowForm(false); addressesResource.load(); }
  );

  const remove = () => run(
    () => addressesAPI.remove(deleting._id),
    'Address deleted',
    () => { setDeleting(null); addressesResource.load(); }
  );

  return (
    <div className="phase-stack">
      <PageHeader
        eyebrow="Delivery details"
        title="Addresses"
        description="Manage the addresses saved to your account."
        actions={
          <button type="button" className="btn btn--primary btn--sm" onClick={() => { setEditing(null); setShowForm((v) => !v); }}>
            {showForm ? 'Close form' : 'Add address'}
          </button>
        }
      />

      {(showForm || editing) && (
        <AddressForm
          key={editing?._id || 'new-address'}
          initial={editing}
          busy={busy}
          onSubmit={save}
          onCancel={() => { setEditing(null); setShowForm(false); }}
        />
      )}

      <ResourcePanel
        eyebrow="Saved"
        title="My addresses"
        loading={addressesResource.loading}
        error={addressesResource.error}
        onRetry={addressesResource.load}
        onRefresh={addressesResource.load}
        items={addresses}
        emptyMessage="You have not saved any addresses yet."
        renderCard={(address) => (
          <article className="favorite-card" key={address._id}>
            <div className="favorite-card__body">
              <strong>{address.label || 'Address'} {address.isDefault && <span className="status-badge status-badge--success">default</span>}</strong>
              <p>{[address.line1, address.line2, address.city, address.district].filter(Boolean).join(', ') || '—'}</p>
              {address.phone && <span>{address.phone}</span>}
              <div className="resource-actions">
                <button type="button" className="btn btn--outline btn--sm" onClick={() => { setEditing(address); setShowForm(true); }}><Pencil size={13} /> Edit</button>
                <button type="button" className="btn btn--danger btn--sm" onClick={() => setDeleting(address)}><Trash2 size={13} /> Delete</button>
              </div>
            </div>
          </article>
        )}
      />

      <ConfirmDialog
        open={!!deleting}
        title="Delete address"
        message={`Delete ${deleting?.label || 'this address'}?`}
        tone="danger"
        confirmLabel="Delete"
        loading={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={remove}
      />
    </div>
  );
};

export default CustomerAddresses;
