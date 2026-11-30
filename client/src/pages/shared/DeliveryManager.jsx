import { useState } from 'react';
import { Pencil, Search, Trash2 } from 'lucide-react';
import { deliveryAPI, ordersAPI } from '../../services/api';
import { ConfirmDialog, Loader, StatusBadge } from '../../components/Common';
import { ConfigRows, Notice, PageHeader, ResourcePanel, pickList, useResource } from '../../components/ResourcePanel';
import { useToast } from '../../context/ToastContext';
import { formatDate } from '../../utils/helpers';

const riderFrom = (delivery) => delivery?.rider?.name || delivery?.riderId || '—';
const orderFrom = (delivery) => delivery?.order?.orderNumber || delivery?.orderId || '—';

const RiderForm = ({ initial, busy, onSubmit, onCancel }) => {
  const [form, setForm] = useState(initial
    ? { name: initial.name || '', phone: initial.phone || '', vehicle: initial.vehicle || '' }
    : { name: '', phone: '', vehicle: '' });
  const change = (event) => setForm((prev) => ({ ...prev, [event.target.name]: event.target.value }));
  return (
    <form className="admin-card phase-form" onSubmit={(event) => { event.preventDefault(); onSubmit(form); }}>
      <div className="admin-card__head"><div><h3>{initial ? 'Edit rider' : 'Add rider'}</h3></div></div>
      <div className="form-grid">
        <label className="field"><span>Name</span><input name="name" value={form.name} onChange={change} minLength={2} required /></label>
        <label className="field"><span>Phone</span><input name="phone" value={form.phone} onChange={change} minLength={6} required /></label>
        <label className="field field--full"><span>Vehicle</span><input name="vehicle" value={form.vehicle} onChange={change} placeholder="Optional" /></label>
      </div>
      <div className="phase-form__actions">
        {onCancel && <button type="button" className="btn btn--outline btn--sm" onClick={onCancel}>Cancel</button>}
        <button type="submit" className="btn btn--primary btn--sm" disabled={busy}>{busy ? 'Saving...' : initial ? 'Save rider' : 'Add rider'}</button>
      </div>
    </form>
  );
};

const DeliveryManager = () => {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [editingRider, setEditingRider] = useState(null);
  const [showRiderForm, setShowRiderForm] = useState(false);
  const [deletingRider, setDeletingRider] = useState(null);
  const [deliveryForm, setDeliveryForm] = useState({ orderId: '', riderId: '', status: 'assigned' });
  const [statusDrafts, setStatusDrafts] = useState({});
  const [tracking, setTracking] = useState({ orderId: '', data: null, error: '', loading: false });

  const configResource = useResource(() => deliveryAPI.config(), []);
  const ridersResource = useResource(() => deliveryAPI.riders(), []);
  const deliveriesResource = useResource(() => deliveryAPI.all(), []);
  const ordersResource = useResource(() => ordersAPI.all({ limit: 50 }), []);

  const config = configResource.data;
  const riders = pickList(ridersResource.data, ['riders']);
  const deliveries = pickList(deliveriesResource.data, ['deliveries']);
  const orders = pickList(ordersResource.data, ['orders']);
  const configFlags = Object.entries(config || {});
  const modeEntry = configFlags.find(([key]) => /mode/i.test(key));
  const thirdParty = config?.thirdPartyConfigured ?? config?.thirdPartyEnabled ?? config?.thirdParty?.configured;
  const thirdPartyDisabled = thirdParty === false || configFlags.some(([key, value]) => /third.?party/i.test(key) && value === false);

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

  const saveRider = (form) => run(
    () => (editingRider ? deliveryAPI.updateRider(editingRider._id, form) : deliveryAPI.createRider(form)),
    editingRider ? 'Rider updated' : 'Rider added',
    () => { setEditingRider(null); setShowRiderForm(false); ridersResource.load(); }
  );

  const deleteRider = () => run(
    () => deliveryAPI.deleteRider(deletingRider._id),
    'Rider deleted',
    () => { setDeletingRider(null); ridersResource.load(); }
  );

  const createDelivery = (event) => {
    event.preventDefault();
    run(
      () => deliveryAPI.create({
        orderId: deliveryForm.orderId,
        riderId: deliveryForm.riderId || undefined,
        status: deliveryForm.status,
      }),
      'Delivery record created',
      () => { setDeliveryForm({ orderId: '', riderId: '', status: 'assigned' }); deliveriesResource.load(); }
    );
  };

  const applyStatus = (item) => {
    const status = statusDrafts[item._id] || item.status || 'assigned';
    run(
      () => deliveryAPI.update(item._id, { status }),
      'Delivery status updated',
      () => { setStatusDrafts((prev) => ({ ...prev, [item._id]: undefined })); deliveriesResource.load(); }
    );
  };

  const trackOrder = (event) => {
    event.preventDefault();
    if (!tracking.orderId.trim()) return;
    setTracking((prev) => ({ ...prev, loading: true, error: '', data: null }));
    deliveryAPI.forOrder(tracking.orderId.trim())
      .then((data) => setTracking((prev) => ({ ...prev, data, loading: false })))
      .catch((error) => setTracking((prev) => ({ ...prev, error: error?.message || 'Could not load delivery', loading: false })));
  };

  return (
    <div className="phase-stack">
      <PageHeader eyebrow="Operations" title="Delivery management" description="Assign orders to your own riders and follow delivery records." />

      {configResource.loading ? <Loader label="Loading delivery configuration..." /> : configResource.error ? (
        <Notice tone="danger" title="Configuration unavailable">{configResource.error}</Notice>
      ) : (
        <Notice tone="info" title="Delivery configuration">
          <ConfigRows config={config} />
          {modeEntry && <p>{modeEntry[0]}: {String(modeEntry[1])}{modeEntry[1] === 'own-riders' ? ' — deliveries are handled by marketplace riders.' : ''}</p>}
          {thirdPartyDisabled && <p>Third-party delivery is not configured.</p>}
        </Notice>
      )}

      <section className="admin-card phase-form">
        <div className="admin-card__head"><div><h3>Track an order</h3><p>Look up a delivery record using a real order id.</p></div></div>
        <form className="phase-toolbar" onSubmit={trackOrder}>
          <input value={tracking.orderId} onChange={(e) => setTracking((prev) => ({ ...prev, orderId: e.target.value }))} placeholder="Order id" required aria-label="Order id" />
          <button type="submit" className="btn btn--primary btn--sm" disabled={tracking.loading}><Search size={14} /> {tracking.loading ? 'Checking...' : 'Track'}</button>
        </form>
        {tracking.error && <Notice tone="danger" title="Lookup failed">{tracking.error}</Notice>}
        {tracking.data && <ConfigRows config={tracking.data?.delivery || tracking.data} />}
      </section>

      <ResourcePanel
        eyebrow="Team"
        title="Riders"
        loading={ridersResource.loading}
        error={ridersResource.error}
        onRetry={ridersResource.load}
        onRefresh={ridersResource.load}
        items={riders}
        emptyMessage="No riders have been added yet."
        columns={[
          { key: 'name', label: 'Name', render: (r) => <strong>{r.name || '—'}</strong> },
          { key: 'phone', label: 'Phone', render: (r) => r.phone || '—' },
          { key: 'vehicle', label: 'Vehicle', render: (r) => r.vehicle || '—' },
          {
            key: 'actions',
            label: 'Actions',
            render: (r) => (
              <div className="resource-actions">
                <button type="button" className="btn btn--outline btn--sm" onClick={() => { setEditingRider(r); setShowRiderForm(true); }}><Pencil size={13} /> Edit</button>
                <button type="button" className="btn btn--danger btn--sm" onClick={() => setDeletingRider(r)}><Trash2 size={13} /> Delete</button>
              </div>
            ),
          },
        ]}
        actions={
          <button type="button" className="btn btn--primary btn--sm" onClick={() => { setEditingRider(null); setShowRiderForm((v) => !v); }}>
            {showRiderForm ? 'Close form' : 'Add rider'}
          </button>
        }
      />

      {(showRiderForm || editingRider) && (
        <RiderForm
          key={editingRider?._id || 'new-rider'}
          initial={editingRider}
          busy={busy}
          onSubmit={saveRider}
          onCancel={() => { setEditingRider(null); setShowRiderForm(false); }}
        />
      )}

      <section className="admin-card phase-form">
        <div className="admin-card__head"><div><h3>Assign a delivery</h3></div></div>
        <form className="form-grid" onSubmit={createDelivery}>
          <label className="field field--full"><span>Order</span>
            <select value={deliveryForm.orderId} onChange={(e) => setDeliveryForm((p) => ({ ...p, orderId: e.target.value }))} required>
              <option value="">Select an order</option>
              {orders.map((order) => <option key={order._id} value={order._id}>{order.orderNumber || order._id.slice(-8)}</option>)}
            </select>
          </label>
          <label className="field"><span>Rider</span>
            <select value={deliveryForm.riderId} onChange={(e) => setDeliveryForm((p) => ({ ...p, riderId: e.target.value }))}>
              <option value="">Unassigned</option>
              {riders.map((rider) => <option key={rider._id} value={rider._id}>{rider.name}</option>)}
            </select>
          </label>
          <label className="field"><span>Status</span>
            <select value={deliveryForm.status} onChange={(e) => setDeliveryForm((p) => ({ ...p, status: e.target.value }))}>
              <option value="assigned">assigned</option>
              <option value="in_transit">in_transit</option>
              <option value="delivered">delivered</option>
            </select>
          </label>
          <div className="phase-form__actions field--full">
            <button type="submit" className="btn btn--primary btn--sm" disabled={busy || orders.length === 0}>{busy ? 'Saving...' : 'Create delivery'}</button>
          </div>
        </form>
      </section>

      <ResourcePanel
        eyebrow="Dispatches"
        title="Delivery records"
        loading={deliveriesResource.loading}
        error={deliveriesResource.error}
        onRetry={deliveriesResource.load}
        onRefresh={deliveriesResource.load}
        items={deliveries}
        emptyMessage="No deliveries have been recorded yet."
        columns={[
          { key: 'order', label: 'Order', render: (d) => orderFrom(d) },
          { key: 'rider', label: 'Rider', render: (d) => riderFrom(d) },
          { key: 'status', label: 'Status', render: (d) => <StatusBadge status={d.status || 'assigned'} /> },
          { key: 'date', label: 'Created', render: (d) => d.createdAt ? formatDate(d.createdAt) : '—' },
          {
            key: 'statusAction',
            label: 'Update status',
            render: (d) => (
              <div className="resource-actions">
                <select
                  aria-label="Delivery status"
                  value={statusDrafts[d._id] ?? d.status ?? 'assigned'}
                  onChange={(e) => setStatusDrafts((prev) => ({ ...prev, [d._id]: e.target.value }))}
                >
                  <option value="assigned">assigned</option>
                  <option value="in_transit">in_transit</option>
                  <option value="delivered">delivered</option>
                  <option value="cancelled">cancelled</option>
                </select>
                <button type="button" className="btn btn--outline btn--sm" disabled={busy} onClick={() => applyStatus(d)}>Apply</button>
              </div>
            ),
          },
        ]}
      />

      <ConfirmDialog
        open={!!deletingRider}
        title="Delete rider"
        message={`Remove ${deletingRider?.name || 'this rider'} from the delivery team?`}
        tone="danger"
        confirmLabel="Delete rider"
        loading={busy}
        onCancel={() => setDeletingRider(null)}
        onConfirm={deleteRider}
      />
    </div>
  );
};

export default DeliveryManager;
