import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Download,
  Facebook,
  Film,
  FolderPlus,
  HardDrive,
  Home,
  Image as ImageIcon,
  LogOut,
  Moon,
  RefreshCw,
  Search,
  Settings,
  Sun,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { FacebookConnectModal } from './components/FacebookConnectModal';
import { PostCard } from './components/PostCard';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ReelsPlayer } from './components/ReelsPlayer';
import { SettingsView } from './components/SettingsView';
import { VaultQueueView } from './components/VaultQueueView';
import { useNetworkState } from './lib/networkStatus';
import {
  clearAllOfflineCache,
  deleteItemWithBlobs,
  formatBytesArabic,
  formatLimitLabel,
  getAllItems,
  getBrowserStorageEstimate,
  upsertItem,
} from './lib/offlineDb';
import {
  createOfflineTextOrMediaPost,
  downloadSingleItemToCache,
  fetchFacebookItemsToQueue,
  importLocalFilesToOffline,
} from './lib/syncEngine';
import {
  DEFAULT_SYNC_SETTINGS,
  type FacebookProfile,
  type OfflineMediaItem,
  type SyncLogEntry,
  type SyncSettings,
} from './types/offline';

type ActiveTab = 'feed' | 'reels' | 'vault' | 'settings';
type FeedFilter = 'all' | 'reel' | 'post';

const SETTINGS_KEY = 'facebookoffline_settings_v1';
const PROFILE_KEY = 'facebookoffline_profile_v1';
const THEME_KEY = 'facebookoffline_theme_v1';
const LOGS_KEY = 'facebookoffline_logs_v1';

const ICON_ASSET_PATH = '/src/assets/images/fb_offline_icon_1797502493851.jpg';
const BANNER_ASSET_PATH = '/src/assets/images/offline_cover_banner_1797502494254.jpg';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('feed');
  const [feedFilter, setFeedFilter] = useState<FeedFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedReelId, setSelectedReelId] = useState<string | null>(null);

  const [items, setItems] = useState<OfflineMediaItem[]>([]);
  const [settings, setSettings] = useState<SyncSettings>(() => {
    try {
      const saved = localStorage.getItem(SETTINGS_KEY);
      return saved ? { ...DEFAULT_SYNC_SETTINGS, ...JSON.parse(saved) } : DEFAULT_SYNC_SETTINGS;
    } catch {
      return DEFAULT_SYNC_SETTINGS;
    }
  });

  const [profile, setProfile] = useState<FacebookProfile | null>(() => {
    try {
      const saved = localStorage.getItem(PROFILE_KEY);
      return saved ? (JSON.parse(saved) as FacebookProfile) : null;
    } catch {
      return null;
    }
  });

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  const [logs, setLogs] = useState<SyncLogEntry[]>(() => {
    try {
      const saved = localStorage.getItem(LOGS_KEY);
      return saved ? (JSON.parse(saved) as SyncLogEntry[]) : [];
    } catch {
      return [];
    }
  });

  const [authState, setAuthState] = useState<{
    connected: boolean;
    configured: boolean;
    redirectUri: string;
  }>({
    connected: false,
    configured: false,
    redirectUri: '',
  });

  const [connectModalOpen, setConnectModalOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [browserQuotaBytes, setBrowserQuotaBytes] = useState(0);
  const [iconImgError, setIconImgError] = useState(false);
  const [bannerImgError, setBannerImgError] = useState(false);

  // Composer state
  const [composerText, setComposerText] = useState('');
  const [composerFile, setComposerFile] = useState<File | null>(null);
  const composerFileRef = useRef<HTMLInputElement | null>(null);
  const quickImportRef = useRef<HTMLInputElement | null>(null);

  const network = useNetworkState();
  const syncingRef = useRef(false);

  const addLog = useCallback((message: string, kind: SyncLogEntry['kind'] = 'info') => {
    const entry: SyncLogEntry = {
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      message,
      kind,
    };
    setLogs((prev) => {
      const next = [entry, ...prev].slice(0, 30);
      try {
        localStorage.setItem(LOGS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors for logs
      }
      return next;
    });
  }, []);

  // Sync dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore
    }
  }, [isDark]);

  // Persist settings
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore
    }
  }, [settings]);

  // Load offline items & browser storage quota on startup
  useEffect(() => {
    let active = true;
    async function boot() {
      try {
        const stored = await getAllItems();
        if (active) setItems(stored);
      } catch {
        // Ignore initial IndexedDB errors
      }
      const est = await getBrowserStorageEstimate();
      if (active) setBrowserQuotaBytes(est.quotaBytes);
    }
    boot();
    return () => {
      active = false;
    };
  }, []);

  const refreshAuthStatus = useCallback(async () => {
    if (!navigator.onLine) return;
    try {
      const res = await fetch('/api/auth/status', { credentials: 'include' });
      if (res.ok) {
        const data = (await res.json()) as {
          connected: boolean;
          configured: boolean;
          redirectUri: string;
        };
        setAuthState(data);
      }
    } catch {
      // Offline or transient network issue
    }
  }, []);

  useEffect(() => {
    refreshAuthStatus();
  }, [refreshAuthStatus, network.isOnline]);

  const usedBytes = useMemo(
    () =>
      items
        .filter((i) => i.syncStatus === 'cached')
        .reduce((sum, i) => sum + (i.bytesSize || 0), 0),
    [items],
  );

  const downloadItem = useCallback(
    async (target: OfflineMediaItem) => {
      setItems((prev) =>
        prev.map((i) =>
          i.id === target.id
            ? { ...i, syncStatus: 'downloading', downloadedBytes: 0, errorMessage: undefined }
            : i,
        ),
      );

      const updated = await downloadSingleItemToCache(
        target,
        settings,
        usedBytes,
        (id, downloadedBytes, totalBytes) => {
          setItems((prev) =>
            prev.map((i) =>
              i.id === id
                ? {
                    ...i,
                    syncStatus: 'downloading',
                    downloadedBytes,
                    bytesSize: totalBytes || i.bytesSize,
                  }
                : i,
            ),
          );
        },
      );

      setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
      if (updated.syncStatus === 'cached') {
        addLog(`تم حفظ "${updated.caption}" (${formatBytesArabic(updated.bytesSize)})`, 'success');
      } else if (updated.syncStatus === 'skipped_size') {
        addLog(updated.errorMessage || `تم تخطي "${updated.caption}" لتجاوز الحد الأقصى`, 'warning');
      }
      return updated;
    },
    [addLog, settings, usedBytes],
  );

  const runSync = useCallback(
    async (manual = false) => {
      if (syncingRef.current) return;
      if (!network.isOnline) {
        if (manual) addLog('لا يوجد اتصال بالإنترنت — تتصفح المحفوظات أوفلاين.', 'warning');
        return;
      }
      if (settings.autoSyncOnWifiOnly && !network.isWifiReady && !manual) {
        return;
      }
      if (!authState.connected) {
        if (manual) setConnectModalOpen(true);
        return;
      }

      syncingRef.current = true;
      setIsSyncing(true);
      addLog('بدأت مزامنة الريلز والبوستات من حسابك على فيسبوك...', 'info');

      try {
        const { profile: fbProfile, addedCount, allItems } = await fetchFacebookItemsToQueue(
          items,
        );
        setProfile(fbProfile);
        try {
          localStorage.setItem(PROFILE_KEY, JSON.stringify(fbProfile));
        } catch {
          // Ignore
        }
        setItems(allItems);

        if (addedCount > 0) {
          addLog(`تم العثور على ${addedCount} عنصر جديد من فيسبوك.`, 'info');
        }

        const queue = allItems.filter((item) => {
          if (item.syncStatus !== 'queued') return false;
          if (item.kind === 'reel' && !settings.syncReels) return false;
          if (item.kind === 'post' && !settings.syncPosts) return false;
          return true;
        });

        let runningBytes = allItems
          .filter((i) => i.syncStatus === 'cached')
          .reduce((s, i) => s + i.bytesSize, 0);

        for (const item of queue) {
          if (!navigator.onLine) break;
          if (settings.autoSyncOnWifiOnly && !network.isWifiReady && !manual) break;
          const result = await downloadSingleItemToCache(
            item,
            settings,
            runningBytes,
            (id, downloadedBytes, totalBytes) => {
              setItems((prev) =>
                prev.map((p) =>
                  p.id === id
                    ? {
                        ...p,
                        syncStatus: 'downloading',
                        downloadedBytes,
                        bytesSize: totalBytes || p.bytesSize,
                      }
                    : p,
                ),
              );
            },
          );
          if (result.syncStatus === 'cached') {
            runningBytes += result.bytesSize;
          }
          setItems((prev) => prev.map((p) => (p.id === result.id ? result : p)));
        }

        addLog('اكتملت المزامنة بنجاح وأصبحت العناصر جاهزة بدون إنترنت.', 'success');
      } catch (err) {
        addLog(err instanceof Error ? err.message : 'تعذر إتمام المزامنة.', 'error');
      } finally {
        syncingRef.current = false;
        setIsSyncing(false);
      }
    },
    [
      addLog,
      authState.connected,
      items,
      network.isOnline,
      network.isWifiReady,
      settings,
    ],
  );

  // Automatic Wi-Fi sync whenever device connects to Wi-Fi and account is linked
  useEffect(() => {
    if (!settings.autoSyncEnabled || !authState.connected || !network.isOnline) return;
    if (settings.autoSyncOnWifiOnly && !network.isWifiReady) return;
    runSync(false);
    // Intentionally trigger on network / auth readiness transitions
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authState.connected, network.isOnline, network.isWifiReady, settings.autoSyncEnabled, settings.autoSyncOnWifiOnly]);

  const handleDisconnectFacebook = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
      setAuthState((prev) => ({ ...prev, connected: false }));
      addLog('تم فصل الاتصال بحساب فيسبوك مع الإبقاء على المحفوظات أوفلاين.', 'info');
    } catch {
      // Ignore
    }
  };

  const handleToggleLike = async (id: string) => {
    const target = items.find((i) => i.id === id);
    if (!target) return;
    const updated: OfflineMediaItem = {
      ...target,
      liked: !target.liked,
      likesCount: target.liked ? Math.max(0, target.likesCount - 1) : target.likesCount + 1,
    };
    setItems((prev) => prev.map((i) => (i.id === id ? updated : i)));
    await upsertItem(updated);
  };

  const handleAddComment = async (id: string, text: string) => {
    const target = items.find((i) => i.id === id);
    if (!target) return;
    const updated: OfflineMediaItem = {
      ...target,
      comments: [
        ...target.comments,
        {
          id: `c_${Date.now()}`,
          authorName: profile?.name || 'أنا',
          text,
          createdAt: new Date().toISOString(),
        },
      ],
    };
    setItems((prev) => prev.map((i) => (i.id === id ? updated : i)));
    await upsertItem(updated);
  };

  const handleDeleteItem = async (id: string) => {
    await deleteItemWithBlobs(id);
    setItems((prev) => prev.filter((i) => i.id !== id));
  };

  const handleImportFiles = async (fileList: FileList) => {
    const { imported, logs: newLogs } = await importLocalFilesToOffline(
      fileList,
      profile?.name || 'مكتبتي أوفلاين',
      profile?.avatarUrl || '',
    );
    if (imported.length > 0) {
      setItems((prev) => [...imported, ...prev]);
      for (const l of newLogs) {
        addLog(l.message, l.kind);
      }
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!composerText.trim() && !composerFile) return;
    const item = await createOfflineTextOrMediaPost(
      composerText,
      profile?.name || 'حسابي',
      profile?.avatarUrl || '',
      composerFile,
    );
    setItems((prev) => [item, ...prev]);
    setComposerText('');
    setComposerFile(null);
    addLog(`تم حفظ منشور جديد أوفلاين (${formatBytesArabic(item.bytesSize)})`, 'success');
  };

  const handleClearAll = async () => {
    await clearAllOfflineCache();
    setItems([]);
    addLog('تم مسح جميع الملفات المحفوظة من الذاكرة المحلية.', 'info');
  };

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (feedFilter !== 'all' && item.kind !== feedFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          item.caption.toLowerCase().includes(q) ||
          item.authorName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [feedFilter, items, searchQuery]);

  const reelItems = useMemo(
    () => items.filter((i) => i.kind === 'reel' && i.mediaType === 'video'),
    [items],
  );

  const navItems: { id: ActiveTab; label: string; icon: React.ReactNode }[] = [
    { id: 'feed', label: 'الرئيسية', icon: <Home className="h-5 w-5" /> },
    { id: 'reels', label: 'ريلز', icon: <Film className="h-5 w-5" /> },
    { id: 'vault', label: 'المحفوظات', icon: <Bookmark className="h-5 w-5" /> },
    { id: 'settings', label: 'الإعدادات', icon: <Settings className="h-5 w-5" /> },
  ];

  return (
    <div className="min-h-screen bg-[#F0F2F5] pb-20 text-[#050505] transition-colors dark:bg-[#18191A] dark:text-[#E4E6EB] md:pb-8">
      {/* Top Bar: Strict 3-Zone Contract */}
      <header className="sticky top-0 z-30 border-b border-[#E4E6EB] bg-white px-4 dark:border-[#3E4042] dark:bg-[#242526] lg:px-6">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark & Facebook-style Icon */}
          <button
            type="button"
            onClick={() => setActiveTab('feed')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
          >
            {!iconImgError ? (
              <img
                src={ICON_ASSET_PATH}
                alt="شعار facebookoffline"
                referrerPolicy="no-referrer"
                onError={() => setIconImgError(true)}
                className="h-9 w-9 rounded-xl object-cover"
              />
            ) : (
              <img src="/icon.svg" alt="شعار facebookoffline" className="h-9 w-9 rounded-xl" />
            )}
            <span className="text-lg font-extrabold tracking-tight text-[#1877F2]">
              facebookoffline
            </span>
          </button>

          {/* Zone 2: Single-Line Navigation Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-bold text-[#65676B] dark:text-[#B0B3B8]">
            {navItems.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative flex min-h-[44px] items-center gap-1.5 px-1 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-[#1877F2]'
                      : 'hover:text-[#050505] dark:hover:text-[#E4E6EB]'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-[3px] rounded-t-full bg-[#1877F2]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            {authState.connected ? (
              <button
                type="button"
                onClick={() => runSync(true)}
                disabled={isSyncing}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#1877F2] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#166FE5] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'جاري المزامنة' : 'مزامنة الآن'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConnectModalOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#1877F2] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#166FE5] whitespace-nowrap shrink-0"
              >
                <Facebook className="h-4 w-4" />
                <span>ربط فيسبوك</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1400px] px-4 pt-5 lg:px-6">
        {activeTab === 'feed' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
            {/* Right Sidebar (Account, Install, Shortcuts) */}
            <aside className="hidden space-y-4 lg:col-span-3 lg:block lg:sticky lg:top-20">
              <div className="overflow-hidden rounded-2xl bg-white shadow-xs dark:bg-[#242526]">
                {!bannerImgError ? (
                  <img
                    src={BANNER_ASSET_PATH}
                    alt="تصفح فيسبوك بدون إنترنت"
                    referrerPolicy="no-referrer"
                    onError={() => setBannerImgError(true)}
                    className="h-28 w-full object-cover"
                  />
                ) : (
                  <div className="h-28 w-full bg-gradient-to-l from-[#1877F2] to-[#0D5FD6]" />
                )}
                <div className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold text-[#050505] dark:text-[#E4E6EB]">
                        {profile?.name || 'حسابك على فيسبوك'}
                      </h2>
                      <p className="text-xs text-[#65676B] dark:text-[#B0B3B8]">
                        {authState.connected ? 'الحساب مربوط للمزامنة' : 'غير مربوط بعد'}
                      </p>
                    </div>
                    {authState.connected && (
                      <button
                        type="button"
                        onClick={handleDisconnectFacebook}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-[#65676B] hover:bg-[#F0F2F5] dark:text-[#B0B3B8] dark:hover:bg-[#3A3B3C]"
                        title="فصل حساب فيسبوك"
                        aria-label="فصل حساب فيسبوك"
                      >
                        <LogOut className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  <div className="mt-4 space-y-2">
                    <PWAInstallButton variant="sidebar" />
                    <button
                      type="button"
                      onClick={() => setIsDark((d) => !d)}
                      className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#F0F2F5] px-4 py-2 text-xs font-bold text-[#050505] transition hover:bg-[#E4E6EB] dark:bg-[#3A3B3C] dark:text-[#E4E6EB] dark:hover:bg-[#4E4F50]"
                    >
                      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                      <span>{isDark ? 'الوضع الفاتح' : 'الوضع الداكن'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Quick Filter Shortcuts */}
              <div className="rounded-2xl bg-white p-3 shadow-xs dark:bg-[#242526]">
                <p className="px-2 pb-2 text-xs font-bold text-[#65676B] dark:text-[#B0B3B8]">
                  عرض المحتوى المحفوظ
                </p>
                <div className="space-y-1">
                  {(
                    [
                      { id: 'all', label: 'كل المنشورات والريلز' },
                      { id: 'reel', label: 'مقاطع الريلز فقط' },
                      { id: 'post', label: 'البوستات والصور فقط' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFeedFilter(f.id)}
                      className={`flex min-h-[42px] w-full items-center justify-between rounded-xl px-3 text-sm font-semibold transition ${
                        feedFilter === f.id
                          ? 'bg-[#E7F3FF] text-[#1877F2] dark:bg-[#1877F2]/20'
                          : 'text-[#050505] hover:bg-[#F0F2F5] dark:text-[#E4E6EB] dark:hover:bg-[#3A3B3C]'
                      }`}
                    >
                      <span>{f.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </aside>

            {/* Center Facebook Feed */}
            <section className="mx-auto w-full max-w-[660px] space-y-4 lg:col-span-6">
              {/* Connection & Wi-Fi Auto-Sync Status Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 shadow-xs dark:bg-[#242526]">
                <div className="flex items-center gap-2.5 text-sm">
                  {network.isOnline ? (
                    <Wifi className="h-5 w-5 shrink-0 text-[#1877F2]" />
                  ) : (
                    <WifiOff className="h-5 w-5 shrink-0 text-[#65676B]" />
                  )}
                  <div>
                    <p className="font-bold text-[#050505] dark:text-[#E4E6EB]">
                      {!network.isOnline
                        ? 'أنت الآن بدون إنترنت (وضع أوفلاين)'
                        : network.connectionKind === 'cellular' && settings.autoSyncOnWifiOnly
                        ? 'متصل ببيانات الهاتف — تم إيقاف التنزيل التلقائي'
                        : 'متصل بالواي فاي — جاهز لتحميل الريلز والبوستات'}
                    </p>
                    <p className="text-xs text-[#65676B] dark:text-[#B0B3B8]">
                      الحد الأقصى للريلز:{' '}
                      <span className="font-mono font-semibold tabular-nums">
                        {formatLimitLabel(settings.maxReelSizeMB)}
                      </span>{' '}
                      · المحفوظ:{' '}
                      <span className="font-mono font-semibold tabular-nums">
                        {formatBytesArabic(usedBytes)}
                      </span>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  className="min-h-[38px] rounded-lg bg-[#F0F2F5] px-3 py-1.5 text-xs font-bold text-[#1877F2] hover:bg-[#E4E6EB] dark:bg-[#3A3B3C] dark:hover:bg-[#4E4F50]"
                >
                  تعديل الحدود
                </button>
              </div>

              {/* Search & Mobile Filter Row */}
              <div className="flex flex-wrap items-center gap-2 rounded-xl bg-white p-3 shadow-xs dark:bg-[#242526]">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#65676B]" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="ابحث في البوستات والريلز المحفوظة..."
                    className="min-h-[40px] w-full rounded-full bg-[#F0F2F5] pr-9 pl-4 text-sm text-[#050505] outline-none focus:ring-2 focus:ring-[#1877F2]/30 dark:bg-[#3A3B3C] dark:text-[#E4E6EB]"
                  />
                </div>
                <div className="flex items-center gap-1 rounded-xl bg-[#F0F2F5] p-1 dark:bg-[#18191A] lg:hidden">
                  {(
                    [
                      { id: 'all', label: 'الكل' },
                      { id: 'reel', label: 'ريلز' },
                      { id: 'post', label: 'بوستات' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFeedFilter(f.id)}
                      className={`min-h-[34px] rounded-lg px-3 text-xs font-bold transition whitespace-nowrap shrink-0 ${
                        feedFilter === f.id
                          ? 'bg-white text-[#1877F2] shadow-xs dark:bg-[#3A3B3C] dark:text-white'
                          : 'text-[#65676B] dark:text-[#B0B3B8]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Facebook-Style Composer / Offline Saver */}
              <form
                onSubmit={handleCreatePost}
                className="rounded-xl bg-white p-4 shadow-xs dark:bg-[#242526]"
              >
                <div className="flex items-center gap-3">
                  <input
                    type="text"
                    value={composerText}
                    onChange={(e) => setComposerText(e.target.value)}
                    placeholder="احفظ منشوراً أو ملاحظة أو فيديو أوفلاين..."
                    className="min-h-[44px] flex-1 rounded-full bg-[#F0F2F5] px-4 text-sm text-[#050505] outline-none focus:ring-2 focus:ring-[#1877F2]/30 dark:bg-[#3A3B3C] dark:text-[#E4E6EB]"
                  />
                </div>

                {composerFile && (
                  <div className="mt-2.5 flex items-center justify-between rounded-lg bg-[#E7F3FF] px-3 py-2 text-xs font-semibold text-[#1877F2] dark:bg-[#1877F2]/20">
                    <span className="truncate">
                      {composerFile.name} ({formatBytesArabic(composerFile.size)})
                    </span>
                    <button
                      type="button"
                      onClick={() => setComposerFile(null)}
                      className="mr-2 font-bold underline"
                    >
                      إزالة
                    </button>
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E6EB] pt-3 dark:border-[#3E4042]">
                  <div className="flex items-center gap-2">
                    <input
                      ref={composerFileRef}
                      type="file"
                      accept="video/*,image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        setComposerFile(f);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => composerFileRef.current?.click()}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold text-[#65676B] hover:bg-[#F0F2F5] dark:text-[#B0B3B8] dark:hover:bg-[#3A3B3C]"
                    >
                      <ImageIcon className="h-4 w-4 text-[#45BD62]" />
                      <span>فيديو ريلز / صورة</span>
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={!composerText.trim() && !composerFile}
                    className="min-h-[40px] rounded-lg bg-[#1877F2] px-5 py-1.5 text-xs font-bold text-white transition hover:bg-[#166FE5] disabled:opacity-40"
                  >
                    حفظ أوفلاين
                  </button>
                </div>
              </form>

              {/* Saved Reels Strip */}
              {reelItems.length > 0 && (
                <div className="rounded-xl bg-white p-4 shadow-xs dark:bg-[#242526]">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="flex items-center gap-2 text-sm font-bold text-[#050505] dark:text-[#E4E6EB]">
                      <Film className="h-4 w-4 text-[#1877F2]" />
                      <span>الريلز المحفوظة للمشاهدة بدون نت</span>
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('reels')}
                      className="text-xs font-bold text-[#1877F2] hover:underline"
                    >
                      عرض الكل ({reelItems.length})
                    </button>
                  </div>
                  <div className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1">
                    {reelItems.slice(0, 8).map((reel) => (
                      <button
                        key={reel.id}
                        type="button"
                        onClick={() => {
                          setSelectedReelId(reel.id);
                          setActiveTab('reels');
                        }}
                        className="group relative h-44 w-28 shrink-0 overflow-hidden rounded-xl bg-[#18191A] text-right"
                      >
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                        <div className="flex h-full flex-col justify-between p-2.5 text-white">
                          <span className="self-start rounded-md bg-black/55 px-1.5 py-0.5 font-mono text-[10px] tabular-nums">
                            {formatBytesArabic(reel.bytesSize)}
                          </span>
                          <div>
                            <p className="line-clamp-2 text-[11px] font-bold leading-snug">
                              {reel.caption}
                            </p>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Feed Posts List or Clean Empty State */}
              {filteredItems.length === 0 ? (
                <div className="rounded-xl bg-white p-8 text-center shadow-xs dark:bg-[#242526]">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E7F3FF] text-[#1877F2] dark:bg-[#1877F2]/20">
                    <Download className="h-7 w-7" />
                  </div>
                  <h2 className="mt-4 text-lg font-bold text-[#050505] dark:text-[#E4E6EB]">
                    مكتبتك الأوفلاين جاهزة لاستقبال الريلز والبوستات
                  </h2>
                  <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#65676B] dark:text-[#B0B3B8]">
                    اربط حسابك على فيسبوك ليقوم التطبيق بتحميل الريلز والمنشورات تلقائياً كلما
                    اتصلت بالواي فاي (من 100 ميجا حتى 1 جيجا أو أكثر)، أو استورد مقاطع من جهازك.
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        authState.connected ? runSync(true) : setConnectModalOpen(true)
                      }
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#1877F2] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#166FE5]"
                    >
                      <Facebook className="h-4 w-4" />
                      <span>
                        {authState.connected ? 'مزامنة من فيسبوك الآن' : 'ربط حساب فيسبوك'}
                      </span>
                    </button>

                    <input
                      ref={quickImportRef}
                      type="file"
                      accept="video/*,image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files && e.target.files.length > 0) {
                          handleImportFiles(e.target.files);
                          e.target.value = '';
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => quickImportRef.current?.click()}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#E4E6EB] px-5 py-2.5 text-sm font-bold text-[#050505] hover:bg-[#D8DADF] dark:bg-[#3A3B3C] dark:text-[#E4E6EB] dark:hover:bg-[#4E4F50]"
                    >
                      <FolderPlus className="h-4 w-4" />
                      <span>استيراد ملفات من الجهاز</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredItems.map((item) => (
                    <PostCard
                      key={item.id}
                      item={item}
                      onToggleLike={handleToggleLike}
                      onAddComment={handleAddComment}
                      onDownloadNow={downloadItem}
                      onDelete={handleDeleteItem}
                      onOpenReel={(id) => {
                        setSelectedReelId(id);
                        setActiveTab('reels');
                      }}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* Left Sidebar (Storage Limit & Sync Log) */}
            <aside className="hidden space-y-4 lg:col-span-3 lg:block lg:sticky lg:top-20">
              <div className="rounded-2xl bg-white p-4 shadow-xs dark:bg-[#242526]">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-[#050505] dark:text-[#E4E6EB]">
                    <HardDrive className="h-4 w-4 text-[#1877F2]" />
                    <span>مساحة التخزين أوفلاين</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('settings')}
                    className="text-xs font-bold text-[#1877F2] hover:underline"
                  >
                    الإعدادات
                  </button>
                </div>

                <div className="mt-3 space-y-2 text-xs text-[#65676B] dark:text-[#B0B3B8]">
                  <div className="flex justify-between">
                    <span>المساحة المستخدمة</span>
                    <span className="font-mono font-bold text-[#050505] tabular-nums dark:text-[#E4E6EB]">
                      {formatBytesArabic(usedBytes)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>حد المقطع الواحد</span>
                    <span className="font-mono font-bold text-[#1877F2] tabular-nums">
                      {formatLimitLabel(settings.maxReelSizeMB)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>الحد الإجمالي</span>
                    <span className="font-mono font-bold tabular-nums">
                      {formatLimitLabel(settings.maxTotalCacheMB)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('vault')}
                  className="mt-4 min-h-[40px] w-full rounded-xl bg-[#F0F2F5] py-2 text-xs font-bold text-[#050505] transition hover:bg-[#E4E6EB] dark:bg-[#3A3B3C] dark:text-[#E4E6EB] dark:hover:bg-[#4E4F50]"
                >
                  عرض المحفوظات وطابور التنزيل
                </button>
              </div>

              {logs.length > 0 && (
                <div className="rounded-2xl bg-white p-4 shadow-xs dark:bg-[#242526]">
                  <h2 className="text-sm font-bold text-[#050505] dark:text-[#E4E6EB]">
                    آخر نشاط للمزامنة
                  </h2>
                  <ul className="mt-3 space-y-2">
                    {logs.slice(0, 5).map((log) => (
                      <li
                        key={log.id}
                        className="text-xs leading-relaxed text-[#65676B] dark:text-[#B0B3B8]"
                      >
                        {log.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </aside>
          </div>
        )}

        {activeTab === 'reels' && (
          <ReelsPlayer
            reels={reelItems}
            initialReelId={selectedReelId}
            onToggleLike={handleToggleLike}
            onImportFiles={handleImportFiles}
          />
        )}

        {activeTab === 'vault' && (
          <VaultQueueView
            items={items}
            settings={settings}
            logs={logs}
            isSyncing={isSyncing}
            onSyncNow={() => runSync(true)}
            onDownloadItem={downloadItem}
            onDeleteItem={handleDeleteItem}
            onImportFiles={handleImportFiles}
            onOpenSettings={() => setActiveTab('settings')}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            settings={settings}
            onChange={setSettings}
            usedBytes={usedBytes}
            browserQuotaBytes={browserQuotaBytes}
            isDark={isDark}
            onToggleDark={() => setIsDark((d) => !d)}
            onClearAll={handleClearAll}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar (<= 15% sticky height, >= 44px touch hitboxes) */}
      <nav
        aria-label="التنقل الرئيسي"
        className="fixed inset-x-0 bottom-0 z-40 grid h-14 grid-cols-4 border-t border-[#E4E6EB] bg-white/95 backdrop-blur-md dark:border-[#3E4042] dark:bg-[#242526]/95 md:hidden"
      >
        {navItems.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-bold ${
                active ? 'text-[#1877F2]' : 'text-[#65676B] dark:text-[#B0B3B8]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      <FacebookConnectModal
        isOpen={connectModalOpen}
        onClose={() => setConnectModalOpen(false)}
        configured={authState.configured}
        redirectUri={authState.redirectUri}
        onConnected={async () => {
          await refreshAuthStatus();
          addLog('تم ربط حساب فيسبوك بنجاح!', 'success');
          runSync(true);
        }}
      />
    </div>
  );
}
