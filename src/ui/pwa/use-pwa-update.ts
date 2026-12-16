import { useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

/**
 * Registers the service worker with prompt-on-update behavior (NFR-OFF-03).
 */
export function usePWAUpdate() {
  const [needRefresh, setNeedRefresh] = useState(false);
  const updateFnRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        setNeedRefresh(true);
      },
      onOfflineReady() {
        // Offline precache ready silently; app works offline without cluttering UI.
      },
    });

    updateFnRef.current = updateSW;
  }, []);

  const applyUpdate = async () => {
    if (updateFnRef.current) {
      await updateFnRef.current(true);
    }
    setNeedRefresh(false);
  };

  const dismissUpdate = () => {
    setNeedRefresh(false);
  };

  return {
    needRefresh,
    applyUpdate,
    dismissUpdate,
  };
}
