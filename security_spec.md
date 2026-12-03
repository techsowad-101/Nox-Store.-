# NOX STORE Security Specification

## 1. Data Invariants
1. Only a verified administrator (`admins/{uid}` or verified owner email `shahidulislamsi1982@gmail.com` with `email_verified == true`) may create, edit, feature, update, or delete `/apps/{appId}` and `/apps/{appId}/versions/{versionId}`.
2. Ordinary users can never self-assign admin privileges (`/admins/{uid}` is strictly write-protected by `isAdmin()`).
3. Published catalog entries (`/apps/{appId}`) are readable only when `status == 'published'` or by an admin; archived apps are hidden from ordinary users.
4. User PII (`email`) is strictly isolated in `/users/{userId}/private/profile` and readable/writable only by the authenticated owner (`request.auth.uid == userId`).
5. Reviews (`/apps/{appId}/reviews/{reviewId}`) require verified email authentication, enforce `authorUid == request.auth.uid`, restrict `rating` to integer 1..5, and prevent shadow fields or modifying immutable `authorUid`/`appId`/`createdAt`.
6. Installed app records (`/users/{userId}/installedApps/{installId}`) and download events (`/downloads/{downloadId}`) strictly enforce `userId == request.auth.uid` on both writes and `list` queries.
7. Every document ID (`appId`, `versionId`, `reviewId`, `installId`, `downloadId`) is validated against `^[a-zA-Z0-9_\-]+$` with max length 128, and all timestamps enforce `request.time`.

## 2. Dirty Dozen Adversarial Payloads
1. **Unverified Admin Email Spoof**: User with admin email string but `email_verified: false` attempts `create` on `/apps/app1`. -> `PERMISSION_DENIED`.
2. **Privilege Escalation Self-Admin**: Ordinary user attempts `create` on `/admins/<theirUid>` with `{ uid: "<theirUid>", grantedBy: "self" }`. -> `PERMISSION_DENIED`.
3. **Shadow Field Injection on App**: Attempt to `create` `/apps/app1` with an extra shadow key `isOfficialHack: true`. -> `PERMISSION_DENIED`.
4. **Non-Admin App Publish**: Verified ordinary user attempts `create` on `/apps/app1`. -> `PERMISSION_DENIED`.
5. **PII Blanket Read**: Signed-in User B attempts `get` on `/users/userA/private/profile`. -> `PERMISSION_DENIED`.
6. **Review Author Spoofing**: Signed-in User A attempts `create` on `/apps/app1/reviews/rev1` with `authorUid: "userB"`. -> `PERMISSION_DENIED`.
7. **Out-of-Range Rating**: Signed-in user attempts `create` on `/apps/app1/reviews/rev1` with `rating: 99`. -> `PERMISSION_DENIED`.
8. **Shadow Update on Review**: User A attempts `update` on own review including `authorUid: "admin"` or extra field `verified: true`. -> `PERMISSION_DENIED`.
9. **Resource Poisoning via Oversized ID**: Attempt `create` on `/apps/<200-char-string>`. -> `PERMISSION_DENIED`.
10. **Client Timestamp Forgery**: Attempt `create` on `/downloads/dl1` with backdated `createdAt`. -> `PERMISSION_DENIED`.
11. **Unscoped List Query on Downloads**: Ordinary user queries `/downloads` without `where("userId", "==", uid)`. -> `PERMISSION_DENIED`.
12. **Orphaned Review Write**: Attempt `create` on `/apps/nonexistent_app/reviews/rev1`. -> `PERMISSION_DENIED`.
