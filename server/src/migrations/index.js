import { LEGACY_ROLE_MAP, ROLES } from '../config/rbac.js';

/**
 * Idempotent data migrations.
 *
 * Every migration runs once and is recorded in the `_migrations` collection.
 * Migrations must be safe to re-run and must never delete production data.
 */
export const migrations = [
  {
    id: '20261122-001-normalize-user-roles',
    description: 'Rename the legacy "user" role to "customer"',
    async up({ db }) {
      await db.collection('users').updateMany({ role: 'user' }, { $set: { role: 'customer' } });
      await db
        .collection('users')
        .updateMany({ role: { $exists: false } }, { $set: { role: 'customer' } });
    },
  },
  {
    id: '20261122-002-default-user-flags',
    description: 'Ensure every user has an explicit isActive flag',
    async up({ db }) {
      await db
        .collection('users')
        .updateMany({ isActive: { $exists: false } }, { $set: { isActive: true } });
    },
  },
  {
    id: '20261130-003-canonical-roles-and-token-version',
    description: 'Normalize roles and backfill accountStatus and tokenVersion without removing data',
    async up({ db }) {
      const users = db.collection('users');

      // Write canonical roles, including legacy and upper-case variants.
      for (const [legacy, canonical] of Object.entries(LEGACY_ROLE_MAP)) {
        await users.updateMany(
          { role: { $in: [legacy, legacy.toUpperCase()] } },
          { $set: { role: canonical } }
        );
      }
      await users.updateMany({ role: { $exists: false } }, { $set: { role: ROLES.CUSTOMER } });

      // Only backfill accountStatus when it is absent.
      await users.updateMany(
        { accountStatus: { $exists: false }, isActive: false },
        { $set: { accountStatus: 'disabled' } }
      );
      await users.updateMany(
        { accountStatus: { $exists: false }, isActive: { $ne: false } },
        { $set: { accountStatus: 'active' } }
      );

      // Legacy tokens are rejected, so every account needs an explicit version.
      await users.updateMany({ tokenVersion: { $exists: false } }, { $set: { tokenVersion: 0 } });
    },
  },
];

export default migrations;
