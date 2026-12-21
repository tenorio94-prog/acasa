export type RoomId =
  | 'quarto_a'
  | 'quarto_b'
  | 'banheiro'
  | 'sala_aviso'
  | 'corredor'
  | 'cozinha'
  | 'sala_estar'
  | 'quintal';

export type DayPhase = 'manha' | 'tarde' | 'noite';

export type ResidentActionType =
  | 'andar'
  | 'falar'
  | 'interagir'
  | 'dormir'
  | 'comer'
  | 'sussurrar';

export type SimulationMode = 'batch' | 'hybrid' | 'offline';

export type GeminiModelId =
  | 'gemini-3.5-flash-lite'
  | 'gemini-3.8-flash'
  | 'gemini-helium';

export type AccessoryType =
  | 'glasses'
  | 'cap'
  | 'bun'
  | 'headphones'
  | 'beanie'
  | 'apron'
  | 'headband'
  | 'afro'
  | 'bob'
  | 'spiky';

export interface GridPoint {
  x: number;
  z: number;
}

export interface ResidentAppearance {
  shirtColor: string;
  pantsColor: string;
  skinColor: string;
  hairColor: string;
  accessory: AccessoryType;
}

export interface ResidentProfile {
  id: string;
  name: string;
  nickname: string;
  age: number;
  profession: string;
  personality: string;
  speakingStyle: string;
  secretGoal: string;
  secretFear: string;
  customInstructions: string;
  appearance: ResidentAppearance;
}

export interface ResidentState extends ResidentProfile {
  position: GridPoint;
  path: GridPoint[];
  facing: number; // radians around Y
  roomId: RoomId;
  energy: number; // 0..100
  hunger: number; // 0..100 (0 = cheio, 100 = faminto)
  mood: number; // 0..100
  affinities: Record<string, number>; // -100..+100 keyed by other resident id
  shortMemory: string[]; // last 8 perceived events
  longMemory: string; // concise rolling summary
  currentAction: ResidentActionType;
  currentSpeech: string;
  currentThought: string;
  lastTargetId: string | null;
  occupyingBedId: string | null;
  recentSpeeches: string[]; // last 3 spoken lines (anti-repetition)
  turnsInSameRoom: number; // consecutive turns spent in current room
}

export interface FeedEntry {
  id: string;
  turn: number;
  day: number;
  phase: DayPhase;
  timestamp: string;
  kind: 'resident' | 'director' | 'house' | 'confessional';
  residentId?: string;
  residentName?: string;
  residentColor?: string;
  roomId: RoomId;
  action?: ResidentActionType;
  speech?: string;
  thought?: string;
  targetId?: string | null;
  targetName?: string | null;
  deltaAffinity?: number;
  eventText?: string;
  confessionalQuestion?: string;
}

export interface DirectorEvent {
  id: string;
  turn: number;
  type: 'aviso' | 'energia' | 'suprimentos' | 'votacao' | 'custom';
  title: string;
  message: string;
}

export interface ResidentTurnDecision {
  id: string;
  acao: ResidentActionType;
  destino: GridPoint;
  fala: string;
  pensamento_interno: string;
  alvo_id: string | null;
  delta_afinidade: number;
  resumo_memoria: string;
}

export interface HouseState {
  turn: number;
  day: number;
  phase: DayPhase;
  foodStock: number;
  powerOutageTurns: number;
  activeAnnouncement: DirectorEvent | null;
  lastManualEventTurn: number;
  residents: ResidentState[];
  feed: FeedEntry[];
  apiCallCount: number;
  mode: SimulationMode;
  model: GeminiModelId;
  hybridDelayMs: number;
}
