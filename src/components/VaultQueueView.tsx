import React, { useRef } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Film,
  FolderPlus,
  Image as ImageIcon,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { formatBytesArabic, formatLimitLabel } from '../lib/offlineDb';
import type { OfflineMediaItem, SyncLogEntry, SyncSettings } from '../types/offline';

interface VaultQueueViewProps {
  items: OfflineMediaItem[];
  settings: SyncSettings;
  logs: SyncLogEntry[];
  isSyncing: boolean;
  onSyncNow: () => void;
  onDownloadItem: (item: OfflineMediaItem) => void;
  onDeleteItem: (id: string) => void;
  onImportFiles: (files: FileList) => void;
  onOpenSettings: () => void;
}

export const VaultQueueView: React.FC<VaultQueueViewProps> = ({
  items,
  settings,
  logs,
  isSyncing,
  onSyncNow,
  onDownloadItem,
  onDeleteItem,
  onImportFiles,
  onOpenSettings,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const cachedItems = items.filter((i) => i.syncStatus === 'cached');
  const queuedOrPending = items.filter((i) => i.syncStatus !== 'cached');
  const reelsBytes = cachedItems
    .filter((i) => i.kind === 'reel')
    .reduce((sum, i) => sum + i.bytesSize, 0);
  const postsBytes = cachedItems
    .filter((i) => i.kind === 'post')
    .reduce((sum, i) => sum + i.bytesSize, 0);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {/* Summary Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl bg-white p-5 shadow-xs dark:bg-[#242526]">
          <p className="text-xs font-semibold text-[#65676B] dark:text-[#B0B3B8]">
            الريلز المحفوظة أوفلاين
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#050505] tabular-nums dark:text-[#E4E6EB]">
            {cachedItems.filter((i) => i.kind === 'reel').length}
          </p>
          <p className="mt-1 font-mono text-xs text-[#1877F2] tabular-nums">
            {formatBytesArabic(reelsBytes)}
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-xs dark:bg-[#242526]">
          <p className="text-xs font-semibold text-[#65676B] dark:text-[#B0B3B8]">
            البوستات والصور المحفوظة
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#050505] tabular-nums dark:text-[#E4E6EB]">
            {cachedItems.filter((i) => i.kind === 'post').length}
          </p>
          <p className="mt-1 font-mono text-xs text-[#1877F2] tabular-nums">
            {formatBytesArabic(postsBytes)}
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-xs dark:bg-[#242526]">
          <p className="text-xs font-semibold text-[#65676B] dark:text-[#B0B3B8]">
            الحد الأقصى للريلز الواحد
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#050505] tabular-nums dark:text-[#E4E6EB]">
            {formatLimitLabel(settings.maxReelSizeMB)}
          </p>
          <button
            type="button"
            onClick={onOpenSettings}
            className="mt-1 text-xs font-bold text-[#1877F2] hover:underline"
          >
            تعديل الحد (100 ميجا - +10 جيجا)
          </button>
        </div>
      </div>

      {/* Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-xs dark:bg-[#242526]">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onSyncNow}
            disabled={isSyncing}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#1877F2] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#166FE5] disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'جاري المزامنة...' : 'بدء التنزيل والمزامنة الآن'}</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="video/*,image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onImportFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#E7F3FF] px-4 py-2 text-sm font-bold text-[#1877F2] transition hover:bg-[#D8EAFF] dark:bg-[#1877F2]/20"
          >
            <FolderPlus className="h-4 w-4" />
            <span>استيراد ريلز أو صور من جهازك</span>
          </button>
        </div>

        <span className="text-xs text-[#65676B] dark:text-[#B0B3B8]">
          {settings.autoSyncOnWifiOnly ? 'وضع المزامنة: واي فاي فقط' : 'وضع المزامنة: أي شبكة متاحة'}
        </span>
      </div>

      {/* Pending / Skipped Queue */}
      {queuedOrPending.length > 0 && (
        <section className="rounded-2xl bg-white p-5 shadow-xs dark:bg-[#242526]">
          <h2 className="text-base font-bold text-[#050505] dark:text-[#E4E6EB]">
            طابور التحميل ({queuedOrPending.length})
          </h2>
          <ul className="mt-3 divide-y divide-[#E4E6EB] dark:divide-[#3E4042]">
            {queuedOrPending.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F0F2F5] text-[#65676B] dark:bg-[#3A3B3C] dark:text-[#B0B3B8]">
                    {item.kind === 'reel' ? (
                      <Film className="h-5 w-5" />
                    ) : (
                      <ImageIcon className="h-5 w-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#050505] dark:text-[#E4E6EB]">
                      {item.caption}
                    </p>
                    <p className="mt-0.5 text-xs text-[#65676B] dark:text-[#B0B3B8]">
                      {item.errorMessage ||
                        (item.syncStatus === 'downloading'
                          ? `جاري التنزيل (${formatBytesArabic(item.downloadedBytes || 0)})`
                          : 'في انتظار الاتصال بالواي فاي')}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onDownloadItem(item)}
                    className="flex min-h-[40px] items-center gap-1 rounded-lg bg-[#E7F3FF] px-3 py-1.5 text-xs font-bold text-[#1877F2] hover:bg-[#D8EAFF] dark:bg-[#1877F2]/20"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>تنزيل</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteItem(item.id)}
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-[#65676B] hover:bg-[#F0F2F5] dark:text-[#B0B3B8] dark:hover:bg-[#3A3B3C]"
                    aria-label="حذف"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Cached Items List */}
      <section className="rounded-2xl bg-white p-5 shadow-xs dark:bg-[#242526]">
        <h2 className="text-base font-bold text-[#050505] dark:text-[#E4E6EB]">
          الملفات المحفوظة للمشاهدة بدون نت ({cachedItems.length})
        </h2>
        {cachedItems.length === 0 ? (
          <p className="mt-3 text-sm text-[#65676B] dark:text-[#B0B3B8]">
            لا توجد ملفات محفوظة بعد. اربط حسابك على فيسبوك أو استورد مقاطع فيديو وصوراً من جهازك.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-[#E4E6EB] dark:divide-[#3E4042]">
            {cachedItems.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E7F3FF] text-[#1877F2] dark:bg-[#1877F2]/20">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#050505] dark:text-[#E4E6EB]">
                      {item.caption}
                    </p>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-[#65676B] dark:text-[#B0B3B8]">
                      <span>{item.kind === 'reel' ? 'ريلز' : 'منشور'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatBytesArabic(item.bytesSize)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.source === 'facebook' ? 'فيسبوك' : 'محلي'}</span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteItem(item.id)}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#65676B] hover:bg-[#F0F2F5] dark:text-[#B0B3B8] dark:hover:bg-[#3A3B3C]"
                  aria-label="حذف"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Sync Activity Log */}
      {logs.length > 0 && (
        <section className="rounded-2xl bg-white p-5 shadow-xs dark:bg-[#242526]">
          <h2 className="text-base font-bold text-[#050505] dark:text-[#E4E6EB]">
            سجل المزامنة والواي فاي
          </h2>
          <ul className="mt-3 space-y-2">
            {logs.slice(0, 12).map((log) => (
              <li
                key={log.id}
                className="flex items-start justify-between gap-3 text-xs text-[#65676B] dark:text-[#B0B3B8]"
              >
                <span className="flex items-center gap-2">
                  <Clock className="h-3.5 w-3.5 shrink-0 text-[#1877F2]" />
                  <span>{log.message}</span>
                </span>
                <span className="font-mono shrink-0 tabular-nums">
                  {new Date(log.timestamp).toLocaleTimeString('ar-EG', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};
