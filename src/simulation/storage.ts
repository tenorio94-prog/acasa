import { createInitialResidents } from './defaultCast';
import { createInitialHouseState } from './rules';
import type { HouseState } from './types';

export const STORAGE_KEY = 'a_casa_simulation_state_v1';

const DEFAULT_GENDER_BY_ID = new Map(
  createInitialResidents().map((r) => [r.id, r.gender]),
);

function hydrateResidents(rawResidents: HouseState['residents']): HouseState['residents'] {
  // Reconstruct elimination order for legacy saves that had eliminatedTurn without eliminatedOrder
  const eliminatedByTurn = [...rawResidents]
    .filter((r) => Boolean(r.eliminated))
    .sort((a, b) => (a.eliminatedTurn ?? 0) - (b.eliminatedTurn ?? 0));
  const legacyOrderMap = new Map<string, number>();
  eliminatedByTurn.forEach((r, idx) => {
    legacyOrderMap.set(r.id, rawResidents.length - idx);
  });

  return rawResidents.map((r) => ({
    ...r,
    gender:
      r.gender === 'f' || r.gender === 'm'
        ? r.gender
        : DEFAULT_GENDER_BY_ID.get(r.id) ?? 'm',
    recentSpeeches: Array.isArray(r.recentSpeeches) ? r.recentSpeeches.slice(-3) : [],
    turnsInSameRoom: typeof r.turnsInSameRoom === 'number' ? r.turnsInSameRoom : 0,
    eliminated: Boolean(r.eliminated),
    eliminatedTurn: typeof r.eliminatedTurn === 'number' ? r.eliminatedTurn : null,
    eliminatedOrder:
      typeof r.eliminatedOrder === 'number'
        ? r.eliminatedOrder
        : r.eliminated
          ? legacyOrderMap.get(r.id) ?? null
          : null,
    lockedRoomId: r.lockedRoomId ?? null,
    lockedTurnsRemaining:
      typeof r.lockedTurnsRemaining === 'number' ? r.lockedTurnsRemaining : 0,
  }));
}

function mergeHydratedState(parsed: Partial<HouseState>): HouseState {
  const fallback = createInitialHouseState();
  return {
    ...fallback,
    ...parsed,
    lastManualEventTurn:
      typeof parsed.lastManualEventTurn === 'number' ? parsed.lastManualEventTurn : 0,
    usedClueIds: Array.isArray(parsed.usedClueIds) ? parsed.usedClueIds : [],
    pairConflictStreaks:
      parsed.pairConflictStreaks && typeof parsed.pairConflictStreaks === 'object'
        ? parsed.pairConflictStreaks
        : {},
    prioritySpotlightIds: Array.isArray(parsed.prioritySpotlightIds)
      ? parsed.prioritySpotlightIds
      : [],
    prioritySpotlightTurn:
      typeof parsed.prioritySpotlightTurn === 'number'
        ? parsed.prioritySpotlightTurn
        : null,
    dayStartAffinities:
      parsed.dayStartAffinities && typeof parsed.dayStartAffinities === 'object'
        ? parsed.dayStartAffinities
        : fallback.dayStartAffinities,
    championId: typeof parsed.championId === 'string' ? parsed.championId : null,
    residents: hydrateResidents(parsed.residents!),
    feed: Array.isArray(parsed.feed) ? parsed.feed : fallback.feed,
  };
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
    return mergeHydratedState(parsed);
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
    return mergeHydratedState(parsed);
  } catch {
    return null;
  }
}
