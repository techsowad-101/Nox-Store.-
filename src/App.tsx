import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  Compass,
  Gamepad2,
  LayoutGrid,
  LogIn,
  LogOut,
  Moon,
  RefreshCw,
  Search,
  Shield,
  Sun,
  User as UserIcon,
  WifiOff,
} from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  auth,
  googleProvider,
  testFirestoreConnection,
} from './lib/firebase';
import {
  cancelApkDownload,
  formatBytes,
  pauseApkDownload,
  startOrResumeApkDownload,
} from './lib/apkDownloader';
import {
  getCachedApps,
  getCachedInstalledApps,
  recordVerifiedApkInstall,
  subscribeInstalledApps,
  subscribePublishedApps,
  syncUserProfile,
  verifyServerAdmin,
} from './services/storeService';
import {
  APP_CATEGORIES,
  type ActiveDownloadState,
  type AppCategory,
  type AppListing,
  type InstalledAppRecord,
  type NavTab,
} from './types/store';
import { AppCard } from './components/AppCard';
import { AppDetailSheet } from './components/AppDetailSheet';
import { DownloadManagerBar } from './components/DownloadManagerBar';
import { AdminDashboard } from './components/AdminDashboard';
import { AppIcon } from './components/AppArtwork';

const BRAND_EMBLEM = '/src/assets/images/nox_brand_emblem_1796306338105.jpg';
const HERO_SHOWCASE = '/src/assets/images/nox_hero_showcase_1796306337602.jpg';
const GAMES_SPOTLIGHT = '/src/assets/images/nox_games_spotlight_1796306337863.jpg';
const AI_BANNER = '/src/assets/images/nox_ai_banner_1796306337466.jpg';

const THEME_STORAGE_KEY = 'nox_store_theme_v1';

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'light' ? 'light' : 'dark';
  });
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [selectedCategory, setSelectedCategory] = useState<AppCategory | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdminVerified, setIsAdminVerified] = useState(false);
  const [adminViewOpen, setAdminViewOpen] = useState(false);

  const [apps, setApps] = useState<AppListing[]>(() => getCachedApps());
  const [appsLoading, setAppsLoading] = useState(true);
  const [appsError, setAppsError] = useState<string | null>(null);

  const [installedApps, setInstalledApps] = useState<InstalledAppRecord[]>([]);
  const [selectedApp, setSelectedApp] = useState<AppListing | null>(null);
  const [downloadsMap, setDownloadsMap] = useState<Record<string, ActiveDownloadState>>({});
  const [authError, setAuthError] = useState<string | null>(null);

  // Sync theme to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  // Network listeners + Firestore connection check
  useEffect(() => {
    testFirestoreConnection();
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Auth listener & server-side admin verification
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setInstalledApps(getCachedInstalledApps(nextUser.uid));
        syncUserProfile(nextUser, theme).catch(() => {});
        const verified = await verifyServerAdmin(nextUser);
        setIsAdminVerified(verified);
        if (!verified) setAdminViewOpen(false);
      } else {
        setInstalledApps([]);
        setIsAdminVerified(false);
        setAdminViewOpen(false);
      }
    });
    return () => unsub();
  }, []);

  // Subscribe to published apps
  useEffect(() => {
    const unsub = subscribePublishedApps(
      (list) => {
        setApps(list);
        setAppsLoading(false);
        setAppsError(null);
      },
      (err) => {
        setAppsLoading(false);
        setAppsError(err.message);
      }
    );
    return () => unsub();
  }, []);

  // Subscribe to user's installed apps
  useEffect(() => {
    if (!authReady || !user) return;
    const unsub = subscribeInstalledApps(user.uid, (records) => {
      setInstalledApps(records);
    });
    return () => unsub();
  }, [authReady, user]);

  const installedByAppId = useMemo(() => {
    const map: Record<string, InstalledAppRecord> = {};
    for (const rec of installedApps) {
      map[rec.appId] = rec;
    }
    return map;
  }, [installedApps]);

  const availableUpdates = useMemo(() => {
    return apps.filter((app) => {
      const installed = installedByAppId[app.id];
      return Boolean(installed && app.latestVersionCode > installed.installedVersionCode);
    });
  }, [apps, installedByAppId]);

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return apps.filter((app) => {
      const matchesCat =
        selectedCategory === 'All' || app.category === selectedCategory;
      const matchesQuery =
        !q ||
        app.name.toLowerCase().includes(q) ||
        app.summary.toLowerCase().includes(q) ||
        app.category.toLowerCase().includes(q) ||
        app.packageName.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [apps, selectedCategory, searchQuery]);

  const featuredApps = useMemo(() => apps.filter((a) => a.featured), [apps]);
  const recommendedApps = useMemo(() => apps.filter((a) => a.recommended), [apps]);
  const popularApps = useMemo(
    () => [...apps].sort((a, b) => b.downloadCount - a.downloadCount).slice(0, 6),
    [apps]
  );
  const recentApps = useMemo(
    () => [...apps].sort((a, b) => b.createdAtMs - a.createdAtMs).slice(0, 6),
    [apps]
  );
  const gamesList = useMemo(() => apps.filter((a) => a.category === 'Games'), [apps]);
  const trendingGames = useMemo(
    () => [...gamesList].sort((a, b) => b.downloadCount - a.downloadCount),
    [gamesList]
  );
  const nonGameApps = useMemo(() => apps.filter((a) => a.category !== 'Games'), [apps]);

  async function handleSignIn() {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      if (code === 'auth/popup-blocked') {
        setAuthError('Sign-in popup was blocked by your browser. Please allow popups for this site and try again.');
        return;
      }
      if (code === 'auth/unauthorized-domain') {
        setAuthError('This domain is not authorized for sign-in. Open NOX STORE using the preview URL.');
        return;
      }
      setAuthError(err instanceof Error ? err.message : 'Sign-in could not be completed.');
    }
  }

  async function handleSignOut() {
    await signOut(auth);
  }

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (user) {
      syncUserProfile(user, next).catch(() => {});
    }
  }

  function handleDownloadApp(app: AppListing, isResume = false) {
    startOrResumeApkDownload(
      {
        appId: app.id,
        appName: app.name,
        packageName: app.packageName,
        versionName: app.latestVersionName,
        versionCode: app.latestVersionCode,
        fileId: app.apkFileId,
        fileName: app.apkFileName,
        expectedSha256: app.apkSha256,
        totalBytes: app.apkSizeBytes,
        isResume,
      },
      (state) => {
        setDownloadsMap((prev) => {
          if (state.status === 'cancelled') {
            const copy = { ...prev };
            delete copy[app.id];
            return copy;
          }
          return { ...prev, [app.id]: state };
        });
      },
      async (verifiedSha256) => {
        if (user) {
          await recordVerifiedApkInstall({
            user,
            app,
            verifiedSha256,
          });
        }
      }
    );
  }

  const activeDownloadsList = useMemo(() => Object.values(downloadsMap), [downloadsMap]);

  function dismissDownload(appId: string) {
    setDownloadsMap((prev) => {
      const copy = { ...prev };
      delete copy[appId];
      return copy;
    });
  }

  const navItems: { id: NavTab; label: string; badge?: number }[] = [
    { id: 'home', label: 'Home' },
    { id: 'games', label: 'Games' },
    { id: 'apps', label: 'Apps' },
    {
      id: 'updates',
      label: 'Updates',
      badge: availableUpdates.length > 0 ? availableUpdates.length : undefined,
    },
    { id: 'profile', label: 'Profile' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 dark:bg-[#09090B] text-zinc-900 dark:text-zinc-100 pb-20 md:pb-0">
      {/* 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 h-14 md:h-16 border-b border-zinc-200 dark:border-zinc-800/80 bg-white/90 dark:bg-[#09090B]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => {
              setAdminViewOpen(false);
              setActiveTab('home');
            }}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 rounded-lg"
          >
            <img
              src={BRAND_EMBLEM}
              alt="NOX STORE logo"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-lg object-cover border border-zinc-200 dark:border-zinc-800"
            />
            <span className="text-lg font-bold tracking-tight font-display">NOX STORE</span>
          </button>

          {/* Zone 2: Desktop Primary Nav Links */}
          <nav className="hidden md:flex items-center gap-6" aria-label="Primary navigation">
            {navItems.map((item) => {
              const active = !adminViewOpen && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setAdminViewOpen(false);
                    setActiveTab(item.id);
                  }}
                  className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 rounded ${
                    active
                      ? 'text-violet-600 dark:text-violet-400'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    {item.label}
                    {item.badge !== undefined && (
                      <span className="px-1.5 py-0.5 text-[11px] font-semibold tabular-nums rounded-md bg-violet-600 text-white">
                        {item.badge}
                      </span>
                    )}
                  </span>
                  {active && (
                    <span className="absolute left-0 right-0 -bottom-[17px] h-0.5 bg-violet-600 dark:bg-violet-400" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => {
                  setAdminViewOpen(false);
                  setActiveTab('profile');
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-[#121216] hover:border-violet-500/40 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
              >
                {user.displayName?.split(' ')[0] || 'Account'}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-2 transition-colors"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-10">
        {!isOnline && (
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-[#121216] px-4 py-2.5 flex items-center gap-2.5 text-xs text-zinc-600 dark:text-zinc-300">
            <WifiOff className="w-4 h-4 text-violet-500 shrink-0" />
            <span>Offline mode active. Showing cached application listings.</span>
          </div>
        )}

        {authError && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-500">
            {authError}
          </div>
        )}

        {adminViewOpen && isAdminVerified && user ? (
          <AdminDashboard adminUser={user} onExit={() => setAdminViewOpen(false)} />
        ) : (
          <>
            {/* Search Bar (Home, Games, Apps) */}
            {(activeTab === 'home' || activeTab === 'games' || activeTab === 'apps') && (
              <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
                <div className="relative flex-1 max-w-2xl">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search apps, games, packages, or categories..."
                    aria-label="Search applications"
                    className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121216] text-sm placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label="Toggle color theme"
                  className="min-h-[44px] px-4 py-2 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121216] text-xs font-medium inline-flex items-center justify-center gap-2 hover:border-violet-500/40 whitespace-nowrap shrink-0"
                >
                  {theme === 'dark' ? (
                    <>
                      <Sun className="w-4 h-4 text-violet-400" />
                      Light theme
                    </>
                  ) : (
                    <>
                      <Moon className="w-4 h-4 text-violet-600" />
                      Dark theme
                    </>
                  )}
                </button>
              </div>
            )}

            {/* HOME TAB */}
            {activeTab === 'home' && (
              <div className="space-y-10">
                {/* Editorial Hero Showcase */}
                {!searchQuery && selectedCategory === 'All' && (
                  <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch rounded-3xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#121216] overflow-hidden">
                    <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-between gap-6">
                      <div className="space-y-4">
                        <p className="text-xs font-semibold tracking-wider text-violet-600 dark:text-violet-400">
                          NOX STUDIO MARKETPLACE
                        </p>
                        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight font-display text-balance">
                          Discover. Download. Experience.
                        </h1>
                        <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400 max-w-lg leading-relaxed">
                          Curated Android applications and games with verified SHA-256 package integrity, direct APK releases, and automatic version tracking.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setActiveTab('apps')}
                          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold transition-colors"
                        >
                          Browse Apps
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('games')}
                          className="min-h-[44px] px-5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-sm font-semibold transition-colors"
                        >
                          Explore Games
                        </button>
                      </div>
                    </div>

                    <div className="lg:col-span-6 relative min-h-[220px] lg:min-h-[320px]">
                      <img
                        src={HERO_SHOWCASE}
                        alt="NOX STORE flagship showcase"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  </section>
                )}

                {/* Categories Filter Strip */}
                <section className="space-y-3" aria-label="Application categories">
                  <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                    <button
                      type="button"
                      onClick={() => setSelectedCategory('All')}
                      className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        selectedCategory === 'All'
                          ? 'bg-violet-600 text-white'
                          : 'bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-violet-500/40'
                      }`}
                    >
                      All Categories
                    </button>
                    {APP_CATEGORIES.map((category) => (
                      <button
                        key={category}
                        type="button"
                        onClick={() => setSelectedCategory(category)}
                        className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                          selectedCategory === category
                            ? 'bg-violet-600 text-white'
                            : 'bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-violet-500/40'
                        }`}
                      >
                        {category}
                      </button>
                    ))}
                  </div>
                </section>

                {/* Loading / Error / Empty Catalog Handling */}
                {appsLoading && apps.length === 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {[1, 2, 3].map((n) => (
                      <div
                        key={n}
                        className="h-44 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121216] animate-pulse"
                      />
                    ))}
                  </div>
                ) : appsError ? (
                  <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-sm text-red-500">
                    Unable to load store catalog: {appsError}
                  </div>
                ) : apps.length === 0 ? (
                  <div className="rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121216] p-10 text-center space-y-4">
                    <h2 className="text-xl font-semibold font-display">
                      No published applications yet
                    </h2>
                    <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                      Verified Android APK releases published to NOX STORE will appear here immediately.
                    </p>
                    {isAdminVerified && (
                      <button
                        type="button"
                        onClick={() => setAdminViewOpen(true)}
                        className="min-h-[44px] px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold"
                      >
                        Open Publishing Console
                      </button>
                    )}
                  </div>
                ) : searchQuery || selectedCategory !== 'All' ? (
                  <section className="space-y-4">
                    <h2 className="text-xl font-semibold font-display">
                      {selectedCategory === 'All' ? 'Search results' : selectedCategory}
                    </h2>
                    {filteredApps.length === 0 ? (
                      <p className="text-sm text-zinc-500 dark:text-zinc-400">
                        No applications matched your filter.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                        {filteredApps.map((app) => (
                          <AppCard
                            key={app.id}
                            app={app}
                            installed={installedByAppId[app.id]}
                            downloadState={downloadsMap[app.id]}
                            onSelect={setSelectedApp}
                            onAction={(item) => handleDownloadApp(item)}
                          />
                        ))}
                      </div>
                    )}
                  </section>
                ) : (
                  <div className="space-y-10">
                    {featuredApps.length > 0 && (
                      <section className="space-y-4">
                        <h2 className="text-xl font-semibold font-display">Featured applications</h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                          {featuredApps.map((app) => (
                            <AppCard
                              key={app.id}
                              app={app}
                              installed={installedByAppId[app.id]}
                              downloadState={downloadsMap[app.id]}
                              onSelect={setSelectedApp}
                              onAction={(item) => handleDownloadApp(item)}
                            />
                          ))}
                        </div>
                      </section>
                    )}

                    {recommendedApps.length > 0 && (
                      <section className="space-y-4">
                        <h2 className="text-xl font-semibold font-display">Recommended for you</h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                          {recommendedApps.map((app) => (
                            <AppCard
                              key={app.id}
                              app={app}
                              installed={installedByAppId[app.id]}
                              downloadState={downloadsMap[app.id]}
                              onSelect={setSelectedApp}
                              onAction={(item) => handleDownloadApp(item)}
                            />
                          ))}
                        </div>
                      </section>
                    )}

                    {popularApps.length > 0 && (
                      <section className="space-y-4">
                        <h2 className="text-xl font-semibold font-display">Popular apps</h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                          {popularApps.map((app) => (
                            <AppCard
                              key={app.id}
                              app={app}
                              installed={installedByAppId[app.id]}
                              downloadState={downloadsMap[app.id]}
                              onSelect={setSelectedApp}
                              onAction={(item) => handleDownloadApp(item)}
                            />
                          ))}
                        </div>
                      </section>
                    )}

                    {recentApps.length > 0 && (
                      <section className="space-y-4">
                        <h2 className="text-xl font-semibold font-display">
                          Recently published &amp; new releases
                        </h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                          {recentApps.map((app) => (
                            <AppCard
                              key={app.id}
                              app={app}
                              installed={installedByAppId[app.id]}
                              downloadState={downloadsMap[app.id]}
                              onSelect={setSelectedApp}
                              onAction={(item) => handleDownloadApp(item)}
                            />
                          ))}
                        </div>
                      </section>
                    )}

                    {gamesList.length > 0 && (
                      <section className="space-y-4">
                        <div className="flex items-center justify-between">
                          <h2 className="text-xl font-semibold font-display">
                            Trending &amp; recommended games
                          </h2>
                          <button
                            type="button"
                            onClick={() => setActiveTab('games')}
                            className="text-xs font-semibold text-violet-600 dark:text-violet-400 hover:underline"
                          >
                            View all games
                          </button>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                          {trendingGames.slice(0, 3).map((app) => (
                            <AppCard
                              key={app.id}
                              app={app}
                              installed={installedByAppId[app.id]}
                              downloadState={downloadsMap[app.id]}
                              onSelect={setSelectedApp}
                              onAction={(item) => handleDownloadApp(item)}
                            />
                          ))}
                        </div>
                      </section>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* GAMES TAB */}
            {activeTab === 'games' && (
              <div className="space-y-8">
                <section className="relative rounded-3xl overflow-hidden border border-zinc-200 dark:border-zinc-800 h-52 sm:h-64">
                  <img
                    src={GAMES_SPOTLIGHT}
                    alt="NOX Games Spotlight"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-6 sm:p-8 flex flex-col justify-end">
                    <h1 className="text-2xl sm:text-3xl font-bold text-white font-display">
                      NOX Games
                    </h1>
                    <p className="text-sm text-zinc-200 max-w-lg">
                      Trending and recommended Android games published directly by NOX Studio.
                    </p>
                  </div>
                </section>

                {trendingGames.filter((g) =>
                  !searchQuery || g.name.toLowerCase().includes(searchQuery.toLowerCase())
                ).length === 0 ? (
                  <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121216] p-8 text-center text-sm text-zinc-500">
                    No games have been published yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {trendingGames
                      .filter(
                        (g) =>
                          !searchQuery ||
                          g.name.toLowerCase().includes(searchQuery.toLowerCase())
                      )
                      .map((app) => (
                        <AppCard
                          key={app.id}
                          app={app}
                          installed={installedByAppId[app.id]}
                          downloadState={downloadsMap[app.id]}
                          onSelect={setSelectedApp}
                          onAction={(item) => handleDownloadApp(item)}
                        />
                      ))}
                  </div>
                )}
              </div>
            )}

            {/* APPS TAB */}
            {activeTab === 'apps' && (
              <div className="space-y-8">
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121216] overflow-hidden">
                  <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center space-y-3">
                    <h1 className="text-2xl sm:text-3xl font-bold font-display">
                      Applications &amp; AI Tools
                    </h1>
                    <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-xl">
                      Explore Entertainment, Productivity, AI Tools, Education, Utilities, Personalization, Social, and Tools.
                    </p>
                  </div>
                  <div className="lg:col-span-5 h-44 lg:h-auto">
                    <img
                      src={AI_BANNER}
                      alt="AI Tools and Utilities"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </section>

                <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('All')}
                    className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 ${
                      selectedCategory === 'All'
                        ? 'bg-violet-600 text-white'
                        : 'bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    All Apps
                  </button>
                  {APP_CATEGORIES.filter((c) => c !== 'Games').map((category) => (
                    <button
                      key={category}
                      type="button"
                      onClick={() => setSelectedCategory(category)}
                      className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 ${
                        selectedCategory === category
                          ? 'bg-violet-600 text-white'
                          : 'bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-800'
                      }`}
                    >
                      {category}
                    </button>
                  ))}
                </div>

                {nonGameApps.filter((a) => {
                  const catOk = selectedCategory === 'All' || a.category === selectedCategory;
                  const qOk =
                    !searchQuery ||
                    a.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                    a.summary.toLowerCase().includes(searchQuery.toLowerCase());
                  return catOk && qOk;
                }).length === 0 ? (
                  <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121216] p-8 text-center text-sm text-zinc-500">
                    No applications available in this category yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {nonGameApps
                      .filter((a) => {
                        const catOk =
                          selectedCategory === 'All' || a.category === selectedCategory;
                        const qOk =
                          !searchQuery ||
                          a.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          a.summary.toLowerCase().includes(searchQuery.toLowerCase());
                        return catOk && qOk;
                      })
                      .map((app) => (
                        <AppCard
                          key={app.id}
                          app={app}
                          installed={installedByAppId[app.id]}
                          downloadState={downloadsMap[app.id]}
                          onSelect={setSelectedApp}
                          onAction={(item) => handleDownloadApp(item)}
                        />
                      ))}
                  </div>
                )}
              </div>
            )}

            {/* UPDATES TAB */}
            {activeTab === 'updates' && (
              <div className="space-y-8">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h1 className="text-2xl font-bold font-display">App Updates</h1>
                    <p className="text-sm text-zinc-500 dark:text-zinc-400">
                      Automatic version comparison and SHA-256 verified APK updates
                    </p>
                  </div>
                  {availableUpdates.length > 0 && (
                    <button
                      type="button"
                      onClick={() => availableUpdates.forEach((app) => handleDownloadApp(app))}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold inline-flex items-center gap-2"
                    >
                      <RefreshCw className="w-4 h-4" />
                      Update all ({availableUpdates.length})
                    </button>
                  )}
                </div>

                {!user ? (
                  <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121216] p-8 text-center space-y-4">
                    <p className="text-sm text-zinc-500 dark:text-zinc-400">
                      Sign in with your account to track installed versions and detect updates across releases.
                    </p>
                    <button
                      type="button"
                      onClick={handleSignIn}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold"
                    >
                      Sign in with Google
                    </button>
                  </div>
                ) : (
                  <div className="space-y-6">
                    <section className="space-y-3">
                      <h2 className="text-base font-semibold font-display">
                        Available updates ({availableUpdates.length})
                      </h2>
                      {availableUpdates.length === 0 ? (
                        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121216] p-6 text-sm text-zinc-500 dark:text-zinc-400">
                          All tracked applications are up to date.
                        </div>
                      ) : (
                        <div className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121216]">
                          {availableUpdates.map((app) => {
                            const inst = installedByAppId[app.id];
                            return (
                              <div
                                key={app.id}
                                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                              >
                                <button
                                  type="button"
                                  onClick={() => setSelectedApp(app)}
                                  className="flex items-start gap-3.5 text-left"
                                >
                                  <AppIcon
                                    src={app.iconAssetUrl}
                                    name={app.name}
                                    sizeClass="w-12 h-12"
                                  />
                                  <div className="space-y-1">
                                    <h3 className="text-sm font-semibold">{app.name}</h3>
                                    <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
                                      Installed v{inst?.installedVersionName} ({inst?.installedVersionCode}) → Latest v{app.latestVersionName} ({app.latestVersionCode}) · {formatBytes(app.apkSizeBytes)}
                                    </p>
                                    {app.whatsNew && (
                                      <p className="text-xs text-zinc-600 dark:text-zinc-300">
                                        {app.whatsNew}
                                      </p>
                                    )}
                                  </div>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadApp(app)}
                                  className="min-h-[40px] px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                                >
                                  <ArrowDownToLine className="w-3.5 h-3.5" />
                                  Update
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>

                    {installedApps.length > 0 && (
                      <section className="space-y-3">
                        <h2 className="text-base font-semibold font-display">
                          Tracked library ({installedApps.length})
                        </h2>
                        <div className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121216]">
                          {installedApps.map((rec) => {
                            const matched = apps.find((a) => a.id === rec.appId);
                            return (
                              <div
                                key={rec.appId}
                                className="p-4 flex items-center justify-between gap-4 text-sm"
                              >
                                <div className="min-w-0">
                                  <p className="font-medium truncate">{rec.appName}</p>
                                  <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400 truncate">
                                    {rec.packageName} · v{rec.installedVersionName} ({rec.installedVersionCode})
                                  </p>
                                </div>
                                {matched && (
                                  <button
                                    type="button"
                                    onClick={() => setSelectedApp(matched)}
                                    className="text-xs font-semibold text-violet-600 dark:text-violet-400 hover:underline shrink-0"
                                  >
                                    View app
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* PROFILE TAB */}
            {activeTab === 'profile' && (
              <div className="max-w-2xl space-y-6">
                <h1 className="text-2xl font-bold font-display">Account &amp; Preferences</h1>

                <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121216] p-6 space-y-5">
                  {user ? (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5">
                        <div className="w-12 h-12 rounded-2xl bg-violet-600/15 text-violet-500 flex items-center justify-center font-display font-bold text-lg">
                          {(user.displayName || 'N')[0]?.toUpperCase()}
                        </div>
                        <div>
                          <p className="text-base font-semibold">{user.displayName || 'NOX Member'}</p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">{user.email}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleSignOut}
                        className="min-h-[40px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-2 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <LogOut className="w-4 h-4" />
                        Sign out
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="text-base font-semibold">Sign in to NOX STORE</p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Sync your downloaded APKs, track app updates, and post verified reviews.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleSignIn}
                        className="min-h-[44px] px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold inline-flex items-center gap-2 shrink-0"
                      >
                        <LogIn className="w-4 h-4" />
                        Sign in with Google
                      </button>
                    </div>
                  )}

                  <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium">Appearance</p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Switch between deep obsidian dark mode and crisp light mode
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={toggleTheme}
                      className="min-h-[40px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-2"
                    >
                      {theme === 'dark' ? (
                        <>
                          <Sun className="w-4 h-4 text-violet-400" />
                          Switch to Light
                        </>
                      ) : (
                        <>
                          <Moon className="w-4 h-4 text-violet-600" />
                          Switch to Dark
                        </>
                      )}
                    </button>
                  </div>

                  {/* Protected Admin Console Entry — rendered ONLY when server-side verification passes */}
                  {isAdminVerified && (
                    <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium">Publishing Console</p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Upload signed APKs, publish updates, and manage store listings
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAdminViewOpen(true)}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold inline-flex items-center gap-2 shrink-0"
                      >
                        <Shield className="w-4 h-4" />
                        Open Admin Console
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* Mobile Fixed Bottom Navigation (5 Destinations) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-16 border-t border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-[#09090B]/95 backdrop-blur-md grid grid-cols-5 items-center"
      >
        {[
          { id: 'home' as NavTab, label: 'Home', icon: Compass },
          { id: 'games' as NavTab, label: 'Games', icon: Gamepad2 },
          { id: 'apps' as NavTab, label: 'Apps', icon: LayoutGrid },
          {
            id: 'updates' as NavTab,
            label: 'Updates',
            icon: RefreshCw,
            badge: availableUpdates.length > 0 ? availableUpdates.length : undefined,
          },
          { id: 'profile' as NavTab, label: 'Profile', icon: UserIcon },
        ].map((item) => {
          const Icon = item.icon;
          const active = !adminViewOpen && activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setAdminViewOpen(false);
                setActiveTab(item.id);
              }}
              className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                active
                  ? 'text-violet-600 dark:text-violet-400'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <div className="relative">
                <Icon className="w-5 h-5" />
                {item.badge !== undefined && (
                  <span className="absolute -top-1.5 -right-2.5 px-1 min-w-[16px] h-4 rounded-full bg-violet-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {item.badge}
                  </span>
                )}
              </div>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* App Detail Modal */}
      {selectedApp && (
        <AppDetailSheet
          app={selectedApp}
          user={user}
          installed={installedByAppId[selectedApp.id]}
          downloadState={downloadsMap[selectedApp.id]}
          onClose={() => setSelectedApp(null)}
          onInstallOrUpdate={(item, resume) => handleDownloadApp(item, resume)}
          onPauseDownload={pauseApkDownload}
          onCancelDownload={cancelApkDownload}
          onRequestSignIn={handleSignIn}
        />
      )}

      {/* Active Downloads Bar */}
      <DownloadManagerBar
        downloads={activeDownloadsList}
        onPause={pauseApkDownload}
        onResume={(appId) => {
          const found = apps.find((a) => a.id === appId);
          if (found) handleDownloadApp(found, true);
        }}
        onRetry={(appId) => {
          const found = apps.find((a) => a.id === appId);
          if (found) handleDownloadApp(found, false);
        }}
        onCancel={cancelApkDownload}
        onDismiss={dismissDownload}
      />

      {/* Quiet Footer */}
      <footer className="hidden md:block border-t border-zinc-200 dark:border-zinc-800/80 py-6 mt-12">
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
          <span>NOX STORE · Discover. Download. Experience.</span>
          <span>Published by NOX Studio</span>
        </div>
      </footer>
    </div>
  );
}
