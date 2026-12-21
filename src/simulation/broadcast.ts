import { ROOMS } from './grid';
import type {
  FeedEntry,
  ResidentActionType,
  ResidentState,
  RoomId,
} from './types';

export interface SceneBeat {
  id: string;
  turn: number;
  roomId: RoomId;
  kind: 'director' | 'house' | 'whisper' | 'speech' | 'action';
  primaryResidentId: string | null;
  secondaryResidentId: string | null;
  speakerName: string;
  speakerColor: string;
  targetName: string | null;
  speech: string;
  secondarySpeech: string;
  action?: ResidentActionType;
  deltaAffinity: number;
}

export interface TurnSummary {
  label: string;
  text: string;
  tone: 'tension' | 'alliance' | 'event' | 'secret' | 'calm';
}

/**
 * Strips honorifics ("Dona", "Seu") and last names to produce a tiny discrete
 * display name for the 3D nameplate pill (e.g. "Dona Neide" -> "Neide").
 */
export function getShortResidentName(nickname: string): string {
  const cleaned = nickname.replace(/^(Dona|Seu)\s+/i, '').trim();
  return cleaned.split(/\s+/)[0] || nickname;
}

function describeActionSummary(
  name: string,
  action: ResidentActionType | undefined,
  roomId: RoomId,
): string {
  const roomName = ROOMS[roomId]?.shortName ?? 'Casa';
  switch (action) {
    case 'comer':
      return `${name} abriu a geladeira para comer na Cozinha.`;
    case 'dormir':
      return `${name} foi descansar no ${roomName}.`;
    case 'sussurrar':
      return `${name} sussurrou algo em segredo.`;
    case 'andar':
      return `${name} caminhou até ${roomName}.`;
    case 'falar':
      return `${name} puxou conversa em ${roomName}.`;
    default:
      return `${name} observou o movimento em ${roomName}.`;
  }
}

/**
 * Organizes the most relevant events and dialogues of a turn into a sequential
 * broadcast queue (1 to 5 beats) for "Modo Diretor (TV)", ensuring at most 2
 * speech bubbles ever appear simultaneously.
 */
export function buildTurnBeats(
  turn: number,
  feed: FeedEntry[],
  residents: ResidentState[],
  priorityResidentIds?: string[],
): SceneBeat[] {
  const turnEntries = feed.filter((entry) => entry.turn === turn);
  if (turnEntries.length === 0) return [];

  const residentMap = new Map(residents.map((r) => [r.id, r]));
  const prioritySet = new Set(priorityResidentIds ?? []);
  const beats: SceneBeat[] = [];
  const consumedEntryIds = new Set<string>();

  // 1. Director announcements, leaks, eliminations & house crisis events first
  for (const entry of turnEntries) {
    if (
      entry.kind === 'director' ||
      entry.kind === 'house' ||
      entry.kind === 'leak' ||
      entry.kind === 'elimination'
    ) {
      consumedEntryIds.add(entry.id);
      const isTurn1Opening = turn === 1 && entry.kind === 'house';
      beats.push({
        id: `beat-${entry.id}`,
        turn,
        roomId: entry.roomId,
        kind:
          entry.kind === 'leak' || entry.kind === 'elimination'
            ? 'director'
            : entry.kind,
        primaryResidentId: null,
        secondaryResidentId: null,
        speakerName:
          entry.kind === 'leak'
            ? 'Vazamento'
            : entry.kind === 'elimination'
              ? 'Eliminação'
              : entry.kind === 'director'
                ? 'Alto-Falante'
                : ROOMS[entry.roomId].shortName,
        speakerColor:
          entry.kind === 'elimination' || entry.kind === 'leak'
            ? '#fb7185'
            : entry.kind === 'director'
              ? '#f59e0b'
              : '#94a3b8',
        targetName: null,
        speech: isTurn1Opening
          ? 'Primeira manhã na casa trancada: porta selada até o aviso final e apenas 8 camas para 10 moradores.'
          : entry.kind === 'elimination' && entry.speech
            ? `${entry.eventText ?? ''} “${entry.speech}”`
            : entry.eventText ?? '',
        secondarySpeech: '',
        deltaAffinity: entry.deltaAffinity ?? 0,
      });
    }
  }

  // 2. Score resident entries by dramatic weight (+ massive boost for Leak/Lock priority reactions)
  const residentEntries = turnEntries.filter(
    (e): e is FeedEntry & { residentId: string } =>
      e.kind === 'resident' && Boolean(e.residentId),
  );

  const scoreEntry = (e: FeedEntry): number => {
    let score = 0;
    const absDelta = Math.abs(e.deltaAffinity ?? 0);
    if (e.residentId && prioritySet.has(e.residentId)) score += 220;
    if (e.targetId && prioritySet.has(e.targetId)) score += 90;
    if (e.action === 'sussurrar') score += 32;
    if (absDelta >= 4) score += 28 + absDelta * 2;
    else if (absDelta > 0) score += 14 + absDelta;
    if (e.speech && e.speech.trim().length > 0) score += 20;
    if (e.action === 'comer' || e.action === 'dormir') score += 10;
    if (e.action === 'andar' && !e.speech) score -= 12;
    return score;
  };

  const ranked = [...residentEntries].sort((a, b) => scoreEntry(b) - scoreEntry(a));

  for (const entry of ranked) {
    if (beats.length >= 5) break;
    if (consumedEntryIds.has(entry.id)) continue;

    // Skip silent walk/idle entries if we already have at least 2 lively beats
    const hasSpeech = Boolean(entry.speech && entry.speech.trim().length > 0);
    if (
      !hasSpeech &&
      entry.action === 'andar' &&
      beats.length >= 2 &&
      !prioritySet.has(entry.residentId)
    ) {
      continue;
    }

    consumedEntryIds.add(entry.id);
    const speaker = residentMap.get(entry.residentId);
    const speakerShort = getShortResidentName(
      entry.residentName ?? speaker?.nickname ?? entry.residentId,
    );

    const kind: SceneBeat['kind'] =
      entry.action === 'sussurrar'
        ? 'whisper'
        : hasSpeech
          ? 'speech'
          : 'action';

    beats.push({
      id: `beat-${entry.id}`,
      turn,
      roomId: entry.roomId,
      kind,
      primaryResidentId: entry.residentId,
      secondaryResidentId: entry.targetId ?? null,
      speakerName: speakerShort,
      speakerColor:
        entry.residentColor ?? speaker?.appearance.shirtColor ?? '#e59a3c',
      targetName: entry.targetName ? getShortResidentName(entry.targetName) : null,
      speech: hasSpeech
        ? entry.speech!.trim()
        : describeActionSummary(speakerShort, entry.action, entry.roomId),
      secondarySpeech: '',
      action: entry.action,
      deltaAffinity: entry.deltaAffinity ?? 0,
    });
  }

  // If priority residents exist and no same-turn Leak/Elimination occupies Scene 1, hoist their reaction to Scene 1!
  if (prioritySet.size > 0 && beats.length > 1) {
    const firstPriorityIdx = beats.findIndex(
      (b) => b.primaryResidentId && prioritySet.has(b.primaryResidentId),
    );
    const firstIsCriticalAlert =
      beats[0].speakerName === 'Vazamento' || beats[0].speakerName === 'Eliminação';
    if (firstPriorityIdx > 0 && !firstIsCriticalAlert) {
      const [priorityBeat] = beats.splice(firstPriorityIdx, 1);
      beats.unshift(priorityBeat);
    }
  }

  return beats.slice(0, 5);
}

/**
 * Finds the most dramatic beat index in the current turn for the "Drama" jump button.
 */
export function findHottestBeatIndex(beats: SceneBeat[]): number {
  if (beats.length <= 1) return 0;
  let bestIdx = 0;
  let bestScore = -Infinity;

  beats.forEach((beat, idx) => {
    let score = 0;
    if (beat.speakerName === 'Eliminação') score += 130;
    else if (beat.speakerName === 'Vazamento') score += 115;
    else if (beat.kind === 'whisper') score += 34;
    else if (beat.kind === 'director') score += 42;
    else if (beat.kind === 'house' && beat.turn > 1) score += 38;

    const absDelta = Math.abs(beat.deltaAffinity);
    score += absDelta * 6;
    if (beat.deltaAffinity < 0) score += 26; // Favor confrontations ("barraco") over mild chatter or friendly whispers

    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  });

  return bestIdx;
}

/**
 * Generates a concise 1-line turn highlight locally from affinity deltas,
 * whispers, and house/director events (zero extra API calls).
 */
export function buildTurnSummary(turn: number, feed: FeedEntry[]): TurnSummary {
  const turnEntries = feed.filter((e) => e.turn === turn);
  if (turnEntries.length === 0) {
    return {
      label: 'Ao Vivo',
      text: 'A casa acompanha o ritmo dos moradores.',
      tone: 'calm',
    };
  }

  // 0. Elimination or Loudspeaker Leak takes top dramatic spotlight
  const elimEvent = turnEntries.find((e) => e.kind === 'elimination');
  if (elimEvent && elimEvent.eventText) {
    return {
      label: 'Eliminação',
      text: elimEvent.eventText,
      tone: 'tension',
    };
  }

  const leakEvent = turnEntries.find((e) => e.kind === 'leak');
  if (leakEvent) {
    return {
      label: 'Vazamento',
      text: leakEvent.leakAnonymous
        ? 'Fala anônima exposta no alto-falante'
        : `Fala de ${getShortResidentName(leakEvent.leakSourceName ?? '')} vazada na casa`,
      tone: 'tension',
    };
  }

  // 1. Director announcement takes top narrative spotlight
  const directorEvent = turnEntries.find((e) => e.kind === 'director');
  if (directorEvent && directorEvent.eventText) {
    const clean = directorEvent.eventText.split('—')[0]?.trim() || directorEvent.eventText;
    return {
      label: 'Aviso',
      text: clean,
      tone: 'event',
    };
  }

  // 2. House crisis (bed conflict / empty fridge)
  const houseCrisis = turnEntries.find(
    (e) =>
      e.kind === 'house' &&
      turn > 1 &&
      Boolean(e.eventText),
  );
  if (houseCrisis && houseCrisis.eventText) {
    return {
      label: 'Crise',
      text: houseCrisis.eventText,
      tone: 'tension',
    };
  }

  // 3. Strongest affinity tension or alliance
  let strongestNeg: FeedEntry | null = null;
  let strongestPos: FeedEntry | null = null;

  for (const e of turnEntries) {
    if (e.kind !== 'resident' || !e.targetName || !e.deltaAffinity) continue;
    if (
      e.deltaAffinity < 0 &&
      (!strongestNeg || e.deltaAffinity < (strongestNeg.deltaAffinity ?? 0))
    ) {
      strongestNeg = e;
    }
    if (
      e.deltaAffinity > 0 &&
      (!strongestPos || e.deltaAffinity > (strongestPos.deltaAffinity ?? 0))
    ) {
      strongestPos = e;
    }
  }

  if (
    strongestNeg &&
    Math.abs(strongestNeg.deltaAffinity ?? 0) >= Math.abs(strongestPos?.deltaAffinity ?? 0)
  ) {
    const a = getShortResidentName(strongestNeg.residentName ?? '');
    const b = getShortResidentName(strongestNeg.targetName ?? '');
    return {
      label: 'Tensão',
      text: `${a} × ${b} (${strongestNeg.deltaAffinity})`,
      tone: 'tension',
    };
  }

  if (strongestPos) {
    const a = getShortResidentName(strongestPos.residentName ?? '');
    const b = getShortResidentName(strongestPos.targetName ?? '');
    return {
      label: 'Aliança',
      text: `${a} × ${b} (+${strongestPos.deltaAffinity})`,
      tone: 'alliance',
    };
  }

  // 4. Secret whisper
  const whisper = turnEntries.find(
    (e) => e.kind === 'resident' && e.action === 'sussurrar',
  );
  if (whisper) {
    const a = getShortResidentName(whisper.residentName ?? '');
    const b = whisper.targetName ? getShortResidentName(whisper.targetName) : '';
    return {
      label: 'Segredo',
      text: b
        ? `${a} sussurrou para ${b} (${ROOMS[whisper.roomId].shortName})`
        : `${a} cochichou (${ROOMS[whisper.roomId].shortName})`,
      tone: 'secret',
    };
  }

  // 5. Turn 1 opening or calm turn
  const houseNote = turnEntries.find((e) => e.kind === 'house');
  if (houseNote && turn === 1) {
    return {
      label: 'Início',
      text: '10 moradores · 8 camas · 18 porções',
      tone: 'calm',
    };
  }

  const speechCount = turnEntries.filter(
    (e) => e.kind === 'resident' && Boolean(e.speech),
  ).length;
  return {
    label: 'Clima',
    text:
      speechCount > 0
        ? `${speechCount} conversas espalhadas pela casa`
        : 'Movimentação silenciosa pelos cômodos',
    tone: 'calm',
  };
}
