import React, { useState } from 'react';
import { HardDrive, Moon, Sun, Trash2, Wifi } from 'lucide-react';
import { formatBytesArabic, formatLimitLabel } from '../lib/offlineDb';
import type { SyncSettings } from '../types/offline';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  settings: SyncSettings;
  onChange: (next: SyncSettings) => void;
  usedBytes: number;
  browserQuotaBytes: number;
  isDark: boolean;
  onToggleDark: () => void;
  onClearAll: () => Promise<void>;
}

const REEL_SIZE_PRESETS = [
  { mb: 100, label: '100 ميجا' },
  { mb: 250, label: '250 ميجا' },
  { mb: 500, label: '500 ميجا' },
  { mb: 1024, label: '1 جيجا' },
  { mb: 2048, label: '2 جيجا' },
  { mb: 5120, label: '5 جيجا' },
  { mb: 10240, label: '+10 جيجا' },
];

const TOTAL_QUOTA_PRESETS = [
  { mb: 500, label: '500 ميجا' },
  { mb: 1024, label: '1 جيجا' },
  { mb: 3072, label: '3 جيجا' },
  { mb: 5120, label: '5 جيجا' },
  { mb: 10240, label: '10 جيجا' },
  { mb: 20480, label: '+20 جيجا' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onChange,
  usedBytes,
  browserQuotaBytes,
  isDark,
  onToggleDark,
  onClearAll,
}) => {
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  const maxBytes = settings.maxTotalCacheMB * 1024 * 1024;
  const usagePct = maxBytes > 0 ? Math.min(100, Math.round((usedBytes / maxBytes) * 100)) : 0;

  const handleClear = async () => {
    setClearing(true);
    try {
      await onClearAll();
      setConfirmClear(false);
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Header Card */}
      <section className="rounded-2xl bg-white p-6 shadow-xs dark:bg-[#242526]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-[#050505] dark:text-[#E4E6EB]">
              إعدادات التحميل والتخزين أوفلاين
            </h1>
            <p className="mt-1 text-sm text-[#65676B] dark:text-[#B0B3B8]">
              تحكم في أقصى حجم للريلز (من 100 ميجا حتى 1 جيجا أو أكثر) وسياسة المزامنة عبر الواي فاي.
            </p>
          </div>
          <PWAInstallButton variant="settings" />
        </div>

        {/* Storage Meter */}
        <div className="mt-5 rounded-xl bg-[#F0F2F5] p-4 dark:bg-[#18191A]">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="inline-flex items-center gap-2 font-bold text-[#050505] dark:text-[#E4E6EB]">
              <HardDrive className="h-4 w-4 text-[#1877F2]" />
              <span>المساحة المستخدمة أوفلاين</span>
            </span>
            <span className="font-mono text-xs font-semibold text-[#65676B] tabular-nums dark:text-[#B0B3B8]">
              {formatBytesArabic(usedBytes)} / {formatLimitLabel(settings.maxTotalCacheMB)} ({usagePct}
              %)
            </span>
          </div>
          <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[#CED0D4] dark:bg-[#3A3B3C]">
            <div
              className="h-full rounded-full bg-[#1877F2] transition-[width] duration-200"
              style={{ width: `${usagePct}%` }}
            />
          </div>
          {browserQuotaBytes > 0 && (
            <p className="mt-2 text-xs text-[#65676B] dark:text-[#B0B3B8]">
              المساحة المتاحة من المتصفح على جهازك:{' '}
              <span className="font-mono tabular-nums">{formatBytesArabic(browserQuotaBytes)}</span>
            </p>
          )}
        </div>
      </section>

      {/* Max Single Reel / Video Download Size */}
      <section className="rounded-2xl bg-white p-6 shadow-xs dark:bg-[#242526]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#050505] dark:text-[#E4E6EB]">
              الحد الأقصى لحجم الريلز أو المقطع الواحد
            </h2>
            <p className="mt-0.5 text-xs text-[#65676B] dark:text-[#B0B3B8]">
              اختيارك هنا يحدد المقاطع التي يتم تنزيلها تلقائياً (من 100 ميجا حتى 1 جيجا أو أكثر)
            </p>
          </div>
          <span className="font-mono text-base font-extrabold text-[#1877F2] tabular-nums">
            {formatLimitLabel(settings.maxReelSizeMB)}
          </span>
        </div>

        <div className="mt-4">
          <input
            type="range"
            min={100}
            max={10240}
            step={50}
            value={settings.maxReelSizeMB}
            onChange={(e) =>
              onChange({ ...settings, maxReelSizeMB: Number(e.target.value) })
            }
            className="h-2 w-full cursor-pointer accent-[#1877F2]"
            aria-label="الحد الأقصى لحجم الريلز بالميجابايت"
          />
          <div className="mt-1 flex justify-between font-mono text-[11px] text-[#65676B] tabular-nums dark:text-[#B0B3B8]">
            <span>100 MB</span>
            <span>500 MB</span>
            <span>1 GB</span>
            <span>5 GB</span>
            <span>+10 GB</span>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {REEL_SIZE_PRESETS.map((preset) => {
            const active = settings.maxReelSizeMB === preset.mb;
            return (
              <button
                key={preset.mb}
                type="button"
                onClick={() => onChange({ ...settings, maxReelSizeMB: preset.mb })}
                className={`min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-bold transition whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#1877F2] text-white'
                    : 'bg-[#F0F2F5] text-[#050505] hover:bg-[#E4E6EB] dark:bg-[#3A3B3C] dark:text-[#E4E6EB] dark:hover:bg-[#4E4F50]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Total Offline Storage Cap */}
      <section className="rounded-2xl bg-white p-6 shadow-xs dark:bg-[#242526]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#050505] dark:text-[#E4E6EB]">
              إجمالي سعة التخزين المسموحة للتطبيق
            </h2>
            <p className="mt-0.5 text-xs text-[#65676B] dark:text-[#B0B3B8]">
              عند الامتلاء يتوقف التنزيل التلقائي حفاظاً على مساحة هاتفك
            </p>
          </div>
          <span className="font-mono text-base font-extrabold text-[#1877F2] tabular-nums">
            {formatLimitLabel(settings.maxTotalCacheMB)}
          </span>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {TOTAL_QUOTA_PRESETS.map((preset) => {
            const active = settings.maxTotalCacheMB === preset.mb;
            return (
              <button
                key={preset.mb}
                type="button"
                onClick={() => onChange({ ...settings, maxTotalCacheMB: preset.mb })}
                className={`min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-bold transition whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#1877F2] text-white'
                    : 'bg-[#F0F2F5] text-[#050505] hover:bg-[#E4E6EB] dark:bg-[#3A3B3C] dark:text-[#E4E6EB] dark:hover:bg-[#4E4F50]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Wi-Fi Sync & Content Rules */}
      <section className="divide-y divide-[#E4E6EB] rounded-2xl bg-white px-6 shadow-xs dark:divide-[#3E4042] dark:bg-[#242526]">
        <div className="flex items-center justify-between gap-4 py-4">
          <div className="flex items-start gap-3">
            <Wifi className="mt-0.5 h-5 w-5 shrink-0 text-[#1877F2]" />
            <div>
              <p className="text-sm font-bold text-[#050505] dark:text-[#E4E6EB]">
                التحميل التلقائي عند الاتصال بالواي فاي فقط
              </p>
              <p className="text-xs text-[#65676B] dark:text-[#B0B3B8]">
                يحفظ باقة الهاتف ولا يحمّل الريلز والبوستات إلا عند توفر شبكة Wi-Fi
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.autoSyncOnWifiOnly}
            onClick={() =>
              onChange({ ...settings, autoSyncOnWifiOnly: !settings.autoSyncOnWifiOnly })
            }
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
              settings.autoSyncOnWifiOnly ? 'bg-[#1877F2]' : 'bg-[#CED0D4] dark:bg-[#4E4F50]'
            }`}
          >
            <span
              className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-transform ${
                settings.autoSyncOnWifiOnly ? 'right-1' : 'right-6'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-4 py-4">
          <div>
            <p className="text-sm font-bold text-[#050505] dark:text-[#E4E6EB]">
              مزامنة تلقائية فور الاتصال بالشبكة
            </p>
            <p className="text-xs text-[#65676B] dark:text-[#B0B3B8]">
              يجلب أحدث الريلز والبوستات في الخلفية تلقائياً بمجرد عودة الإنترنت
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.autoSyncEnabled}
            onClick={() =>
              onChange({ ...settings, autoSyncEnabled: !settings.autoSyncEnabled })
            }
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
              settings.autoSyncEnabled ? 'bg-[#1877F2]' : 'bg-[#CED0D4] dark:bg-[#4E4F50]'
            }`}
          >
            <span
              className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-transform ${
                settings.autoSyncEnabled ? 'right-1' : 'right-6'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-4 py-4">
          <div>
            <p className="text-sm font-bold text-[#050505] dark:text-[#E4E6EB]">
              تحميل مقاطع الريلز والفيديوهات
            </p>
            <p className="text-xs text-[#65676B] dark:text-[#B0B3B8]">
              حفظ مقاطع الفيديو للمشاهدة بدون نت في تبويب ريلز
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.syncReels}
            onClick={() => onChange({ ...settings, syncReels: !settings.syncReels })}
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
              settings.syncReels ? 'bg-[#1877F2]' : 'bg-[#CED0D4] dark:bg-[#4E4F50]'
            }`}
          >
            <span
              className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-transform ${
                settings.syncReels ? 'right-1' : 'right-6'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-4 py-4">
          <div>
            <p className="text-sm font-bold text-[#050505] dark:text-[#E4E6EB]">
              تحميل البوستات والصور
            </p>
            <p className="text-xs text-[#65676B] dark:text-[#B0B3B8]">
              حفظ المنشورات النصية والصور في الصفحة الرئيسية أوفلاين
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.syncPosts}
            onClick={() => onChange({ ...settings, syncPosts: !settings.syncPosts })}
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
              settings.syncPosts ? 'bg-[#1877F2]' : 'bg-[#CED0D4] dark:bg-[#4E4F50]'
            }`}
          >
            <span
              className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-transform ${
                settings.syncPosts ? 'right-1' : 'right-6'
              }`}
            />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 py-4">
          <div>
            <p className="text-sm font-bold text-[#050505] dark:text-[#E4E6EB]">جودة تحميل الريلز</p>
            <p className="text-xs text-[#65676B] dark:text-[#B0B3B8]">
              اختر التوازن بين وضوح الصورة ومساحة التخزين
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-xl bg-[#F0F2F5] p-1 dark:bg-[#18191A]">
            {(
              [
                { id: 'sd', label: '480p' },
                { id: 'hd', label: '720p HD' },
                { id: 'fhd', label: '1080p' },
              ] as const
            ).map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => onChange({ ...settings, videoQuality: q.id })}
                className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-bold transition whitespace-nowrap shrink-0 ${
                  settings.videoQuality === q.id
                    ? 'bg-white text-[#1877F2] shadow-xs dark:bg-[#3A3B3C] dark:text-white'
                    : 'text-[#65676B] hover:text-[#050505] dark:text-[#B0B3B8] dark:hover:text-white'
                }`}
              >
                {q.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 py-4">
          <div className="flex items-center gap-3">
            {isDark ? (
              <Moon className="h-5 w-5 text-[#1877F2]" />
            ) : (
              <Sun className="h-5 w-5 text-[#1877F2]" />
            )}
            <div>
              <p className="text-sm font-bold text-[#050505] dark:text-[#E4E6EB]">مظهر التطبيق</p>
              <p className="text-xs text-[#65676B] dark:text-[#B0B3B8]">
                {isDark ? 'الوضع الداكن مفعل' : 'الوضع الفاتح الكلاسيكي لفيسبوك'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleDark}
            className="min-h-[40px] rounded-xl bg-[#F0F2F5] px-4 py-2 text-xs font-bold text-[#050505] transition hover:bg-[#E4E6EB] dark:bg-[#3A3B3C] dark:text-[#E4E6EB] dark:hover:bg-[#4E4F50]"
          >
            {isDark ? 'تبديل للفاتح' : 'تبديل للداكن'}
          </button>
        </div>
      </section>

      {/* Danger Zone: Clear Cache */}
      <section className="rounded-2xl bg-white p-6 shadow-xs dark:bg-[#242526]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#050505] dark:text-[#E4E6EB]">
              تفريغ الذاكرة المحفوظة
            </h2>
            <p className="mt-0.5 text-xs text-[#65676B] dark:text-[#B0B3B8]">
              يحذف جميع مقاطع الريلز والصور المخزنة محلياً لتحرير المساحة
            </p>
          </div>

          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-bold text-red-700 transition hover:bg-red-100 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-300"
            >
              <Trash2 className="h-4 w-4" />
              <span>مسح جميع المحفوظات</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleClear}
                disabled={clearing}
                className="min-h-[44px] rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {clearing ? 'جاري المسح...' : 'تأكيد الحذف النهائي'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="min-h-[44px] rounded-xl bg-[#E4E6EB] px-4 py-2 text-xs font-bold text-[#050505] dark:bg-[#3A3B3C] dark:text-[#E4E6EB]"
              >
                تراجع
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
