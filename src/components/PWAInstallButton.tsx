import React, { useState } from 'react';
import { Check, Copy, Download, ExternalLink, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'sidebar' | 'settings' }> = ({
  variant = 'sidebar',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  if (isInstalled) {
    return null;
  }

  const currentUrl =
    typeof window !== 'undefined' ? window.location.origin : '';

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowGuide(true);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          variant === 'settings'
            ? 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#1877F2] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#166FE5] whitespace-nowrap shrink-0'
            : 'flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#1877F2] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#166FE5]'
        }
      >
        {isIOS ? (
          <Smartphone className="h-4 w-4 shrink-0" />
        ) : (
          <Download className="h-4 w-4 shrink-0" />
        )}
        <span>تثبيت التطبيق على جهازك</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-[#242526]">
            <div className="flex items-center justify-between border-b border-[#E4E6EB] pb-3 dark:border-[#3E4042]">
              <h3 className="text-lg font-bold text-[#050505] dark:text-[#E4E6EB]">
                تثبيت facebookoffline على جهازك
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="flex h-10 w-10 items-center justify-center rounded-full text-[#65676B] hover:bg-[#F0F2F5] dark:text-[#B0B3B8] dark:hover:bg-[#3A3B3C]"
                aria-label="إغلاق"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-sm text-[#65676B] dark:text-[#B0B3B8]">
              <p className="leading-relaxed">
                للتثبيت المباشر على هاتفك أو جهازك كـ تطبيق مستقل يعمل بدون إنترنت، افتح الرابط
                التالي في متصفح مستقل (خارج نافذة المعاينة):
              </p>

              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#CED0D4] bg-[#F0F2F5] px-3 py-2 dark:border-[#3E4042] dark:bg-[#18191A]">
                <code
                  className="truncate font-mono text-xs text-[#050505] dark:text-[#E4E6EB]"
                  dir="ltr"
                >
                  {currentUrl}
                </code>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-[#1877F2] shadow-xs hover:bg-[#E7F3FF] dark:bg-[#242526]"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? 'تم النسخ' : 'نسخ'}</span>
                </button>
              </div>

              {isIOS ? (
                <ol className="space-y-1.5 text-xs leading-relaxed">
                  <li>1. افتح الرابط أعلاه في متصفح Safari على iPhone / iPad.</li>
                  <li>2. اضغط على زر المشاركة (Share) بالأسفل.</li>
                  <li>3. اختر &quot;إضافة إلى الشاشة الرئيسية&quot; (Add to Home Screen).</li>
                </ol>
              ) : (
                <ol className="space-y-1.5 text-xs leading-relaxed">
                  <li>1. افتح الرابط أعلاه في متصفح Chrome على هاتفك الأندرويد.</li>
                  <li>2. اضغط على قائمة المتصفح (⋮) بالأعلى ثم اختر &quot;تثبيت التطبيق&quot; (Install app).</li>
                  <li>3. سيظهر التطبيق بأيقونة facebookoffline على شاشتك الرئيسية ويعمل أوفلاين.</li>
                </ol>
              )}
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              <a
                href={currentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#1877F2] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#166FE5]"
              >
                <ExternalLink className="h-4 w-4" />
                <span>فتح في نافذة جديدة</span>
              </a>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[44px] rounded-xl bg-[#E4E6EB] px-4 py-2.5 text-sm font-bold text-[#050505] hover:bg-[#D8DADF] dark:bg-[#3A3B3C] dark:text-[#E4E6EB]"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
