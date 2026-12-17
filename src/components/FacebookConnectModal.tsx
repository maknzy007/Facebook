import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, Facebook, RefreshCw, X } from 'lucide-react';
import { isTrustedOAuthOrigin } from '../lib/oauthOrigin';

interface FacebookConnectModalProps {
  isOpen: boolean;
  onClose: () => void;
  configured: boolean;
  redirectUri: string;
  onConnected: () => void;
}

export const FacebookConnectModal: React.FC<FacebookConnectModalProps> = ({
  isOpen,
  onClose,
  configured,
  redirectUri,
  onConnected,
}) => {
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setError(null);
        onConnected();
        onClose();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setError(event.data.error || 'تعذر ربط حساب فيسبوك');
      }
    };
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [onConnected, onClose]);

  if (!isOpen) return null;

  const displayRedirectUri =
    typeof window !== 'undefined'
      ? `${window.location.origin}/auth/callback`
      : redirectUri;

  const handleConnect = async () => {
    setError(null);
    setConnecting(true);
    try {
      const response = await fetch('/api/auth/url', { credentials: 'include' });
      const data = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !data.url) {
        throw new Error(data.error || 'تعذر الحصول على رابط ربط فيسبوك');
      }

      const popup = window.open(data.url, 'oauth_popup', 'width=600,height=700');
      if (!popup) {
        setConnecting(false);
        setError('يرجى السماح بالنوافذ المنبثقة (Popups) لإتمام تسجيل الدخول بفيسبوك.');
        return;
      }

      popupRef.current = popup;
      stopPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        try {
          const statusRes = await fetch('/api/auth/status', { credentials: 'include' });
          if (statusRes.ok) {
            const { connected } = (await statusRes.json()) as { connected: boolean };
            if (connected) {
              onConnected();
              onClose();
            }
          }
        } catch {
          // Ignore transient close check error
        }
      }, 500);
    } catch (err) {
      setConnecting(false);
      setError(err instanceof Error ? err.message : 'حدث خطأ أثناء الاتصال بفيسبوك');
    }
  };

  const handleCopyUri = async () => {
    try {
      await navigator.clipboard.writeText(displayRedirectUri);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard not available
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl dark:bg-[#242526]">
        <div className="flex items-center justify-between border-b border-[#E4E6EB] pb-4 dark:border-[#3E4042]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1877F2] text-white">
              <Facebook className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#050505] dark:text-[#E4E6EB]">
                ربط حساب فيسبوك الخاص بك
              </h2>
              <p className="text-xs text-[#65676B] dark:text-[#B0B3B8]">
                مزامنة الريلز والمنشورات الخاصة بك عبر الواي فاي
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#65676B] hover:bg-[#F0F2F5] dark:text-[#B0B3B8] dark:hover:bg-[#3A3B3C]"
            aria-label="إغلاق"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          {!configured && (
            <div className="rounded-xl border border-[#CED0D4] bg-[#F0F2F5] p-4 text-sm dark:border-[#3E4042] dark:bg-[#18191A]">
              <p className="font-bold text-[#050505] dark:text-[#E4E6EB]">
                خطوة مطلوبة لتفعيل الربط المباشر مع Meta:
              </p>
              <ol className="mt-2 space-y-1.5 text-xs leading-relaxed text-[#65676B] dark:text-[#B0B3B8]">
                <li>
                  1. افتح{' '}
                  <a
                    href="https://developers.facebook.com/apps"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#1877F2] underline"
                  >
                    Meta for Developers
                    <ExternalLink className="h-3 w-3" />
                  </a>{' '}
                  وأنشئ تطبيق Facebook Login.
                </li>
                <li>2. أضف رابط إعادة التوجيه التالي في Valid OAuth Redirect URIs:</li>
              </ol>
              <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-[#CED0D4] bg-white px-3 py-2 dark:border-[#3E4042] dark:bg-[#242526]">
                <code className="truncate font-mono text-xs text-[#050505] dark:text-[#E4E6EB]" dir="ltr">
                  {displayRedirectUri}
                </code>
                <button
                  type="button"
                  onClick={handleCopyUri}
                  className="flex min-h-[36px] shrink-0 items-center gap-1 rounded-md bg-[#E7F3FF] px-2.5 py-1 text-xs font-semibold text-[#1877F2] hover:bg-[#D8EAFF] dark:bg-[#1877F2]/20"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? 'تم النسخ' : 'نسخ'}</span>
                </button>
              </div>
              <p className="mt-2 text-xs text-[#65676B] dark:text-[#B0B3B8]">
                3. أضف <code className="font-mono">FACEBOOK_APP_ID</code> و{' '}
                <code className="font-mono">FACEBOOK_APP_SECRET</code> في إعدادات Secrets بالمنصة.
              </p>
            </div>
          )}

          <p className="text-sm leading-relaxed text-[#65676B] dark:text-[#B0B3B8]">
            عند الربط، يقوم التطبيق بجلب الريلز والمنشورات من حسابك على فيسبوك وحفظها محلياً على
            جهازك وفق الحد الأقصى الذي تختاره (من 100 ميجا وحتى 1 جيجا أو أكثر) لتتمكن من مشاهدتها
            بدون إنترنت.
          </p>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-300"
            >
              {error}
            </div>
          )}

          <div className="flex flex-col gap-2 pt-2 sm:flex-row">
            <button
              type="button"
              onClick={handleConnect}
              disabled={connecting}
              className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#1877F2] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#166FE5] disabled:opacity-60"
            >
              {connecting ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <Facebook className="h-4 w-4" />
              )}
              <span>{connecting ? 'جاري فتح فيسبوك...' : 'متابعة عبر فيسبوك'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] rounded-xl bg-[#E4E6EB] px-5 py-2.5 text-sm font-semibold text-[#050505] transition hover:bg-[#D8DADF] dark:bg-[#3A3B3C] dark:text-[#E4E6EB] dark:hover:bg-[#4E4F50]"
            >
              إلغاء
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
