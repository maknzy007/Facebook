import { useEffect, useState } from 'react';

interface NetworkInformationLike extends EventTarget {
  type?: 'bluetooth' | 'cellular' | 'ethernet' | 'none' | 'wifi' | 'wimax' | 'other' | 'unknown';
  effectiveType?: 'slow-2g' | '2g' | '3g' | '4g';
  saveData?: boolean;
  downlink?: number;
}

export type ConnectionKind = 'wifi' | 'cellular' | 'offline';

export interface NetworkState {
  isOnline: boolean;
  connectionKind: ConnectionKind;
  isWifiReady: boolean;
  effectiveType?: string;
}

function readNetworkState(): NetworkState {
  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
  if (!isOnline) {
    return {
      isOnline: false,
      connectionKind: 'offline',
      isWifiReady: false,
    };
  }

  const nav = navigator as Navigator & {
    connection?: NetworkInformationLike;
    mozConnection?: NetworkInformationLike;
    webkitConnection?: NetworkInformationLike;
  };
  const conn = nav.connection || nav.mozConnection || nav.webkitConnection;

  if (conn?.type === 'cellular') {
    return {
      isOnline: true,
      connectionKind: 'cellular',
      isWifiReady: false,
      effectiveType: conn.effectiveType,
    };
  }

  if (conn?.type === 'wifi' || conn?.type === 'ethernet') {
    return {
      isOnline: true,
      connectionKind: 'wifi',
      isWifiReady: !conn.saveData,
      effectiveType: conn.effectiveType,
    };
  }

  // Desktop and some mobile browsers don't populate conn.type; treat non-saveData online as Wi-Fi compatible
  return {
    isOnline: true,
    connectionKind: 'wifi',
    isWifiReady: !conn?.saveData,
    effectiveType: conn?.effectiveType,
  };
}

export function useNetworkState(): NetworkState {
  const [state, setState] = useState<NetworkState>(() => readNetworkState());

  useEffect(() => {
    const update = () => setState(readNetworkState());

    window.addEventListener('online', update);
    window.addEventListener('offline', update);

    const nav = navigator as Navigator & {
      connection?: NetworkInformationLike;
      mozConnection?: NetworkInformationLike;
      webkitConnection?: NetworkInformationLike;
    };
    const conn = nav.connection || nav.mozConnection || nav.webkitConnection;
    conn?.addEventListener?.('change', update);

    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
      conn?.removeEventListener?.('change', update);
    };
  }, []);

  return state;
}
