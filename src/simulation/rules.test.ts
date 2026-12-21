import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyConfessionalEntry,
  applyDirectorEvent,
  applyTurnDecisions,
  buildResidentPerceptionSummary,
  canPerceive,
  createInitialHouseState,
  generateOfflineConfessional,
  generateOfflineDecisions,
  getAutomaticEpisodeEvent,
  getPhaseFromTurn,
  sanitizeInWorldText,
  validateAndNormalizeDecisions,
} from './rules';
import { getRoomAt, isWalkable } from './grid';
import type { ResidentTurnDecision } from './types';

test('spatial perception isolates private rooms and whispers', () => {
  const inQuartoA = { id: 'a', roomId: 'quarto_a' as const, position: { x: 5, z: 3 } };
  const inQuartoB = { id: 'b', roomId: 'quarto_b' as const, position: { x: 7, z: 3 } };
  const alsoQuartoA = { id: 'c', roomId: 'quarto_a' as const, position: { x: 2, z: 5 } };

  // Only 2 tiles apart across the bedroom wall — must NOT hear!
  assert.equal(canPerceive(inQuartoA, inQuartoB, 'falar'), false);
  // Same closed room — DOES hear!
  assert.equal(canPerceive(inQuartoA, alsoQuartoA, 'falar'), true);

  // Open areas within 4 tiles hear each other
  const kitchen = { id: 'k', roomId: 'cozinha' as const, position: { x: 7, z: 10 } };
  const livingNear = { id: 'l', roomId: 'sala_estar' as const, position: { x: 9, z: 10 } };
  const yardFar = { id: 'y', roomId: 'quintal' as const, position: { x: 19, z: 13 } };
  assert.equal(canPerceive(livingNear, kitchen, 'falar'), true);
  assert.equal(canPerceive(yardFar, kitchen, 'falar'), false);

  // Whisper only heard by target
  assert.equal(canPerceive(alsoQuartoA, inQuartoA, 'sussurrar', 'c'), true);
  assert.equal(canPerceive(alsoQuartoA, inQuartoA, 'sussurrar', 'b'), false);
});

test('pensamento_interno never leaks to other residents memories', () => {
  const house = createInitialHouseState();
  const decisions = generateOfflineDecisions(house);
  const carlaDecision = decisions.find((d) => d.id === 'carla')!;
  carlaDecision.fala = 'Bom dia pessoal na cozinha.';
  carlaDecision.pensamento_interno = 'SEGREDO_BISCOITO_EXCLUSIVO_CARLA';

  const next = applyTurnDecisions(house, decisions);
  for (const r of next.residents) {
    if (r.id === 'carla') {
      assert.equal(r.currentThought, 'SEGREDO_BISCOITO_EXCLUSIVO_CARLA');
    } else {
      assert.equal(
        r.shortMemory.some((m) => m.includes('SEGREDO_BISCOITO_EXCLUSIVO_CARLA')),
        false,
        `Private thought leaked to ${r.id}`,
      );
    }
  }
});

test('perception payload separates visible facts from private secrets for anti-telepathy', () => {
  const house = createInitialHouseState();
  const carla = house.residents.find((r) => r.id === 'carla')!;
  const summary = buildResidentPerceptionSummary(carla, house.residents, house);

  assert.ok('fatos_visiveis_ao_morador' in summary);
  assert.ok('segredo_privado_somente_dele' in summary);
  assert.ok(
    summary.segredo_privado_somente_dele.segredo_ou_gatilho
      .toLowerCase()
      .includes('biscoitos'),
  );
  // Visible neighbors never include another resident's secret
  const serializedVisible = JSON.stringify(summary.fatos_visiveis_ao_morador);
  assert.equal(serializedVisible.includes('Cuidado na segunda noite'), false);
});

test('fridge stock decreases when eating and blocks eating when empty', () => {
  const house = createInitialHouseState();
  house.foodStock = 1;
  const decisions = generateOfflineDecisions(house);

  // Force two residents to eat
  decisions[0] = {
    ...decisions[0],
    acao: 'comer',
    destino: { x: 2, z: 9 },
  };
  decisions[1] = {
    ...decisions[1],
    acao: 'comer',
    destino: { x: 2, z: 9 },
  };

  const next = applyTurnDecisions(house, decisions);
  assert.equal(next.foodStock, 0);
  const second = next.residents.find((r) => r.id === decisions[1].id)!;
  assert.ok(second.currentSpeech.toLowerCase().includes('vazia'));
});

test('only 8 beds exist so 9th and 10th sleepers trigger conflict', () => {
  const house = createInitialHouseState();
  const allSleep: ResidentTurnDecision[] = house.residents.map((r) => ({
    id: r.id,
    acao: 'dormir',
    destino: { x: 2, z: 2 },
    fala: '',
    pensamento_interno: 'Quero dormir.',
    alvo_id: null,
    delta_afinidade: 0,
    resumo_memoria: r.longMemory,
  }));

  const next = applyTurnDecisions(house, allSleep);
  const sleepers = next.residents.filter((r) => r.occupyingBedId !== null);
  const leftOut = next.residents.filter((r) => r.occupyingBedId === null);

  assert.equal(sleepers.length, 8);
  assert.equal(leftOut.length, 2);
});

test('validation snaps invalid coordinates and strips meta-AI terms', () => {
  const house = createInitialHouseState();
  const normalized = validateAndNormalizeDecisions(
    [
      {
        id: 'carla',
        acao: 'andar',
        destino: { x: 0, z: 0 },
        fala: 'Como uma IA nessa simulação de prompt e algoritmo, vou andar.',
        pensamento_interno: 'Neste turno do jogo e sistema vou pensar no código.',
        alvo_id: 'bruno',
        delta_afinidade: 999,
        resumo_memoria: 'ok',
      },
    ],
    house.residents,
  );

  const carla = normalized.find((d) => d.id === 'carla')!;
  assert.equal(isWalkable(carla.destino.x, carla.destino.z), true);
  assert.equal(carla.delta_afinidade, 15);
  assert.equal(/simula[cç][aã]o|prompt|turno|algoritmo/i.test(carla.fala), false);
  assert.equal(/sistema|c[óo]digo|jogo/i.test(carla.pensamento_interno), false);
  assert.equal(sanitizeInWorldText('Neste turno da simulação').includes('turno'), false);
});

test('day/afternoon/night cycle and Director supply events work correctly', () => {
  assert.equal(getPhaseFromTurn(1).phase, 'manha');
  assert.equal(getPhaseFromTurn(5).phase, 'tarde');
  assert.equal(getPhaseFromTurn(9).phase, 'noite');
  assert.equal(getPhaseFromTurn(13).day, 2);
  assert.equal(getPhaseFromTurn(13).phase, 'manha');

  const house = createInitialHouseState();
  const resupplied = applyDirectorEvent(
    house,
    'suprimentos',
    'Chegada de Suprimentos',
    'Uma caixa de mantimentos chegou na porta.',
  );
  assert.equal(resupplied.foodStock, house.foodStock + 10);
  assert.equal(resupplied.activeAnnouncement?.title, 'Chegada de Suprimentos');
  assert.equal(resupplied.lastManualEventTurn, house.turn);
});

test('anti-repetition tracks up to 3 recent speeches and feeds them into perception', () => {
  let state = createInitialHouseState();
  const lines = [
    'Primeira fala da Carla na cozinha.',
    'Segunda fala diferente sobre o corredor.',
    'Terceira fala observando a sala.',
    'Quarta fala descartando a primeira.',
  ];

  for (const line of lines) {
    const decisions = generateOfflineDecisions(state).map((d) =>
      d.id === 'carla' ? { ...d, acao: 'falar' as const, fala: line } : d,
    );
    state = applyTurnDecisions(state, decisions);
  }

  const carla = state.residents.find((r) => r.id === 'carla')!;
  assert.deepEqual(carla.recentSpeeches, lines.slice(-3));

  const summary = buildResidentPerceptionSummary(carla, state.residents, state);
  assert.deepEqual(
    summary.fatos_visiveis_ao_morador.falas_ja_ditas_proibido_repetir,
    lines.slice(-3),
  );
});

test('turnsInSameRoom triggers circulation incentive and moves stuck offline residents', () => {
  const house = createInitialHouseState();
  const carla = house.residents.find((r) => r.id === 'carla')!;
  carla.turnsInSameRoom = 2;
  carla.energy = 80;
  carla.hunger = 25;

  const summary = buildResidentPerceptionSummary(carla, house.residents, house);
  assert.equal(summary.fatos_visiveis_ao_morador.turnos_seguidos_no_mesmo_comodo, 2);
  assert.ok(summary.fatos_visiveis_ao_morador.incentivo_circulacao);

  const decisions = generateOfflineDecisions(house);
  const carlaDecision = decisions.find((d) => d.id === 'carla')!;
  assert.equal(carlaDecision.acao, 'andar');
  const destRoom = getRoomAt(carlaDecision.destino.x, carlaDecision.destino.z);
  assert.notEqual(destRoom, carla.roomId);
});

test('Episode Clock triggers automatic twists at T4, T7, T10, T14 and respects manual events', () => {
  assert.equal(getAutomaticEpisodeEvent(3, 0), null);
  assert.equal(getAutomaticEpisodeEvent(4, 0)?.type, 'aviso');
  assert.equal(getAutomaticEpisodeEvent(7, 0)?.type, 'energia');
  assert.equal(getAutomaticEpisodeEvent(7, 0)?.outageTurns, 2);
  assert.equal(getAutomaticEpisodeEvent(10, 0)?.type, 'votacao');
  assert.equal(getAutomaticEpisodeEvent(14, 0)?.type, 'suprimentos');
  // Suppressed if manual Director event happened on the previous turn
  assert.equal(getAutomaticEpisodeEvent(4, 3), null);
  assert.equal(getAutomaticEpisodeEvent(7, 6), null);

  // Verify T7 outage applies in applyTurnDecisions
  let house = createInitialHouseState();
  house.turn = 6;
  const next = applyTurnDecisions(house, generateOfflineDecisions(house));
  assert.equal(next.turn, 7);
  assert.equal(next.powerOutageTurns, 2);
  assert.equal(next.activeAnnouncement?.type, 'energia');
});

test('Confessional records golden feed entry privately without leaking to other residents', () => {
  const house = createInitialHouseState();
  const marina = house.residents.find((r) => r.id === 'marina')!;
  const offline = generateOfflineConfessional(
    marina,
    house.residents,
    'O que você está escondendo?',
  );
  assert.ok(offline.answer.length > 10);

  const next = applyConfessionalEntry(
    house,
    'marina',
    'O que você está escondendo?',
    'CONFISSAO_PRIVADA_MARINA_UNICA',
    'Alívio no confessionário.',
    1,
  );

  assert.equal(next.apiCallCount, 1);
  assert.equal(next.feed[0].kind, 'confessional');
  assert.equal(next.feed[0].residentId, 'marina');
  assert.equal(next.feed[0].roomId, 'sala_aviso');
  assert.equal(next.feed[0].speech, 'CONFISSAO_PRIVADA_MARINA_UNICA');

  for (const r of next.residents) {
    if (r.id === 'marina') {
      assert.ok(r.shortMemory.some((m) => m.includes('Confessionário privado')));
    } else {
      assert.equal(
        r.shortMemory.some((m) => m.includes('CONFISSAO_PRIVADA_MARINA_UNICA') || m.includes('Confessionário')),
        false,
        `Confessional leaked to ${r.id}`,
      );
    }
  }
});
