import { useEffect, useRef } from 'react';
import { TICK_INTERVAL_MS } from '../engine/simulator';
import { useSimulationStore } from '../store/useSimulationStore';
import { useUiStore } from '../store/useUiStore';

/**
 * Drives the fixed-step 10Hz simulation tick loop while in Simulate mode.
 * Entering Simulate mode automatically starts playback and computes an
 * immediate initial tick; leaving Simulate mode pauses playback so both
 * timers and the packet RAF loop consume zero idle CPU.
 */
export function useSimulationLoop(): void {
  const mode = useUiStore((s) => s.mode);
  const isPlaying = useSimulationStore((s) => s.isPlaying);
  const prevModeRef = useRef(mode);

  useEffect(() => {
    const prevMode = prevModeRef.current;
    prevModeRef.current = mode;

    if (mode === 'simulate' && prevMode !== 'simulate') {
      const sim = useSimulationStore.getState();
      sim.play();
      sim.stepOnce();
      return;
    }

    if (mode === 'design' && prevMode === 'simulate') {
      useSimulationStore.getState().pause();
    }
  }, [mode]);

  useEffect(() => {
    if (mode !== 'simulate' || !isPlaying) {
      return;
    }

    if (useSimulationStore.getState().snapshot === null) {
      useSimulationStore.getState().stepOnce();
    }

    const intervalId = window.setInterval(() => {
      useSimulationStore.getState().stepOnce();
    }, TICK_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [mode, isPlaying]);
}
