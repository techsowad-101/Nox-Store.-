export type AppCategory =
  | 'Games'
  | 'Entertainment'
  | 'Productivity'
  | 'AI Tools'
  | 'Education'
  | 'Utilities'
  | 'Personalization'
  | 'Social'
  | 'Tools';

export const APP_CATEGORIES: AppCategory[] = [
  'Games',
  'Entertainment',
  'Productivity',
  'AI Tools',
  'Education',
  'Utilities',
  'Personalization',
  'Social',
  'Tools',
];

export type NavTab = 'home' | 'games' | 'apps' | 'updates' | 'profile';

export interface AppListing {
  id: string;
  name: string;
  packageName: string;
  developerName: string;
  summary: string;
  description: string;
  category: AppCategory;
  iconAssetUrl: string;
  screenshotUrls: string[];
  latestVersionName: string;
  latestVersionCode: number;
  apkFileId: string;
  apkFileName: string;
  apkSizeBytes: number;
  apkSha256: string;
  whatsNew: string;
  featured: boolean;
  recommended: boolean;
  popularScore: number;
  downloadCount: number;
  ratingAvg: number;
  ratingCount: number;
  status: 'published' | 'archived';
  ownerUid: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AppVersionRecord {
  id: string;
  appId: string;
  packageName: string;
  versionName: string;
  versionCode: number;
  apkFileId: string;
  apkFileName: string;
  apkSizeBytes: number;
  apkSha256: string;
  changelog: string;
  status: 'published' | 'archived';
  publishedByUid: string;
  createdAtMs: number;
}

export interface AppReviewRecord {
  id: string;
  appId: string;
  authorUid: string;
  authorName: string;
  rating: number;
  comment: string;
  visible: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface InstalledAppRecord {
  userId: string;
  appId: string;
  packageName: string;
  appName: string;
  installedVersionName: string;
  installedVersionCode: number;
  verifiedSha256: string;
  installedAtMs: number;
  updatedAtMs: number;
}

export type DownloadStatus =
  | 'idle'
  | 'downloading'
  | 'paused'
  | 'verifying'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface ActiveDownloadState {
  appId: string;
  appName: string;
  packageName: string;
  versionName: string;
  versionCode: number;
  fileId: string;
  fileName: string;
  expectedSha256: string;
  totalBytes: number;
  receivedBytes: number;
  status: DownloadStatus;
  errorMessage?: string;
}
