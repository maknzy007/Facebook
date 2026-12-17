import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Heart,
  MessageCircle,
  Play,
  Send,
  Trash2,
  User,
} from 'lucide-react';
import { formatBytesArabic } from '../lib/offlineDb';
import type { OfflineMediaItem } from '../types/offline';
import { CachedMedia } from './CachedMedia';

interface PostCardProps {
  item: OfflineMediaItem;
  onToggleLike: (id: string) => void;
  onAddComment: (id: string, text: string) => void;
  onDownloadNow: (item: OfflineMediaItem) => void;
  onDelete: (id: string) => void;
  onOpenReel: (id: string) => void;
}

function formatArabicDate(iso: string): string {
  try {
    const diffMs = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'الآن';
    if (mins < 60) return `منذ ${mins} د`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `منذ ${hours} س`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `منذ ${days} ي`;
    return new Date(iso).toLocaleDateString('ar-EG', { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

export const PostCard: React.FC<PostCardProps> = ({
  item,
  onToggleLike,
  onAddComment,
  onDownloadNow,
  onDelete,
  onOpenReel,
}) => {
  const [showComments, setShowComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [avatarError, setAvatarError] = useState(false);

  const handleSubmitComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    onAddComment(item.id, commentText.trim());
    setCommentText('');
  };

  const statusLabel =
    item.syncStatus === 'cached'
      ? 'محفوظ أوفلاين'
      : item.syncStatus === 'downloading'
      ? 'جاري التحميل...'
      : item.syncStatus === 'skipped_size'
      ? 'تجاوز الحد الأقصى للحجم'
      : item.syncStatus === 'error'
      ? 'فشل التحميل'
      : 'في انتظار الواي فاي';

  return (
    <article className="overflow-hidden rounded-xl bg-white shadow-xs dark:bg-[#242526]">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 px-4 pt-3.5 pb-2.5">
        <div className="flex items-center gap-3">
          {item.authorAvatarUrl && !avatarError ? (
            <img
              src={item.authorAvatarUrl}
              alt={item.authorName}
              referrerPolicy="no-referrer"
              onError={() => setAvatarError(true)}
              className="h-10 w-10 rounded-full object-cover"
            />
          ) : (
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E7F3FF] text-[#1877F2] dark:bg-[#1877F2]/20">
              <User className="h-5 w-5" />
            </div>
          )}

          <div>
            <h3 className="text-[15px] font-bold leading-snug text-[#050505] dark:text-[#E4E6EB]">
              {item.authorName}
            </h3>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[#65676B] dark:text-[#B0B3B8]">
              <span>{formatArabicDate(item.createdAt)}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                {item.syncStatus === 'cached' ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#1877F2]" />
                ) : (
                  <Clock className="h-3.5 w-3.5" />
                )}
                <span>{statusLabel}</span>
              </span>
              {item.bytesSize > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{formatBytesArabic(item.bytesSize)}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onDelete(item.id)}
          className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-[#65676B] transition hover:bg-[#F0F2F5] dark:text-[#B0B3B8] dark:hover:bg-[#3A3B3C]"
          title="حذف من الجهاز"
          aria-label="حذف من الجهاز"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      {/* Caption */}
      {item.caption && (
        <p className="whitespace-pre-line px-4 pb-3 text-[15px] leading-relaxed text-[#050505] dark:text-[#E4E6EB]">
          {item.caption}
        </p>
      )}

      {/* Download progress or error notice */}
      {item.syncStatus === 'downloading' && (
        <div className="mx-4 mb-3 rounded-lg bg-[#E7F3FF] px-3 py-2 text-xs font-semibold text-[#1877F2] dark:bg-[#1877F2]/15">
          جاري التنزيل أوفلاين:{' '}
          <span className="font-mono tabular-nums">
            {formatBytesArabic(item.downloadedBytes || 0)}
          </span>
          {item.bytesSize > 0 && (
            <span className="font-mono tabular-nums"> / {formatBytesArabic(item.bytesSize)}</span>
          )}
        </div>
      )}

      {(item.syncStatus === 'skipped_size' || item.syncStatus === 'error') && item.errorMessage && (
        <div className="mx-4 mb-3 flex items-center justify-between gap-2 rounded-lg bg-[#F0F2F5] px-3 py-2 text-xs text-[#65676B] dark:bg-[#3A3B3C] dark:text-[#B0B3B8]">
          <span>{item.errorMessage}</span>
          <button
            type="button"
            onClick={() => onDownloadNow(item)}
            className="shrink-0 font-bold text-[#1877F2] hover:underline"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      {/* Media */}
      {item.mediaType !== 'text' && (
        <div className="relative bg-black/5 dark:bg-black/30">
          <CachedMedia item={item} mode="feed" />
          {item.kind === 'reel' && item.mediaType === 'video' && (
            <button
              type="button"
              onClick={() => onOpenReel(item.id)}
              className="absolute top-3 left-3 flex min-h-[40px] items-center gap-1.5 rounded-lg bg-black/70 px-3 py-1.5 text-xs font-bold text-white backdrop-blur-xs transition hover:bg-black/85"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>مشاهدة بوضع الريلز</span>
            </button>
          )}
        </div>
      )}

      {/* Stats Row */}
      {(item.likesCount > 0 || item.comments.length > 0) && (
        <div className="flex items-center justify-between border-b border-[#E4E6EB] px-4 py-2 text-xs text-[#65676B] dark:border-[#3E4042] dark:text-[#B0B3B8]">
          <span className="tabular-nums">
            {item.likesCount > 0 ? `${item.likesCount} إعجاب` : ''}
          </span>
          <button
            type="button"
            onClick={() => setShowComments((v) => !v)}
            className="hover:underline tabular-nums"
          >
            {item.comments.length > 0 ? `${item.comments.length} تعليق` : ''}
          </button>
        </div>
      )}

      {/* Action Bar */}
      <div className="grid grid-cols-3 gap-1 px-2 py-1">
        <button
          type="button"
          onClick={() => onToggleLike(item.id)}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg text-sm font-semibold transition ${
            item.liked
              ? 'text-[#1877F2] hover:bg-[#E7F3FF]/60 dark:hover:bg-[#1877F2]/15'
              : 'text-[#65676B] hover:bg-[#F0F2F5] dark:text-[#B0B3B8] dark:hover:bg-[#3A3B3C]'
          }`}
        >
          <Heart className={`h-4 w-4 ${item.liked ? 'fill-[#1877F2]' : ''}`} />
          <span>أعجبني</span>
        </button>

        <button
          type="button"
          onClick={() => setShowComments((v) => !v)}
          className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg text-sm font-semibold text-[#65676B] transition hover:bg-[#F0F2F5] dark:text-[#B0B3B8] dark:hover:bg-[#3A3B3C]"
        >
          <MessageCircle className="h-4 w-4" />
          <span>تعليق</span>
        </button>

        {item.syncStatus === 'cached' ? (
          <div className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg text-sm font-semibold text-[#1877F2]">
            <CheckCircle2 className="h-4 w-4" />
            <span>متاح أوفلاين</span>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onDownloadNow(item)}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg text-sm font-semibold text-[#1877F2] transition hover:bg-[#E7F3FF]/70 dark:hover:bg-[#1877F2]/15"
          >
            <Download className="h-4 w-4" />
            <span>تنزيل الآن</span>
          </button>
        )}
      </div>

      {/* Offline Comments Drawer */}
      {showComments && (
        <div className="border-t border-[#E4E6EB] bg-[#F7F8FA] px-4 py-3 dark:border-[#3E4042] dark:bg-[#1C1E21]">
          <form onSubmit={handleSubmitComment} className="flex items-center gap-2">
            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="اكتب تعليقاً أو ملاحظة أوفلاين..."
              className="min-h-[40px] flex-1 rounded-full border border-[#CED0D4] bg-white px-4 text-sm text-[#050505] outline-none focus:border-[#1877F2] dark:border-[#3E4042] dark:bg-[#3A3B3C] dark:text-[#E4E6EB]"
            />
            <button
              type="submit"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1877F2] text-white hover:bg-[#166FE5]"
              aria-label="إرسال التعليق"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>

          {item.comments.length > 0 && (
            <ul className="mt-3 space-y-2">
              {item.comments.map((c) => (
                <li
                  key={c.id}
                  className="rounded-xl bg-white px-3 py-2 text-sm dark:bg-[#242526]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#050505] dark:text-[#E4E6EB]">
                      {c.authorName}
                    </span>
                    <span className="text-[11px] text-[#65676B] dark:text-[#B0B3B8]">
                      {formatArabicDate(c.createdAt)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[#050505] dark:text-[#E4E6EB]">{c.text}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </article>
  );
};
