import {
  buildResidentPerceptionSummary,
  generateOfflineConfessional,
  generateOfflineDecisions,
  getPhaseLabel,
  selectSpotlightResidents,
} from './rules';
import type {
  HouseState,
  ResidentState,
  ResidentTurnDecision,
} from './types';

export interface TurnExecutionResult {
  decisions: ResidentTurnDecision[];
  apiCalls: number;
  usedFallback?: boolean;
}

export interface ConfessionalResult {
  answer: string;
  thought: string;
  apiCalls: number;
}

export class QuotaRateLimitError extends Error {
  public readonly retryAfterMs: number;
  constructor(message: string, retryAfterMs = 4000) {
    super(message);
    this.name = 'QuotaRateLimitError';
    this.retryAfterMs = retryAfterMs;
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function postTurnRequest(
  payload: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<{ decisions: ResidentTurnDecision[]; apiCalls: number }> {
  let attempt = 0;
  const maxClientRetries = 2;

  while (attempt <= maxClientRetries) {
    const res = await fetch('/api/simulate/turn', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });

    if (res.status === 429) {
      const body = await res.json().catch(() => ({}));
      if (attempt < maxClientRetries) {
        const waitMs = 1500 * Math.pow(2, attempt);
        await sleep(waitMs);
        attempt += 1;
        continue;
      }
      throw new QuotaRateLimitError(
        body?.error ||
          'Limite de cota da API atingido (429). Aguarde um instante ou clique em "Continuar turno".',
        4500,
      );
    }

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(
        body?.error || `Falha na chamada do servidor (HTTP ${res.status}).`,
      );
    }

    const data = await res.json();
    return {
      decisions: Array.isArray(data.decisions) ? data.decisions : [],
      apiCalls: typeof data.apiCalls === 'number' ? data.apiCalls : 1,
    };
  }

  throw new QuotaRateLimitError('Limite de cota atingido (429).', 5000);
}

/**
 * Executes a simulation turn according to the selected quota mode:
 * - 'offline': 100% local deterministic script (0 API calls)
 * - 'batch': 1 single structured Gemini API call for all 10 residents
 * - 'hybrid': up to 3 spotlight residents queued sequentially with configurable delay,
 *   while the remaining 7 run lightweight client routine decisions.
 */
export async function executeSimulationTurn(
  house: HouseState,
  signal?: AbortSignal,
): Promise<TurnExecutionResult> {
  if (house.mode === 'offline') {
    return {
      decisions: generateOfflineDecisions(house),
      apiCalls: 0,
    };
  }

  const houseSummary = {
    dia: house.day,
    periodo: getPhaseLabel(house.phase),
    comida_geladeira: house.foodStock,
    sem_energia: house.powerOutageTurns > 0,
    aviso_alto_falante: house.activeAnnouncement
      ? `${house.activeAnnouncement.title}: ${house.activeAnnouncement.message}`
      : null,
  };

  if (house.mode === 'batch') {
    const summaries = house.residents.map((r) =>
      buildResidentPerceptionSummary(r, house.residents, house),
    );
    const result = await postTurnRequest(
      {
        mode: 'batch',
        model: house.model,
        houseSummary,
        residents: summaries,
      },
      signal,
    );
    return result;
  }

  // Hybrid mode: 3 spotlight residents called sequentially via queue with configurable delay
  const spotlightIds = new Set(selectSpotlightResidents(house.residents, house.turn, 3));
  const localDecisions = generateOfflineDecisions(
    house,
    new Set(house.residents.filter((r) => !spotlightIds.has(r.id)).map((r) => r.id)),
  );

  const aiDecisions: ResidentTurnDecision[] = [];
  let apiCalls = 0;

  const spotlightResidents = house.residents.filter((r) => spotlightIds.has(r.id));
  for (let i = 0; i < spotlightResidents.length; i++) {
    const r = spotlightResidents[i];
    const summary = buildResidentPerceptionSummary(r, house.residents, house);
    const res = await postTurnRequest(
      {
        mode: 'single',
        model: house.model,
        houseSummary,
        residents: [summary],
      },
      signal,
    );
    aiDecisions.push(...res.decisions);
    apiCalls += res.apiCalls;

    if (i < spotlightResidents.length - 1 && house.hybridDelayMs > 0) {
      await sleep(house.hybridDelayMs);
    }
  }

  return {
    decisions: [...aiDecisions, ...localDecisions],
    apiCalls,
  };
}

/**
 * Calls POST /api/simulate/confessional (or rich offline fallback in Demo Offline mode)
 * for a private, candid 1-on-1 interview inside Sala do Aviso.
 */
export async function requestConfessionalResponse(
  house: HouseState,
  resident: ResidentState,
  question: string,
): Promise<ConfessionalResult> {
  if (house.mode === 'offline') {
    const local = generateOfflineConfessional(resident, house.residents, question);
    return {
      answer: local.answer,
      thought: local.thought,
      apiCalls: 0,
    };
  }

  const houseSummary = {
    dia: house.day,
    periodo: getPhaseLabel(house.phase),
    comida_geladeira: house.foodStock,
    sem_energia: house.powerOutageTurns > 0,
    aviso_alto_falante: house.activeAnnouncement
      ? `${house.activeAnnouncement.title}: ${house.activeAnnouncement.message}`
      : null,
  };

  const summary = buildResidentPerceptionSummary(resident, house.residents, house);

  const res = await fetch('/api/simulate/confessional', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: house.model,
      resident: summary,
      question,
      houseSummary,
    }),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(
      body?.error || `Erro no confessionário (HTTP ${res.status}).`,
    );
  }

  const data = await res.json();
  return {
    answer: String(data.resposta ?? ''),
    thought: String(data.pensamento_interno ?? ''),
    apiCalls: typeof data.apiCalls === 'number' ? data.apiCalls : 1,
  };
}
