import { useEffect, useRef, useState } from 'react';
import { DESKTOP_BREAKPOINT_PX, useUiStore } from '../store/useUiStore';

export interface ViewportGuardState {
  isNarrowViewport: boolean;
  showBanner: boolean;
  dismissBanner: () => void;
}

/**
 * Returns true when a viewport width is narrower than the 1024px desktop target.
 */
export function isNarrowViewportWidth(width: number): boolean {
  return width > 0 && width < DESKTOP_BREAKPOINT_PX;
}

function readIsNarrowViewport(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  return isNarrowViewportWidth(window.innerWidth);
}

/**
 * Tracks whether the viewport is narrower than the desktop breakpoint,
 * collapses the sidebar on initial narrow mount or desktop-to-narrow resize,
 * and exposes dismissible banner state.
 */
export function useViewportGuard(): ViewportGuardState {
  const [isNarrowViewport, setIsNarrowViewport] = useState<boolean>(readIsNarrowViewport);
  const viewportBannerDismissed = useUiStore((s) => s.viewportBannerDismissed);
  const dismissViewportBanner = useUiStore((s) => s.dismissViewportBanner);
  const wasNarrowRef = useRef<boolean>(isNarrowViewport);

  useEffect(() => {
    const currentlyNarrow = readIsNarrowViewport();
    wasNarrowRef.current = currentlyNarrow;
    setIsNarrowViewport(currentlyNarrow);

    if (currentlyNarrow) {
      useUiStore.getState().setSidebarOpen(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const handleResize = () => {
      const nextNarrow = isNarrowViewportWidth(window.innerWidth);
      const prevNarrow = wasNarrowRef.current;
      wasNarrowRef.current = nextNarrow;
      setIsNarrowViewport(nextNarrow);

      if (nextNarrow && !prevNarrow) {
        useUiStore.getState().setSidebarOpen(false);
      }
    };

    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return {
    isNarrowViewport,
    showBanner: isNarrowViewport && !viewportBannerDismissed,
    dismissBanner: dismissViewportBanner,
  };
}
