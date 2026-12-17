import React, { useEffect, useState } from 'react';
import { Film, Image as ImageIcon, WifiOff } from 'lucide-react';
import { getMediaBlob } from '../lib/offlineDb';
import type { OfflineMediaItem } from '../types/offline';

interface CachedMediaProps {
  item: OfflineMediaItem;
  mode: 'feed' | 'reel';
  autoPlay?: boolean;
  muted?: boolean;
  controls?: boolean;
  videoRef?: React.RefObject<HTMLVideoElement | null>;
  onVideoEnded?: () => void;
  onTimeUpdate?: (currentTime: number, duration: number) => void;
}

export const CachedMedia: React.FC<CachedMediaProps> = ({
  item,
  mode,
  autoPlay = false,
  muted = true,
  controls = true,
  videoRef,
  onVideoEnded,
  onTimeUpdate,
}) => {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    let active = true;
    let createdMain: string | null = null;
    let createdThumb: string | null = null;

    async function loadFromDb() {
      if (item.syncStatus === 'cached') {
        const blob = await getMediaBlob(item.id);
        if (blob && active) {
          createdMain = URL.createObjectURL(blob);
          setObjectUrl(createdMain);
        }
      }
      const thumbBlob = await getMediaBlob(`thumb_${item.id}`);
      if (thumbBlob && active) {
        createdThumb = URL.createObjectURL(thumbBlob);
        setThumbUrl(createdThumb);
      }
    }

    loadFromDb();

    return () => {
      active = false;
      if (createdMain) URL.revokeObjectURL(createdMain);
      if (createdThumb) URL.revokeObjectURL(createdThumb);
    };
  }, [item.id, item.syncStatus]);

  if (item.mediaType === 'text') {
    return null;
  }

  const effectiveSrc = objectUrl || (navigator.onLine ? item.mediaUrl : null);
  const effectivePoster = thumbUrl || (navigator.onLine ? item.thumbnailUrl : undefined);

  if (item.mediaType === 'video') {
    if (!effectiveSrc) {
      return (
        <div
          className={`flex flex-col items-center justify-center gap-2 bg-[#1C1E21] text-white ${
            mode === 'reel' ? 'h-full w-full' : 'aspect-video w-full'
          }`}
        >
          {effectivePoster && !imgError ? (
            <img
              src={effectivePoster}
              alt={item.caption}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="h-full w-full object-cover opacity-50"
            />
          ) : (
            <Film className="h-10 w-10 text-[#B0B3B8]" />
          )}
          <div className="absolute flex flex-col items-center gap-1 rounded-xl bg-black/75 px-4 py-3 text-center">
            <WifiOff className="h-5 w-5 text-[#E4E6EB]" />
            <span className="text-xs font-semibold text-[#E4E6EB]">
              {item.syncStatus === 'skipped_size'
                ? 'تم تخطي المقطع لتجاوز حد المساحة'
                : 'بانتظار التحميل على الواي فاي'}
            </span>
          </div>
        </div>
      );
    }

    return (
      <video
        ref={videoRef}
        src={effectiveSrc}
        poster={effectivePoster}
        controls={controls}
        autoPlay={autoPlay}
        loop={mode === 'reel'}
        muted={muted}
        playsInline
        preload="metadata"
        onEnded={onVideoEnded}
        onTimeUpdate={(e) => {
          if (onTimeUpdate) {
            onTimeUpdate(e.currentTarget.currentTime, e.currentTarget.duration || 0);
          }
        }}
        className={
          mode === 'reel'
            ? 'h-full w-full object-cover'
            : 'max-h-[520px] w-full bg-black object-contain'
        }
      />
    );
  }

  // Image post
  if (!effectiveSrc || imgError) {
    return (
      <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 bg-[#E4E6EB] text-[#65676B] dark:bg-[#3A3B3C] dark:text-[#B0B3B8]">
        <ImageIcon className="h-8 w-8" />
        <span className="text-xs font-medium">
          {item.syncStatus === 'cached' ? 'صورة محفوظة' : 'في انتظار المزامنة بالواي فاي'}
        </span>
      </div>
    );
  }

  return (
    <img
      src={effectiveSrc}
      alt={item.caption}
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className="max-h-[540px] w-full bg-[#F0F2F5] object-cover dark:bg-[#18191A]"
    />
  );
};
