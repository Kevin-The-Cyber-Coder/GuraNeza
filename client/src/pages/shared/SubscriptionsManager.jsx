import { useState } from 'react';
import { subscriptionsAPI } from '../../services/api';
import { StatusBadge } from '../../components/Common';
import { Notice, PageHeader, ResourcePanel, pickList, useResource } from '../../components/ResourcePanel';
import { useToast } from '../../context/ToastContext';
import { formatDate, formatRWF } from '../../utils/helpers';

const planFeatures = (plan) => {
  const features = plan?.features;
  if (Array.isArray(features)) return features.join(', ');
  if (typeof features === 'string') return features;
  return '—';
};

const PlanForm = ({ busy, onSubmit }) => {
  const [form, setForm] = useState({ name: '', price: '', durationDays: '', features: '', active: true });
  const change = (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    setForm((prev) => ({ ...prev, [event.target.name]: value }));
  };
  const submit = (event) => {
    event.preventDefault();
    let features = [];
    if (form.features.trim()) {
      try { features = form.features.split(',').map((item) => item.trim()).filter(Boolean); }
      catch { features = []; }
    }
    onSubmit({ name: form.name.trim(), price: Number(form.price), durationDays: Number(form.durationDays), features, active: form.active });
  };

  return (
    <form className="admin-card phase-form" onSubmit={submit}>
      <div className="admin-card__head"><div><h3>New subscription plan</h3><p>Plan records are created locally; no payment is collected.</p></div></div>
      <div className="form-grid">
        <label className="field"><span>Name</span><input name="name" value={form.name} onChange={change} minLength={2} required /></label>
        <label className="field"><span>Price (RWF)</span><input name="price" type="number" min="0" step="1" value={form.price} onChange={change} required /></label>
        <label className="field"><span>Duration (days)</span><input name="durationDays" type="number" min="1" value={form.durationDays} onChange={change} required /></label>
        <label className="field"><span>Features (comma separated)</span><input name="features" value={form.features} onChange={change} /></label>
        <label className="checkbox-row field--full"><input type="checkbox" name="active" checked={form.active} onChange={change} /> Active</label>
      </div>
      <div className="phase-form__actions"><button type="submit" className="btn btn--primary btn--sm" disabled={busy}>{busy ? 'Saving...' : 'Create plan'}</button></div>
    </form>
  );
};

const SubscriptionsManager = ({ mode = 'admin' }) => {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [showPlanForm, setShowPlanForm] = useState(false);
  const [planId, setPlanId] = useState('');
  const [statusDrafts, setStatusDrafts] = useState({});

  const plansResource = useResource(
    () => (mode === 'admin' ? subscriptionsAPI.plansAdmin() : subscriptionsAPI.plans()),
    [mode]
  );
  const subscriptionsResource = useResource(
    () => (mode === 'admin' ? subscriptionsAPI.all() : subscriptionsAPI.mine()),
    [mode]
  );

  const plans = pickList(plansResource.data, ['plans']);
  const subscriptions = pickList(subscriptionsResource.data, ['subscriptions']);
  const isAdmin = mode === 'admin';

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

  const subscribe = (event) => {
    event.preventDefault();
    if (!planId) return;
    run(
      () => subscriptionsAPI.subscribe(planId),
      'Subscription request recorded with status pending_activation. No charge was made.',
      () => { setPlanId(''); subscriptionsResource.load(); }
    );
  };

  const changeStatus = (item) => {
    const value = statusDrafts[item._id] || item.status || 'pending_activation';
    run(
      () => subscriptionsAPI.updateStatus(item._id, value),
      'Subscription status updated',
      subscriptionsResource.load
    );
  };

  return (
    <div className="phase-stack">
      <PageHeader
        eyebrow="Subscriptions"
        title={isAdmin ? 'Subscription management' : 'My subscription'}
        description={isAdmin ? 'Review plans and activation requests.' : 'Choose a plan and follow its activation status.'}
      />

      <Notice tone="warning" title="Pending activation">
        {isAdmin
          ? 'New subscriptions stay in pending_activation until an administrator activates them. No charge is made automatically.'
          : 'Requests remain pending_activation until approved. No charge is made when you subscribe here.'}
      </Notice>

      {isAdmin && (
        <div className="phase-row">
          <button type="button" className="btn btn--outline btn--sm" onClick={() => setShowPlanForm((v) => !v)}>
            {showPlanForm ? 'Close form' : 'New plan'}
          </button>
        </div>
      )}
      {isAdmin && showPlanForm && (
        <PlanForm busy={busy} onSubmit={(payload) => run(
          () => subscriptionsAPI.createPlan(payload),
          'Plan created',
          () => { setShowPlanForm(false); plansResource.load(); }
        )} />
      )}

      {!isAdmin && (
        <form className="admin-card phase-form" onSubmit={subscribe}>
          <div className="admin-card__head"><div><h3>Subscribe to a plan</h3><p>Activation is manual. This form does not charge your account.</p></div></div>
          <div className="form-grid">
            <label className="field field--full">
              <span>Plan</span>
              <select value={planId} onChange={(e) => setPlanId(e.target.value)} required>
                <option value="">Select a plan</option>
                {plans.map((plan) => <option key={plan._id} value={plan._id}>{plan.name} — {formatRWF(plan.price)}</option>)}
              </select>
            </label>
          </div>
          <div className="phase-form__actions"><button type="submit" className="btn btn--primary btn--sm" disabled={busy || !planId || plans.length === 0}>{busy ? 'Submitting...' : 'Request subscription'}</button></div>
        </form>
      )}

      <ResourcePanel
        eyebrow="Catalog"
        title={isAdmin ? 'Plans (admin view)' : 'Available plans'}
        loading={plansResource.loading}
        error={plansResource.error}
        onRetry={plansResource.load}
        onRefresh={plansResource.load}
        items={plans}
        emptyMessage="No subscription plans have been created yet."
        columns={[
          { key: 'name', label: 'Plan', render: (p) => <strong>{p.name || '—'}</strong> },
          { key: 'price', label: 'Price', render: (p) => p.price !== undefined ? formatRWF(p.price) : '—' },
          { key: 'durationDays', label: 'Duration', render: (p) => p.durationDays ? `${p.durationDays} days` : '—' },
          { key: 'features', label: 'Features', render: (p) => planFeatures(p) },
          { key: 'status', label: 'Status', render: (p) => p.status ? <StatusBadge status={p.status} /> : '—' },
        ]}
      />

      <ResourcePanel
        eyebrow="Records"
        title={isAdmin ? 'All subscriptions' : 'My subscriptions'}
        loading={subscriptionsResource.loading}
        error={subscriptionsResource.error}
        onRetry={subscriptionsResource.load}
        onRefresh={subscriptionsResource.load}
        items={subscriptions}
        emptyMessage="No subscriptions have been recorded yet."
        columns={[
          { key: 'plan', label: 'Plan', render: (s) => s.plan?.name || s.planId || '—' },
          ...(isAdmin ? [{ key: 'subscriber', label: 'Subscriber', render: (s) => s.user?.name || s.user?.email || '—' }] : []),
          { key: 'status', label: 'Status', render: (s) => <StatusBadge status={s.status || 'pending_activation'} /> },
          { key: 'createdAt', label: 'Requested', render: (s) => s.createdAt ? formatDate(s.createdAt) : '—' },
          ...(isAdmin ? [{
            key: 'activation',
            label: 'Activation',
            render: (s) => (
              <div className="resource-actions">
                <select
                  aria-label="Subscription status"
                  value={statusDrafts[s._id] ?? s.status ?? 'pending_activation'}
                  onChange={(e) => setStatusDrafts((prev) => ({ ...prev, [s._id]: e.target.value }))}
                >
                  <option value="pending_activation">pending_activation</option>
                  <option value="active">active</option>
                  <option value="cancelled">cancelled</option>
                  <option value="expired">expired</option>
                </select>
                <button type="button" className="btn btn--outline btn--sm" disabled={busy} onClick={() => changeStatus(s)}>Apply</button>
              </div>
            ),
          }] : []),
        ]}
      />
    </div>
  );
};

export default SubscriptionsManager;
