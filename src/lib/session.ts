import { useProjectStore } from '@/stores/useProjectStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useHUDStore } from '@/stores/useHUDStore';

let activeSessionId = 0;

/**
 * Returns the current monotonic session identifier.
 */
export function getCurrentSessionId(): number {
  return activeSessionId;
}

/**
 * Validates if the given session token is still active/current.
 */
export function isSessionActive(sessionId: number): boolean {
  return sessionId === activeSessionId;
}

/**
 * Canonical, centralized session reset operation.
 * 
 * Clears all project-scoped stores (Project, Telemetry, Playback, HUD),
 * revokes transient object/blob URLs, removes persistent localStorage items,
 * and increments the monotonic session token to cancel in-flight async operations.
 */
export function resetProjectSession(): number {
  activeSessionId += 1;

  // 1. Reset project store (also revokes active videoUrl blob if any)
  useProjectStore.getState().reset();

  // 2. Reset telemetry store
  useTelemetryStore.getState().clear();

  // 3. Reset playback store
  usePlaybackStore.getState().reset();

  // 4. Reset HUD store
  useHUDStore.getState().reset();

  // 5. Clean localStorage
  try {
    localStorage.removeItem('hud-storage');
    localStorage.removeItem('playback-storage');
  } catch {
    // Ignore storage errors in non-browser/restricted environments
  }

  return activeSessionId;
}
