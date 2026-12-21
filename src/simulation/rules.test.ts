import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HOUSE_SECRET_CLUES,
  applyBanquetForOne,
  applyConfessionalEntry,
  applyDirectorEvent,
  applyDropSecretClue,
  applyElimination,
  applyLeakToSpeaker,
  applyLockDuoInRoom,
  applyTurnDecisions,
  buildDayRecap,
  buildResidentPerceptionSummary,
  canPerceive,
  computeHouseThermometer,
  createInitialHouseState,
  generateOfflineConfessional,
  generateOfflineDecisions,
  generateOfflineVoteSession,
  getActiveResidents,
  getAutomaticEpisodeEvent,
  getEliminatedWord,
  getLockedWord,
  getPairKey,
  getPhaseFromTurn,
  resolveVoteSession,
  sanitizeInWorldText,
  validateAndNormalizeDecisions,
} from './rules';
import { getRoomAt, isWalkable } from './grid';
import type { FeedEntry, ResidentTurnDecision } from './types';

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
        pensamento_interno: 'Neste turno do sistema e código, esse jogo de bastidores está tenso.',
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
  assert.equal(/sistema|c[óo]digo/i.test(carla.pensamento_interno), false);
  assert.ok(
    carla.pensamento_interno.toLowerCase().includes('jogo de bastidores'),
    'Natural PT-BR reality phrase "jogo de bastidores" must be preserved',
  );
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

test('applyLeakToSpeaker named leak drops target affinity and injects memory; anonymous skips fallout', () => {
  const house = createInitialHouseState();
  const rafaBefore = house.residents.find((r) => r.id === 'rafa')!;
  const marinaBefore = house.residents.find((r) => r.id === 'marina')!;
  const initialMarinaAff = marinaBefore.affinities.rafa ?? 0;

  const secretEntry: FeedEntry = {
    id: 'secret-1',
    turn: 2,
    day: 1,
    phase: 'manha',
    timestamp: '09:30',
    kind: 'confessional',
    residentId: 'rafa',
    residentName: rafaBefore.nickname,
    residentColor: rafaBefore.appearance.shirtColor,
    roomId: 'sala_aviso',
    speech: 'A Marina não joga limpo e eu não confio nela.',
  };

  // Named leak
  const afterNamed = applyLeakToSpeaker(house, secretEntry, false);
  assert.equal(afterNamed.feed[0].kind, 'leak');
  assert.equal(afterNamed.feed[0].leakAnonymous, false);
  assert.equal(afterNamed.feed[0].targetId, 'marina');
  assert.equal(afterNamed.feed[0].deltaAffinity, -14);

  const marinaAfterNamed = afterNamed.residents.find((r) => r.id === 'marina')!;
  assert.equal(marinaAfterNamed.affinities.rafa, initialMarinaAff - 14);
  assert.ok(
    marinaAfterNamed.shortMemory.some((m) => m.includes('[Alto-Falante · Vazamento]')),
  );

  // Anonymous leak
  const afterAnon = applyLeakToSpeaker(house, secretEntry, true);
  assert.equal(afterAnon.feed[0].kind, 'leak');
  assert.equal(afterAnon.feed[0].leakAnonymous, true);
  assert.equal(afterAnon.feed[0].deltaAffinity, 0);
  const marinaAfterAnon = afterAnon.residents.find((r) => r.id === 'marina')!;
  assert.equal(marinaAfterAnon.affinities.rafa, initialMarinaAff);
  assert.ok(
    afterAnon.activeAnnouncement?.message.startsWith('Alguém disse nesta casa:'),
  );
});

test('secret voting resolves ties by lowest average affinity and elimination is irreversible', () => {
  const house = createInitialHouseState();
  // Create a 5-5 tie between carla and bruno across all 10 voters;
  // give carla clearly lower received affinity so tie-breaker eliminates carla.
  const tweakedResidents = house.residents.map((r) => ({
    ...r,
    affinities: {
      ...r.affinities,
      carla: r.id === 'carla' ? 0 : -40,
      bruno: r.id === 'bruno' ? 0 : 25,
    },
  }));
  const tweakedHouse = { ...house, residents: tweakedResidents };

  const voteResult = resolveVoteSession(
    tweakedHouse,
    [
      { voterId: 'tico', targetId: 'carla', reason: 'Cobra demais.' },
      { voterId: 'neide', targetId: 'carla', reason: 'Muito ríspida.' },
      { voterId: 'bruno', targetId: 'carla', reason: 'Quer mandar na casa.' },
      { voterId: 'julia', targetId: 'carla', reason: 'Me assusta.' },
      { voterId: 'diego', targetId: 'carla', reason: 'Esconde algo.' },
      { voterId: 'carla', targetId: 'bruno', reason: 'Pavio curto.' },
      { voterId: 'rafa', targetId: 'bruno', reason: 'Clima pesado.' },
      { voterId: 'bia', targetId: 'bruno', reason: 'Me ignorou.' },
      { voterId: 'marina', targetId: 'bruno', reason: 'Impulsivo.' },
      { voterId: 'arnaldo', targetId: 'bruno', reason: 'Não segue regras.' },
    ],
    'Vocês ainda vão sentir falta de ordem aqui.',
  );

  assert.equal(voteResult.eliminatedId, 'carla');
  assert.ok(voteResult.tieBreakerNote);
  assert.equal(voteResult.tally.carla, 5);
  assert.equal(voteResult.tally.bruno, 5);

  // Also test full offline vote session
  const offlineVote = generateOfflineVoteSession(tweakedHouse);
  assert.equal(offlineVote.ballots.length, 10);
  assert.ok(offlineVote.eliminatedId);

  // Apply irreversible elimination
  const afterElim = applyElimination(tweakedHouse, voteResult);
  assert.equal(getActiveResidents(afterElim.residents).length, 9);
  const elimCarla = afterElim.residents.find((r) => r.id === 'carla')!;
  assert.equal(elimCarla.eliminated, true);
  assert.equal(elimCarla.eliminatedTurn, tweakedHouse.turn);
  assert.equal(afterElim.feed[0].kind, 'elimination');
  assert.equal(afterElim.feed[0].remainingCount, 9);

  // Subsequent turn skips eliminated resident completely
  const nextDecisions = generateOfflineDecisions(afterElim);
  assert.equal(
    nextDecisions.some((d) => d.id === 'carla'),
    false,
  );
  const afterTurn = applyTurnDecisions(afterElim, nextDecisions);
  assert.equal(
    afterTurn.feed.some((e) => e.turn === afterTurn.turn && e.residentId === 'carla'),
    false,
  );

  // House thermometer ignores eliminated residents
  const thermo = computeHouseThermometer(afterElim.residents);
  assert.notEqual(thermo.mostLoved?.resident.id, 'carla');
  assert.notEqual(thermo.houseTarget?.resident.id, 'carla');
  assert.notEqual(thermo.topDuo?.a.id, 'carla');
  assert.notEqual(thermo.topDuo?.b.id, 'carla');
});

test('applyLockDuoInRoom locks two residents in target room for 2 turns', () => {
  const house = createInitialHouseState();
  const locked = applyLockDuoInRoom(house, 'carla', 'tico', 'sala_aviso');
  const carla0 = locked.residents.find((r) => r.id === 'carla')!;
  const tico0 = locked.residents.find((r) => r.id === 'tico')!;

  assert.equal(carla0.roomId, 'sala_aviso');
  assert.equal(tico0.roomId, 'sala_aviso');
  assert.equal(carla0.lockedRoomId, 'sala_aviso');
  assert.equal(carla0.lockedTurnsRemaining, 2);

  // Try to move carla to cozinha during turn — validation must keep her in sala_aviso!
  const turn1Decisions = generateOfflineDecisions(locked).map((d) =>
    d.id === 'carla' ? { ...d, acao: 'andar' as const, destino: { x: 4, z: 11 } } : d,
  );
  const after1 = applyTurnDecisions(locked, turn1Decisions);
  const carla1 = after1.residents.find((r) => r.id === 'carla')!;
  assert.equal(carla1.roomId, 'sala_aviso');
  assert.equal(carla1.lockedTurnsRemaining, 1);

  const after2 = applyTurnDecisions(after1, generateOfflineDecisions(after1));
  const carla2 = after2.residents.find((r) => r.id === 'carla')!;
  assert.equal(carla2.roomId, 'sala_aviso');
  assert.equal(carla2.lockedTurnsRemaining, 0);
  assert.equal(carla2.lockedRoomId, null);
});

test('applyBanquetForOne and applyDropSecretClue work as specified', () => {
  const house = createInitialHouseState();
  const ticoBefore = house.residents.find((r) => r.id === 'tico')!;
  const carlaBefore = house.residents.find((r) => r.id === 'carla')!;
  const initialCarlaAffToTico = carlaBefore.affinities.tico ?? 0;

  const afterBanquet = applyBanquetForOne(house, 'tico');
  const ticoAfter = afterBanquet.residents.find((r) => r.id === 'tico')!;
  const carlaAfter = afterBanquet.residents.find((r) => r.id === 'carla')!;
  assert.equal(ticoAfter.energy, Math.min(100, ticoBefore.energy + 30));
  assert.equal(ticoAfter.hunger, Math.max(0, ticoBefore.hunger - 40));
  assert.equal(carlaAfter.affinities.tico, initialCarlaAffToTico - 5);

  const clue1 = applyDropSecretClue(afterBanquet);
  const clue2 = applyDropSecretClue(clue1);
  assert.equal(clue1.usedClueIds.length, 1);
  assert.equal(clue2.usedClueIds.length, 2);
  assert.notEqual(clue1.usedClueIds[0], clue2.usedClueIds[1]);
  assert.ok(HOUSE_SECRET_CLUES.length >= 6);
});

test('v5 gender agreement, eliminatedOrder, and no LIVE double-count on elimination', () => {
  assert.equal(getEliminatedWord('f'), 'eliminada');
  assert.equal(getEliminatedWord('m'), 'eliminado');
  assert.equal(getLockedWord('f'), 'trancada');
  assert.equal(getLockedWord('m'), 'trancado');

  const house = createInitialHouseState();
  house.apiCallCount = 5;

  const carlaVote = resolveVoteSession(
    house,
    house.residents.map((r) => ({
      voterId: r.id,
      targetId: r.id === 'carla' ? 'rafa' : 'carla',
      reason: 'Pressão demais.',
    })),
    'Boa sorte sem mim.',
    1,
  );
  const afterCarla = applyElimination(house, carlaVote);
  const elimCarla = afterCarla.residents.find((r) => r.id === 'carla')!;
  assert.equal(elimCarla.eliminatedOrder, 10);
  // apiCallCount must NOT be incremented again by applyElimination (requestVoteSession counts it once)
  assert.equal(afterCarla.apiCallCount, 5);
  assert.ok(afterCarla.feed[0].eventText?.includes('foi eliminada'));
  assert.equal(afterCarla.feed[0].eventText?.includes('eliminado(a)'), false);

  const rafaVote = resolveVoteSession(
    afterCarla,
    getActiveResidents(afterCarla.residents).map((r) => ({
      voterId: r.id,
      targetId: r.id === 'rafa' ? 'tico' : 'rafa',
      reason: 'Muito estratégico.',
    })),
    'Valeu, galera.',
    1,
  );
  const afterRafa = applyElimination(afterCarla, rafaVote);
  const elimRafa = afterRafa.residents.find((r) => r.id === 'rafa')!;
  assert.equal(elimRafa.eliminatedOrder, 9);
  assert.ok(afterRafa.feed[0].eventText?.includes('foi eliminado'));
});

test('v5 Conflict Cooldown flags saturated pairs and breaks repetitive offline conflict loops', () => {
  const house = createInitialHouseState();
  const pairKey = getPairKey('carla', 'tico');
  house.pairConflictStreaks = { [pairKey]: 2 };

  const carla = house.residents.find((r) => r.id === 'carla')!;
  const summary = buildResidentPerceptionSummary(carla, house.residents, house);
  assert.ok(
    summary.fatos_visiveis_ao_morador.conflitos_saturados_mude_assunto.some((s) =>
      s.includes('Tico'),
    ),
  );

  // Place Tico in the same room as Carla and verify offline generator avoids repeating negative conflict
  const sameRoomHouse = {
    ...house,
    residents: house.residents.map((r) =>
      r.id === 'tico' ? { ...r, roomId: carla.roomId, position: { x: carla.position.x + 1, z: carla.position.z } } : r,
    ),
  };
  const decisions = generateOfflineDecisions(sameRoomHouse);
  const carlaDecision = decisions.find((d) => d.id === 'carla')!;
  if (carlaDecision.alvo_id === 'tico') {
    assert.ok(
      carlaDecision.delta_afinidade >= 0,
      'Offline conflict cooldown should not repeat negative affinity hit on saturated pair',
    );
    assert.equal(carlaDecision.fala.toLowerCase().includes('mala'), false);
  }
});

test('v5 leak and lock set prioritySpotlightIds for immediate next-turn reaction', () => {
  const house = createInitialHouseState();
  const rafa = house.residents.find((r) => r.id === 'rafa')!;
  const secretEntry: FeedEntry = {
    id: 'secret-prio',
    turn: house.turn,
    day: house.day,
    phase: house.phase,
    timestamp: '09:30',
    kind: 'confessional',
    residentId: 'rafa',
    residentName: rafa.nickname,
    residentColor: rafa.appearance.shirtColor,
    roomId: 'sala_aviso',
    speech: 'A Marina está armando voto.',
  };

  const afterLeak = applyLeakToSpeaker(house, secretEntry, false);
  assert.equal(afterLeak.prioritySpotlightTurn, house.turn + 1);
  assert.ok(afterLeak.prioritySpotlightIds.includes('rafa'));
  assert.ok(afterLeak.prioritySpotlightIds.includes('marina'));

  const afterLock = applyLockDuoInRoom(house, 'carla', 'tico', 'sala_aviso');
  assert.equal(afterLock.prioritySpotlightTurn, house.turn + 1);
  assert.deepEqual(afterLock.prioritySpotlightIds, ['carla', 'tico']);
});

test('v5 buildDayRecap produces Episode Title, top scenes, and thermometer deltas with 0 API calls', () => {
  let state = createInitialHouseState();
  for (let i = 0; i < 3; i += 1) {
    state = applyTurnDecisions(state, generateOfflineDecisions(state));
  }
  const recap = buildDayRecap(1, state);
  assert.equal(recap.day, 1);
  assert.ok(recap.episodeTitle.length > 5);
  assert.ok(recap.topScenes.length >= 1 && recap.topScenes.length <= 3);
  assert.ok(Array.isArray(recap.eliminationsToday));
  assert.ok(recap.biggestRiser !== null || recap.biggestFaller !== null);
});

