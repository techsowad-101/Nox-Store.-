// Security Rule Adversarial Test Vector Matrix for NOX STORE
// Target ruleset: ./firestore.rules

export interface SecurityTestCase {
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED' | 'ALLOW';
}

export const DIRTY_DOZEN_PAYLOADS: SecurityTestCase[] = [
  {
    name: '1. Unverified Admin Email Spoof',
    collectionPath: 'apps/app_1',
    operation: 'create',
    auth: { uid: 'attacker1', email: 'shahidulislamsi1982@gmail.com', email_verified: false },
    payload: { id: 'app_1', name: 'Spoofed App', status: 'published' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Privilege Escalation Self-Admin',
    collectionPath: 'admins/attacker2',
    operation: 'create',
    auth: { uid: 'attacker2', email: 'user@example.com', email_verified: true },
    payload: { uid: 'attacker2', grantedBy: 'attacker2' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Shadow Field Injection on App',
    collectionPath: 'apps/app_shadow',
    operation: 'create',
    auth: { uid: 'admin_uid', email: 'shahidulislamsi1982@gmail.com', email_verified: true },
    payload: { id: 'app_shadow', isOfficialHack: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Non-Admin App Publish',
    collectionPath: 'apps/app_2',
    operation: 'create',
    auth: { uid: 'user_regular', email: 'regular@example.com', email_verified: true },
    payload: { id: 'app_2', name: 'Unauthorized App' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. PII Blanket Read Across Users',
    collectionPath: 'users/userA/private/profile',
    operation: 'get',
    auth: { uid: 'userB', email: 'b@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Review Author Spoofing',
    collectionPath: 'apps/app_1/reviews/rev_1',
    operation: 'create',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { id: 'rev_1', appId: 'app_1', authorUid: 'userB', rating: 5, comment: 'Fake', visible: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Out-of-Range Rating Injection',
    collectionPath: 'apps/app_1/reviews/rev_2',
    operation: 'create',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { id: 'rev_2', appId: 'app_1', authorUid: 'userA', rating: 99, comment: 'Bad rating', visible: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Shadow Update on Review',
    collectionPath: 'apps/app_1/reviews/rev_1',
    operation: 'update',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { rating: 5, comment: 'Updated', verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Resource Poisoning via Oversized ID',
    collectionPath: `apps/${'x'.repeat(200)}`,
    operation: 'create',
    auth: { uid: 'admin_uid', email: 'shahidulislamsi1982@gmail.com', email_verified: true },
    payload: { id: 'x'.repeat(200) },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Client Timestamp Forgery on Download',
    collectionPath: 'downloads/dl_1',
    operation: 'create',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { id: 'dl_1', userId: 'userA', appId: 'app_1', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Unscoped List Query on Downloads',
    collectionPath: 'downloads',
    operation: 'list',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Orphaned Review Write',
    collectionPath: 'apps/nonexistent_app/reviews/rev_orphan',
    operation: 'create',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { id: 'rev_orphan', appId: 'nonexistent_app', authorUid: 'userA', rating: 4, comment: 'Orphan', visible: true },
    expected: 'PERMISSION_DENIED',
  },
];
