import { useState } from 'react';
import { ordersAPI, paymentsAPI } from '../../services/api';
import { EmptyState, ErrorState, Loader, StatusBadge } from '../../components/Common';
import { ConfigRows, Notice, PageHeader, ResourcePanel, pickList, useResource } from '../../components/ResourcePanel';
import { useToast } from '../../context/ToastContext';
import { formatDate, formatRWF } from '../../utils/helpers';

const DEFAULT_METHODS = ['cash-on-delivery', 'mobile-money', 'bank-transfer'];
const configMethods = (config) => {
  const methods = config?.methods || config?.paymentMethods || config?.availableMethods;
  return Array.isArray(methods) && methods.length ? methods : DEFAULT_METHODS;
};

const PaymentForm = ({ orders, methods, busy, onSubmit }) => {
  const [form, setForm] = useState({ orderId: '', method: methods[0], amount: '', reference: '', note: '' });
  const change = (event) => {
    const { name, value } = event.target;
    setForm((prev) => {
      if (name === 'orderId') {
        const order = orders.find((item) => item._id === value);
        const total = order?.total ?? order?.totalAmount ?? order?.grandTotal ?? '';
        return { ...prev, orderId: value, amount: total === '' ? '' : String(total) };
      }
      return { ...prev, [name]: value };
    });
  };

  const submit = (event) => {
    event.preventDefault();
    onSubmit({ ...form, amount: Number(form.amount) });
  };

  return (
    <form className="admin-card phase-form" onSubmit={submit}>
      <div className="admin-card__head">
        <div><h3>Record a payment</h3><p>Submissions stay pending until an administrator verifies them.</p></div>
      </div>
      <div className="form-grid">
        <label className="field field--full"><span>Order</span>
          <select name="orderId" value={form.orderId} onChange={change} required>
            <option value="">Select one of your orders</option>
            {orders.map((order) => (
              <option key={order._id} value={order._id}>
                {order.orderNumber || order._id.slice(-8)} — {formatRWF(order.total ?? order.totalAmount ?? order.grandTotal ?? 0)}
              </option>
            ))}
          </select>
        </label>
        <label className="field"><span>Method</span><select name="method" value={form.method} onChange={change} required>{methods.map((method) => <option key={method} value={method}>{method}</option>)}</select></label>
        <label className="field"><span>Amount (RWF)</span><input name="amount" type="number" min="1" step="1" value={form.amount} onChange={change} required /></label>
        <label className="field field--full"><span>Payment reference</span><input name="reference" value={form.reference} onChange={change} minLength={2} required placeholder="Transaction reference" /></label>
        <label className="field field--full"><span>Note</span><textarea name="note" rows={2} value={form.note} onChange={change} /></label>
      </div>
      <div className="phase-form__actions"><button type="submit" className="btn btn--primary btn--sm" disabled={busy || orders.length === 0}>{busy ? 'Submitting...' : 'Submit payment record'}</button></div>
    </form>
  );
};

const PaymentsManager = ({ mode = 'admin' }) => {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [drafts, setDrafts] = useState({});

  const configResource = useResource(() => paymentsAPI.config(), []);
  const listResource = useResource(() => (mode === 'admin' ? paymentsAPI.all() : paymentsAPI.mine()), [mode]);
  const ordersResource = useResource(() => (mode === 'customer' ? ordersAPI.mine() : Promise.resolve({})), [mode]);
  const detailResource = useResource(() => (selectedId ? paymentsAPI.get(selectedId) : Promise.resolve(null)), [selectedId]);

  const config = configResource.data;
  const payments = pickList(listResource.data, ['payments']);
  const orders = pickList(ordersResource.data, ['orders']);
  const payment = detailResource.data?.payment || detailResource.data;
  const isAdmin = mode === 'admin';
  const configFlags = Object.entries(config || {});
  const manualEntry = configFlags.find(([key]) => /manual.*verif/i.test(key));
  const flutterConfigured = config?.flutterwaveConfigured ?? config?.flutterwave?.configured;
  const flutterDisabled = flutterConfigured === false || configFlags.some(([key, value]) => /flutterwave/i.test(key) && value === false);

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

  const submitPayment = (form) => run(
    () => paymentsAPI.create(form),
    'Payment record submitted for manual verification',
    () => { setShowForm(false); listResource.load(); }
  );

  const verify = (item) => {
    const draft = drafts[item._id] || {};
    const status = draft.status || item.status || 'pending';
    run(
      () => paymentsAPI.verify(item._id, status, draft.note || ''),
      'Payment verification updated',
      () => { setDrafts((prev) => ({ ...prev, [item._id]: {} })); listResource.load(); if (selectedId === item._id) detailResource.load(); }
    );
  };

  return (
    <div className="phase-stack">
      <PageHeader
        eyebrow="Payments"
        title={isAdmin ? 'Payment records' : 'My payments'}
        description={isAdmin ? 'Verify submitted payment records. No automated charge is performed here.' : 'Submit payment details for manual verification.'}
        actions={!isAdmin && (
          <button type="button" className="btn btn--primary btn--sm" onClick={() => setShowForm((v) => !v)}>
            {showForm ? 'Close form' : 'Record a payment'}
          </button>
        )}
      />

      {configResource.loading ? <Loader label="Loading payment configuration..." /> : configResource.error ? (
        <ErrorState message={configResource.error} onRetry={configResource.load} />
      ) : (
        <Notice tone="info" title="Payment configuration">
          <ConfigRows config={config} />
          {manualEntry && (
            <p>{manualEntry[0]}: {String(manualEntry[1])} — {manualEntry[1] ? 'payments require administrator verification.' : 'automatic verification is enabled.'}</p>
          )}
          {flutterDisabled && <p>Flutterwave is not configured. Card payments are unavailable; do not submit card details here.</p>}
          {flutterConfigured === true && <p>Flutterwave is configured.</p>}
        </Notice>
      )}

      {!isAdmin && showForm && (
        orders.length === 0 ? (
          <Notice tone="info" title="No orders available">
            You need an existing order before recording a payment. <a href="/account/orders">View my orders</a>.
          </Notice>
        ) : (
          <PaymentForm orders={orders} methods={configMethods(config)} busy={busy} onSubmit={submitPayment} />
        )
      )}

      <ResourcePanel
        eyebrow="Records"
        title={isAdmin ? 'All payment records' : 'Payment history'}
        loading={listResource.loading}
        error={listResource.error}
        onRetry={listResource.load}
        onRefresh={listResource.load}
        items={payments}
        emptyMessage="No payment records have been submitted yet."
        columns={[
          { key: 'reference', label: 'Reference', render: (p) => <strong>{p.reference || '—'}</strong> },
          { key: 'order', label: 'Order', render: (p) => p.order?.orderNumber || p.orderId || '—' },
          { key: 'amount', label: 'Amount', render: (p) => p.amount !== undefined ? formatRWF(p.amount) : '—' },
          { key: 'method', label: 'Method', render: (p) => p.method || '—' },
          { key: 'status', label: 'Status', render: (p) => <StatusBadge status={p.status || 'pending'} /> },
          { key: 'date', label: 'Submitted', render: (p) => p.createdAt ? formatDate(p.createdAt) : '—' },
          {
            key: 'actions',
            label: 'Actions',
            render: (p) => (
              <div className="resource-actions">
                <button type="button" className="btn btn--outline btn--sm" onClick={() => setSelectedId(selectedId === p._id ? null : p._id)}>
                  {selectedId === p._id ? 'Hide details' : 'View details'}
                </button>
                {isAdmin && (
                  <>
                    <select
                      aria-label="Verification status"
                      value={drafts[p._id]?.status ?? p.status ?? 'pending'}
                      onChange={(e) => setDrafts((prev) => ({ ...prev, [p._id]: { ...prev[p._id], status: e.target.value } }))}
                    >
                      <option value="pending">pending</option>
                      <option value="verified">verified</option>
                      <option value="rejected">rejected</option>
                      <option value="failed">failed</option>
                    </select>
                    <input
                      aria-label="Verification note"
                      placeholder="Verification note"
                      value={drafts[p._id]?.note || ''}
                      onChange={(e) => setDrafts((prev) => ({ ...prev, [p._id]: { ...prev[p._id], note: e.target.value } }))}
                    />
                    <button type="button" className="btn btn--primary btn--sm" disabled={busy} onClick={() => verify(p)}>Apply</button>
                  </>
                )}
              </div>
            ),
          },
        ]}
      />

      {selectedId && (
        <section className="admin-card phase-detail">
          <div className="admin-card__head">
            <div><span className="eyebrow">Payment detail</span><h3>Record</h3></div>
            <button type="button" className="btn btn--outline btn--sm" onClick={() => setSelectedId(null)}>Close</button>
          </div>
          {detailResource.loading ? <Loader label="Loading payment..." /> : detailResource.error ? (
            <ErrorState message={detailResource.error} onRetry={detailResource.load} />
          ) : !payment ? (
            <EmptyState title="No records yet" message="This payment could not be loaded." />
          ) : <ConfigRows config={payment} />}
        </section>
      )}
    </div>
  );
};

export default PaymentsManager;
