import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Film,
  Heart,
  Pause,
  Play,
  Plus,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatBytesArabic } from '../lib/offlineDb';
import type { OfflineMediaItem } from '../types/offline';
import { CachedMedia } from './CachedMedia';

interface ReelsPlayerProps {
  reels: OfflineMediaItem[];
  initialReelId?: string | null;
  onToggleLike: (id: string) => void;
  onImportFiles: (files: FileList) => void;
}

export const ReelsPlayer: React.FC<ReelsPlayerProps> = ({
  reels,
  initialReelId,
  onToggleLike,
  onImportFiles,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [muted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (initialReelId) {
      const idx = reels.findIndex((r) => r.id === initialReelId);
      if (idx >= 0) {
        setActiveIndex(idx);
        setPaused(false);
        setProgress(0);
      }
    }
  }, [initialReelId, reels]);

  useEffect(() => {
    if (activeIndex >= reels.length && reels.length > 0) {
      setActiveIndex(reels.length - 1);
    }
  }, [activeIndex, reels.length]);

  const currentReel = reels[activeIndex];

  const handleTogglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
      setPaused(false);
    } else {
      el.pause();
      setPaused(true);
    }
  };

  const goPrev = () => {
    if (activeIndex > 0) {
      setActiveIndex((i) => i - 1);
      setPaused(false);
      setProgress(0);
    }
  };

  const goNext = () => {
    if (activeIndex < reels.length - 1) {
      setActiveIndex((i) => i + 1);
      setPaused(false);
      setProgress(0);
    }
  };

  if (reels.length === 0) {
    return (
      <div className="mx-auto flex max-w-xl flex-col items-center justify-center rounded-2xl bg-white px-6 py-14 text-center shadow-xs dark:bg-[#242526]">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#E7F3FF] text-[#1877F2] dark:bg-[#1877F2]/20">
          <Film className="h-8 w-8" />
        </div>
        <h2 className="mt-4 text-xl font-bold text-[#050505] dark:text-[#E4E6EB]">
          لا توجد مقاطع ريلز محفوظة حتى الآن
        </h2>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-[#65676B] dark:text-[#B0B3B8]">
          اربط حسابك على فيسبوك لتنزيل مقاطع الريلز تلقائياً عند الاتصال بالواي فاي، أو أضف مقاطع
          فيديو من جهازك لمشاهدتها هنا أوفلاين.
        </p>
        <input
          ref={fileInputRef}
          type="file"
          accept="video/*"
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
          className="mt-6 inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#1877F2] px-6 py-2.5 text-sm font-bold text-white transition hover:bg-[#166FE5]"
        >
          <Plus className="h-4 w-4" />
          <span>إضافة مقاطع ريلز من الجهاز</span>
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col items-center gap-4 lg:flex-row lg:justify-center lg:gap-6">
      {/* Vertical Phone-Ratio Reel Viewport */}
      <div className="relative aspect-[9/16] h-[72vh] max-h-[760px] w-full max-w-[400px] overflow-hidden rounded-2xl bg-black shadow-xl">
        <div className="h-full w-full" onClick={handleTogglePlay}>
          <CachedMedia
            key={currentReel.id}
            item={currentReel}
            mode="reel"
            autoPlay
            muted={muted}
            controls={false}
            videoRef={videoRef}
            onTimeUpdate={(cur, dur) => {
              if (dur > 0) setProgress((cur / dur) * 100);
            }}
          />
        </div>

        {/* Contrast Scrim Bottom */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-black/85 via-black/45 to-transparent" />

        {/* Center Pause Indicator */}
        {paused && (
          <button
            type="button"
            onClick={handleTogglePlay}
            className="absolute inset-0 m-auto flex h-16 w-16 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs"
            aria-label="تشغيل"
          >
            <Play className="h-8 w-8 fill-current" />
          </button>
        )}

        {/* Top Bar Controls */}
        <div className="absolute inset-x-0 top-0 flex items-center justify-between p-3">
          <div className="rounded-lg bg-black/55 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-xs tabular-nums">
            {activeIndex + 1} / {reels.length}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs hover:bg-black/75"
              aria-label={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={handleTogglePlay}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs hover:bg-black/75"
              aria-label={paused ? 'تشغيل' : 'إيقاف مؤقت'}
            >
              {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Bottom Overlay Info + Side Actions */}
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4 text-white">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold">{currentReel.authorName}</p>
            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-white/90">
              {currentReel.caption}
            </p>
            <div className="mt-2 flex items-center gap-2 text-[11px] text-white/80">
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#4599FF]" />
                <span>{currentReel.syncStatus === 'cached' ? 'محفوظ أوفلاين' : 'متصل'}</span>
              </span>
              {currentReel.bytesSize > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {formatBytesArabic(currentReel.bytesSize)}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={() => onToggleLike(currentReel.id)}
              className="flex h-11 w-11 flex-col items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-xs hover:bg-black/70"
              aria-label="أعجبني"
            >
              <Heart
                className={`h-5 w-5 ${currentReel.liked ? 'fill-[#1877F2] text-[#1877F2]' : ''}`}
              />
            </button>
            <span className="text-[11px] font-semibold tabular-nums">
              {currentReel.likesCount}
            </span>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
          <div
            className="h-full bg-[#1877F2] transition-[width] duration-150"
            style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
          />
        </div>
      </div>

      {/* Navigation & Import Rail */}
      <div className="flex flex-row items-center gap-3 lg:flex-col">
        <button
          type="button"
          onClick={goPrev}
          disabled={activeIndex === 0}
          className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#050505] shadow-sm transition hover:bg-[#F0F2F5] disabled:opacity-40 dark:bg-[#242526] dark:text-[#E4E6EB] dark:hover:bg-[#3A3B3C]"
          aria-label="الريلز السابق"
        >
          <ChevronUp className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={goNext}
          disabled={activeIndex >= reels.length - 1}
          className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#050505] shadow-sm transition hover:bg-[#F0F2F5] disabled:opacity-40 dark:bg-[#242526] dark:text-[#E4E6EB] dark:hover:bg-[#3A3B3C]"
          aria-label="الريلز التالي"
        >
          <ChevronDown className="h-5 w-5" />
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="video/*"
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
          className="flex min-h-[44px] items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-bold text-[#1877F2] shadow-sm transition hover:bg-[#E7F3FF] dark:bg-[#242526] dark:hover:bg-[#3A3B3C]"
        >
          <Plus className="h-4 w-4" />
          <span>إضافة ريلز</span>
        </button>
      </div>
    </div>
  );
};
