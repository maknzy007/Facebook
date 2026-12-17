export type MediaItemKind = 'reel' | 'post';
export type MediaFileType = 'video' | 'image' | 'text';
export type SyncStatus = 'queued' | 'downloading' | 'cached' | 'skipped_size' | 'error';

export interface OfflineComment {
  id: string;
  authorName: string;
  text: string;
  createdAt: string;
}

export interface OfflineMediaItem {
  id: string;
  kind: MediaItemKind;
  authorName: string;
  authorAvatarUrl: string;
  caption: string;
  createdAt: string;
  mediaUrl: string;
  thumbnailUrl: string;
  mediaType: MediaFileType;
  durationSec?: number;
  permalinkUrl?: string;
  source: 'facebook' | 'local';
  syncStatus: SyncStatus;
  bytesSize: number;
  downloadedBytes?: number;
  liked: boolean;
  likesCount: number;
  comments: OfflineComment[];
  cachedAt?: string;
  watchedAt?: string;
  errorMessage?: string;
}

export interface FacebookProfile {
  id: string;
  name: string;
  avatarUrl: string;
}

export interface SyncSettings {
  maxReelSizeMB: number; // 100 MB up to 10240 MB (10 GB+)
  maxTotalCacheMB: number; // 500 MB up to 20480 MB (20 GB+)
  autoSyncOnWifiOnly: boolean;
  autoSyncEnabled: boolean;
  syncReels: boolean;
  syncPosts: boolean;
  videoQuality: 'sd' | 'hd' | 'fhd';
  autoCleanupDays: 0 | 7 | 30;
}

export const DEFAULT_SYNC_SETTINGS: SyncSettings = {
  maxReelSizeMB: 1024, // 1 GB default
  maxTotalCacheMB: 5120, // 5 GB default
  autoSyncOnWifiOnly: true,
  autoSyncEnabled: true,
  syncReels: true,
  syncPosts: true,
  videoQuality: 'hd',
  autoCleanupDays: 0,
};

export interface SyncLogEntry {
  id: string;
  timestamp: string;
  message: string;
  kind: 'info' | 'success' | 'warning' | 'error';
}
