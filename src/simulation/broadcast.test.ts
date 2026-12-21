import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildTurnBeats,
  buildTurnSummary,
  findHottestBeatIndex,
  getShortResidentName,
} from './broadcast';
import { createInitialResidents } from './defaultCast';
import type { FeedEntry } from './types';

test('getShortResidentName strips honorifics and keeps first name', () => {
  assert.equal(getShortResidentName('Dona Neide'), 'Neide');
  assert.equal(getShortResidentName('Seu Arnaldo'), 'Arnaldo');
  assert.equal(getShortResidentName('Carla Mendes'), 'Carla');
  assert.equal(getShortResidentName('Tico'), 'Tico');
});

test('buildTurnBeats prioritizes dramatic scenes and gives each speaker their own dedicated beat', () => {
  const residents = createInitialResidents();
  const feed: FeedEntry[] = [
    {
      id: 'dir-1',
      turn: 3,
      day: 1,
      phase: 'manha',
      timestamp: '10:00',
      kind: 'director',
      roomId: 'sala_aviso',
      eventText: 'Aviso — Reunião obrigatória na sala.',
    },
    {
      id: 't3-rafa',
      turn: 3,
      day: 1,
      phase: 'manha',
      timestamp: '10:00',
      kind: 'resident',
      residentId: 'rafa',
      residentName: 'Rafa',
      residentColor: '#2d7d62',
      roomId: 'sala_estar',
      action: 'falar',
      speech: 'Tico, para de enrolar e devolve o biscoito!',
      targetId: 'tico',
      targetName: 'Tico',
      deltaAffinity: -12,
    },
    {
      id: 't3-tico',
      turn: 3,
      day: 1,
      phase: 'manha',
      timestamp: '10:00',
      kind: 'resident',
      residentId: 'tico',
      residentName: 'Tico',
      residentColor: '#e59a3c',
      roomId: 'sala_estar',
      action: 'falar',
      speech: 'Eu nem encostei na sua mochila, cara!',
      targetId: 'rafa',
      targetName: 'Rafa',
      deltaAffinity: -6,
    },
    {
      id: 't3-diego',
      turn: 3,
      day: 1,
      phase: 'manha',
      timestamp: '10:00',
      kind: 'resident',
      residentId: 'diego',
      residentName: 'Diego',
      residentColor: '#56684f',
      roomId: 'quintal',
      action: 'andar',
      speech: '',
      deltaAffinity: 0,
    },
  ];

  const beats = buildTurnBeats(3, feed, residents);
  assert.equal(beats[0].kind, 'director');
  assert.equal(beats[1].primaryResidentId, 'rafa');
  assert.equal(beats[1].secondaryResidentId, 'tico');
  assert.equal(beats[1].secondarySpeech, '');
  assert.equal(beats[2].primaryResidentId, 'tico');
  assert.equal(beats[2].secondaryResidentId, 'rafa');
  assert.ok(beats.length <= 5);
});

test('buildTurnSummary picks tension, alliance, or whisper locally without API', () => {
  const tensionFeed: FeedEntry[] = [
    {
      id: 'e1',
      turn: 2,
      day: 1,
      phase: 'manha',
      timestamp: '09:00',
      kind: 'resident',
      residentId: 'rafa',
      residentName: 'Rafa',
      roomId: 'sala_estar',
      action: 'falar',
      speech: 'Não concordo.',
      targetId: 'tico',
      targetName: 'Tico',
      deltaAffinity: -15,
    },
    {
      id: 'e2',
      turn: 2,
      day: 1,
      phase: 'manha',
      timestamp: '09:00',
      kind: 'resident',
      residentId: 'julia',
      residentName: 'Júlia',
      roomId: 'quarto_a',
      action: 'falar',
      speech: 'Tô contigo.',
      targetId: 'marina',
      targetName: 'Marina',
      deltaAffinity: 8,
    },
  ];

  const summary = buildTurnSummary(2, tensionFeed);
  assert.equal(summary.tone, 'tension');
  assert.equal(summary.label, 'Tensão');
  assert.equal(summary.text, 'Rafa × Tico (-15)');

  const allianceFeed: FeedEntry[] = [
    {
      id: 'e3',
      turn: 4,
      day: 1,
      phase: 'tarde',
      timestamp: '14:30',
      kind: 'resident',
      residentId: 'julia',
      residentName: 'Júlia',
      roomId: 'quarto_a',
      action: 'falar',
      speech: 'Fechado então.',
      targetId: 'marina',
      targetName: 'Marina',
      deltaAffinity: 12,
    },
  ];
  const allianceSummary = buildTurnSummary(4, allianceFeed);
  assert.equal(allianceSummary.tone, 'alliance');
  assert.equal(allianceSummary.text, 'Júlia × Marina (+12)');
});

test('v5 buildTurnBeats hoists priority leak/lock resident to Beat 1 and findHottestBeatIndex finds peak drama', () => {
  const residents = createInitialResidents();
  const feed: FeedEntry[] = [
    {
      id: 't5-bruno',
      turn: 5,
      day: 1,
      phase: 'tarde',
      timestamp: '14:00',
      kind: 'resident',
      residentId: 'bruno',
      residentName: 'Bruno',
      roomId: 'quintal',
      action: 'falar',
      speech: 'A piscina tá boa hoje.',
      targetId: 'diego',
      targetName: 'Diego',
      deltaAffinity: 3,
    },
    {
      id: 't5-marina',
      turn: 5,
      day: 1,
      phase: 'tarde',
      timestamp: '14:00',
      kind: 'resident',
      residentId: 'marina',
      residentName: 'Marina',
      roomId: 'sala_estar',
      action: 'falar',
      speech: 'Rafa, você falou de mim no confessionário?!',
      targetId: 'rafa',
      targetName: 'Rafa',
      deltaAffinity: -12,
    },
    {
      id: 't5-carla',
      turn: 5,
      day: 1,
      phase: 'tarde',
      timestamp: '14:00',
      kind: 'resident',
      residentId: 'carla',
      residentName: 'Carla',
      roomId: 'cozinha',
      action: 'sussurrar',
      speech: 'Precisamos fechar voto hoje.',
      targetId: 'arnaldo',
      targetName: 'Arnaldo',
      deltaAffinity: 5,
    },
  ];

  // Priority spotlight on Marina forces her reaction to Beat #1
  const prioritized = buildTurnBeats(5, feed, residents, ['marina', 'rafa']);
  assert.equal(prioritized[0].primaryResidentId, 'marina');

  // findHottestBeatIndex picks the -12 conflict beat over casual chatter
  const plain = buildTurnBeats(5, feed, residents);
  const hottestIdx = findHottestBeatIndex(plain);
  assert.equal(plain[hottestIdx].primaryResidentId, 'marina');
});

