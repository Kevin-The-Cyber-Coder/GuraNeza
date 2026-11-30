import { useState } from 'react';
import { notificationsAPI } from '../../services/api';
import { PageHeader, ResourcePanel, pickList, useResource } from '../../components/ResourcePanel';
import { useToast } from '../../context/ToastContext';
import { formatDate } from '../../utils/helpers';
import NotificationPreferencesForm from '../shared/NotificationPreferencesForm';

const CustomerNotifications = () => {
  const toast = useToast();
  const [busyId, setBusyId] = useState(null);
  const notificationsResource = useResource(() => notificationsAPI.mine({ limit: 50 }), []);
  const notifications = pickList(notificationsResource.data, ['notifications']);

  const markRead = async (notification) => {
    if (notification.readAt) return;
    setBusyId(notification._id);
    try {
      const result = await notificationsAPI.markRead(notification._id);
      toast(result?.message || 'Marked as read');
      notificationsResource.load();
    } catch (error) {
      toast(error?.message || 'Could not update notification', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="phase-stack">
      <PageHeader eyebrow="Account" title="Notifications" description="Manage delivery preferences and review recent notifications." />

      <NotificationPreferencesForm />

      <ResourcePanel
        eyebrow="Inbox"
        title="Recent notifications"
        loading={notificationsResource.loading}
        error={notificationsResource.error}
        onRetry={notificationsResource.load}
        onRefresh={notificationsResource.load}
        items={notifications}
        emptyMessage="You have no notifications yet."
        renderCard={(notification) => (
          <article className="favorite-card" key={notification._id}>
            <div className="favorite-card__body">
              <strong>{notification.title || 'Notification'}</strong>
              {notification.message && <p>{notification.message}</p>}
              <span>{notification.createdAt ? formatDate(notification.createdAt) : '—'}</span>
              {!notification.readAt && (
                <div className="resource-actions">
                  <button type="button" className="btn btn--outline btn--sm" disabled={busyId === notification._id} onClick={() => markRead(notification)}>
                    {busyId === notification._id ? 'Updating...' : 'Mark as read'}
                  </button>
                </div>
              )}
            </div>
          </article>
        )}
      />
    </div>
  );
};

export default CustomerNotifications;
