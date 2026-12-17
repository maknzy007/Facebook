import type {
  FacebookProfile,
  OfflineMediaItem,
  SyncLogEntry,
  SyncSettings,
} from '../types/offline';
import {
  formatBytesArabic,
  formatLimitLabel,
  saveMediaBlob,
  upsertItem,
  upsertItems,
} from './offlineDb';

interface SyncApiItem {
  id: string;
  kind: 'reel' | 'post';
  authorName: string;
  authorAvatarUrl: string;
  caption: string;
  createdAt: string;
  mediaUrl: string;
  thumbnailUrl: string;
  mediaType: 'video' | 'image' | 'text';
  durationSec?: number;
  permalinkUrl?: string;
  source: 'facebook';
}

export async function fetchFacebookItemsToQueue(
  existingItems: OfflineMediaItem[],
): Promise<{ profile: FacebookProfile; addedCount: number; allItems: OfflineMediaItem[] }> {
  const resp = await fetch('/api/facebook/sync', { credentials: 'include' });
  const data = (await resp.json()) as {
    profile?: FacebookProfile;
    items?: SyncApiItem[];
    error?: string;
  };
  if (!resp.ok || !data.profile || !data.items) {
    throw new Error(data.error || 'تعذر مزامنة المنشورات والريلز من فيسبوك.');
  }

  const existingMap = new Map(existingItems.map((item) => [item.id, item]));
  const toInsert: OfflineMediaItem[] = [];

  for (const raw of data.items) {
    if (!existingMap.has(raw.id)) {
      const next: OfflineMediaItem = {
        ...raw,
        syncStatus: raw.mediaType === 'text' ? 'cached' : 'queued',
        bytesSize: raw.mediaType === 'text' ? new Blob([raw.caption]).size : 0,
        liked: false,
        likesCount: 0,
        comments: [],
        cachedAt: raw.mediaType === 'text' ? new Date().toISOString() : undefined,
      };
      toInsert.push(next);
      existingMap.set(raw.id, next);
    }
  }

  if (toInsert.length > 0) {
    await upsertItems(toInsert);
  }

  const allItems = Array.from(existingMap.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  return {
    profile: data.profile,
    addedCount: toInsert.length,
    allItems,
  };
}

export async function downloadSingleItemToCache(
  item: OfflineMediaItem,
  settings: SyncSettings,
  currentUsedBytes: number,
  onProgress: (id: string, downloadedBytes: number, totalBytes: number) => void,
): Promise<OfflineMediaItem> {
  if (item.mediaType === 'text' || !item.mediaUrl) {
    const cached: OfflineMediaItem = {
      ...item,
      syncStatus: 'cached',
      bytesSize: new Blob([item.caption]).size,
      cachedAt: new Date().toISOString(),
    };
    await upsertItem(cached);
    return cached;
  }

  const maxItemBytes = settings.maxReelSizeMB * 1024 * 1024;
  const maxTotalBytes = settings.maxTotalCacheMB * 1024 * 1024;
  const proxyUrl = `/api/facebook/proxy-media?url=${encodeURIComponent(item.mediaUrl)}`;

  const controller = new AbortController();
  const resp = await fetch(proxyUrl, {
    credentials: 'include',
    signal: controller.signal,
  });

  if (!resp.ok || !resp.body) {
    const failed: OfflineMediaItem = {
      ...item,
      syncStatus: 'error',
      errorMessage: 'تعذر تحميل الملف من الخادم',
    };
    await upsertItem(failed);
    return failed;
  }

  const contentLengthHeader = resp.headers.get('content-length');
  const expectedBytes = contentLengthHeader ? Number(contentLengthHeader) : 0;

  if (expectedBytes > 0 && expectedBytes > maxItemBytes) {
    controller.abort();
    const skipped: OfflineMediaItem = {
      ...item,
      syncStatus: 'skipped_size',
      bytesSize: expectedBytes,
      errorMessage: `حجم المقطع (${formatBytesArabic(expectedBytes)}) يتجاوز الحد المختار (${formatLimitLabel(settings.maxReelSizeMB)})`,
    };
    await upsertItem(skipped);
    return skipped;
  }

  if (expectedBytes > 0 && currentUsedBytes + expectedBytes > maxTotalBytes) {
    controller.abort();
    const skippedQuota: OfflineMediaItem = {
      ...item,
      syncStatus: 'skipped_size',
      bytesSize: expectedBytes,
      errorMessage: `المساحة الإجمالية المحددة (${formatLimitLabel(settings.maxTotalCacheMB)}) ممتلئة`,
    };
    await upsertItem(skippedQuota);
    return skippedQuota;
  }

  const reader = resp.body.getReader();
  const chunks: BlobPart[] = [];
  let receivedBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      receivedBytes += value.byteLength;
      if (receivedBytes > maxItemBytes) {
        controller.abort();
        const skipped: OfflineMediaItem = {
          ...item,
          syncStatus: 'skipped_size',
          bytesSize: receivedBytes,
          errorMessage: `تم إيقاف التحميل لتجاوز الحد الأقصى (${formatLimitLabel(settings.maxReelSizeMB)})`,
        };
        await upsertItem(skipped);
        return skipped;
      }
      chunks.push(new Uint8Array(value));
      onProgress(item.id, receivedBytes, expectedBytes);
    }
  }

  const mimeType = resp.headers.get('content-type') || (item.mediaType === 'video' ? 'video/mp4' : 'image/jpeg');
  const blob = new Blob(chunks, { type: mimeType });
  await saveMediaBlob(item.id, blob);

  if (item.thumbnailUrl && item.mediaType === 'video') {
    try {
      const thumbResp = await fetch(
        `/api/facebook/proxy-media?url=${encodeURIComponent(item.thumbnailUrl)}`,
        { credentials: 'include' },
      );
      if (thumbResp.ok) {
        const thumbBlob = await thumbResp.blob();
        await saveMediaBlob(`thumb_${item.id}`, thumbBlob);
      }
    } catch {
      // Optional thumbnail caching failure shouldn't fail the main video cache
    }
  }

  const completed: OfflineMediaItem = {
    ...item,
    syncStatus: 'cached',
    bytesSize: blob.size,
    downloadedBytes: blob.size,
    cachedAt: new Date().toISOString(),
    errorMessage: undefined,
  };
  await upsertItem(completed);
  return completed;
}

export async function importLocalFilesToOffline(
  files: FileList | File[],
  authorName: string,
  authorAvatarUrl: string,
): Promise<{ imported: OfflineMediaItem[]; logs: SyncLogEntry[] }> {
  const fileArray = Array.from(files);
  const imported: OfflineMediaItem[] = [];
  const logs: SyncLogEntry[] = [];

  for (const file of fileArray) {
    const isVideo = file.type.startsWith('video/');
    const isImage = file.type.startsWith('image/');
    if (!isVideo && !isImage) continue;

    const id = `local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    await saveMediaBlob(id, file);

    const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
    const item: OfflineMediaItem = {
      id,
      kind: isVideo ? 'reel' : 'post',
      authorName: authorName || 'مكتبتي المحلية',
      authorAvatarUrl,
      caption: cleanName || (isVideo ? 'ريلز محفوظ للمشاهدة أوفلاين' : 'صورة محفوظة أوفلاين'),
      createdAt: new Date().toISOString(),
      mediaUrl: '',
      thumbnailUrl: '',
      mediaType: isVideo ? 'video' : 'image',
      source: 'local',
      syncStatus: 'cached',
      bytesSize: file.size,
      downloadedBytes: file.size,
      liked: false,
      likesCount: 0,
      comments: [],
      cachedAt: new Date().toISOString(),
    };
    await upsertItem(item);
    imported.push(item);
    logs.push({
      id: `log_${id}`,
      timestamp: new Date().toISOString(),
      message: `تم حفظ "${item.caption}" (${formatBytesArabic(file.size)}) في ذاكرة التطبيق أوفلاين.`,
      kind: 'success',
    });
  }

  return { imported, logs };
}

export async function createOfflineTextOrMediaPost(
  caption: string,
  authorName: string,
  authorAvatarUrl: string,
  file?: File | null,
): Promise<OfflineMediaItem> {
  const id = `post_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  let mediaType: 'video' | 'image' | 'text' = 'text';
  let bytesSize = new Blob([caption]).size;

  if (file) {
    if (file.type.startsWith('video/')) mediaType = 'video';
    else if (file.type.startsWith('image/')) mediaType = 'image';
    if (mediaType !== 'text') {
      await saveMediaBlob(id, file);
      bytesSize = file.size;
    }
  }

  const item: OfflineMediaItem = {
    id,
    kind: mediaType === 'video' ? 'reel' : 'post',
    authorName: authorName || 'حسابي',
    authorAvatarUrl,
    caption: caption.trim() || 'منشور محفوظ أوفلاين',
    createdAt: new Date().toISOString(),
    mediaUrl: '',
    thumbnailUrl: '',
    mediaType,
    source: 'local',
    syncStatus: 'cached',
    bytesSize,
    downloadedBytes: bytesSize,
    liked: false,
    likesCount: 0,
    comments: [],
    cachedAt: new Date().toISOString(),
  };

  await upsertItem(item);
  return item;
}
