import { createInitialHouseState } from './rules';
import type { HouseState } from './types';

export const STORAGE_KEY = 'a_casa_simulation_state_v1';

function hydrateResidents(rawResidents: HouseState['residents']): HouseState['residents'] {
  return rawResidents.map((r) => ({
    ...r,
    recentSpeeches: Array.isArray(r.recentSpeeches) ? r.recentSpeeches.slice(-3) : [],
    turnsInSameRoom: typeof r.turnsInSameRoom === 'number' ? r.turnsInSameRoom : 0,
    eliminated: Boolean(r.eliminated),
    eliminatedTurn: typeof r.eliminatedTurn === 'number' ? r.eliminatedTurn : null,
    lockedRoomId: r.lockedRoomId ?? null,
    lockedTurnsRemaining:
      typeof r.lockedTurnsRemaining === 'number' ? r.lockedTurnsRemaining : 0,
  }));
}

export function loadHouseState(): HouseState {
  if (typeof window === 'undefined') return createInitialHouseState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialHouseState();
    const parsed = JSON.parse(raw) as Partial<HouseState>;
    if (
      !parsed ||
      !Array.isArray(parsed.residents) ||
      parsed.residents.length !== 10 ||
      typeof parsed.turn !== 'number'
    ) {
      return createInitialHouseState();
    }
    const fallback = createInitialHouseState();
    return {
      ...fallback,
      ...parsed,
      lastManualEventTurn:
        typeof parsed.lastManualEventTurn === 'number' ? parsed.lastManualEventTurn : 0,
      usedClueIds: Array.isArray(parsed.usedClueIds) ? parsed.usedClueIds : [],
      residents: hydrateResidents(parsed.residents),
      feed: Array.isArray(parsed.feed) ? parsed.feed : fallback.feed,
    };
  } catch {
    return createInitialHouseState();
  }
}

export function saveHouseState(state: HouseState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues silently
  }
}

export function parseImportedSave(jsonText: string): HouseState | null {
  try {
    const parsed = JSON.parse(jsonText) as Partial<HouseState>;
    if (
      !parsed ||
      !Array.isArray(parsed.residents) ||
      parsed.residents.length !== 10 ||
      typeof parsed.turn !== 'number'
    ) {
      return null;
    }
    const base = createInitialHouseState();
    return {
      ...base,
      ...parsed,
      lastManualEventTurn:
        typeof parsed.lastManualEventTurn === 'number' ? parsed.lastManualEventTurn : 0,
      usedClueIds: Array.isArray(parsed.usedClueIds) ? parsed.usedClueIds : [],
      residents: hydrateResidents(parsed.residents),
      feed: Array.isArray(parsed.feed) ? parsed.feed : base.feed,
    };
  } catch {
    return null;
  }
}
