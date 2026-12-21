import { createInitialResidents } from './defaultCast';
import { BEDS, FURNITURE, getRoomAt, getRoomWalkableTiles, ROOMS } from './grid';
import {
  euclideanDistance,
  findNearestWalkableTile,
  findPathAStar,
  manhattanDistance,
} from './pathfinding';
import type {
  DayPhase,
  DayRecapScene,
  DayRecapSummary,
  DirectorEvent,
  FeedEntry,
  GridPoint,
  HouseState,
  ResidentActionType,
  ResidentGender,
  ResidentState,
  ResidentTurnDecision,
  RoomId,
  VoteBallot,
  VoteSessionResult,
} from './types';

export const TURNS_PER_PHASE = 4;
export const MAX_SHORT_MEMORY = 8;
export const MAX_FEED_ENTRIES = 160;
export const INITIAL_FOOD_STOCK = 18;
export const PERCEPTION_RADIUS = 4;

const VALID_ACTIONS: ResidentActionType[] = [
  'andar',
  'falar',
  'interagir',
  'dormir',
  'comer',
  'sussurrar',
];

const FORBIDDEN_META_PATTERNS = [
  /\bintelig[eê]ncia artificial\b/gi,
  /\bsimula[cç][aã]o\b/gi,
  /\bprompts?\b/gi,
  /\bturnos?\b/gi,
  /\bmodelos?(?:\s+de\s+linguagem)?\b/gi,
  /\bsistemas?\b/gi,
  /\bc[óo]digos?\b/gi,
  /\balgoritmos?\b/gi,
  /\bnpcs?\b/gi,
  /\b(?:sou uma?|como uma?)\s+ia\b/gi,
];

export function getEliminatedWord(gender?: ResidentGender): 'eliminada' | 'eliminado' {
  return gender === 'f' ? 'eliminada' : 'eliminado';
}

export function getLockedWord(gender?: ResidentGender): 'trancada' | 'trancado' {
  return gender === 'f' ? 'trancada' : 'trancado';
}

export function getPairKey(idA: string, idB: string): string {
  return idA < idB ? `${idA}::${idB}` : `${idB}::${idA}`;
}

export function computeDayStartAffinities(
  residents: ResidentState[],
): Record<string, number> {
  const active = getActiveResidents(residents);
  const map: Record<string, number> = {};
  for (const r of active) {
    map[r.id] = getAverageReceivedAffinity(r.id, active);
  }
  return map;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function sanitizeInWorldText(raw: unknown, maxLen = 180): string {
  if (typeof raw !== 'string') return '';
  let text = raw.replace(/\s+/g, ' ').trim();
  for (const pattern of FORBIDDEN_META_PATTERNS) {
    text = text.replace(pattern, 'aqui na casa');
  }
  if (text.length > maxLen) {
    text = text.slice(0, maxLen - 1).trimEnd() + '…';
  }
  return text;
}

export function getPhaseFromTurn(turn: number): {
  day: number;
  phase: DayPhase;
  clockLabel: string;
} {
  const safeTurn = Math.max(1, turn);
  const phaseBlock = Math.floor((safeTurn - 1) / TURNS_PER_PHASE);
  const day = Math.floor(phaseBlock / 3) + 1;
  const phaseIndex = phaseBlock % 3;
  const stepInPhase = (safeTurn - 1) % TURNS_PER_PHASE;

  if (phaseIndex === 0) {
    const hour = 8 + stepInPhase;
    return {
      day,
      phase: 'manha',
      clockLabel: `${String(hour).padStart(2, '0')}:00`,
    };
  }
  if (phaseIndex === 1) {
    const hour = 14 + stepInPhase;
    return {
      day,
      phase: 'tarde',
      clockLabel: `${String(hour).padStart(2, '0')}:30`,
    };
  }
  const hour = 20 + stepInPhase;
  return {
    day,
    phase: 'noite',
    clockLabel: `${String(hour).padStart(2, '0')}:15`,
  };
}

export function getPhaseLabel(phase: DayPhase): string {
  if (phase === 'manha') return 'Manhã';
  if (phase === 'tarde') return 'Tarde';
  return 'Noite';
}

export function createInitialHouseState(): HouseState {
  const residents = createInitialResidents();
  const initialFeed: FeedEntry[] = [
    {
      id: 'init-1',
      turn: 1,
      day: 1,
      phase: 'manha',
      timestamp: '08:00',
      kind: 'house',
      roomId: 'sala_estar',
      eventText:
        'Primeira manhã na casa fechada após o acordo misterioso. A porta externa só abre quando o alto-falante da Sala do Aviso anunciar o fim — e ninguém explicou por que há apenas 8 camas para 10 pessoas nem quem escuta do outro lado.',
    },
  ];
  return {
    turn: 1,
    day: 1,
    phase: 'manha',
    foodStock: INITIAL_FOOD_STOCK,
    powerOutageTurns: 0,
    activeAnnouncement: null,
    lastManualEventTurn: 0,
    usedClueIds: [],
    pairConflictStreaks: {},
    prioritySpotlightIds: [],
    prioritySpotlightTurn: null,
    dayStartAffinities: computeDayStartAffinities(residents),
    championId: null,
    residents,
    feed: initialFeed,
    apiCallCount: 0,
    mode: 'batch',
    model: 'gemini-3.5-flash-lite',
    hybridDelayMs: 900,
  };
}

export function getActiveResidents(residents: ResidentState[]): ResidentState[] {
  return residents.filter((r) => !r.eliminated);
}

/**
 * Spatial perception rule:
 * - Closed/private rooms (Quarto A, Quarto B, Banheiro, Sala do Aviso) isolate speech
 *   so ONLY people inside the same room hear it.
 * - Open areas (Corredor, Cozinha, Sala de Estar, Quintal) allow perceiving anyone in
 *   the same room OR within PERCEPTION_RADIUS (4 tiles) who is also in an open area.
 * - Whispers ("sussurrar") are only perceived by the intended target if in the same room
 *   or within 2 tiles.
 */
export function canPerceive(
  listener: Pick<ResidentState, 'id' | 'roomId' | 'position'>,
  speaker: Pick<ResidentState, 'id' | 'roomId' | 'position'>,
  action: ResidentActionType = 'falar',
  targetId: string | null = null,
): boolean {
  if (listener.id === speaker.id) return false;

  const sameRoom = listener.roomId === speaker.roomId;
  const dist = euclideanDistance(listener.position, speaker.position);

  if (action === 'sussurrar') {
    if (listener.id !== targetId) return false;
    return sameRoom || dist <= 2.2;
  }

  const speakerRoomPrivate = ROOMS[speaker.roomId].isPrivate;
  const listenerRoomPrivate = ROOMS[listener.roomId].isPrivate;

  if (speakerRoomPrivate || listenerRoomPrivate) {
    return sameRoom;
  }

  return sameRoom || dist <= PERCEPTION_RADIUS;
}

export function getPerceivedNeighbors(
  resident: ResidentState,
  allResidents: ResidentState[],
): ResidentState[] {
  if (resident.eliminated) return [];
  return allResidents.filter(
    (other) => !other.eliminated && canPerceive(resident, other, 'falar'),
  );
}

export function buildResidentPerceptionSummary(
  resident: ResidentState,
  allResidents: ResidentState[],
  house: Pick<
    HouseState,
    'day' | 'phase' | 'foodStock' | 'powerOutageTurns' | 'activeAnnouncement'
  > & { pairConflictStreaks?: Record<string, number> },
) {
  const activeResidents = getActiveResidents(allResidents);
  const eliminatedNames = allResidents
    .filter((r) => r.eliminated)
    .map((r) => r.nickname);

  const streaks = house.pairConflictStreaks ?? {};
  const saturatedConflicts = activeResidents
    .filter((other) => other.id !== resident.id)
    .filter((other) => (streaks[getPairKey(resident.id, other.id)] ?? 0) >= 2)
    .map(
      (other) =>
        `Conflito com ${other.nickname} já discutido por 2+ momentos seguidos — assunto saturado: mude de tática, resolva ou mude de alvo.`,
    );

  const nearby = getPerceivedNeighbors(resident, activeResidents).map((other) => ({
    id: other.id,
    nome: other.nickname,
    comodo: ROOMS[other.roomId].name,
    posicao: other.position,
    acao_atual: other.currentAction,
    ultima_fala:
      other.currentSpeech &&
      canPerceive(resident, other, other.currentAction, other.lastTargetId)
        ? other.currentSpeech
        : '',
    afinidade_com_voce: resident.affinities[other.id] ?? 0,
  }));

  const occupiedBedIds = new Set(
    activeResidents
      .filter((r) => r.occupyingBedId)
      .map((r) => r.occupyingBedId as string),
  );
  const freeBedsCount = BEDS.length - occupiedBedIds.size;

  const recentSpeeches = (resident.recentSpeeches ?? []).slice(-3);
  const turnsInSameRoom = resident.turnsInSameRoom ?? 0;
  const isLocked =
    Boolean(resident.lockedRoomId) && (resident.lockedTurnsRemaining ?? 0) > 0;
  const lockedWord = getLockedWord(resident.gender);

  return {
    id: resident.id,
    nome: resident.name,
    apelido: resident.nickname,
    idade: resident.age,
    profissao: resident.profession,
    personalidade: resident.personality,
    jeito_de_falar: resident.speakingStyle,
    fatos_visiveis_ao_morador: {
      posicao_atual: resident.position,
      comodo_atual: ROOMS[resident.roomId].name,
      turnos_seguidos_no_mesmo_comodo: turnsInSameRoom,
      trancado_no_comodo: isLocked
        ? `Você está ${lockedWord} em ${ROOMS[resident.lockedRoomId!].name} por mais ${resident.lockedTurnsRemaining} momento(s) — NÃO pode sair daqui agora; converse ou confronte quem está com você.`
        : null,
      incentivo_circulacao:
        !isLocked && turnsInSameRoom >= 2
          ? 'Você já ficou tempo demais neste cômodo. Mova-se para OUTRO cômodo da casa agora e interaja com pessoas diferentes.'
          : null,
      estado: {
        energia: Math.round(resident.energy),
        fome: Math.round(resident.hunger),
        humor: Math.round(resident.mood),
        dormindo_na_cama: resident.occupyingBedId,
      },
      afinidades: resident.affinities,
      falas_ja_ditas_proibido_repetir: recentSpeeches,
      conflitos_saturados_mude_assunto: saturatedConflicts,
      memoria_recente: resident.shortMemory.slice(-MAX_SHORT_MEMORY),
      memoria_longa: resident.longMemory,
      pessoas_visiveis_ou_audiveis: nearby,
      situacao_casa: {
        dia: house.day,
        periodo: getPhaseLabel(house.phase),
        moradores_na_casa: activeResidents.length,
        moradores_eliminados: eliminatedNames,
        comida_na_geladeira: house.foodStock,
        camas_livres: freeBedsCount,
        total_camas: BEDS.length,
        sem_energia: house.powerOutageTurns > 0,
        aviso_recente_alto_falante: house.activeAnnouncement
          ? `${house.activeAnnouncement.title}: ${house.activeAnnouncement.message}`
          : null,
      },
    },
    segredo_privado_somente_dele: {
      objetivo_secreto: resident.secretGoal,
      segredo_ou_gatilho: resident.secretFear,
      instrucoes_extras: resident.customInstructions,
    },
  };
}

/**
 * Validates and normalizes raw decisions returned by Gemini (or offline script),
 * guaranteeing valid actions, in-bounds walkable tiles, clamped affinity deltas,
 * and sanitized in-world Portuguese text.
 */
export function validateAndNormalizeDecisions(
  rawDecisions: unknown,
  residents: ResidentState[],
): ResidentTurnDecision[] {
  const list = Array.isArray(rawDecisions) ? rawDecisions : [];
  const activeResidents = getActiveResidents(residents);
  const activeResidentIds = new Set(activeResidents.map((r) => r.id));
  const decisionById = new Map<string, Record<string, unknown>>();

  for (const item of list) {
    if (item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string') {
      const id = (item as { id: string }).id;
      if (activeResidentIds.has(id)) {
        decisionById.set(id, item as Record<string, unknown>);
      }
    }
  }

  return activeResidents.map((resident) => {
    const raw = decisionById.get(resident.id);
    const lockedRoom =
      resident.lockedTurnsRemaining > 0 && resident.lockedRoomId
        ? resident.lockedRoomId
        : null;

    if (!raw) {
      return {
        id: resident.id,
        acao: 'interagir',
        destino: { ...resident.position },
        fala: '',
        pensamento_interno: 'Estou observando o movimento ao meu redor.',
        alvo_id: null,
        delta_afinidade: 0,
        resumo_memoria: resident.longMemory,
      };
    }

    const rawAction = String(raw.acao ?? 'interagir').toLowerCase() as ResidentActionType;
    let acao: ResidentActionType = VALID_ACTIONS.includes(rawAction)
      ? rawAction
      : 'interagir';
    if (lockedRoom && (acao === 'comer' || (acao === 'dormir' && lockedRoom !== 'quarto_a'))) {
      acao = 'falar';
    }

    let rawDest: GridPoint = { ...resident.position };
    if (
      raw.destino &&
      typeof raw.destino === 'object' &&
      typeof (raw.destino as { x?: unknown }).x === 'number' &&
      typeof (raw.destino as { z?: unknown }).z === 'number' &&
      Number.isFinite((raw.destino as { x: number }).x) &&
      Number.isFinite((raw.destino as { z: number }).z)
    ) {
      rawDest = {
        x: Math.round((raw.destino as { x: number }).x),
        z: Math.round((raw.destino as { z: number }).z),
      };
    }

    let safeDestino = findNearestWalkableTile(rawDest);
    if (lockedRoom && getRoomAt(safeDestino.x, safeDestino.z) !== lockedRoom) {
      const lockedTiles = getRoomWalkableTiles(lockedRoom);
      safeDestino =
        lockedTiles.find(
          (t) => t.x === resident.position.x && t.z === resident.position.z,
        ) ??
        lockedTiles[0] ??
        safeDestino;
    }

    const rawTarget =
      typeof raw.alvo_id === 'string' &&
      activeResidentIds.has(raw.alvo_id) &&
      raw.alvo_id !== resident.id
        ? raw.alvo_id
        : null;

    const rawDelta =
      typeof raw.delta_afinidade === 'number' && Number.isFinite(raw.delta_afinidade)
        ? Math.round(clamp(raw.delta_afinidade, -15, 15))
        : 0;

    return {
      id: resident.id,
      acao,
      destino: safeDestino,
      fala: sanitizeInWorldText(raw.fala ?? '', 170),
      pensamento_interno:
        sanitizeInWorldText(raw.pensamento_interno ?? '', 210) ||
        'Pensando no que fazer agora.',
      alvo_id: rawTarget,
      delta_afinidade: rawDelta,
      resumo_memoria:
        sanitizeInWorldText(raw.resumo_memoria ?? '', 240) || resident.longMemory,
    };
  });
}

function appendShortMemory(memories: string[], line: string): string[] {
  const clean = line.trim();
  if (!clean) return memories.slice(-MAX_SHORT_MEMORY);
  const next = [...memories, clean];
  return next.slice(-MAX_SHORT_MEMORY);
}

/**
 * Picks up to `limit` residents for Hybrid focus mode based on social tension,
 * urgent needs, proximity to active announcement, and recent interactions.
 */
export function selectSpotlightResidents(
  residents: ResidentState[],
  turn: number,
  limit = 3,
): string[] {
  const active = getActiveResidents(residents);
  const scored = active.map((r, idx) => {
    let score = 0;
    if (r.lockedTurnsRemaining > 0) score += 30;
    if (r.hunger >= 60) score += 24;
    if (r.energy <= 38) score += 22;
    if (r.mood <= 45) score += 18;
    const nearbyCount = getPerceivedNeighbors(r, active).length;
    score += nearbyCount * 8;
    score += ((idx + turn * 3) % Math.max(1, active.length)) * 2.5;
    return { id: r.id, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.id);
}

/**
 * Generates deterministic, flavorful in-character Portuguese decisions for
 * Offline Demo Mode and non-spotlight residents in Hybrid Mode.
 */
export function generateOfflineDecisions(
  house: HouseState,
  subsetIds?: Set<string>,
): ResidentTurnDecision[] {
  const activeResidents = getActiveResidents(house.residents);
  const fridgeTile = FURNITURE.find((f) => f.id === 'fridge')!.interactTile;
  const speakerTile = FURNITURE.find((f) => f.id === 'speaker_pedestal')!.interactTile;
  const occupiedBeds = new Set(
    activeResidents.filter((r) => r.occupyingBedId).map((r) => r.occupyingBedId!),
  );

  const decisions: ResidentTurnDecision[] = [];

  for (let idx = 0; idx < activeResidents.length; idx++) {
    const r = activeResidents[idx];
    if (subsetIds && !subsetIds.has(r.id)) continue;

    const seed = house.turn * 31 + idx * 17;
    const neighbors = getPerceivedNeighbors(r, activeResidents);
    const streaks = house.pairConflictStreaks ?? {};
    // Conflict Cooldown: prefer non-saturated neighbors so pairs don't loop the same argument endlessly
    const nonSaturatedNeighbors = neighbors.filter(
      (n) => (streaks[getPairKey(r.id, n.id)] ?? 0) < 2,
    );
    const neighborPool =
      nonSaturatedNeighbors.length > 0 ? nonSaturatedNeighbors : neighbors;
    const closestNeighbor =
      neighborPool[seed % Math.max(1, neighborPool.length)] ?? null;
    const isNeighborSaturated = Boolean(
      closestNeighbor &&
        (streaks[getPairKey(r.id, closestNeighbor.id)] ?? 0) >= 2,
    );

    // 0. Locked duo in a room — MUST stay in lockedRoomId and confront/talk with room partner
    if (r.lockedTurnsRemaining > 0 && r.lockedRoomId) {
      const partner = activeResidents.find(
        (other) => other.id !== r.id && other.roomId === r.lockedRoomId,
      );
      const aff = partner ? r.affinities[partner.id] ?? 0 : 0;
      const lockedRoomLabel = ROOMS[r.lockedRoomId].name;
      const lockedWord = getLockedWord(r.gender);
      decisions.push({
        id: r.id,
        acao: aff < 0 ? 'falar' : 'sussurrar',
        destino: { ...r.position },
        fala: partner
          ? aff < 0
            ? `Já que trancaram a gente em ${lockedRoomLabel}, ${partner.nickname}, bora acertar as contas na cara agora!`
            : `Aproveitando que ninguém escuta aqui em ${lockedRoomLabel}, ${partner.nickname}, a gente precisa combinar o próximo passo.`
          : `Ficar ${lockedWord} aqui em ${lockedRoomLabel} está me deixando no limite!`,
        pensamento_interno: partner
          ? `Estar ${lockedWord} com ${partner.nickname} aqui dentro vai definir de que lado cada um está.`
          : 'Quem fechou essa porta quer ver a gente perder a paciência.',
        alvo_id: partner?.id ?? null,
        delta_afinidade: partner ? (aff < 0 ? -6 : 6) : 0,
        resumo_memoria: partner
          ? `Ficou ${lockedWord} com ${partner.nickname} em ${lockedRoomLabel}.`
          : r.longMemory,
      });
      continue;
    }

    // 1. Urgent sleep need (energy < 45 or night time)
    if (r.energy < 45 || (house.phase === 'noite' && r.energy <= 62)) {
      const targetBed =
        BEDS.find((b) => b.id === r.occupyingBedId) ??
        BEDS.find((b) => !occupiedBeds.has(b.id)) ??
        BEDS[seed % BEDS.length];
      occupiedBeds.add(targetBed.id);

      decisions.push({
        id: r.id,
        acao: 'dormir',
        destino: { ...targetBed.interactTile },
        fala:
          r.energy < 45
            ? 'Gente, preciso deitar agora, não aguento mais de sono.'
            : 'Vou garantir minha cama antes que fechem os quartos.',
        pensamento_interno: `Só espero que ninguém tenha pegado a ${targetBed.label} antes de mim.`,
        alvo_id: closestNeighbor?.id ?? null,
        delta_afinidade: 0,
        resumo_memoria: r.longMemory,
      });
      continue;
    }

    // 2. Urgent hunger need (hunger > 60)
    if (r.hunger > 60) {
      const hungryLines = [
        'Tô morrendo de fome, vou ver o que sobrou na geladeira.',
        'Preciso comer alguma coisa logo, ninguém aguenta ficar de barriga vazia.',
        'Vou passar na cozinha antes que o estoque aperte.',
      ];
      decisions.push({
        id: r.id,
        acao: 'comer',
        destino: { ...fridgeTile },
        fala: hungryLines[seed % hungryLines.length],
        pensamento_interno:
          house.foodStock <= 5
            ? 'A comida está no fim... melhor comer agora antes que falte.'
            : 'Espero que Seu Arnaldo não fique contando cada colherada minha.',
        alvo_id: closestNeighbor?.id ?? null,
        delta_afinidade: closestNeighbor?.id === 'arnaldo' ? -4 : 0,
        resumo_memoria: r.longMemory,
      });
      continue;
    }

    // 3. React to an active Director announcement
    if (house.activeAnnouncement && house.activeAnnouncement.turn >= house.turn - 1 && idx % 3 === 0) {
      decisions.push({
        id: r.id,
        acao: 'interagir',
        destino: { ...speakerTile },
        fala: `Vocês ouviram isso no alto-falante? "${house.activeAnnouncement.title}"!`,
        pensamento_interno:
          'Esse aviso mudou o clima da casa inteira. Preciso ver quem vai se entregar primeiro.',
        alvo_id: closestNeighbor?.id ?? null,
        delta_afinidade: 2,
        resumo_memoria: `Ficou alerta após o aviso: ${house.activeAnnouncement.title}.`,
      });
      continue;
    }

    // 3b. Organic circulation: if stuck in the same room for 2+ consecutive turns, move to a DIFFERENT room!
    const turnsStuck = r.turnsInSameRoom ?? 0;
    const mustCirculate = turnsStuck >= 2;

    if (!mustCirculate && closestNeighbor && seed % 3 !== 0) {
      const currentAff = r.affinities[closestNeighbor.id] ?? 0;
      const isPrivate = ROOMS[r.roomId].isPrivate;

      const roomPreposition = (id: RoomId) =>
        id === 'cozinha' || id === 'sala_estar' || id === 'sala_aviso' ? 'na' : 'no';
      const roomLoc = `${roomPreposition(r.roomId)} ${ROOMS[r.roomId].shortName}`;

      const arcDialogues: Record<
        string,
        { speech: string; thought: string; whisper?: boolean; delta: number }[]
      > = {
        carla: [
          {
            speech:
              closestNeighbor.id === 'tico'
                ? 'Com licença, Tico, o zíper da minha mala no Quarto A amanheceu aberto. Você passou por lá?'
                : `${closestNeighbor.nickname}, vamos combinar o seguinte: mexeram na minha mala ontem à noite e eu desconfio muito do Tico.`,
            thought:
              'Se alguém fuçou minha mala no Quarto A, pode acabar achando meu pacote de biscoitos.',
            delta: closestNeighbor.id === 'tico' ? -7 : 3,
          },
          {
            speech: `${closestNeighbor.nickname}, quem você acha que está do outro lado daquele alto-falante? Isso está muito mal explicado.`,
            thought: 'Preciso saber em quem dá para confiar antes que a casa vire terra sem lei.',
            delta: 4,
          },
          {
            speech: `Com licença, ${closestNeighbor.nickname}, você notou como o Rafa muda de discurso conforme a pessoa com quem conversa?`,
            thought: 'Vou mudar de tática e testar quem fecha comigo antes de qualquer votação.',
            delta: 3,
          },
          {
            speech: `${closestNeighbor.nickname}, se ninguém assumir o que andou mexendo nos quartos, vamos ter que conversar em grupo na Sala.`,
            thought: 'Preciso virar o foco para fora do meu armário antes que me pressionem.',
            delta: -2,
          },
        ],
        tico: [
          {
            speech:
              closestNeighbor.id === 'marina'
                ? 'Pô, Marina, ainda bem que você tá aqui. Com esse pessoal todo tenso, conversar contigo é outro nível.'
                : `Qual é, ${closestNeighbor.nickname}, tô só tentando ficar de boa, mas a Carla acordou já procurando briga comigo.`,
            thought:
              closestNeighbor.id === 'marina'
                ? 'A Marina finge que é durona, mas o sorriso dela entrega.'
                : 'Não vou deixar a Carla jogar a casa contra mim por paranoia.',
            delta: closestNeighbor.id === 'marina' ? 6 : 4,
          },
          {
            speech: `Tranquilo, ${closestNeighbor.nickname}, se a gente não segurar a onda agora, essa casa vira guerra antes da segunda noite.`,
            thought: 'Quero manter a paz, mas não tenho sangue de barata.',
            delta: 3,
          },
          {
            speech: `Pô, ${closestNeighbor.nickname}, repara no Diego rondando a Sala do Aviso. Será que ele sacou alguma coisa real?`,
            thought: 'Melhor me aproximar de quem observa em vez de entrar em barraco.',
            delta: 4,
          },
          {
            speech: `De boa, ${closestNeighbor.nickname}, hoje vou trocar de ambiente e ouvir o outro lado antes de julgar qualquer um.`,
            thought: 'Se eu ficar parado no mesmo canto, viro alvo fácil de fofoca.',
            delta: 3,
          },
        ],
        neide: [
          {
            speech: `Olha só, ${closestNeighbor.nickname}, eu não sou de falar, mas ouvi dois cochichando na porta do Quarto A de madrugada sobre isolar alguém.`,
            thought: 'Vou soltar essa isca devagar para ver quem muda de cor na hora.',
            whisper: true,
            delta: 5,
          },
          {
            speech: `Uai, ${closestNeighbor.nickname}, você reparou se alguém levantou de madrugada? Tinha gente andando no corredor antes de clarear.`,
            thought: 'Quem não deve não teme... mas aqui tem muita gente escondendo coisa.',
            delta: 3,
          },
          {
            speech: `Meu filho, ${closestNeighbor.nickname}, a Júlia tava branca feito papel perto do banheiro hoje cedo. Tem história aí.`,
            thought: 'Preciso juntar o cochicho da madrugada com esse susto da Júlia.',
            whisper: true,
            delta: 4,
          },
          {
            speech: `Olha só, ${closestNeighbor.nickname}, na hora que o alto-falante chiar de novo, presta atenção em quem arregala o olho primeiro.`,
            thought: 'Os rostos entregam muito mais do que a boca.',
            delta: 3,
          },
        ],
        bruno: [
          {
            speech:
              closestNeighbor.id === 'rafa'
                ? 'Papo reto, Rafa: a gente fechou um pacto quando entrou aqui. Quero saber se tua palavra continua de pé.'
                : `Bora falar sério, ${closestNeighbor.nickname}: tem gente aqui fazendo teatro demais e falando pouco na cara.`,
            thought:
              'Se o Rafa tentar me passar para trás para fazer média com a casa, vai ter problema.',
            whisper: closestNeighbor.id === 'rafa',
            delta: closestNeighbor.id === 'rafa' ? -3 : 3,
          },
          {
            speech: `Não viaja, ${closestNeighbor.nickname}, cada um sabe o que faz aqui dentro sem precisar de fiscal atrás.`,
            thought: 'Seu Arnaldo já está me tirando do sério com aquele olhar de auditoria.',
            delta: closestNeighbor.id === 'arnaldo' ? -6 : 2,
          },
          {
            speech: `Papo reto, ${closestNeighbor.nickname}: se rolar reunião na Sala, eu não vou engolir panelinha escondida.`,
            thought: 'Hora de mostrar firmeza e ver quem segura a bronca comigo.',
            delta: 3,
          },
        ],
        marina: [
          {
            speech:
              closestNeighbor.id === 'rafa'
                ? 'Interessante te ver fazendo papel de bom moço aqui dentro, Rafa. Jura que ninguém vai notar?'
                : `${closestNeighbor.nickname}, tô só olhando o Rafa tentar conquistar todo mundo ao mesmo tempo. Faz sentido nenhum.`,
            thought:
              'Ainda não vou contar de onde conheço o Rafa, mas se ele cruzar meu caminho eu falo tudo.',
            whisper: closestNeighbor.id !== 'rafa' && currentAff >= 8,
            delta: closestNeighbor.id === 'rafa' ? -8 : 4,
          },
          {
            speech: `${closestNeighbor.nickname}, estranho como ninguém aqui conta direito por que topou assinar esse acordo.`,
            thought: 'Melhor falar pouco sobre o meu passado e ouvir mais o que escapa dos outros.',
            delta: 4,
          },
          {
            speech: `Jura, ${closestNeighbor.nickname}? Enquanto todo mundo briga na cozinha, tem gente articulando voto no corredor.`,
            thought: 'Preciso somar forças com Diego e Tico antes que o Rafa domine a Sala.',
            delta: 4,
          },
        ],
        rafa: [
          {
            speech:
              closestNeighbor.id === 'bia'
                ? 'Entre nós dois, Bia, você é a única pessoa autêntica aqui. A Marina fica só soltando veneno de canto.'
                : closestNeighbor.id === 'bruno'
                  ? 'Calma, campeão, tô fechando contigo. Só fica esperto porque o Seu Arnaldo já tá armando contra você na cozinha.'
                  : `Pensa comigo, ${closestNeighbor.nickname}: se a gente se unir em silêncio, ninguém derruba a gente aqui dentro.`,
            thought:
              'Preciso segurar o Bruno e a Bia do meu lado antes que a Marina resolva abrir a boca sobre mim.',
            whisper: true,
            delta: closestNeighbor.id === 'marina' ? -6 : 6,
          },
          {
            speech: `Entre nós dois, ${closestNeighbor.nickname}, você percebeu como a Carla quer mandar na casa inteira? A gente precisa se proteger.`,
            thought: 'Mudando o alvo para a Carla eu tiro o foco de cima de mim.',
            whisper: true,
            delta: 5,
          },
          {
            speech: `Pensa comigo, ${closestNeighbor.nickname}: se a casa esfriar com a gente agora, na primeira votação sobra pro mais calado.`,
            thought: 'Quanto mais desconfiados uns dos outros, menos olham pro meu passado.',
            delta: 3,
          },
        ],
        julia: [
          {
            speech:
              closestNeighbor.id === 'neide' || closestNeighbor.id === 'diego'
                ? `${closestNeighbor.nickname}, olha isso baixo: achei um bilhete dobrado perto do banheiro escrito "Cuidado na segunda noite".`
                : `Desculpa, ${closestNeighbor.nickname}, você também achou o clima dessa casa estranho demais hoje?`,
            thought:
              'Meu coração disparou quando li aquele bilhete. Será que foi alguém daqui ou quem fechou a porta?',
            whisper:
              closestNeighbor.id === 'neide' || closestNeighbor.id === 'diego',
            delta: 5,
          },
          {
            speech: `Gente, por favor, ${closestNeighbor.nickname}, você reparou se mais alguém encontrou algum recado escondido pelos cômodos?`,
            thought: 'Se não fui só eu que recebi bilhete, a situação é muito maior.',
            delta: 3,
          },
          {
            speech: `Olha isso, ${closestNeighbor.nickname}, toda vez que escuto um estalo na casa fico arrepiada. Vamos ficar perto um do outro.`,
            thought: 'Não quero ficar sozinha quando anoitecer.',
            delta: 4,
          },
        ],
        arnaldo: [
          {
            speech: `${closestNeighbor.nickname}, faça as contas: achei uma embalagem diferente no lixo da Sala que não veio da nossa geladeira. Alguém tem privilégio aqui.`,
            thought: 'Se tem comida entrando por fora enquanto eu conto as porções, alguém está mentindo.',
            delta: closestNeighbor.id === 'carla' ? 4 : -3,
          },
          {
            speech: `Tem coisa mal explicada aqui, ${closestNeighbor.nickname}. Ninguém pensa no amanhã enquanto a porta continuar trancada.`,
            thought: 'Vou continuar anotando quem entra na cozinha e quem evita olhar nos olhos.',
            delta: -2,
          },
          {
            speech: `Faça as contas, ${closestNeighbor.nickname}: entre cochichos de madrugada e gente sumindo no quintal, ninguém aqui está sendo transparente.`,
            thought: 'Vou circular pela Sala e pelo corredor para pegar alguém no flagra.',
            delta: -1,
          },
        ],
        bia: [
          {
            speech:
              closestNeighbor.id === 'rafa'
                ? 'Sério mesmo, Rafa? Você elogia a gente no quintal e dois minutos depois vai bajular a Marina na sala?'
                : `Meu amor, ${closestNeighbor.nickname}, tô passada com o jeitinho da Marina olhando torto pelas minhas costas.`,
            thought:
              'Não acredito que o Rafa tá dando corda pra Marina. Eu não vou virar piada nessa casa.',
            delta: closestNeighbor.id === 'marina' ? -7 : closestNeighbor.id === 'rafa' ? -4 : 4,
          },
          {
            speech: `Não acredito nisso, ${closestNeighbor.nickname}, tem gente aqui se fazendo de santa enquanto fala mal de todo mundo.`,
            thought: 'Preciso virar o jogo social e trazer mais gente pro meu lado.',
            delta: 3,
          },
          {
            speech: `Meu amor, ${closestNeighbor.nickname}, se o alto-falante anunciar votação hoje, eu já sei exatamente quem não merece confiança.`,
            thought: 'Vou marcar posição para ninguém achar que sou boba.',
            delta: 2,
          },
        ],
        diego: [
          {
            speech: `Olha o detalhe, ${closestNeighbor.nickname}: o alto-falante da Sala do Aviso dá um estalo metálico seco segundos antes de qualquer coisa acontecer.`,
            thought: 'Quase ninguém me leva a sério, mas aquele relé dispara antes de ligarem o microfone.',
            delta: closestNeighbor.id === 'marina' || closestNeighbor.id === 'julia' ? 5 : 2,
          },
          {
            speech: `Estranho isso, ${closestNeighbor.nickname}. Sem drama, mas a gente devia ficar atento à Sala do Aviso em vez de brigar à toa.`,
            thought: 'Se eu cruzar o que ouvi no alto-falante com quem está mentindo aqui, tudo faz sentido.',
            delta: 3,
          },
          {
            speech: `Melhor conferir, ${closestNeighbor.nickname}: a fiação da casa oscila toda vez que alguém mexe lá perto da Sala do Aviso.`,
            thought: 'Tem padrão técnico nisso aqui, não é coincidência.',
            delta: 4,
          },
        ],
      };

      const pool = arcDialogues[r.id] ?? [];
      const recentSet = new Set(
        (r.recentSpeeches ?? []).map((s) => s.trim().toLowerCase()),
      );
      // Break saturated conflict loops (e.g. Carla -> Tico suitcase) by filtering out negative repeat lines
      const cooledPool = isNeighborSaturated
        ? pool.filter(
            (item) => item.delta >= 0 && !/mala|z[íi]per/i.test(item.speech),
          )
        : pool;
      const candidatePool = cooledPool.length > 0 ? cooledPool : pool;
      const freshPool = candidatePool.filter(
        (item) => !recentSet.has(item.speech.trim().toLowerCase()),
      );
      const activePool = freshPool.length > 0 ? freshPool : candidatePool;
      const chosen = activePool.length > 0 ? activePool[seed % activePool.length] : null;
      const shouldWhisper = Boolean(
        chosen?.whisper || ((r.id === 'rafa' || isPrivate) && currentAff >= 10),
      );
      const delta = chosen
        ? isNeighborSaturated && chosen.delta < 0
          ? 2
          : chosen.delta
        : currentAff < -5 && !isNeighborSaturated
          ? -4
          : 5;

      decisions.push({
        id: r.id,
        acao: shouldWhisper ? 'sussurrar' : 'falar',
        destino: { ...r.position },
        fala:
          chosen?.speech ??
          `${closestNeighbor.nickname}, o clima aqui ${roomLoc} mudou de repente, reparou?`,
        pensamento_interno:
          chosen?.thought ??
          `Preciso observar melhor ${closestNeighbor.nickname} antes de baixar a guarda.`,
        alvo_id: closestNeighbor.id,
        delta_afinidade: delta,
        resumo_memoria:
          delta < 0
            ? `Teve atrito recente com ${closestNeighbor.nickname} ${roomLoc}.`
            : `Trocou confidências com ${closestNeighbor.nickname} ${roomLoc}.`,
      });
      continue;
    }

    // 5. Move to a DIFFERENT purposeful room based on time of day & circulation
    const preferredRooms: RoomId[] =
      house.phase === 'manha'
        ? ['cozinha', 'sala_estar', 'quintal', 'sala_aviso', 'banheiro']
        : house.phase === 'tarde'
          ? ['quintal', 'sala_estar', 'cozinha', 'sala_aviso', 'quarto_a']
          : ['sala_estar', 'quarto_a', 'quarto_b', 'cozinha', 'sala_aviso'];

    const otherRooms = preferredRooms.filter((rm) => rm !== r.roomId);
    const roomChoices = otherRooms.length > 0 ? otherRooms : preferredRooms;
    const chosenRoom = roomChoices[(seed + idx) % roomChoices.length];
    const roomTiles = getRoomWalkableTiles(chosenRoom);
    const chosenTile = roomTiles[seed % Math.max(1, roomTiles.length)] ?? { x: 10, z: 10 };
    const chosenPrep =
      chosenRoom === 'cozinha' || chosenRoom === 'sala_estar' || chosenRoom === 'sala_aviso'
        ? 'na'
        : 'no';

    const walkThoughts = [
      `Vou dar uma volta até ${ROOMS[chosenRoom].name} para ver quem está por lá.`,
      `Já fiquei tempo demais parado ali; preciso circular e ouvir outras conversas.`,
      `Quero conferir como está o movimento ${chosenPrep} ${ROOMS[chosenRoom].shortName}.`,
    ];

    const moveLine = `Vou passar ali ${chosenPrep} ${ROOMS[chosenRoom].shortName} ver o que estão tramando.`;
    const alreadySaidMove = (r.recentSpeeches ?? []).some(
      (s) => s.trim().toLowerCase() === moveLine.toLowerCase(),
    );

    decisions.push({
      id: r.id,
      acao: 'andar',
      destino: { ...chosenTile },
      fala: seed % 2 === 0 && !alreadySaidMove ? moveLine : '',
      pensamento_interno: walkThoughts[seed % walkThoughts.length],
      alvo_id: null,
      delta_afinidade: 0,
      resumo_memoria: r.longMemory,
    });
  }

  return decisions;
}

/**
 * Applies a validated set of turn decisions to the HouseState, resolving:
 * - A* paths without stepping on walls or furniture
 * - Bed allocation (only 8 beds for 10 residents -> contention & conflict)
 * - Fridge eating (consumes 1 food stock if available, else hungry disappointment)
 * - Spatial perception filtering so private rooms & whispers stay private
 * - Needs decay, affinity deltas, short & long memory, day/afternoon/night progression
 */
export function applyTurnDecisions(
  prevState: HouseState,
  rawDecisions: ResidentTurnDecision[],
  apiCallsDelta = 0,
): HouseState {
  const nextTurn = prevState.turn + 1;
  const { day, phase, clockLabel } = getPhaseFromTurn(nextTurn);
  const decisions = validateAndNormalizeDecisions(rawDecisions, prevState.residents);
  const decisionMap = new Map(decisions.map((d) => [d.id, d]));

  let foodStock = prevState.foodStock;
  const powerOutageTurns = Math.max(0, prevState.powerOutageTurns - 1);

  // Track tile reservations so residents don't pile onto the exact same tile
  const reservedTiles = new Set<string>();
  const bedOccupants = new Map<string, string>(); // bedId -> residentId

  // Preserve residents who keep sleeping in their current bed
  for (const r of prevState.residents) {
    if (r.eliminated) continue;
    const d = decisionMap.get(r.id);
    if (d?.acao === 'dormir' && r.occupyingBedId) {
      bedOccupants.set(r.occupyingBedId, r.id);
    }
  }

  const extraEvents: FeedEntry[] = [];
  const nextResidents: ResidentState[] = prevState.residents.map((resident) => {
    if (resident.eliminated) {
      return {
        ...resident,
        currentSpeech: '',
        occupyingBedId: null,
        lockedRoomId: null,
        lockedTurnsRemaining: 0,
      };
    }

    const decision = decisionMap.get(resident.id) ?? {
      id: resident.id,
      acao: 'interagir' as const,
      destino: { ...resident.position },
      fala: '',
      pensamento_interno: 'Observando a casa.',
      alvo_id: null,
      delta_afinidade: 0,
      resumo_memoria: resident.longMemory,
    };

    const lockedRoom =
      resident.lockedTurnsRemaining > 0 && resident.lockedRoomId
        ? resident.lockedRoomId
        : null;

    const isStayingInBed =
      decision.acao === 'dormir' &&
      resident.occupyingBedId &&
      bedOccupants.get(resident.occupyingBedId) === resident.id;

    let occupyingBedId: string | null = isStayingInBed ? resident.occupyingBedId : null;
    let energy = resident.energy - 5;
    let hunger = resident.hunger + 6;
    let mood = resident.mood;
    let speech = decision.fala;
    let thought = decision.pensamento_interno;
    let action = decision.acao;
    let targetDest = { ...decision.destino };
    let shortMemory = [...resident.shortMemory];

    if (powerOutageTurns > 0) {
      mood -= 3;
    }

    // Resolve sleeping & 8-bed contention (blocked if locked in a non-bedroom)
    if (action === 'dormir' && (!lockedRoom || lockedRoom === 'quarto_a')) {
      if (!occupyingBedId) {
        const availableBeds =
          lockedRoom === 'quarto_a'
            ? BEDS.filter((b) => b.roomId === 'quarto_a')
            : BEDS;
        const sortedBeds = [...availableBeds].sort(
          (a, b) =>
            manhattanDistance(a.interactTile, targetDest) -
            manhattanDistance(b.interactTile, targetDest),
        );
        const preferredBed = sortedBeds[0];
        const freeBed = sortedBeds.find((b) => !bedOccupants.has(b.id));

        if (preferredBed && !bedOccupants.has(preferredBed.id)) {
          occupyingBedId = preferredBed.id;
          bedOccupants.set(preferredBed.id, resident.id);
          targetDest = { ...preferredBed.interactTile };
        } else if (freeBed) {
          occupyingBedId = freeBed.id;
          bedOccupants.set(freeBed.id, resident.id);
          targetDest = { ...freeBed.interactTile };
        } else {
          occupyingBedId = null;
          mood -= 14;
          action = 'falar';
          speech =
            speech || 'Todas as 8 camas já estão ocupadas! Onde é que eu vou dormir agora?';
          thought =
            'Não sobrou nenhuma cama livre. Isso vai dar briga feia nessa casa.';
          shortMemory = appendShortMemory(
            shortMemory,
            'Tentou dormir, mas todas as 8 camas estavam ocupadas.',
          );
          extraEvents.push({
            id: `bed-conflict-${nextTurn}-${resident.id}`,
            turn: nextTurn,
            day,
            phase,
            timestamp: clockLabel,
            kind: 'house',
            roomId: getRoomAt(targetDest.x, targetDest.z),
            eventText: `${resident.nickname} ficou sem cama livre nos quartos — disputa acirrada!`,
          });
        }
      }

      if (occupyingBedId) {
        energy += 34;
        mood += 8;
        shortMemory = appendShortMemory(
          shortMemory,
          `Descansou bem na cama (${occupyingBedId.toUpperCase()}).`,
        );
      }
    }

    // Resolve eating from the fridge (blocked if locked in another room)
    if (action === 'comer' && !lockedRoom) {
      const fridgeTile = FURNITURE.find((f) => f.id === 'fridge')!.interactTile;
      targetDest = { ...fridgeTile };
      if (foodStock > 0) {
        foodStock -= 1;
        hunger -= 38;
        mood += 7;
        shortMemory = appendShortMemory(
          shortMemory,
          `Pegou comida na geladeira (restam ${foodStock} porções).`,
        );
      } else {
        mood -= 12;
        speech = 'A geladeira está completamente vazia! Quem acabou com tudo?!';
        thought = 'Sem comida nenhuma na geladeira. Precisamos de suprimentos urgente.';
        shortMemory = appendShortMemory(
          shortMemory,
          'Abriu a geladeira e encontrou ela vazia.',
        );
        extraEvents.push({
          id: `fridge-empty-${nextTurn}-${resident.id}`,
          turn: nextTurn,
          day,
          phase,
          timestamp: clockLabel,
          kind: 'house',
          roomId: 'cozinha',
          eventText: `${resident.nickname} abriu a geladeira vazia na Cozinha!`,
        });
      }
    }

    if (action === 'falar' || action === 'sussurrar') {
      mood += decision.delta_afinidade >= 0 ? 4 : -4;
    }

    // Enforce locked room boundary strictly
    let safeDest = findNearestWalkableTile(targetDest, reservedTiles);
    if (lockedRoom && getRoomAt(safeDest.x, safeDest.z) !== lockedRoom) {
      const lockedTiles = getRoomWalkableTiles(lockedRoom);
      safeDest =
        lockedTiles.find((t) => !reservedTiles.has(`${t.x},${t.z}`)) ??
        lockedTiles[0] ??
        resident.position;
    }
    reservedTiles.add(`${safeDest.x},${safeDest.z}`);

    const path = findPathAStar(resident.position, safeDest);
    const lastStep = path.length > 0 ? path[path.length - 1] : resident.position;
    const prevStep =
      path.length > 1 ? path[path.length - 2] : resident.position;
    const dx = lastStep.x - prevStep.x;
    const dz = lastStep.z - prevStep.z;
    const facing =
      dx !== 0 || dz !== 0 ? Math.atan2(dx, dz) : resident.facing;

    const newRoomId = getRoomAt(lastStep.x, lastStep.z);
    const nextTurnsInSameRoom =
      newRoomId === resident.roomId ? (resident.turnsInSameRoom ?? 0) + 1 : 0;
    const prevSpeeches = resident.recentSpeeches ?? [];
    const nextRecentSpeeches = speech
      ? [...prevSpeeches, speech].slice(-3)
      : prevSpeeches.slice(-3);

    const nextLockedRemaining = lockedRoom
      ? Math.max(0, resident.lockedTurnsRemaining - 1)
      : 0;
    const nextLockedRoomId = nextLockedRemaining > 0 ? lockedRoom : null;

    // Apply affinity delta towards target
    const nextAffinities = { ...resident.affinities };
    if (decision.alvo_id && decision.delta_afinidade !== 0) {
      const prevVal = nextAffinities[decision.alvo_id] ?? 0;
      nextAffinities[decision.alvo_id] = clamp(
        prevVal + decision.delta_afinidade,
        -100,
        100,
      );
    }

    return {
      ...resident,
      position: lastStep,
      path,
      facing,
      roomId: newRoomId,
      energy: clamp(Math.round(energy), 0, 100),
      hunger: clamp(Math.round(hunger), 0, 100),
      mood: clamp(Math.round(mood), 0, 100),
      affinities: nextAffinities,
      shortMemory,
      longMemory: decision.resumo_memoria || resident.longMemory,
      currentAction: action,
      currentSpeech: speech,
      currentThought: thought,
      lastTargetId: decision.alvo_id,
      occupyingBedId,
      recentSpeeches: nextRecentSpeeches,
      turnsInSameRoom: nextTurnsInSameRoom,
      lockedRoomId: nextLockedRoomId,
      lockedTurnsRemaining: nextLockedRemaining,
    };
  });

  // Second pass: propagate spatial perception among ACTIVE residents only (NEVER leaking `currentThought`!)
  const residentsWithPerception = nextResidents.map((listener) => {
    if (listener.eliminated) return listener;
    let mem = [...listener.shortMemory];
    const aff = { ...listener.affinities };

    for (const speaker of nextResidents) {
      if (speaker.eliminated || speaker.id === listener.id) continue;
      if (!canPerceive(listener, speaker, speaker.currentAction, speaker.lastTargetId)) {
        continue;
      }

      if (speaker.currentSpeech) {
        const prefix =
          speaker.currentAction === 'sussurrar'
            ? `${speaker.nickname} sussurrou para você`
            : `${speaker.nickname} disse na ${ROOMS[speaker.roomId].shortName}`;
        mem = appendShortMemory(mem, `${prefix}: "${speaker.currentSpeech}"`);
      } else if (speaker.currentAction === 'comer') {
        mem = appendShortMemory(
          mem,
          `Viu ${speaker.nickname} pegar comida na geladeira.`,
        );
      }

      if (speaker.lastTargetId === listener.id) {
        const speakerDecision = decisionMap.get(speaker.id);
        if (speakerDecision && speakerDecision.delta_afinidade !== 0) {
          const mirrored = Math.round(speakerDecision.delta_afinidade * 0.7);
          aff[speaker.id] = clamp((aff[speaker.id] ?? 0) + mirrored, -100, 100);
        }
      }
    }

    return {
      ...listener,
      shortMemory: mem,
      affinities: aff,
    };
  });

  // Build Feed entries for ACTIVE residents only
  const residentById = new Map(residentsWithPerception.map((r) => [r.id, r]));
  const turnEntries: FeedEntry[] = residentsWithPerception
    .filter((r) => !r.eliminated)
    .map((r) => {
      const d = decisionMap.get(r.id);
      const target = r.lastTargetId ? residentById.get(r.lastTargetId) : null;
      return {
        id: `t${nextTurn}-${r.id}`,
        turn: nextTurn,
        day,
        phase,
        timestamp: clockLabel,
        kind: 'resident',
        residentId: r.id,
        residentName: r.nickname,
        residentColor: r.appearance.shirtColor,
        roomId: r.roomId,
        action: r.currentAction,
        speech: r.currentSpeech,
        thought: r.currentThought,
        targetId: r.lastTargetId,
        targetName: target?.nickname ?? null,
        deltaAffinity: d?.delta_afinidade ?? 0,
      };
    });

  const nextFeed = [...extraEvents, ...turnEntries, ...prevState.feed].slice(
    0,
    MAX_FEED_ENTRIES,
  );

  // Update consecutive pair conflict streaks for Conflict Cooldown
  const conflictPairsThisTurn = new Set<string>();
  for (const d of decisions) {
    if (d.alvo_id && d.delta_afinidade < 0) {
      conflictPairsThisTurn.add(getPairKey(d.id, d.alvo_id));
    }
  }
  const prevStreaks = prevState.pairConflictStreaks ?? {};
  const nextConflictStreaks: Record<string, number> = {};
  for (const pairKey of conflictPairsThisTurn) {
    nextConflictStreaks[pairKey] = (prevStreaks[pairKey] ?? 0) + 1;
  }

  const nextDayStartAffinities =
    day > prevState.day
      ? computeDayStartAffinities(residentsWithPerception)
      : prevState.dayStartAffinities &&
          Object.keys(prevState.dayStartAffinities).length > 0
        ? prevState.dayStartAffinities
        : computeDayStartAffinities(prevState.residents);

  const keepPrioritySpotlight =
    prevState.prioritySpotlightTurn !== null &&
    nextTurn <= prevState.prioritySpotlightTurn;

  let nextState: HouseState = {
    ...prevState,
    turn: nextTurn,
    day,
    phase,
    foodStock,
    powerOutageTurns,
    pairConflictStreaks: nextConflictStreaks,
    prioritySpotlightIds: keepPrioritySpotlight
      ? prevState.prioritySpotlightIds ?? []
      : [],
    prioritySpotlightTurn: keepPrioritySpotlight
      ? prevState.prioritySpotlightTurn
      : null,
    dayStartAffinities: nextDayStartAffinities,
    residents: residentsWithPerception,
    feed: nextFeed,
    apiCallCount: prevState.apiCallCount + apiCallsDelta,
  };

  // Episode Clock: automatic dramatic twists if no manual Director event occurred recently
  const autoTwist = getAutomaticEpisodeEvent(nextTurn, prevState.lastManualEventTurn ?? 0);
  if (autoTwist) {
    nextState = applyScheduledEpisodeEvent(nextState, autoTwist);
  }

  return nextState;
}

export interface ScheduledEpisodeEvent {
  type: DirectorEvent['type'];
  title: string;
  message: string;
  foodDelta?: number;
  outageTurns?: number;
}

/**
 * Episode Clock: fires automatic house twists at T4, T7, T10, and every 4 turns
 * thereafter unless the user manually triggered a Director event recently.
 */
export function getAutomaticEpisodeEvent(
  turn: number,
  lastManualEventTurn: number,
): ScheduledEpisodeEvent | null {
  if (lastManualEventTurn > 0 && turn - lastManualEventTurn <= 1) {
    return null;
  }

  if (turn === 4) {
    return {
      type: 'aviso',
      title: 'Estalo no Alto-Falante',
      message:
        'Um estalo metálico seco ecoa da Sala do Aviso seguido de um recado breve: "Alguém aqui já quebrou o combinado antes da segunda noite."',
    };
  }

  if (turn === 7) {
    return {
      type: 'energia',
      title: 'Queda Parcial de Energia',
      message:
        'As luzes da casa caem para meia-luz de emergência por dois momentos. O corredor e os quartos mergulham na penumbra.',
      outageTurns: 2,
    };
  }

  if (turn === 10) {
    return {
      type: 'votacao',
      title: 'Reunião de Confiança na Sala',
      message:
        'O alto-falante convoca todos para a Sala: cada morador terá de indicar quem menos merece confiança na casa.',
    };
  }

  if (turn >= 14 && (turn - 10) % 4 === 0) {
    const cycle = Math.floor((turn - 14) / 4) % 3;
    if (cycle === 0) {
      return {
        type: 'suprimentos',
        title: 'Reposição Parcial de Suprimentos',
        message:
          'Uma caixa pequena com +6 porções foi deixada perto da cozinha — insuficiente para acalmar todos os ânimos.',
        foodDelta: 6,
      };
    }
    if (cycle === 1) {
      return {
        type: 'aviso',
        title: 'Novo Bilhete no Corredor',
        message:
          'Um bilhete anônimo apareceu sob a porta do corredor: "Nem todo aliado que sorri na sala vota com você à noite."',
      };
    }
    return {
      type: 'aviso',
      title: 'Alerta Sonoro da Sala do Aviso',
      message:
        'Dois bipes agudos disparam no alto-falante: "O tempo de manter segredos está acabando. Olhem quem evita a Sala."',
    };
  }

  return null;
}

function applyScheduledEpisodeEvent(
  state: HouseState,
  twist: ScheduledEpisodeEvent,
): HouseState {
  const { clockLabel } = getPhaseFromTurn(state.turn);
  const event: DirectorEvent = {
    id: `auto-t${state.turn}-${twist.type}`,
    turn: state.turn,
    type: twist.type,
    title: twist.title,
    message: twist.message,
  };

  const foodStock = state.foodStock + (twist.foodDelta ?? 0);
  const powerOutageTurns =
    typeof twist.outageTurns === 'number'
      ? Math.max(state.powerOutageTurns, twist.outageTurns)
      : state.powerOutageTurns;

  const residents = state.residents.map((r) => {
    if (r.eliminated) return r;
    return {
      ...r,
      shortMemory: appendShortMemory(
        r.shortMemory,
        `[Alto-Falante da Casa] ${twist.title}: ${twist.message}`,
      ),
      mood:
        twist.type === 'suprimentos'
          ? clamp(r.mood + 6, 0, 100)
          : twist.type === 'energia' || twist.type === 'votacao'
            ? clamp(r.mood - 6, 0, 100)
            : clamp(r.mood - 3, 0, 100),
    };
  });

  const feedEntry: FeedEntry = {
    id: event.id,
    turn: state.turn,
    day: state.day,
    phase: state.phase,
    timestamp: clockLabel,
    kind: 'director',
    roomId: 'sala_aviso',
    eventText: `${twist.title} — ${twist.message}`,
  };

  return {
    ...state,
    foodStock,
    powerOutageTurns,
    activeAnnouncement: event,
    residents,
    feed: [feedEntry, ...state.feed].slice(0, MAX_FEED_ENTRIES),
  };
}

/**
 * Triggers a Director (God Mode) anonymous event into the house and updates residents' short memory.
 */
export function applyDirectorEvent(
  prevState: HouseState,
  type: DirectorEvent['type'],
  title: string,
  message: string,
): HouseState {
  const { clockLabel } = getPhaseFromTurn(prevState.turn);
  const event: DirectorEvent = {
    id: `dir-${Date.now()}`,
    turn: prevState.turn,
    type,
    title,
    message,
  };

  let foodStock = prevState.foodStock;
  let powerOutageTurns = prevState.powerOutageTurns;

  if (type === 'suprimentos') {
    foodStock += 10;
  } else if (type === 'energia') {
    powerOutageTurns = 2;
  }

  const residents = prevState.residents.map((r) => {
    if (r.eliminated) return r;
    return {
      ...r,
      shortMemory: appendShortMemory(
        r.shortMemory,
        `[Alto-Falante da Casa] ${title}: ${message}`,
      ),
      mood:
        type === 'suprimentos'
          ? clamp(r.mood + 10, 0, 100)
          : type === 'energia' || type === 'votacao'
            ? clamp(r.mood - 8, 0, 100)
            : r.mood,
    };
  });

  const feedEntry: FeedEntry = {
    id: event.id,
    turn: prevState.turn,
    day: prevState.day,
    phase: prevState.phase,
    timestamp: clockLabel,
    kind: 'director',
    roomId: 'sala_aviso',
    eventText: `${title} — ${message}`,
  };

  return {
    ...prevState,
    foodStock,
    powerOutageTurns,
    activeAnnouncement: event,
    lastManualEventTurn: prevState.turn,
    residents,
    feed: [feedEntry, ...prevState.feed].slice(0, MAX_FEED_ENTRIES),
  };
}

/**
 * Generates an in-character, private Confessional response for Offline Mode
 * using the resident's actual relationships, secret goal, and secret fear.
 */
export function generateOfflineConfessional(
  resident: ResidentState,
  allResidents: ResidentState[],
  question: string,
): { answer: string; thought: string } {
  const others = allResidents.filter((o) => o.id !== resident.id);
  const sortedByAff = [...others].sort(
    (a, b) => (resident.affinities[b.id] ?? 0) - (resident.affinities[a.id] ?? 0),
  );
  const topAlly = sortedByAff[0];
  const topRival = sortedByAff[sortedByAff.length - 1];
  const q = question.toLowerCase();

  if (/falso|falsidade|mentir|teatro|duas caras/.test(q)) {
    const rivalName = topRival?.nickname ?? 'muita gente aqui';
    const customMap: Record<string, string> = {
      carla: `Vamos combinar o seguinte: ${rivalName} se faz de inocente, mas eu sei muito bem quando alguém não está jogando limpo comigo.`,
      tico: `Pô, falando na real? O ${rivalName} fica armando clima pesado pelas costas enquanto sorri na frente de todo mundo.`,
      neide: `Eu não sou de falar, mas olha só: ${rivalName} fala manso na sala e muda completamente quando acha que ninguém tá ouvindo.`,
      bruno: `Papo reto: não engulo o teatro de ${rivalName}. Aqui dentro tem gente demais prometendo apoio e virando as costas.`,
      marina: `Interessante você perguntar isso... o ${rivalName} faz um papel de bom moço que não engana quem presta atenção nos detalhes.`,
      rafa: `Entre nós dois, quem mais faz cena aqui é ${rivalName}. Fica julgando todo mundo de cima como se não tivesse nada a esconder.`,
      julia: `Desculpa falar assim, mas ${rivalName} me deixa muito nervosa. Nunca sei se o que diz na minha frente é verdade.`,
      arnaldo: `Faça as contas: ${rivalName} evita qualquer conversa transparente. Tem coisa mal explicada demais naquele comportamento.`,
      bia: `Meu amor, tô passada com ${rivalName}! Fica soltando veneno disfarçado achando que eu não percebo.`,
      diego: `Sem drama, mas ${rivalName} fala uma coisa na sala e age diferente no corredor. O comportamento não fecha.`,
    };
    return {
      answer: sanitizeInWorldText(
        customMap[resident.id] ??
          `Aqui dentro, quem menos me passa verdade é ${rivalName}.`,
        220,
      ),
      thought: sanitizeInWorldText(
        `Falei o que penso sobre ${rivalName}, mas não vou expor tudo lá fora ainda.`,
        180,
      ),
    };
  }

  if (/escond|segredo|medo|verdade/.test(q)) {
    const customSecret: Record<string, string> = {
      carla:
        'Olha, se isso fica mesmo só aqui dentro: eu trouxe um pacote de biscoitos na minha mala no Quarto A. Se descobrirem depois de eu cobrar regras, acabou minha moral.',
      tico:
        'Pô, aqui entre nós... eu tô bem a fim da Marina, mas disfarço na brincadeira pra não virar assunto da casa inteira.',
      neide:
        'Uai, vou confessar uma coisa: eu escutei mesmo dois cochichando na porta do Quarto A de madrugada. Só tô esperando o momento certo pra desmascarar.',
      bruno:
        'Papo reto: fechei um pacto com o Rafa na chegada, mas tô começando a achar que fiz a aposta errada e isso me tira do sério.',
      marina:
        'Já que ninguém tá ouvindo... eu já conhecia o Rafa lá de fora de uma história mal resolvida, e omiti parte do meu passado quando entrei aqui.',
      rafa:
        'Entre nós dois? Eu gelei quando vi a Marina entrar. Se ela abrir a boca sobre quem eu sou lá fora, meu plano inteiro vai por água abaixo.',
      julia:
        'Por favor, não conta pra ninguém: eu achei um bilhete dobrado perto do banheiro escrito "Cuidado na segunda noite" e tô apavorada.',
      arnaldo:
        'Eu guardei a pista comigo: achei uma embalagem no lixo da Sala que não veio da nossa geladeira. Alguém aqui tem privilégio escondido.',
      bia:
        'Não acredito que vou admitir isso aqui, mas tô morrendo de ciúmes do Rafa bajulando a Marina. Tenho pavor de virar piada nessa casa.',
      diego:
        'Olha o detalhe: eu ouvi um estalo metálico no alto-falante da Sala do Aviso antes de tudo acontecer. Quase ninguém acredita, mas eu sei que há um padrão.',
    };
    return {
      answer: sanitizeInWorldText(
        customSecret[resident.id] ?? resident.secretFear,
        220,
      ),
      thought: sanitizeInWorldText(
        'Alívio poder desabafar sem ninguém escutando atrás da porta.',
        180,
      ),
    };
  }

  if (/confia|aliad|lado|apoio/.test(q)) {
    const allyName = topAlly?.nickname ?? 'quase ninguém';
    return {
      answer: sanitizeInWorldText(
        `Se eu tiver que escolher hoje, quem mais me passa confiança é ${allyName}. Mas nessa casa trancada eu ainda fico com um pé atrás com todo mundo.`,
        220,
      ),
      thought: sanitizeInWorldText(
        `Preciso manter ${allyName} por perto antes que o clima piore de vez.`,
        180,
      ),
    };
  }

  return {
    answer: sanitizeInWorldText(
      `Falando com sinceridade aqui dentro: minha cabeça não sai de ${topRival?.nickname ?? 'quem está tramando na casa'} e de como vou proteger minha posição junto com ${topAlly?.nickname ?? 'quem ainda vale a pena'}.`,
      220,
    ),
    thought: sanitizeInWorldText(
      `Essa pergunta me fez repensar meus próximos passos na casa.`,
      180,
    ),
  };
}

/**
 * Records a private Confessional Q&A in the Feed without leaking to any other resident.
 */
export function applyConfessionalEntry(
  prevState: HouseState,
  residentId: string,
  question: string,
  answer: string,
  thought: string,
  apiCallsDelta = 0,
): HouseState {
  const resident = prevState.residents.find((r) => r.id === residentId);
  if (!resident) return prevState;

  const { clockLabel } = getPhaseFromTurn(prevState.turn);
  const cleanQ = sanitizeInWorldText(question, 160);
  const cleanA = sanitizeInWorldText(answer, 240);
  const cleanThought = sanitizeInWorldText(thought, 180) || resident.currentThought;

  const feedEntry: FeedEntry = {
    id: `conf-${Date.now()}-${resident.id}`,
    turn: prevState.turn,
    day: prevState.day,
    phase: prevState.phase,
    timestamp: clockLabel,
    kind: 'confessional',
    residentId: resident.id,
    residentName: resident.nickname,
    residentColor: resident.appearance.shirtColor,
    roomId: 'sala_aviso',
    confessionalQuestion: cleanQ,
    speech: cleanA,
    thought: cleanThought,
  };

  const residents = prevState.residents.map((r) =>
    r.id === residentId
      ? {
          ...r,
          currentThought: cleanThought,
          shortMemory: appendShortMemory(
            r.shortMemory,
            `[Confessionário privado] Respondeu à pergunta "${cleanQ}".`,
          ),
        }
      : r,
  );

  return {
    ...prevState,
    residents,
    apiCallCount: prevState.apiCallCount + apiCallsDelta,
    feed: [feedEntry, ...prevState.feed].slice(0, MAX_FEED_ENTRIES),
  };
}

/**
 * Helper to detect if a leaked quote explicitly mentions another active resident.
 */
function detectMentionedResident(
  quote: string,
  authorId: string | undefined,
  explicitTargetId: string | null | undefined,
  activeResidents: ResidentState[],
): ResidentState | null {
  const lower = quote.toLowerCase();
  for (const r of activeResidents) {
    if (r.id === authorId) continue;
    const shortName = r.nickname.replace(/^(Dona|Seu)\s+/i, '').trim().toLowerCase();
    const nickLower = r.nickname.toLowerCase();
    if (
      (shortName.length >= 3 && new RegExp(`\\b${shortName}\\b`, 'i').test(lower)) ||
      (nickLower.length >= 3 && lower.includes(nickLower))
    ) {
      return r;
    }
  }
  if (explicitTargetId && explicitTargetId !== authorId) {
    return activeResidents.find((r) => r.id === explicitTargetId) ?? null;
  }
  return null;
}

/**
 * Vazar no Alto-Falante: broadcasts a Secret or Confessional quote to the entire house
 * (either named or anonymous), injecting it into every active resident's memory and
 * triggering an immediate affinity fallout when named against a specific target.
 */
export function applyLeakToSpeaker(
  prevState: HouseState,
  sourceEntry: FeedEntry,
  anonymous: boolean,
): HouseState {
  const quote = sanitizeInWorldText(sourceEntry.speech ?? '', 210);
  if (!quote) return prevState;

  const { clockLabel } = getPhaseFromTurn(prevState.turn);
  const activeResidents = getActiveResidents(prevState.residents);
  const author = sourceEntry.residentId
    ? prevState.residents.find((r) => r.id === sourceEntry.residentId) ?? null
    : null;
  const sourceName = author?.nickname ?? sourceEntry.residentName ?? 'Morador';

  const broadcastLine = anonymous
    ? `Alguém disse nesta casa: "${quote}"`
    : `${sourceName} disse: "${quote}"`;

  const mentionedTarget = detectMentionedResident(
    quote,
    author?.id,
    sourceEntry.targetId,
    activeResidents,
  );

  // Named leak exposing criticism/secret about someone triggers immediate affinity drop
  const applyNamedFallout = Boolean(!anonymous && author && mentionedTarget);
  const targetAffinityDrop = applyNamedFallout ? -14 : 0;

  const event: DirectorEvent = {
    id: `leak-${Date.now()}`,
    turn: prevState.turn,
    type: 'vazamento',
    title: anonymous ? 'Vazamento Anônimo no Alto-Falante' : 'Vazamento no Alto-Falante',
    message: broadcastLine,
  };

  const residents = prevState.residents.map((r) => {
    if (r.eliminated) return r;

    let mem = appendShortMemory(
      r.shortMemory,
      `[Alto-Falante · Vazamento] ${broadcastLine}`,
    );
    const aff = { ...r.affinities };
    let mood = clamp(r.mood - 6, 0, 100);

    if (author && r.id === author.id) {
      mood = clamp(r.mood - (anonymous ? 9 : 16), 0, 100);
      mem = appendShortMemory(
        mem,
        anonymous
          ? 'O alto-falante vazou uma frase sua sem dizer seu nome — o coração disparou.'
          : 'O alto-falante expôs sua fala com seu nome para a casa inteira!',
      );
    }

    if (applyNamedFallout && author && mentionedTarget) {
      if (r.id === mentionedTarget.id) {
        aff[author.id] = clamp((aff[author.id] ?? 0) + targetAffinityDrop, -100, 100);
        mood = clamp(r.mood - 12, 0, 100);
        mem = appendShortMemory(
          mem,
          `Descobriu pelo alto-falante o que ${author.nickname} falou nas suas costas!`,
        );
      } else if (r.id === author.id) {
        aff[mentionedTarget.id] = clamp(
          (aff[mentionedTarget.id] ?? 0) - 8,
          -100,
          100,
        );
      }
    }

    return {
      ...r,
      mood,
      affinities: aff,
      shortMemory: mem,
    };
  });

  const feedEntry: FeedEntry = {
    id: event.id,
    turn: prevState.turn,
    day: prevState.day,
    phase: prevState.phase,
    timestamp: clockLabel,
    kind: 'leak',
    residentId: author?.id,
    residentName: anonymous ? 'Anônimo' : sourceName,
    residentColor: author?.appearance.shirtColor ?? '#f59e0b',
    roomId: 'sala_aviso',
    speech: quote,
    targetId: mentionedTarget?.id ?? null,
    targetName: mentionedTarget?.nickname ?? null,
    deltaAffinity: targetAffinityDrop,
    leakAnonymous: anonymous,
    leakSourceName: sourceName,
    eventText: broadcastLine,
  };

  const priorityIds = [mentionedTarget?.id, author?.id].filter(
    (id): id is string => Boolean(id),
  );

  return {
    ...prevState,
    activeAnnouncement: event,
    lastManualEventTurn: prevState.turn,
    prioritySpotlightIds: priorityIds,
    prioritySpotlightTurn: prevState.turn + 1,
    residents,
    feed: [feedEntry, ...prevState.feed].slice(0, MAX_FEED_ENTRIES),
  };
}

/**
 * Computes average received affinity of a resident from all other active residents.
 */
export function getAverageReceivedAffinity(
  residentId: string,
  activeResidents: ResidentState[],
): number {
  const others = activeResidents.filter((r) => r.id !== residentId);
  if (others.length === 0) return 0;
  const total = others.reduce(
    (sum, other) => sum + (other.affinities[residentId] ?? 0),
    0,
  );
  return Math.round((total / others.length) * 10) / 10;
}

/**
 * Validates raw ballots (from Gemini or Offline), tallies votes, resolves ties
 * transparently by lowest average affinity among active residents, and returns
 * a complete VoteSessionResult ready for vote-by-vote reveal.
 */
export function resolveVoteSession(
  house: HouseState,
  rawBallots: Array<{ voterId?: string; targetId?: string; reason?: string }>,
  rawFarewell: string | undefined,
  apiCalls = 0,
): VoteSessionResult {
  const active = getActiveResidents(house.residents);
  const activeIds = new Set(active.map((r) => r.id));
  const rawByVoter = new Map<string, { targetId?: string; reason?: string }>();

  for (const item of rawBallots) {
    if (item && typeof item.voterId === 'string' && activeIds.has(item.voterId)) {
      rawByVoter.set(item.voterId, item);
    }
  }

  const ballots: VoteBallot[] = active.map((voter) => {
    const raw = rawByVoter.get(voter.id);
    const validTarget =
      raw?.targetId && activeIds.has(raw.targetId) && raw.targetId !== voter.id
        ? raw.targetId
        : null;

    // Fallback: vote for the active resident with lowest affinity
    const fallbackTarget =
      active
        .filter((other) => other.id !== voter.id)
        .sort(
          (a, b) =>
            (voter.affinities[a.id] ?? 0) - (voter.affinities[b.id] ?? 0),
        )[0]?.id ?? voter.id;

    const targetId = validTarget ?? fallbackTarget;
    const targetObj = active.find((r) => r.id === targetId);
    const cleanReason =
      sanitizeInWorldText(raw?.reason ?? '', 140) ||
      `Não sinto confiança em ${targetObj?.nickname ?? 'essa pessoa'} aqui dentro.`;

    return {
      voterId: voter.id,
      targetId,
      reason: cleanReason,
    };
  });

  const tally: Record<string, number> = {};
  for (const r of active) {
    tally[r.id] = 0;
  }
  for (const b of ballots) {
    tally[b.targetId] = (tally[b.targetId] ?? 0) + 1;
  }

  const maxVotes = Math.max(0, ...Object.values(tally));
  const topCandidates = active.filter((r) => (tally[r.id] ?? 0) === maxVotes);

  let eliminated = topCandidates[0] ?? active[0];
  let tieBreakerNote: string | null = null;

  if (topCandidates.length > 1) {
    const scored = topCandidates.map((c) => ({
      resident: c,
      avgAff: getAverageReceivedAffinity(c.id, active),
    }));
    scored.sort((a, b) => a.avgAff - b.avgAff);
    eliminated = scored[0].resident;
    const summary = scored
      .map((s) => `${s.resident.nickname}: ${s.avgAff >= 0 ? '+' : ''}${s.avgAff}`)
      .join(' · ');
    tieBreakerNote = `Empate em ${maxVotes} votos — desempate pela menor média de afinidade na casa (${summary}).`;
  }

  const defaultFarewell = `Levo a consciência limpa. Quem ficou nessa casa ainda vai descobrir quem realmente estava mentindo.`;
  const farewell =
    sanitizeInWorldText(rawFarewell ?? '', 180) || defaultFarewell;

  return {
    ballots,
    tally,
    eliminatedId: eliminated.id,
    farewell,
    tieBreakerNote,
    apiCalls,
  };
}

/**
 * Generates an intelligent, drama-driven secret vote session for Demo Offline mode.
 */
export function generateOfflineVoteSession(house: HouseState): VoteSessionResult {
  const active = getActiveResidents(house.residents);
  const rawBallots = active.map((voter, idx) => {
    const others = active.filter((o) => o.id !== voter.id);
    const ranked = [...others].sort((a, b) => {
      const affA = voter.affinities[a.id] ?? 0;
      const affB = voter.affinities[b.id] ?? 0;
      return affA - affB;
    });
    const target = ranked[0] ?? others[0];
    const aff = voter.affinities[target.id] ?? 0;
    const reasons = [
      aff <= -15
        ? `O clima com ${target.nickname} já passou do limite; não dá mais para dividir a casa.`
        : `Sinto que ${target.nickname} esconde coisa demais e muda de discurso a toda hora.`,
      `Entre todo mundo aqui, ${target.nickname} é quem menos me passa verdade nas conversas.`,
      `Depois de tudo o que rolou na casa, meu voto vai em ${target.nickname} por falta de confiança.`,
    ];
    return {
      voterId: voter.id,
      targetId: target.id,
      reason: reasons[(house.turn + idx) % reasons.length],
    };
  });

  const preliminary = resolveVoteSession(house, rawBallots, undefined, 0);
  const out = active.find((r) => r.id === preliminary.eliminatedId);
  const farewellMap: Record<string, string> = {
    carla: 'Eu saio de cabeça erguida, mas abram o olho: deixaram quem mexe nas coisas dos outros aí dentro.',
    tico: 'Pô, valeu quem fechou comigo de verdade. O resto vai se engolir sozinho nessa casa.',
    neide: 'Eu vou embora, meu filho, mas anota o que a Dona Neide tá dizendo: tem máscara caindo amanhã.',
    bruno: 'Papo reto: quem armou pelas costas agora vai ter que sustentar sem mim por perto.',
    marina: 'Interessante a escolha de vocês. Quando a verdade sobre o Rafa aparecer, lembrem de mim.',
    rafa: 'Jogada forte, pessoal. Só cuidado com quem sorri no sofá e vota escondido.',
    julia: 'Eu só queria passar por isso em paz... cuidado na segunda noite, de verdade.',
    arnaldo: 'Façam as contas quando a geladeira zerar. Ninguém aqui gosta de ouvir a verdade.',
    bia: 'Tô passada com a falsidade dessa sala! Quem votou em mim não tem coragem de falar na cara.',
    diego: 'Beleza, eu saio — mas prestem atenção no estalo do alto-falante antes que seja tarde.',
  };

  return {
    ...preliminary,
    farewell:
      farewellMap[preliminary.eliminatedId] ??
      `${out?.nickname ?? 'Eu'} saio agora, mas essa casa ainda vai pegar fogo.`,
  };
}

/**
 * Permanently eliminates the voted-out resident from the house and logs an epic Feed card.
 */
export function applyElimination(
  prevState: HouseState,
  voteResult: VoteSessionResult,
): HouseState {
  const target = prevState.residents.find((r) => r.id === voteResult.eliminatedId);
  if (!target || target.eliminated) return prevState;

  const { clockLabel } = getPhaseFromTurn(prevState.turn);
  const votesCount = voteResult.tally[target.id] ?? 0;
  const prevActiveCount = getActiveResidents(prevState.residents).length;
  const elimWord = getEliminatedWord(target.gender);

  const nextResidents = prevState.residents.map((r) => {
    if (r.id === target.id) {
      return {
        ...r,
        eliminated: true,
        eliminatedTurn: prevState.turn,
        eliminatedOrder: prevActiveCount,
        occupyingBedId: null,
        lockedRoomId: null,
        lockedTurnsRemaining: 0,
        currentSpeech: '',
        currentThought: voteResult.farewell,
      };
    }
    if (r.eliminated) return r;
    return r;
  });

  const remainingCount = getActiveResidents(nextResidents).length;

  const residentsWithMemory = nextResidents.map((r) => {
    if (r.eliminated) return r;
    return {
      ...r,
      mood: clamp(r.mood - 5, 0, 100),
      shortMemory: appendShortMemory(
        r.shortMemory,
        `[Eliminação] ${target.nickname} foi ${elimWord} com ${votesCount} ${
          votesCount === 1 ? 'voto' : 'votos'
        }. Restam ${remainingCount} moradores na casa.`,
      ),
    };
  });

  const eventText = `${target.nickname} foi ${elimWord} com ${votesCount} ${
    votesCount === 1 ? 'voto' : 'votos'
  } · Restam ${remainingCount} na casa.`;

  const event: DirectorEvent = {
    id: `elim-${Date.now()}-${target.id}`,
    turn: prevState.turn,
    type: 'eliminacao',
    title: `Eliminação · ${target.nickname}`,
    message: `${eventText} "${voteResult.farewell}"`,
  };

  const feedEntry: FeedEntry = {
    id: event.id,
    turn: prevState.turn,
    day: prevState.day,
    phase: prevState.phase,
    timestamp: clockLabel,
    kind: 'elimination',
    residentId: target.id,
    residentName: target.nickname,
    residentColor: target.appearance.shirtColor,
    roomId: 'sala_estar',
    speech: voteResult.farewell,
    eventText,
    remainingCount,
  };

  // Note: apiCallCount for /api/simulate/vote is incremented once when the HTTP call succeeds.
  return {
    ...prevState,
    activeAnnouncement: event,
    lastManualEventTurn: prevState.turn,
    residents: residentsWithMemory,
    feed: [feedEntry, ...prevState.feed].slice(0, MAX_FEED_ENTRIES),
  };
}

/**
 * Provocation 1: Banquet for 1 — gives +30 energy, -40 hunger, +15 mood to one active
 * resident in front of everyone else (who lose -5 affinity toward the VIP out of envy).
 */
export function applyBanquetForOne(
  prevState: HouseState,
  targetResidentId: string,
): HouseState {
  const target = prevState.residents.find(
    (r) => r.id === targetResidentId && !r.eliminated,
  );
  if (!target) return prevState;

  const { clockLabel } = getPhaseFromTurn(prevState.turn);
  const title = `Banquete Exclusivo · ${target.nickname}`;
  const message = `${target.nickname} recebeu um banquete especial na frente de toda a casa — os demais apenas assistiram.`;

  const event: DirectorEvent = {
    id: `banquet-${Date.now()}`,
    turn: prevState.turn,
    type: 'banquete',
    title,
    message,
  };

  const residents = prevState.residents.map((r) => {
    if (r.eliminated) return r;
    if (r.id === target.id) {
      return {
        ...r,
        energy: clamp(r.energy + 30, 0, 100),
        hunger: clamp(r.hunger - 40, 0, 100),
        mood: clamp(r.mood + 15, 0, 100),
        shortMemory: appendShortMemory(
          r.shortMemory,
          '[Alto-Falante] Você recebeu um Banquete Exclusivo na frente de todos — percebeu os olhares de inveja.',
        ),
      };
    }
    const nextAff = {
      ...r.affinities,
      [target.id]: clamp((r.affinities[target.id] ?? 0) - 5, -100, 100),
    };
    return {
      ...r,
      mood: clamp(r.mood - 4, 0, 100),
      affinities: nextAff,
      shortMemory: appendShortMemory(
        r.shortMemory,
        `[Alto-Falante] ${target.nickname} ganhou um banquete exclusivo enquanto o resto da casa ficou olhando.`,
      ),
    };
  });

  const feedEntry: FeedEntry = {
    id: event.id,
    turn: prevState.turn,
    day: prevState.day,
    phase: prevState.phase,
    timestamp: clockLabel,
    kind: 'director',
    roomId: 'cozinha',
    residentId: target.id,
    residentName: target.nickname,
    residentColor: target.appearance.shirtColor,
    eventText: `${title} — ${message}`,
  };

  return {
    ...prevState,
    activeAnnouncement: event,
    lastManualEventTurn: prevState.turn,
    residents,
    feed: [feedEntry, ...prevState.feed].slice(0, MAX_FEED_ENTRIES),
  };
}

/**
 * Provocation 2: Lock Duo in Room — moves 2 active residents into Quarto A or Sala do Aviso
 * and locks them inside for 2 turns to force direct confrontation or alliance.
 */
export function applyLockDuoInRoom(
  prevState: HouseState,
  residentAId: string,
  residentBId: string,
  roomId: 'quarto_a' | 'sala_aviso',
): HouseState {
  if (residentAId === residentBId) return prevState;
  const resA = prevState.residents.find((r) => r.id === residentAId && !r.eliminated);
  const resB = prevState.residents.find((r) => r.id === residentBId && !r.eliminated);
  if (!resA || !resB) return prevState;

  const { clockLabel } = getPhaseFromTurn(prevState.turn);
  const roomTiles = getRoomWalkableTiles(roomId);
  const tileA = roomTiles[Math.min(1, roomTiles.length - 1)] ?? { x: 3, z: 3 };
  const tileB =
    roomTiles.find((t) => t.x !== tileA.x || t.z !== tileA.z) ??
    roomTiles[0] ?? { x: 4, z: 3 };

  const roomName = ROOMS[roomId].name;
  const title = `Dupla Trancada · ${roomName}`;
  const message = `As trancas bateram! ${resA.nickname} e ${resB.nickname} foram trancados juntos em ${roomName} por 2 momentos.`;

  const event: DirectorEvent = {
    id: `lock-${Date.now()}`,
    turn: prevState.turn,
    type: 'trancar',
    title,
    message,
  };

  const residents = prevState.residents.map((r) => {
    if (r.eliminated) return r;
    if (r.id === resA.id || r.id === resB.id) {
      const partner = r.id === resA.id ? resB : resA;
      const dest = r.id === resA.id ? tileA : tileB;
      const lockedWord = getLockedWord(r.gender);
      return {
        ...r,
        position: { ...dest },
        path: [dest],
        roomId,
        occupyingBedId: null,
        lockedRoomId: roomId,
        lockedTurnsRemaining: 2,
        mood: clamp(r.mood - 5, 0, 100),
        shortMemory: appendShortMemory(
          r.shortMemory,
          `[Alto-Falante] Você foi ${lockedWord} com ${partner.nickname} em ${roomName} por 2 momentos!`,
        ),
      };
    }
    return {
      ...r,
      shortMemory: appendShortMemory(
        r.shortMemory,
        `[Alto-Falante] ${resA.nickname} e ${resB.nickname} ficaram trancados juntos em ${roomName}.`,
      ),
    };
  });

  const feedEntry: FeedEntry = {
    id: event.id,
    turn: prevState.turn,
    day: prevState.day,
    phase: prevState.phase,
    timestamp: clockLabel,
    kind: 'director',
    roomId,
    eventText: `${title} — ${message}`,
  };

  return {
    ...prevState,
    activeAnnouncement: event,
    lastManualEventTurn: prevState.turn,
    prioritySpotlightIds: [resA.id, resB.id],
    prioritySpotlightTurn: prevState.turn + 1,
    residents,
    feed: [feedEntry, ...prevState.feed].slice(0, MAX_FEED_ENTRIES),
  };
}

export const HOUSE_SECRET_CLUES: Array<{ id: string; title: string; message: string }> = [
  {
    id: 'clue_mala',
    title: 'Pista no Alto-Falante · Mala no Quarto A',
    message:
      'Recado curto no alto-falante: "Alguém escondeu comida particular dentro de uma mala no Quarto A desde o primeiro dia."',
  },
  {
    id: 'clue_bilhete',
    title: 'Pista no Alto-Falante · Bilhete Dobrado',
    message:
      'Recado curto no alto-falante: "Um bilhete escrito \'Cuidado na segunda noite\' foi encontrado perto do banheiro — e ainda está no bolso de alguém."',
  },
  {
    id: 'clue_passado',
    title: 'Pista no Alto-Falante · Velhos Conhecidos',
    message:
      'Recado curto no alto-falante: "Dois moradores desta casa já se conheciam lá fora antes da porta se fechar — e fingiram ser estranhos."',
  },
  {
    id: 'clue_lixo',
    title: 'Pista no Alto-Falante · Embalagem na Sala',
    message:
      'Recado curto no alto-falante: "Apareceu no lixo da Sala uma embalagem que não veio da geladeira da cozinha."',
  },
  {
    id: 'clue_estalo',
    title: 'Pista no Alto-Falante · Estalo Metálico',
    message:
      'Recado curto no alto-falante: "Toda vez que o relé da Sala do Aviso estala sozinho, alguém na casa acabou de quebrar uma promessa."',
  },
  {
    id: 'clue_madrugada',
    title: 'Pista no Alto-Falante · Cochicho da Madrugada',
    message:
      'Recado curto no alto-falante: "Dois moradores cochicharam perto do Quarto A antes de clarear combinando quem isolar na primeira votação."',
  },
];

/**
 * Provocation 3: Drop Secret Clue — chooses an unexplored true partial clue about a house
 * secret and broadcasts it through Sala do Aviso without naming names.
 */
export function applyDropSecretClue(prevState: HouseState): HouseState {
  const used = new Set(prevState.usedClueIds ?? []);
  const unused = HOUSE_SECRET_CLUES.filter((c) => !used.has(c.id));
  const chosen =
    unused.length > 0
      ? unused[0]
      : HOUSE_SECRET_CLUES[prevState.turn % HOUSE_SECRET_CLUES.length];

  const { clockLabel } = getPhaseFromTurn(prevState.turn);
  const event: DirectorEvent = {
    id: `clue-${Date.now()}-${chosen.id}`,
    turn: prevState.turn,
    type: 'pista',
    title: chosen.title,
    message: chosen.message,
  };

  const residents = prevState.residents.map((r) => {
    if (r.eliminated) return r;
    return {
      ...r,
      mood: clamp(r.mood - 4, 0, 100),
      shortMemory: appendShortMemory(
        r.shortMemory,
        `[Alto-Falante · Pista] ${chosen.message}`,
      ),
    };
  });

  const feedEntry: FeedEntry = {
    id: event.id,
    turn: prevState.turn,
    day: prevState.day,
    phase: prevState.phase,
    timestamp: clockLabel,
    kind: 'director',
    roomId: 'sala_aviso',
    eventText: `${chosen.title} — ${chosen.message}`,
  };

  const nextUsed = used.has(chosen.id)
    ? [...(prevState.usedClueIds ?? [])]
    : [...(prevState.usedClueIds ?? []), chosen.id];

  return {
    ...prevState,
    usedClueIds: nextUsed,
    activeAnnouncement: event,
    lastManualEventTurn: prevState.turn,
    residents,
    feed: [feedEntry, ...prevState.feed].slice(0, MAX_FEED_ENTRIES),
  };
}

export interface HouseThermometer {
  mostLoved: { resident: ResidentState; score: number } | null;
  houseTarget: { resident: ResidentState; score: number } | null;
  topDuo: { a: ResidentState; b: ResidentState; score: number } | null;
}

/**
 * Local zero-API House Thermometer calculated strictly across active residents.
 */
export function computeHouseThermometer(
  residents: ResidentState[],
): HouseThermometer {
  const active = getActiveResidents(residents);
  if (active.length === 0) {
    return { mostLoved: null, houseTarget: null, topDuo: null };
  }

  const scored = active.map((r) => ({
    resident: r,
    score: getAverageReceivedAffinity(r.id, active),
  }));
  scored.sort((a, b) => b.score - a.score);

  const mostLoved = scored[0] ?? null;
  const houseTarget = scored[scored.length - 1] ?? null;

  let topDuo: HouseThermometer['topDuo'] = null;
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i];
      const b = active[j];
      const mutual = Math.round(
        ((a.affinities[b.id] ?? 0) + (b.affinities[a.id] ?? 0)) / 2,
      );
      if (!topDuo || mutual > topDuo.score) {
        topDuo = { a, b, score: mutual };
      }
    }
  }

  return { mostLoved, houseTarget, topDuo };
}

/**
 * Generates an automatic zero-API "Edição do Dia" (Netflix / BBB style) recap
 * summarizing the episode title, Top 3 memorable scenes, and Thermometer shifts.
 */
export function buildDayRecap(
  day: number,
  house: HouseState,
  baselineAffinities?: Record<string, number>,
): DayRecapSummary {
  const dayEntries = house.feed.filter((e) => e.day === day);
  const pool = dayEntries.length > 0 ? dayEntries : house.feed.slice(0, 24);

  const elimEntry = pool.find((e) => e.kind === 'elimination');
  const leakEntry = pool.find((e) => e.kind === 'leak');
  const directorEntry = pool.find((e) => e.kind === 'director');

  const negEntries = pool
    .filter((e) => e.kind === 'resident' && (e.deltaAffinity ?? 0) < 0)
    .sort((a, b) => (a.deltaAffinity ?? 0) - (b.deltaAffinity ?? 0));
  const strongestNeg = negEntries[0] ?? null;

  const whisperEntry =
    pool.find(
      (e) =>
        e.kind === 'resident' &&
        e.action === 'sussurrar' &&
        Boolean(e.speech && e.speech.trim().length > 0),
    ) ?? null;

  const shortClean = (name?: string | null) =>
    (name ?? '').replace(/^(Dona|Seu)\s+/i, '').split(/\s+/)[0] || 'Morador';

  // Episode title from the day's biggest dramatic event
  let episodeTitle = `Dia ${day}: Alianças e Suspeitas`;
  if (elimEntry) {
    episodeTitle = `Dia ${day}: A Saída de ${shortClean(elimEntry.residentName)}`;
  } else if (leakEntry) {
    episodeTitle = leakEntry.leakAnonymous
      ? `Dia ${day}: Vazamento Anônimo no Alto-Falante`
      : `Dia ${day}: O Vazamento de ${shortClean(leakEntry.leakSourceName)}`;
  } else if (directorEntry?.eventText) {
    const headline = directorEntry.eventText.split('—')[0]?.trim();
    episodeTitle = `Dia ${day}: ${headline || 'Reviravolta na Casa'}`;
  } else if (strongestNeg && strongestNeg.targetName) {
    episodeTitle = `Dia ${day}: Atrito entre ${shortClean(strongestNeg.residentName)} e ${shortClean(strongestNeg.targetName)}`;
  } else if (whisperEntry) {
    episodeTitle = `Dia ${day}: Pactos de Bastidores`;
  }

  // Top 3 Cenas Marcantes (deduplicated)
  const topScenes: DayRecapScene[] = [];
  const usedIds = new Set<string>();
  const pushScene = (entry: FeedEntry | null | undefined, scene: DayRecapScene) => {
    if (!entry || usedIds.has(entry.id) || topScenes.length >= 3) return;
    usedIds.add(entry.id);
    topScenes.push(scene);
  };

  if (elimEntry) {
    pushScene(elimEntry, {
      id: elimEntry.id,
      tag: 'Eliminação',
      tone: 'elimination',
      title: elimEntry.eventText ?? `${shortClean(elimEntry.residentName)} deixou a casa`,
      summary: elimEntry.speech
        ? `“${elimEntry.speech}”`
        : 'Votação secreta mudou os rumos da temporada.',
      turn: elimEntry.turn,
    });
  }

  if (leakEntry) {
    pushScene(leakEntry, {
      id: leakEntry.id,
      tag: 'Vazamento',
      tone: 'tension',
      title: leakEntry.leakAnonymous
        ? 'Fala anônima exposta na Sala do Aviso'
        : `Fala de ${shortClean(leakEntry.leakSourceName)} vazada no alto-falante`,
      summary: leakEntry.speech ? `“${leakEntry.speech}”` : leakEntry.eventText ?? '',
      turn: leakEntry.turn,
    });
  }

  if (strongestNeg) {
    pushScene(strongestNeg, {
      id: strongestNeg.id,
      tag: `Tensão ${strongestNeg.deltaAffinity}`,
      tone: 'tension',
      title: `${shortClean(strongestNeg.residentName)} × ${shortClean(strongestNeg.targetName)} (${ROOMS[strongestNeg.roomId].shortName})`,
      summary: strongestNeg.speech
        ? `“${strongestNeg.speech}”`
        : 'Clima fechou entre os moradores durante o dia.',
      turn: strongestNeg.turn,
    });
  }

  if (whisperEntry) {
    pushScene(whisperEntry, {
      id: whisperEntry.id,
      tag: 'Segredo',
      tone: 'secret',
      title: whisperEntry.targetName
        ? `${shortClean(whisperEntry.residentName)} sussurrou para ${shortClean(whisperEntry.targetName)}`
        : `Sussurro em ${ROOMS[whisperEntry.roomId].shortName}`,
      summary: `“${whisperEntry.speech}”`,
      turn: whisperEntry.turn,
    });
  }

  if (directorEntry) {
    const [head, ...rest] = (directorEntry.eventText ?? '').split('—');
    pushScene(directorEntry, {
      id: directorEntry.id,
      tag: 'Alto-Falante',
      tone: 'event',
      title: head?.trim() || 'Evento da Casa',
      summary: rest.join('—').trim() || directorEntry.eventText || '',
      turn: directorEntry.turn,
    });
  }

  // Fill remaining slots with best spoken dialogues of the day if < 3
  if (topScenes.length < 3) {
    const spoken = pool
      .filter(
        (e) =>
          e.kind === 'resident' &&
          !usedIds.has(e.id) &&
          Boolean(e.speech && e.speech.trim().length > 0),
      )
      .sort(
        (a, b) =>
          Math.abs(b.deltaAffinity ?? 0) - Math.abs(a.deltaAffinity ?? 0),
      );
    for (const s of spoken) {
      if (topScenes.length >= 3) break;
      const d = s.deltaAffinity ?? 0;
      pushScene(s, {
        id: s.id,
        tag: d < 0 ? `Atrito ${d}` : d > 0 ? `Aliança +${d}` : 'Cena',
        tone: d < 0 ? 'tension' : s.action === 'sussurrar' ? 'secret' : 'event',
        title: s.targetName
          ? `${shortClean(s.residentName)} com ${shortClean(s.targetName)}`
          : `${shortClean(s.residentName)} em ${ROOMS[s.roomId].shortName}`,
        summary: `“${s.speech}”`,
        turn: s.turn,
      });
    }
  }

  // Thermometer variation (who rose most & dropped most)
  const active = getActiveResidents(house.residents);
  const startMap = baselineAffinities ?? house.dayStartAffinities ?? {};
  const shifts = active.map((r) => {
    const current = getAverageReceivedAffinity(r.id, active);
    const prev = typeof startMap[r.id] === 'number' ? startMap[r.id] : current;
    const delta = Math.round((current - prev) * 10) / 10;
    return { resident: r, delta, current };
  });

  const sortedUp = [...shifts].sort(
    (a, b) => b.delta - a.delta || b.current - a.current,
  );
  const sortedDown = [...shifts].sort(
    (a, b) => a.delta - b.delta || a.current - b.current,
  );

  const biggestRiser = sortedUp[0] ?? null;
  const biggestFaller =
    sortedDown.find((s) => s.resident.id !== biggestRiser?.resident.id) ??
    sortedDown[0] ??
    null;

  const eliminationsToday = house.residents.filter(
    (r) =>
      r.eliminated &&
      r.eliminatedTurn !== null &&
      getPhaseFromTurn(r.eliminatedTurn).day === day,
  );

  return {
    day,
    episodeTitle,
    topScenes,
    biggestRiser,
    biggestFaller,
    eliminationsToday,
  };
}
