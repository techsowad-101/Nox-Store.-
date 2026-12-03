import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  where,
  writeBatch,
  increment,
  Timestamp,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  AppCategory,
  AppListing,
  AppReviewRecord,
  AppVersionRecord,
  InstalledAppRecord,
} from '../types/store';

const APPS_CACHE_KEY = 'nox_store_apps_cache_v1';
const INSTALLED_CACHE_PREFIX = 'nox_store_installed_cache_v1_';

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  if (val && typeof val === 'object' && 'seconds' in val) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  return Date.now();
}

function mapDocToApp(id: string, data: Record<string, unknown>): AppListing {
  return {
    id,
    name: String(data.name || ''),
    packageName: String(data.packageName || ''),
    developerName: String(data.developerName || 'NOX Studio'),
    summary: String(data.summary || ''),
    description: String(data.description || ''),
    category: (data.category as AppCategory) || 'Utilities',
    iconAssetUrl: String(data.iconAssetUrl || ''),
    screenshotUrls: Array.isArray(data.screenshotUrls) ? (data.screenshotUrls as string[]) : [],
    latestVersionName: String(data.latestVersionName || '1.0.0'),
    latestVersionCode: Number(data.latestVersionCode || 1),
    apkFileId: String(data.apkFileId || ''),
    apkFileName: String(data.apkFileName || ''),
    apkSizeBytes: Number(data.apkSizeBytes || 0),
    apkSha256: String(data.apkSha256 || ''),
    whatsNew: String(data.whatsNew || ''),
    featured: Boolean(data.featured),
    recommended: Boolean(data.recommended),
    popularScore: Number(data.popularScore || 0),
    downloadCount: Number(data.downloadCount || 0),
    ratingAvg: Number(data.ratingAvg || 0),
    ratingCount: Number(data.ratingCount || 0),
    status: data.status === 'archived' ? 'archived' : 'published',
    ownerUid: String(data.ownerUid || ''),
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

export function getCachedApps(): AppListing[] {
  try {
    const raw = localStorage.getItem(APPS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function setCachedApps(apps: AppListing[]): void {
  try {
    localStorage.setItem(APPS_CACHE_KEY, JSON.stringify(apps));
  } catch {
    // Ignore storage quota issues
  }
}

export function getCachedInstalledApps(userId: string): InstalledAppRecord[] {
  try {
    const raw = localStorage.getItem(`${INSTALLED_CACHE_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function setCachedInstalledApps(userId: string, records: InstalledAppRecord[]): void {
  try {
    localStorage.setItem(`${INSTALLED_CACHE_PREFIX}${userId}`, JSON.stringify(records));
  } catch {
    // Ignore storage quota issues
  }
}

export function subscribePublishedApps(
  onData: (apps: AppListing[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'apps'), where('status', '==', 'published'));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => mapDocToApp(d.id, d.data() as Record<string, unknown>));
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      setCachedApps(list);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'apps');
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
}

export function subscribeAdminAllApps(
  onData: (apps: AppListing[]) => void,
  onError?: (err: Error) => void
): () => void {
  return onSnapshot(
    collection(db, 'apps'),
    (snapshot) => {
      const list = snapshot.docs.map((d) => mapDocToApp(d.id, d.data() as Record<string, unknown>));
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'apps');
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
}

export async function fetchAppVersions(appId: string): Promise<AppVersionRecord[]> {
  const path = `apps/${appId}/versions`;
  try {
    const q = query(
      collection(db, path),
      where('status', '==', 'published'),
      orderBy('versionCode', 'desc')
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        appId: String(data.appId || appId),
        packageName: String(data.packageName || ''),
        versionName: String(data.versionName || ''),
        versionCode: Number(data.versionCode || 1),
        apkFileId: String(data.apkFileId || ''),
        apkFileName: String(data.apkFileName || ''),
        apkSizeBytes: Number(data.apkSizeBytes || 0),
        apkSha256: String(data.apkSha256 || ''),
        changelog: String(data.changelog || ''),
        status: data.status === 'archived' ? 'archived' : 'published',
        publishedByUid: String(data.publishedByUid || ''),
        createdAtMs: toMillis(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeAppReviews(
  appId: string,
  onData: (reviews: AppReviewRecord[]) => void
): () => void {
  const path = `apps/${appId}/reviews`;
  const q = query(collection(db, path), where('visible', '==', true));
  return onSnapshot(
    q,
    (snap) => {
      const items: AppReviewRecord[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          appId: String(data.appId || appId),
          authorUid: String(data.authorUid || ''),
          authorName: String(data.authorName || 'NOX Member'),
          rating: Number(data.rating || 5),
          comment: String(data.comment || ''),
          visible: Boolean(data.visible),
          createdAtMs: toMillis(data.createdAt),
          updatedAtMs: toMillis(data.updatedAt),
        };
      });
      items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        onData([]);
      }
    }
  );
}

export async function submitAppReview(params: {
  user: User;
  appId: string;
  rating: number;
  comment: string;
}): Promise<void> {
  const reviewId = `rev_${params.user.uid}`;
  const reviewPath = `apps/${params.appId}/reviews/${reviewId}`;
  const reviewRef = doc(db, reviewPath);
  const appRef = doc(db, 'apps', params.appId);

  try {
    const existingSnap = await getDoc(reviewRef);
    const appSnap = await getDoc(appRef);
    if (!appSnap.exists()) {
      throw new Error('Application not found.');
    }
    const appData = appSnap.data();
    const prevCount = Number(appData.ratingCount || 0);
    const prevAvg = Number(appData.ratingAvg || 0);

    const safeRating = Math.min(5, Math.max(1, Math.round(params.rating)));
    const safeComment = params.comment.trim().slice(0, 1000);
    const safeAuthor = (params.user.displayName || 'NOX Member').trim().slice(0, 80);

    if (existingSnap.exists()) {
      const oldRating = Number(existingSnap.data().rating || safeRating);
      const totalScore = prevAvg * prevCount - oldRating + safeRating;
      const newAvg = prevCount > 0 ? Number((totalScore / prevCount).toFixed(2)) : safeRating;

      await updateDoc(reviewRef, {
        rating: safeRating,
        comment: safeComment,
        authorName: safeAuthor,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(appRef, {
        ratingAvg: newAvg,
        ratingCount: prevCount,
        updatedAt: serverTimestamp(),
      });
    } else {
      const newCount = prevCount + 1;
      const newAvg = Number(((prevAvg * prevCount + safeRating) / newCount).toFixed(2));
      const batch = writeBatch(db);
      batch.set(reviewRef, {
        id: reviewId,
        appId: params.appId,
        authorUid: params.user.uid,
        authorName: safeAuthor,
        rating: safeRating,
        comment: safeComment,
        visible: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(appRef, {
        ratingAvg: newAvg,
        ratingCount: newCount,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, reviewPath);
  }
}

export async function syncUserProfile(user: User, preferredTheme: 'dark' | 'light'): Promise<void> {
  if (!user.emailVerified) return;
  const pubRef = doc(db, `users/${user.uid}/public/info`);
  const privRef = doc(db, `users/${user.uid}/private/profile`);
  const displayName = (user.displayName || 'NOX User').trim().slice(0, 80);
  const email = (user.email || '').trim().slice(0, 180);

  try {
    const pubSnap = await getDoc(pubRef);
    if (pubSnap.exists()) {
      await updateDoc(pubRef, { displayName, updatedAt: serverTimestamp() });
    } else {
      await setDoc(pubRef, { uid: user.uid, displayName, updatedAt: serverTimestamp() });
    }

    const privSnap = await getDoc(privRef);
    if (privSnap.exists()) {
      await updateDoc(privRef, {
        displayName,
        email,
        preferredTheme,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(privRef, {
        uid: user.uid,
        email,
        displayName,
        preferredTheme,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/private/profile`);
  }
}

export function subscribeInstalledApps(
  userId: string,
  onData: (records: InstalledAppRecord[]) => void
): () => void {
  const path = `users/${userId}/installedApps`;
  const q = query(collection(db, path), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snap) => {
      const list: InstalledAppRecord[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          userId: String(data.userId || userId),
          appId: String(data.appId || ''),
          packageName: String(data.packageName || ''),
          appName: String(data.appName || ''),
          installedVersionName: String(data.installedVersionName || '1.0.0'),
          installedVersionCode: Number(data.installedVersionCode || 1),
          verifiedSha256: String(data.verifiedSha256 || ''),
          installedAtMs: toMillis(data.installedAt),
          updatedAtMs: toMillis(data.updatedAt),
        };
      });
      setCachedInstalledApps(userId, list);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        onData(getCachedInstalledApps(userId));
      }
    }
  );
}

export async function recordVerifiedApkInstall(params: {
  user: User;
  app: AppListing;
  verifiedSha256: string;
}): Promise<void> {
  const installId = params.app.id;
  const installPath = `users/${params.user.uid}/installedApps/${installId}`;
  const installRef = doc(db, installPath);
  const downloadId = `dl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const downloadRef = doc(db, `downloads/${downloadId}`);
  const appRef = doc(db, `apps/${params.app.id}`);

  try {
    const existingInstall = await getDoc(installRef);
    const batch = writeBatch(db);

    if (existingInstall.exists()) {
      batch.update(installRef, {
        appName: params.app.name,
        installedVersionName: params.app.latestVersionName,
        installedVersionCode: params.app.latestVersionCode,
        verifiedSha256: params.verifiedSha256,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(installRef, {
        userId: params.user.uid,
        appId: params.app.id,
        packageName: params.app.packageName,
        appName: params.app.name,
        installedVersionName: params.app.latestVersionName,
        installedVersionCode: params.app.latestVersionCode,
        verifiedSha256: params.verifiedSha256,
        installedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(downloadRef, {
      id: downloadId,
      userId: params.user.uid,
      appId: params.app.id,
      packageName: params.app.packageName,
      versionCode: params.app.latestVersionCode,
      sha256Verified: true,
      createdAt: serverTimestamp(),
    });

    batch.update(appRef, {
      downloadCount: increment(1),
      popularScore: increment(1),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, installPath);
  }
}

export async function verifyServerAdmin(user: User): Promise<boolean> {
  try {
    const token = await user.getIdToken();
    const res = await fetch('/api/admin/verify', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { authorized?: boolean };
    return data.authorized === true;
  } catch {
    return false;
  }
}

export async function publishNewApp(params: {
  adminUser: User;
  name: string;
  packageName: string;
  developerName: string;
  summary: string;
  description: string;
  category: AppCategory;
  iconAssetUrl: string;
  screenshotUrls: string[];
  versionName: string;
  versionCode: number;
  apkFileId: string;
  apkFileName: string;
  apkSizeBytes: number;
  apkSha256: string;
  whatsNew: string;
  featured: boolean;
  recommended: boolean;
}): Promise<string> {
  const appId = `app_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const versionId = `ver_${params.versionCode}_${Date.now()}`;
  const appRef = doc(db, `apps/${appId}`);
  const verRef = doc(db, `apps/${appId}/versions/${versionId}`);

  try {
    const batch = writeBatch(db);
    batch.set(appRef, {
      id: appId,
      name: params.name.trim().slice(0, 80),
      packageName: params.packageName.trim().toLowerCase().slice(0, 140),
      developerName: (params.developerName.trim() || 'NOX Studio').slice(0, 60),
      summary: params.summary.trim().slice(0, 160),
      description: params.description.trim().slice(0, 4000),
      category: params.category,
      iconAssetUrl: params.iconAssetUrl,
      screenshotUrls: params.screenshotUrls.slice(0, 8),
      latestVersionName: params.versionName.trim().slice(0, 40),
      latestVersionCode: Math.max(1, Math.round(params.versionCode)),
      apkFileId: params.apkFileId,
      apkFileName: params.apkFileName,
      apkSizeBytes: Math.round(params.apkSizeBytes),
      apkSha256: params.apkSha256,
      whatsNew: params.whatsNew.trim().slice(0, 2000),
      featured: params.featured,
      recommended: params.recommended,
      popularScore: 0,
      downloadCount: 0,
      ratingAvg: 0,
      ratingCount: 0,
      status: 'published',
      ownerUid: params.adminUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(verRef, {
      id: versionId,
      appId,
      packageName: params.packageName.trim().toLowerCase().slice(0, 140),
      versionName: params.versionName.trim().slice(0, 40),
      versionCode: Math.max(1, Math.round(params.versionCode)),
      apkFileId: params.apkFileId,
      apkFileName: params.apkFileName,
      apkSizeBytes: Math.round(params.apkSizeBytes),
      apkSha256: params.apkSha256,
      changelog: params.whatsNew.trim().slice(0, 2000),
      status: 'published',
      publishedByUid: params.adminUser.uid,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return appId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `apps/${appId}`);
  }
}

export async function updateAppMetadata(
  appId: string,
  updates: Partial<{
    name: string;
    summary: string;
    description: string;
    category: AppCategory;
    iconAssetUrl: string;
    screenshotUrls: string[];
    featured: boolean;
    recommended: boolean;
    status: 'published' | 'archived';
  }>
): Promise<void> {
  const path = `apps/${appId}`;
  try {
    await updateDoc(doc(db, path), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function publishAppUpdate(params: {
  adminUser: User;
  app: AppListing;
  versionName: string;
  versionCode: number;
  apkFileId: string;
  apkFileName: string;
  apkSizeBytes: number;
  apkSha256: string;
  changelog: string;
}): Promise<void> {
  const versionId = `ver_${params.versionCode}_${Date.now()}`;
  const appRef = doc(db, `apps/${params.app.id}`);
  const verRef = doc(db, `apps/${params.app.id}/versions/${versionId}`);

  try {
    const batch = writeBatch(db);
    batch.update(appRef, {
      latestVersionName: params.versionName.trim().slice(0, 40),
      latestVersionCode: Math.round(params.versionCode),
      apkFileId: params.apkFileId,
      apkFileName: params.apkFileName,
      apkSizeBytes: Math.round(params.apkSizeBytes),
      apkSha256: params.apkSha256,
      whatsNew: params.changelog.trim().slice(0, 2000),
      updatedAt: serverTimestamp(),
    });
    batch.set(verRef, {
      id: versionId,
      appId: params.app.id,
      packageName: params.app.packageName,
      versionName: params.versionName.trim().slice(0, 40),
      versionCode: Math.round(params.versionCode),
      apkFileId: params.apkFileId,
      apkFileName: params.apkFileName,
      apkSizeBytes: Math.round(params.apkSizeBytes),
      apkSha256: params.apkSha256,
      changelog: params.changelog.trim().slice(0, 2000),
      status: 'published',
      publishedByUid: params.adminUser.uid,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `apps/${params.app.id}`);
  }
}

export async function removeAppListing(adminUser: User, app: AppListing): Promise<void> {
  const path = `apps/${app.id}`;
  try {
    const token = await adminUser.getIdToken();
    await fetch(`/api/admin/apk/${encodeURIComponent(app.apkFileId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
