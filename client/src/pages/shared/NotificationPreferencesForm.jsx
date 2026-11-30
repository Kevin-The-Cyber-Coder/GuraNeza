import { useEffect, useState } from 'react';
import { notificationPreferencesAPI } from '../../services/api';
import { ErrorState, Loader } from '../../components/Common';
import { Notice } from '../../components/ResourcePanel';
import { useToast } from '../../context/ToastContext';

const channels = [
  { key: 'email', label: 'Email', description: 'Receive notifications by email.' },
  { key: 'inApp', label: 'In-app', description: 'Show notifications in your dashboard.' },
];

const categories = [
  { key: 'orderUpdates', label: 'Order updates' },
  { key: 'promotions', label: 'Promotions' },
  { key: 'sellerUpdates', label: 'Seller updates' },
  { key: 'security', label: 'Security' },
];

const NotificationPreferencesForm = () => {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await notificationPreferencesAPI.get();
      setForm(data?.preferences || data);
    } catch (err) {
      setError(err?.message || 'Could not load notification preferences.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);  

  const toggle = (group, key) => setForm((prev) => ({
    ...prev,
    [group]: { ...prev[group], [key]: !prev[group]?.[key] },
  }));

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const data = await notificationPreferencesAPI.update({ channels: form.channels, categories: form.categories });
      toast(data?.message || 'Notification preferences saved');
      setForm(data?.preferences || form);
    } catch (err) {
      toast(err?.message || 'Could not save preferences', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Loader label="Loading notification preferences..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!form?.channels || !form?.categories) {
    return <Notice tone="info" title="No records yet">Notification preferences are not available for this account.</Notice>;
  }

  return (
    <form className="admin-card phase-form" onSubmit={save}>
      <div className="admin-card__head"><div><h3>Notification preferences</h3><p>Choose the channels and updates you want to receive.</p></div></div>
      <div className="preferences-grid">
        <div>
          <h4>Channels</h4>
          {channels.map((channel) => (
            <label className="checkbox-row" key={channel.key}>
              <input type="checkbox" checked={!!form.channels[channel.key]} onChange={() => toggle('channels', channel.key)} />
              <span><strong>{channel.label}</strong><small>{channel.description}</small></span>
            </label>
          ))}
        </div>
        <div>
          <h4>Updates</h4>
          {categories.map((category) => (
            <label className="checkbox-row" key={category.key}>
              <input type="checkbox" checked={!!form.categories[category.key]} onChange={() => toggle('categories', category.key)} />
              <span><strong>{category.label}</strong></span>
            </label>
          ))}
        </div>
      </div>
      <div className="phase-form__actions"><button type="submit" className="btn btn--primary btn--sm" disabled={saving}>{saving ? 'Saving...' : 'Save preferences'}</button></div>
    </form>
  );
};

export default NotificationPreferencesForm;
