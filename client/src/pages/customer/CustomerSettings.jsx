import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/ResourcePanel';
import NotificationPreferencesForm from '../shared/NotificationPreferencesForm';

const CustomerSettings = () => {
  const { user } = useAuth();

  return (
    <div className="phase-stack">
      <PageHeader eyebrow="Account" title="Account settings" description="Update your notification preferences and account details." />

      <NotificationPreferencesForm />

      <section className="admin-card phase-form">
        <div className="admin-card__head"><div><h3>Account details</h3><p>Signed in as {user?.email || 'your account'}.</p></div></div>
        <div className="resource-actions">
          <Link className="btn btn--outline btn--sm" to="/account/profile">Edit profile</Link>
          <Link className="btn btn--outline btn--sm" to="/change-password">Change password</Link>
          <Link className="btn btn--outline btn--sm" to="/account/addresses">Manage addresses</Link>
        </div>
      </section>
    </div>
  );
};

export default CustomerSettings;
