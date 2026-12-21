import {
  AlertTriangle,
  Apple,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Download,
  Eye,
  EyeOff,
  Flame,
  Footprints,
  KeyRound,
  Loader2,
  Lock,
  Megaphone,
  MessageCircle,
  MessageSquare,
  Mic,
  Moon,
  PackagePlus,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Search,
  SkipForward,
  Sliders,
  Smile,
  Sparkles,
  Tv,
  Upload,
  UserPen,
  Users,
  UserX,
  Utensils,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  Vote,
  Zap,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import {
  buildTurnSummary,
  getShortResidentName,
  type SceneBeat,
} from '../simulation/broadcast';
import { ROOMS } from '../simulation/grid';
import {
  HOUSE_SECRET_CLUES,
  getActiveResidents,
  getPhaseFromTurn,
  getPhaseLabel,
} from '../simulation/rules';
import type {
  DirectorEvent,
  FeedEntry,
  GeminiModelId,
  HouseState,
  SimulationMode,
} from '../simulation/types';
import type { CameraPreset } from './House3D';
import { RelationshipWeb } from './RelationshipWeb';

export type SidebarTab = 'feed' | 'morador' | 'teia' | 'diretor';
type FeedCategoryFilter =
  | 'tudo'
  | 'marcantes'
  | 'falas'
  | 'segredos'
  | 'eventos';

interface HUDProps {
  house: HouseState;
  isPlaying: boolean;
  isRunningTurn: boolean;
  speedMultiplier: 1 | 2;
  selectedResidentId: string | null;
  activeTab: SidebarTab;
  sidebarOpen: boolean;
  unreadCount: number;
  turnError: string | null;
  isMuted: boolean;
  onTogglePlay: () => void;
  onNextTurn: () => void;
  onFallbackTurn: () => void;
  onDismissError: () => void;
  onChangeSpeed: (speed: 1 | 2) => void;
  onChangeMode: (mode: SimulationMode) => void;
  onChangeModel: (model: GeminiModelId) => void;
  onChangeHybridDelay: (ms: number) => void;
  onToggleMute: () => void;
  onOpenEditor: (residentId?: string) => void;
  onOpenConfessional: (residentId: string) => void;
  onSelectResident: (id: string) => void;
  onChangeTab: (tab: SidebarTab) => void;
  onToggleSidebar: () => void;
  onTriggerDirectorEvent: (
    type: DirectorEvent['type'],
    title: string,
    message: string,
  ) => void;
  onLeakEntry: (entry: FeedEntry, anonymous: boolean) => void;
  onStartVote: () => void;
  onBanquetForOne: (residentId: string) => void;
  onLockDuo: (
    residentAId: string,
    residentBId: string,
    roomId: 'quarto_a' | 'sala_aviso',
  ) => void;
  onDropSecretClue: () => void;
  onExportSave: () => void;
  onImportSave: (jsonText: string) => boolean;
  onResetHouse: () => void;
}

export interface BroadcastBottomDockProps {
  directorTvMode: boolean;
  cameraPreset: CameraPreset;
  showBubbles: boolean;
  beats: SceneBeat[];
  activeBeatIndex: number;
  beatPaused: boolean;
  onToggleDirectorTv: () => void;
  onSelectCameraPreset: (preset: CameraPreset) => void;
  onToggleBubbles: () => void;
  onPrevBeat: () => void;
  onNextBeat: () => void;
  onToggleBeatPause: () => void;
  onSelectResident: (id: string) => void;
}

const CAMERA_BUTTONS: { id: CameraPreset; label: string }[] = [
  { id: 'overview', label: 'Geral' },
  { id: 'cozinha', label: 'Cozinha' },
  { id: 'sala_estar', label: 'Sala' },
  { id: 'quarto_a', label: 'Q. A' },
  { id: 'quarto_b', label: 'Q. B' },
  { id: 'quintal', label: 'Quintal' },
  { id: 'sala_aviso', label: 'Aviso' },
];

const FEED_FILTER_BUTTONS: { id: FeedCategoryFilter; label: string }[] = [
  { id: 'tudo', label: 'Tudo' },
  { id: 'marcantes', label: 'Marcantes' },
  { id: 'falas', label: 'Falas' },
  { id: 'segredos', label: 'Segredos' },
  { id: 'eventos', label: 'Eventos' },
];

const GLASS_SURFACE =
  'bg-[#0d1424]/78 backdrop-blur-xl border-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]';

function renderActionIcon(action?: FeedEntry['action']) {
  switch (action) {
    case 'falar':
      return <MessageCircle className="h-4 w-4 shrink-0 text-amber-400" />;
    case 'sussurrar':
      return <Lock className="h-4 w-4 shrink-0 text-violet-300" />;
    case 'comer':
      return <Utensils className="h-4 w-4 shrink-0 text-amber-300" />;
    case 'dormir':
      return <Moon className="h-4 w-4 shrink-0 text-sky-300" />;
    case 'andar':
      return <Footprints className="h-4 w-4 shrink-0 text-[#9aa4b8]" />;
    default:
      return <Sparkles className="h-4 w-4 shrink-0 text-[#9aa4b8]" />;
  }
}

/**
 * Rendered inside <main> so both the TV Caption Strip and the single-line
 * Camera Bar stay centered within the 3D stage without overlapping the sidebar.
 */
export function BroadcastBottomDock({
  directorTvMode,
  cameraPreset,
  showBubbles,
  beats,
  activeBeatIndex,
  beatPaused,
  onToggleDirectorTv,
  onSelectCameraPreset,
  onToggleBubbles,
  onPrevBeat,
  onNextBeat,
  onToggleBeatPause,
  onSelectResident,
}: BroadcastBottomDockProps) {
  const activeBeat = beats[activeBeatIndex] ?? null;
  const totalBeats = beats.length;

  return (
    <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex flex-col items-center gap-2">
      {/* Refined Glassmorphism TV Caption Strip (14px text, up to 3 lines — never clips speeches or announcements) */}
      {activeBeat && (
        <div
          aria-live="polite"
          className={`pointer-events-auto flex w-full max-w-[880px] items-center gap-3 rounded-2xl border px-4 py-2.5 shadow-2xl ${GLASS_SURFACE}`}
        >
          {/* Scene Counter + Room */}
          <div className="flex shrink-0 items-center gap-2 font-mono text-xs font-semibold tracking-wide uppercase tabular-nums">
            <span
              className={`h-2 w-2 rounded-full ${
                directorTvMode && !beatPaused
                  ? 'bg-[#f59e0b]'
                  : 'bg-[#64748b]'
              }`}
            />
            <span className="text-[#fbbf24]">
              {totalBeats > 1
                ? `CENA ${activeBeatIndex + 1}/${totalBeats}`
                : 'AO VIVO'}
            </span>
            <span className="text-white/25">·</span>
            <span className="text-[#c5cee0]">
              {ROOMS[activeBeat.roomId]?.shortName ?? 'Casa'}
            </span>
          </div>

          <span className="h-5 w-px shrink-0 bg-white/12" aria-hidden="true" />

          {/* Speaker + 14px Caption (line-clamp-3 prevents truncating speeches up to 140 chars & full alerts) */}
          <div className="min-w-0 flex-1">
            <p className="line-clamp-3 text-[13.5px] leading-snug whitespace-normal break-words">
              {activeBeat.primaryResidentId ? (
                <button
                  type="button"
                  onClick={() => onSelectResident(activeBeat.primaryResidentId!)}
                  className="mr-1.5 inline-flex items-center gap-1.5 align-baseline font-semibold text-[#f8f6f0] hover:text-[#fbbf24]"
                >
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: activeBeat.speakerColor }}
                  />
                  <span>{activeBeat.speakerName}:</span>
                </button>
              ) : (
                <span className="mr-1.5 font-semibold text-amber-300">
                  {activeBeat.speakerName}:
                </span>
              )}

              {activeBeat.kind === 'whisper' && (
                <span className="mr-1.5 inline-flex items-center gap-1 rounded-md border border-violet-400/35 bg-[#23143d]/85 px-1.5 py-0.5 align-middle font-mono text-xs font-semibold text-violet-200 uppercase">
                  <Lock className="h-3.5 w-3.5" />
                  Segredo
                </span>
              )}

              <span
                className={
                  activeBeat.kind === 'whisper'
                    ? 'italic text-violet-100'
                    : activeBeat.kind === 'director'
                      ? 'text-amber-100'
                      : 'text-[#f1efe9]'
                }
              >
                {activeBeat.kind === 'whisper' || activeBeat.kind === 'speech'
                  ? `“${activeBeat.speech}”`
                  : activeBeat.speech}
              </span>

              {activeBeat.deltaAffinity !== 0 && activeBeat.targetName && (
                <span
                  className={`ml-2 inline-block rounded-md px-1.5 py-0.5 align-middle font-mono text-xs font-semibold tabular-nums ${
                    activeBeat.deltaAffinity > 0
                      ? 'bg-emerald-500/18 text-emerald-300'
                      : 'bg-rose-500/18 text-rose-300'
                  }`}
                >
                  {activeBeat.targetName}{' '}
                  {activeBeat.deltaAffinity > 0
                    ? `+${activeBeat.deltaAffinity}`
                    : activeBeat.deltaAffinity}
                </span>
              )}
            </p>
          </div>

          {/* Prev / Pause / Next Scene Controls */}
          {totalBeats > 1 && (
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={onPrevBeat}
                aria-label="Cena anterior"
                title="Cena anterior"
                className="rounded-lg p-1.5 text-[#b8c2d6] transition-colors hover:bg-white/10 hover:text-white"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onToggleBeatPause}
                aria-label={beatPaused ? 'Retomar cenas' : 'Pausar cena'}
                title={beatPaused ? 'Retomar cenas' : 'Pausar cena'}
                className="rounded-lg p-1.5 text-[#b8c2d6] transition-colors hover:bg-white/10 hover:text-white"
              >
                {beatPaused ? (
                  <Play className="h-4 w-4" />
                ) : (
                  <Pause className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                onClick={onNextBeat}
                aria-label="Próxima cena"
                title="Próxima cena"
                className="rounded-lg p-1.5 text-[#b8c2d6] transition-colors hover:bg-white/10 hover:text-white"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Single-Line Compact Glass Camera Bar */}
      <nav
        aria-label="Câmeras e modo de visualização"
        className={`pointer-events-auto flex h-10 max-w-full flex-nowrap items-center gap-1 overflow-x-auto whitespace-nowrap rounded-xl border px-1.5 shadow-xl ${GLASS_SURFACE}`}
      >
        <button
          type="button"
          onClick={onToggleDirectorTv}
          aria-pressed={directorTvMode}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
            directorTvMode
              ? 'bg-[#f59e0b]/20 text-[#fcd34d] ring-1 ring-inset ring-[#f59e0b]/45'
              : 'text-[#b8c2d6] hover:bg-white/10 hover:text-white'
          }`}
        >
          {directorTvMode ? (
            <Tv className="h-4 w-4" />
          ) : (
            <Compass className="h-4 w-4" />
          )}
          {directorTvMode ? 'Diretor TV' : 'Visão Livre'}
        </button>

        <span className="mx-0.5 h-4 w-px shrink-0 bg-white/12" aria-hidden="true" />

        {CAMERA_BUTTONS.map((btn) => {
          const isActive = !directorTvMode && cameraPreset === btn.id;
          return (
            <button
              key={btn.id}
              type="button"
              onClick={() => onSelectCameraPreset(btn.id)}
              className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-white/14 text-[#f8f6f0]'
                  : 'text-[#c5cee0] hover:bg-white/10 hover:text-white'
              }`}
            >
              {btn.label}
            </button>
          );
        })}

        <span className="mx-0.5 h-4 w-px shrink-0 bg-white/12" aria-hidden="true" />

        <button
          type="button"
          onClick={onToggleBubbles}
          aria-pressed={showBubbles}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
            showBubbles
              ? 'bg-white/14 text-[#f8f6f0]'
              : 'text-[#8e99b0] hover:text-[#f8f6f0]'
          }`}
        >
          <MessageSquare className="h-4 w-4" />
          Balões
        </button>
      </nav>
    </div>
  );
}

export function HUD({
  house,
  isPlaying,
  isRunningTurn,
  speedMultiplier,
  selectedResidentId,
  activeTab,
  sidebarOpen,
  unreadCount,
  turnError,
  isMuted,
  onTogglePlay,
  onNextTurn,
  onFallbackTurn,
  onDismissError,
  onChangeSpeed,
  onChangeMode,
  onChangeModel,
  onChangeHybridDelay,
  onToggleMute,
  onOpenEditor,
  onOpenConfessional,
  onSelectResident,
  onChangeTab,
  onToggleSidebar,
  onTriggerDirectorEvent,
  onLeakEntry,
  onStartVote,
  onBanquetForOne,
  onLockDuo,
  onDropSecretClue,
  onExportSave,
  onImportSave,
  onResetHouse,
}: HUDProps) {
  const [feedFilter, setFeedFilter] = useState<FeedCategoryFilter>('tudo');
  const [showThoughts, setShowThoughts] = useState(false);
  const [openLeakEntryId, setOpenLeakEntryId] = useState<string | null>(null);
  const [customTitle, setCustomTitle] = useState('');
  const [customMessage, setCustomMessage] = useState('');
  const [customFormError, setCustomFormError] = useState('');
  const [importStatus, setImportStatus] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const activeResidents = useMemo(
    () => getActiveResidents(house.residents),
    [house.residents],
  );
  const [banquetTargetId, setBanquetTargetId] = useState('');
  const [lockResidentAId, setLockResidentAId] = useState('');
  const [lockResidentBId, setLockResidentBId] = useState('');
  const [lockRoomId, setLockRoomId] = useState<'quarto_a' | 'sala_aviso'>(
    'quarto_a',
  );

  const resolvedBanquetId = activeResidents.some((r) => r.id === banquetTargetId)
    ? banquetTargetId
    : activeResidents[0]?.id ?? '';
  const resolvedLockAId = activeResidents.some((r) => r.id === lockResidentAId)
    ? lockResidentAId
    : activeResidents[0]?.id ?? '';
  const resolvedLockBId =
    activeResidents.some(
      (r) => r.id === lockResidentBId && r.id !== resolvedLockAId,
    )
      ? lockResidentBId
      : activeResidents.find((r) => r.id !== resolvedLockAId)?.id ?? '';

  const remainingCluesCount = Math.max(
    0,
    HOUSE_SECRET_CLUES.length - (house.usedClueIds?.length ?? 0),
  );

  const fileInputRef = useRef<HTMLInputElement>(null);

  const { clockLabel } = getPhaseFromTurn(house.turn);
  const selectedResident =
    house.residents.find((r) => r.id === selectedResidentId) ?? house.residents[0];

  const turnSummary = useMemo(
    () => buildTurnSummary(house.turn, house.feed),
    [house.turn, house.feed],
  );

  const filteredFeed = useMemo(() => {
    return house.feed.filter((entry) => {
      if (feedFilter === 'tudo') return true;
      if (feedFilter === 'marcantes') {
        return (
          Math.abs(entry.deltaAffinity ?? 0) >= 8 ||
          entry.action === 'sussurrar' ||
          entry.kind === 'leak' ||
          entry.kind === 'confessional' ||
          entry.kind === 'director' ||
          entry.kind === 'elimination'
        );
      }
      if (feedFilter === 'falas') {
        return (
          (entry.kind === 'resident' &&
            entry.action !== 'sussurrar' &&
            Boolean(entry.speech)) ||
          entry.kind === 'confessional'
        );
      }
      if (feedFilter === 'segredos') {
        return (
          (entry.kind === 'resident' && entry.action === 'sussurrar') ||
          entry.kind === 'confessional' ||
          entry.kind === 'leak'
        );
      }
      if (feedFilter === 'eventos') {
        return (
          entry.kind === 'director' ||
          entry.kind === 'house' ||
          entry.kind === 'leak' ||
          entry.kind === 'elimination'
        );
      }
      return true;
    });
  }, [house.feed, feedFilter]);

  const handleCustomEventSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const message = customMessage.trim();
    if (!message) {
      setCustomFormError('Digite a mensagem que será transmitida no alto-falante.');
      return;
    }
    setCustomFormError('');
    onTriggerDirectorEvent(
      'custom',
      customTitle.trim() || 'Aviso Anônimo da Casa',
      message,
    );
    setCustomTitle('');
    setCustomMessage('');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = onImportSave(String(reader.result ?? ''));
      setImportStatus(
        ok
          ? 'Partida importada com sucesso.'
          : 'Arquivo JSON inválido para A Casa.',
      );
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const isLiveMode = house.mode !== 'offline';

  const summaryBadgeClass =
    turnSummary.tone === 'tension'
      ? 'border-rose-400/30 bg-rose-950/35 text-rose-100'
      : turnSummary.tone === 'alliance'
        ? 'border-emerald-400/30 bg-emerald-950/35 text-emerald-100'
        : turnSummary.tone === 'secret'
          ? 'border-violet-400/35 bg-[#23143d]/80 text-violet-100'
          : turnSummary.tone === 'event'
            ? 'border-amber-400/35 bg-amber-950/35 text-amber-100'
            : 'border-white/10 bg-white/[0.04] text-[#dbe2ef]';

  const summaryTagClass =
    turnSummary.tone === 'tension'
      ? 'text-rose-300'
      : turnSummary.tone === 'alliance'
        ? 'text-emerald-300'
        : turnSummary.tone === 'secret'
          ? 'text-violet-300'
          : turnSummary.tone === 'event'
            ? 'text-amber-300'
            : 'text-[#9aa4b8]';

  return (
    <>
      {/* GLASSMORPHISM SINGLE-LINE TOP BAR (52px) */}
      <header
        className={`z-30 flex h-[52px] shrink-0 items-center justify-between gap-3 border-b px-4 shadow-lg ${GLASS_SURFACE}`}
      >
        {/* Left: Brand | Day/Time (Turn) | Food | LIVE / OFFLINE */}
        <div className="flex min-w-0 items-center gap-3">
          <h1
            className="shrink-0 text-[17px] font-bold tracking-tight text-[#f8f6f0] whitespace-nowrap"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            A Casa
          </h1>

          <span className="hidden h-4 w-px bg-white/12 sm:inline-block" aria-hidden="true" />

          <div className="flex items-center gap-3 text-xs text-[#c5cee0] tabular-nums whitespace-nowrap">
            <span className="hidden sm:inline">
              Dia {house.day} · {getPhaseLabel(house.phase)} {clockLabel}{' '}
              <span className="font-mono text-[#94a0b8]">(T{house.turn})</span>
            </span>
            <span className="font-mono text-[#f8f6f0] sm:hidden">
              T{house.turn}
            </span>

            <span
              title="Estoque de comida na geladeira"
              className={`inline-flex items-center gap-1.5 font-mono text-xs font-semibold ${
                house.foodStock <= 4 ? 'text-rose-400' : 'text-amber-300'
              }`}
            >
              <Apple className="h-4 w-4" />
              {house.foodStock}
            </span>

            {/* LIVE · N vs OFFLINE clear indicator */}
            <span
              data-testid="engine-status-badge"
              title={
                isLiveMode
                  ? `Gemini ativo (${house.apiCallCount} chamadas feitas)`
                  : 'Rodando localmente no modo Demo Offline'
              }
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 font-mono text-xs font-semibold tracking-wide whitespace-nowrap ${
                isLiveMode
                  ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                  : 'border-amber-400/30 bg-amber-500/12 text-amber-200'
              }`}
            >
              {isLiveMode ? `LIVE · ${house.apiCallCount}` : 'OFFLINE'}
            </span>
          </div>
        </div>

        {/* Right: Play | Next Turn | Speed | Mode | Model (xl) | Mute | Elenco | Painel */}
        <div className="flex flex-nowrap items-center gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={onTogglePlay}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              isPlaying
                ? 'bg-rose-500 text-white hover:bg-rose-400'
                : 'bg-[#f59e0b] text-[#0b101d] hover:bg-[#fbbf24]'
            }`}
          >
            {isPlaying ? (
              <>
                <Pause className="h-4 w-4" />
                Pausar
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                Play
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onNextTurn}
            disabled={isRunningTurn}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-[#f8f6f0] transition-colors hover:bg-white/[0.12] disabled:opacity-50 whitespace-nowrap"
          >
            {isRunningTurn ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <SkipForward className="h-4 w-4" />
            )}
            Próximo Turno
          </button>

          {/* Compact Speed toggle */}
          <div className="hidden shrink-0 items-center rounded-xl border border-white/10 bg-[#080d18]/80 p-0.5 md:flex">
            {([1, 2] as const).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => onChangeSpeed(spd)}
                className={`rounded-lg px-2 py-1 font-mono text-xs font-semibold transition-colors whitespace-nowrap ${
                  speedMultiplier === spd
                    ? 'bg-white/15 text-[#f8f6f0]'
                    : 'text-[#94a0b8] hover:text-[#e8edf6]'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>

          {/* Mode selector — single custom ChevronDown, zero native arrow */}
          <label className="sr-only" htmlFor="mode-select">
            Modo de execução
          </label>
          <div className="relative flex shrink-0 items-center">
            <select
              id="mode-select"
              aria-label="Modo de execução"
              value={house.mode}
              onChange={(e) => onChangeMode(e.target.value as SimulationMode)}
              className="h-8 shrink-0 cursor-pointer appearance-none rounded-xl border border-white/12 bg-[#080d18]/85 bg-none pr-8 pl-3 text-xs font-medium text-[#f8f6f0] whitespace-nowrap [-moz-appearance:none] [-webkit-appearance:none] focus:border-[#f59e0b] focus:outline-none"
            >
              <option value="batch">Batch</option>
              <option value="hybrid">Híbrido</option>
              <option value="offline">Demo Offline</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 h-4 w-4 text-[#9aa4b8]" />
          </div>

          {/* Model selector — guaranteed single line with single ChevronDown */}
          <label className="sr-only" htmlFor="model-select">
            Modelo Gemini
          </label>
          <div className="relative hidden shrink-0 items-center xl:flex">
            <select
              id="model-select"
              aria-label="Modelo Gemini"
              value={house.model}
              onChange={(e) => onChangeModel(e.target.value as GeminiModelId)}
              className="h-8 min-w-[178px] shrink-0 cursor-pointer appearance-none rounded-xl border border-white/12 bg-[#080d18]/85 bg-none pr-8 pl-3 text-xs font-medium text-[#d8e0ee] whitespace-nowrap [-moz-appearance:none] [-webkit-appearance:none] focus:border-[#f59e0b] focus:outline-none"
            >
              <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite</option>
              <option value="gemini-3.8-flash">gemini-3.8-flash</option>
              <option value="gemini-helium">gemini-helium</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 h-4 w-4 text-[#9aa4b8]" />
          </div>

          {/* Discrete Web Audio Mute button */}
          <button
            type="button"
            onClick={onToggleMute}
            aria-pressed={isMuted}
            aria-label={isMuted ? 'Ativar áudio da transmissão' : 'Silenciar áudio'}
            title={isMuted ? 'Ativar áudio' : 'Silenciar áudio'}
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition-colors ${
              isMuted
                ? 'border-white/10 bg-white/[0.04] text-[#7c879e] hover:text-[#d8e0ee]'
                : 'border-white/12 bg-white/[0.07] text-[#e8edf6] hover:bg-white/[0.13]'
            }`}
          >
            {isMuted ? (
              <VolumeX className="h-[18px] w-[18px]" />
            ) : (
              <Volume2 className="h-[18px] w-[18px]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onOpenEditor(selectedResident?.id)}
            title="Editar elenco e instruções customizadas"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.06] px-2.5 py-1.5 text-xs font-medium text-[#edf1f8] transition-colors hover:bg-white/[0.12] whitespace-nowrap"
          >
            <Users className="h-4 w-4" />
            <span className="hidden lg:inline">Elenco</span>
          </button>

          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label={sidebarOpen ? 'Recolher painel lateral' : 'Expandir painel lateral'}
            title={sidebarOpen ? 'Recolher painel' : 'Abrir painel'}
            className="relative inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.06] px-2.5 text-xs text-[#e2e7f2] transition-colors hover:bg-white/[0.12]"
          >
            {sidebarOpen ? (
              <PanelRightClose className="h-[18px] w-[18px]" />
            ) : (
              <PanelRightOpen className="h-[18px] w-[18px]" />
            )}
            {!sidebarOpen && unreadCount > 0 && (
              <span
                aria-label={`${unreadCount} novos eventos`}
                className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#f59e0b] px-1.5 font-mono text-xs font-bold text-[#0b101d] tabular-nums"
              >
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* FLOATING ERROR / 429 RECOVERY OVERLAY */}
      {turnError && (
        <div
          role="alert"
          className="pointer-events-auto fixed top-16 left-4 z-40 flex max-w-xl flex-wrap items-center gap-3 rounded-2xl border border-rose-400/35 bg-[#1c1018]/90 px-4 py-3.5 text-xs text-rose-100 shadow-2xl backdrop-blur-xl"
        >
          <AlertTriangle className="h-[18px] w-[18px] shrink-0 text-rose-400" />
          <p className="min-w-0 flex-1 text-sm leading-relaxed">{turnError}</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onFallbackTurn}
              className="rounded-xl bg-[#f59e0b] px-3 py-1.5 text-xs font-semibold text-[#0b101d] hover:bg-[#fbbf24] whitespace-nowrap"
            >
              Continuar turno
            </button>
            <button
              type="button"
              onClick={onDismissError}
              className="rounded-xl border border-white/15 px-3 py-1.5 text-xs text-rose-200 hover:bg-white/10"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {/* COLLAPSIBLE GLASSMORPHISM RIGHT SIDEBAR (4 Tabs: Feed | Morador | Teia | Diretor) */}
      {sidebarOpen && (
        <aside
          aria-label="Painel do Espectador"
          className={`fixed top-[52px] right-0 bottom-0 z-30 flex w-full max-w-[392px] flex-col border-l text-[#f8f6f0] shadow-2xl ${GLASS_SURFACE}`}
        >
          {/* 4 Tabs */}
          <div
            role="tablist"
            aria-label="Abas do painel lateral"
            className="grid grid-cols-4 gap-1 border-b border-white/10 bg-[#080d18]/60 p-2"
          >
            {(
              [
                { id: 'feed', label: 'Feed' },
                { id: 'morador', label: 'Morador' },
                { id: 'teia', label: 'Teia' },
                { id: 'diretor', label: 'Diretor' },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => onChangeTab(tab.id)}
                  className={`rounded-xl py-2 text-[14px] font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white/14 text-[#f8f6f0] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                      : 'text-[#9aa4b8] hover:bg-white/[0.05] hover:text-[#e8edf6]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* TAB 1: FEED */}
          {activeTab === 'feed' && (
            <div className="flex min-h-0 flex-1 flex-col">
              {/* 1-Line Turn Summary Highlight */}
              <div className="border-b border-white/8 px-4 pt-3 pb-2.5">
                <div
                  data-testid="turn-summary-banner"
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${summaryBadgeClass}`}
                >
                  <span
                    className={`shrink-0 font-mono text-xs font-bold uppercase tracking-wide ${summaryTagClass}`}
                  >
                    {turnSummary.label}:
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {turnSummary.text}
                  </span>
                </div>
              </div>

              {/* Filter Bar + Private Thoughts Toggle */}
              <div className="flex items-center justify-between gap-2 border-b border-white/8 px-3.5 py-2.5">
                <div
                  role="group"
                  aria-label="Filtrar eventos do feed"
                  className="flex flex-1 items-center justify-between gap-0.5 rounded-xl border border-white/10 bg-[#080d18]/70 p-0.5"
                >
                  {FEED_FILTER_BUTTONS.map((btn) => {
                    const active = feedFilter === btn.id;
                    return (
                      <button
                        key={btn.id}
                        type="button"
                        onClick={() => setFeedFilter(btn.id)}
                        className={`rounded-lg px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                          active
                            ? btn.id === 'marcantes'
                              ? 'bg-[#f59e0b]/25 text-[#fde68a]'
                              : 'bg-white/15 text-[#f8f6f0]'
                            : 'text-[#94a0b8] hover:text-[#e8edf6]'
                        }`}
                      >
                        {btn.label}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setShowThoughts((v) => !v)}
                  aria-pressed={showThoughts}
                  title={
                    showThoughts
                      ? 'Ocultar pensamentos privados'
                      : 'Mostrar pensamentos privados'
                  }
                  aria-label="Mostrar pensamentos privados"
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                    showThoughts
                      ? 'border-amber-400/50 bg-amber-500/18 text-amber-200'
                      : 'border-white/10 bg-[#080d18]/70 text-[#9aa4b8] hover:text-[#e8edf6]'
                  }`}
                >
                  {showThoughts ? (
                    <Eye className="h-4 w-4" />
                  ) : (
                    <EyeOff className="h-4 w-4" />
                  )}
                </button>
              </div>

              {/* Breathable Feed List */}
              <div className="flex-1 space-y-3 overflow-y-auto p-4">
                {filteredFeed.length === 0 ? (
                  <p className="py-10 text-center text-sm text-[#94a0b8]">
                    Nenhum registro nesta categoria ainda.
                  </p>
                ) : (
                  filteredFeed.map((entry) => {
                    if (entry.kind === 'elimination') {
                      return (
                        <article
                          key={entry.id}
                          data-testid="feed-elimination-card"
                          className="space-y-2.5 rounded-2xl border border-rose-400/45 bg-gradient-to-b from-rose-500/18 via-[#1e101c]/90 to-[#0e1320]/95 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div className="flex min-w-0 items-center gap-2">
                              <UserX className="h-4 w-4 shrink-0 text-rose-400" />
                              <span className="font-mono font-bold tracking-wide text-rose-300 uppercase">
                                Eliminação
                              </span>
                              {typeof entry.remainingCount === 'number' && (
                                <span className="rounded-md border border-amber-400/35 bg-amber-500/15 px-1.5 py-0.5 font-mono text-xs font-semibold text-amber-200 tabular-nums">
                                  {entry.remainingCount} na casa
                                </span>
                              )}
                            </div>
                            <span className="shrink-0 font-mono text-xs text-rose-200/80 tabular-nums">
                              T{entry.turn}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            {entry.residentColor && (
                              <span
                                className="h-3 w-3 shrink-0 rounded-full ring-2 ring-rose-400/40"
                                style={{ backgroundColor: entry.residentColor }}
                              />
                            )}
                            <p className="text-sm font-semibold text-[#f8f6f0]">
                              {entry.eventText}
                            </p>
                          </div>

                          {entry.speech && (
                            <p className="rounded-xl border border-white/10 bg-[#080d18]/65 px-3 py-2 text-sm leading-relaxed italic text-rose-100">
                              “{entry.speech}”
                            </p>
                          )}
                        </article>
                      );
                    }

                    if (entry.kind === 'leak') {
                      const hasFallout =
                        typeof entry.deltaAffinity === 'number' &&
                        entry.deltaAffinity !== 0 &&
                        Boolean(entry.targetName);
                      return (
                        <article
                          key={entry.id}
                          data-testid="feed-leak-card"
                          className="space-y-2 rounded-2xl border border-amber-400/45 bg-gradient-to-b from-amber-500/16 via-rose-950/35 to-[#121626]/90 p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div className="flex min-w-0 items-center gap-2">
                              <Radio className="h-4 w-4 shrink-0 text-[#fbbf24]" />
                              <span className="font-mono font-bold tracking-wide text-[#fbbf24] uppercase">
                                Vazamento
                              </span>
                              <span className="rounded-md border border-rose-400/35 bg-rose-500/20 px-1.5 py-0.5 font-mono text-xs font-semibold text-rose-200">
                                {entry.leakAnonymous ? 'Anônimo' : 'Com nome'}
                              </span>
                            </div>
                            <span className="shrink-0 font-mono text-xs text-amber-200/80 tabular-nums">
                              T{entry.turn}
                            </span>
                          </div>

                          <p className="text-sm leading-relaxed text-amber-50">
                            {entry.eventText}
                          </p>

                          {hasFallout && (
                            <div className="flex items-center gap-1.5 text-xs">
                              <Flame className="h-3.5 w-3.5 text-rose-400" />
                              <span className="rounded-md bg-rose-500/20 px-2 py-0.5 font-mono text-xs font-semibold text-rose-200 tabular-nums">
                                {getShortResidentName(entry.targetName ?? '')}{' '}
                                {entry.deltaAffinity}
                              </span>
                            </div>
                          )}
                        </article>
                      );
                    }

                    if (entry.kind === 'confessional') {
                      const leakPickerOpen = openLeakEntryId === entry.id;
                      return (
                        <article
                          key={entry.id}
                          data-testid="feed-confessional-card"
                          className="space-y-2 rounded-2xl border border-amber-400/35 bg-gradient-to-b from-amber-500/14 to-[#14192a]/85 p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div className="flex min-w-0 items-center gap-2">
                              <Mic className="h-4 w-4 shrink-0 text-[#fbbf24]" />
                              <span className="font-mono font-bold tracking-wide text-[#fbbf24] uppercase">
                                Confessionário
                              </span>
                              <span className="text-white/25">·</span>
                              <button
                                type="button"
                                onClick={() => {
                                  if (entry.residentId) {
                                    onSelectResident(entry.residentId);
                                  }
                                }}
                                className="truncate font-semibold text-[#f8f6f0] hover:text-[#fbbf24]"
                              >
                                {getShortResidentName(entry.residentName ?? '')}
                              </button>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              {entry.speech && (
                                <button
                                  type="button"
                                  data-testid="leak-trigger-btn"
                                  onClick={() =>
                                    setOpenLeakEntryId(
                                      leakPickerOpen ? null : entry.id,
                                    )
                                  }
                                  title="Vazar esta fala no Alto-Falante"
                                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-xs font-semibold transition-colors ${
                                    leakPickerOpen
                                      ? 'border-amber-400/60 bg-amber-500/25 text-amber-100'
                                      : 'border-white/15 bg-white/[0.06] text-amber-200 hover:border-amber-400/45 hover:bg-amber-500/18'
                                  }`}
                                >
                                  <Radio className="h-3.5 w-3.5" />
                                  Vazar
                                </button>
                              )}
                              <span className="font-mono text-xs text-amber-200/80 tabular-nums">
                                T{entry.turn}
                              </span>
                            </div>
                          </div>
                          {entry.confessionalQuestion && (
                            <p className="text-xs font-medium text-amber-200/90">
                              Pergunta: “{entry.confessionalQuestion}”
                            </p>
                          )}
                          {entry.speech && (
                            <p className="text-sm leading-relaxed text-[#f8f6f0]">
                              “{entry.speech}”
                            </p>
                          )}
                          {leakPickerOpen && entry.speech && (
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/35 bg-[#080d18]/80 px-3 py-2 text-xs">
                              <span className="font-medium text-amber-200">
                                Tocar no Alto-Falante:
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  data-testid="leak-named-btn"
                                  onClick={() => {
                                    onLeakEntry(entry, false);
                                    setOpenLeakEntryId(null);
                                  }}
                                  className="rounded-lg bg-[#f59e0b] px-2.5 py-1 text-xs font-semibold text-[#0b101d] hover:bg-[#fbbf24]"
                                >
                                  Com nome
                                </button>
                                <button
                                  type="button"
                                  data-testid="leak-anon-btn"
                                  onClick={() => {
                                    onLeakEntry(entry, true);
                                    setOpenLeakEntryId(null);
                                  }}
                                  className="rounded-lg border border-white/15 bg-white/[0.08] px-2.5 py-1 text-xs font-semibold text-[#f8f6f0] hover:bg-white/[0.15]"
                                >
                                  Anônimo
                                </button>
                              </div>
                            </div>
                          )}
                          {showThoughts && entry.thought && (
                            <p className="flex items-start gap-2 rounded-xl border border-white/8 bg-[#080d18]/65 px-3 py-2 text-xs leading-relaxed text-[#b8c2d6]">
                              <Eye className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                              <span>{entry.thought}</span>
                            </p>
                          )}
                        </article>
                      );
                    }

                    if (entry.kind === 'director') {
                      return (
                        <article
                          key={entry.id}
                          className="space-y-2 rounded-2xl border border-amber-400/35 bg-amber-950/35 p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                        >
                          <div className="flex items-center justify-between text-xs text-amber-300">
                            <span className="inline-flex items-center gap-2 font-semibold">
                              <Megaphone className="h-4 w-4" />
                              Alto-Falante
                            </span>
                            <span className="font-mono tabular-nums">
                              T{entry.turn} · {entry.timestamp}
                            </span>
                          </div>
                          <p className="text-sm leading-relaxed text-amber-50">
                            {entry.eventText}
                          </p>
                        </article>
                      );
                    }

                    if (entry.kind === 'house') {
                      return (
                        <article
                          key={entry.id}
                          className="space-y-1.5 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5"
                        >
                          <div className="flex items-center justify-between text-xs text-[#9aa4b8] tabular-nums">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-[#d8e0ee]">
                              <AlertTriangle className="h-4 w-4 text-amber-300" />
                              Casa · {ROOMS[entry.roomId].shortName}
                            </span>
                            <span className="font-mono">T{entry.turn}</span>
                          </div>
                          <p className="text-sm leading-relaxed text-[#dde3ef]">
                            {entry.eventText}
                          </p>
                        </article>
                      );
                    }

                    const isWhisper = entry.action === 'sussurrar';
                    const hasAffinityDelta =
                      typeof entry.deltaAffinity === 'number' &&
                      entry.deltaAffinity !== 0;
                    const leakPickerOpen = openLeakEntryId === entry.id;

                    return (
                      <article
                        key={entry.id}
                        className={`space-y-2 rounded-2xl border p-3.5 transition-colors ${
                          isWhisper
                            ? 'border-violet-400/35 bg-[#23143d]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                            : 'border-white/8 bg-white/[0.035] hover:bg-white/[0.055]'
                        }`}
                      >
                        {/* Compact 1-line Header */}
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: entry.residentColor }}
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (entry.residentId) {
                                  onSelectResident(entry.residentId);
                                }
                              }}
                              className="truncate font-semibold text-[#f8f6f0] hover:text-[#fbbf24]"
                            >
                              {getShortResidentName(entry.residentName ?? '')}
                            </button>
                            {renderActionIcon(entry.action)}
                            {isWhisper && (
                              <span className="shrink-0 rounded-md border border-violet-400/35 bg-violet-500/25 px-1.5 py-0.5 font-mono text-xs font-semibold tracking-wide text-violet-200 uppercase">
                                Segredo
                              </span>
                            )}
                            <span className="truncate text-[#9aa4b8]">
                              {ROOMS[entry.roomId].shortName} · T{entry.turn}
                            </span>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            {isWhisper && entry.speech && (
                              <button
                                type="button"
                                data-testid="leak-trigger-btn"
                                onClick={() =>
                                  setOpenLeakEntryId(
                                    leakPickerOpen ? null : entry.id,
                                  )
                                }
                                title="Vazar este segredo no Alto-Falante"
                                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-xs font-semibold transition-colors ${
                                  leakPickerOpen
                                    ? 'border-amber-400/60 bg-amber-500/25 text-amber-100'
                                    : 'border-violet-300/25 bg-white/[0.07] text-violet-100 hover:border-amber-400/50 hover:text-amber-200'
                                }`}
                              >
                                <Radio className="h-3.5 w-3.5" />
                                Vazar
                              </button>
                            )}
                            {hasAffinityDelta && entry.targetName && (
                              <span
                                className={`shrink-0 rounded-md px-1.5 py-0.5 font-mono text-xs font-semibold tabular-nums ${
                                  (entry.deltaAffinity ?? 0) > 0
                                    ? 'bg-emerald-500/18 text-emerald-300'
                                    : 'bg-rose-500/18 text-rose-300'
                                }`}
                              >
                                {getShortResidentName(entry.targetName)}{' '}
                                {(entry.deltaAffinity ?? 0) > 0 ? '+' : ''}
                                {entry.deltaAffinity}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Highlighted 14px Speech */}
                        {entry.speech && (
                          <p
                            className={`text-sm leading-relaxed ${
                              isWhisper
                                ? 'italic text-violet-100'
                                : 'text-[#f4f2ee]'
                            }`}
                          >
                            “{entry.speech}”
                          </p>
                        )}

                        {isWhisper && leakPickerOpen && entry.speech && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/35 bg-[#080d18]/80 px-3 py-2 text-xs">
                            <span className="font-medium text-amber-200">
                              Tocar no Alto-Falante:
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                data-testid="leak-named-btn"
                                onClick={() => {
                                  onLeakEntry(entry, false);
                                  setOpenLeakEntryId(null);
                                }}
                                className="rounded-lg bg-[#f59e0b] px-2.5 py-1 text-xs font-semibold text-[#0b101d] hover:bg-[#fbbf24]"
                              >
                                Com nome
                              </button>
                              <button
                                type="button"
                                data-testid="leak-anon-btn"
                                onClick={() => {
                                  onLeakEntry(entry, true);
                                  setOpenLeakEntryId(null);
                                }}
                                className="rounded-lg border border-white/15 bg-white/[0.08] px-2.5 py-1 text-xs font-semibold text-[#f8f6f0] hover:bg-white/[0.15]"
                              >
                                Anônimo
                              </button>
                            </div>
                          </div>
                        )}

                        {showThoughts && entry.thought && (
                          <p className="flex items-start gap-2 rounded-xl border border-amber-400/18 bg-[#080d18]/70 px-3 py-2 text-xs leading-relaxed text-[#b2bdd1]">
                            <Eye
                              className="mt-0.5 h-4 w-4 shrink-0 text-[#f59e0b]"
                              aria-label="Pensamento privado"
                            />
                            <span>{entry.thought}</span>
                          </p>
                        )}
                      </article>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* TAB 2: MORADOR INSPECTOR */}
          {activeTab === 'morador' && selectedResident && (
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
              {/* Compact 10-resident switcher (no name truncation, dims eliminated cast) */}
              <div className="flex flex-wrap gap-1.5 border-b border-white/10 bg-[#080d18]/55 p-3">
                {house.residents.map((r) => {
                  const active = r.id === selectedResident.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onSelectResident(r.id)}
                      className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs whitespace-nowrap transition-colors ${
                        active
                          ? r.eliminated
                            ? 'bg-rose-500/35 font-semibold text-rose-100 ring-1 ring-rose-400/50'
                            : 'bg-[#f59e0b] font-semibold text-[#0b101d]'
                          : r.eliminated
                            ? 'bg-white/[0.025] text-[#6d778c] line-through hover:bg-white/[0.06]'
                            : 'bg-white/[0.05] text-[#d6dbe6] hover:bg-white/[0.12]'
                      }`}
                    >
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${r.eliminated ? 'opacity-40' : ''}`}
                        style={{ backgroundColor: r.appearance.shirtColor }}
                      />
                      <span>{getShortResidentName(r.nickname)}</span>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-4 p-4">
                {/* Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-white/20 ${
                          selectedResident.eliminated ? 'opacity-45' : ''
                        }`}
                        style={{
                          backgroundColor: selectedResident.appearance.shirtColor,
                        }}
                      />
                      <h2
                        className={`truncate text-[17px] font-bold ${
                          selectedResident.eliminated
                            ? 'text-[#9aa4b8] line-through'
                            : 'text-[#f8f6f0]'
                        }`}
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        {selectedResident.name}
                      </h2>
                    </div>
                    <p className="mt-1 text-xs text-[#a5b0c6]">
                      {selectedResident.age} anos · {selectedResident.profession} ·{' '}
                      {selectedResident.eliminated
                        ? `Eliminado no T${selectedResident.eliminatedTurn ?? house.turn}`
                        : ROOMS[selectedResident.roomId].name}
                    </p>
                    {selectedResident.lockedTurnsRemaining > 0 &&
                      selectedResident.lockedRoomId &&
                      !selectedResident.eliminated && (
                        <span className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-200">
                          <KeyRound className="h-3.5 w-3.5" />
                          Trancado em {ROOMS[selectedResident.lockedRoomId].shortName} (
                          {selectedResident.lockedTurnsRemaining}T)
                        </span>
                      )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenEditor(selectedResident.id)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-[#e8edf6] transition-colors hover:bg-white/[0.12] whitespace-nowrap"
                  >
                    <UserPen className="h-4 w-4" />
                    Editar
                  </button>
                </div>

                {/* Prominent Confessional CTA (disabled/replaced when eliminated) */}
                {selectedResident.eliminated ? (
                  <div className="flex items-center justify-center gap-2 rounded-xl border border-rose-400/30 bg-rose-950/35 px-4 py-2.5 text-xs font-semibold text-rose-200">
                    <UserX className="h-4 w-4 text-rose-400" />
                    Eliminado da casa no Turno{' '}
                    {selectedResident.eliminatedTurn ?? house.turn}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenConfessional(selectedResident.id)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-400/45 bg-[#f59e0b]/18 px-4 py-2.5 text-sm font-semibold text-[#fde68a] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition-colors hover:bg-[#f59e0b]/28"
                  >
                    <Mic className="h-[18px] w-[18px] text-[#f59e0b]" />
                    Chamar ao Confessionário
                  </button>
                )}

                {/* Taller Scannable Needs Bars with Lucide Icons */}
                <section className="space-y-3 rounded-2xl border border-white/10 bg-[#080d18]/65 p-4">
                  {(
                    [
                      {
                        label: 'Energia',
                        value: selectedResident.energy,
                        icon: <Zap className="h-4 w-4 text-sky-400" />,
                        barClass:
                          selectedResident.energy <= 30
                            ? 'bg-rose-400'
                            : 'bg-sky-400',
                      },
                      {
                        label: 'Fome',
                        value: selectedResident.hunger,
                        icon: <Utensils className="h-4 w-4 text-amber-400" />,
                        barClass:
                          selectedResident.hunger >= 65
                            ? 'bg-amber-400'
                            : 'bg-emerald-400',
                      },
                      {
                        label: 'Humor',
                        value: selectedResident.mood,
                        icon: <Smile className="h-4 w-4 text-emerald-400" />,
                        barClass:
                          selectedResident.mood <= 35
                            ? 'bg-rose-400'
                            : 'bg-emerald-400',
                      },
                    ] as const
                  ).map((m) => (
                    <div key={m.label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#d8e0ee]">
                          {m.icon}
                          {m.label}
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-[#f8f6f0]">
                          {m.value}/100
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className={`h-full rounded-full transition-all ${m.barClass}`}
                          style={{ width: `${m.value}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </section>

                {/* Current Private Thought */}
                {selectedResident.currentThought && (
                  <section className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5">
                    <h3 className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                      <Eye className="h-4 w-4" />
                      Pensamento atual
                    </h3>
                    <p className="text-sm leading-relaxed text-[#e6ebf4]">
                      {selectedResident.currentThought}
                    </p>
                  </section>
                )}

                {/* Collapsible Profile Secrets & Instructions (prevents wall of text) */}
                <section className="space-y-2">
                  <details className="group rounded-2xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
                    <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-semibold text-[#e6ebf4]">
                      <span>Objetivo, Gatilho e Instrução</span>
                      <ChevronDown className="h-4 w-4 text-[#9aa4b8] transition-transform group-open:rotate-180" />
                    </summary>
                    <div className="mt-3 space-y-2.5 border-t border-white/8 pt-3 text-xs leading-relaxed">
                      <div>
                        <span className="font-semibold text-[#f8f6f0]">Objetivo: </span>
                        <span className="text-[#b8c2d6]">{selectedResident.secretGoal}</span>
                      </div>
                      <div>
                        <span className="font-semibold text-[#f8f6f0]">Gatilho: </span>
                        <span className="text-[#b8c2d6]">{selectedResident.secretFear}</span>
                      </div>
                      {selectedResident.customInstructions && (
                        <div>
                          <span className="font-semibold text-[#f8f6f0]">Instrução: </span>
                          <span className="text-amber-200/90">
                            {selectedResident.customInstructions}
                          </span>
                        </div>
                      )}
                    </div>
                  </details>

                  <details className="group rounded-2xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
                    <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-semibold text-[#e6ebf4]">
                      <span>Memórias recentes ({selectedResident.shortMemory.length})</span>
                      <ChevronDown className="h-4 w-4 text-[#9aa4b8] transition-transform group-open:rotate-180" />
                    </summary>
                    <div className="mt-3 space-y-2.5 border-t border-white/8 pt-3 text-xs leading-relaxed">
                      <p className="text-[#c5cee0]">{selectedResident.longMemory}</p>
                      <ul className="space-y-1.5 text-[#a5b0c6]">
                        {[...selectedResident.shortMemory]
                          .reverse()
                          .slice(0, 6)
                          .map((mem, idx) => (
                            <li
                              key={idx}
                              className="rounded-xl border border-white/6 bg-[#080d18]/65 px-3 py-2"
                            >
                              {mem}
                            </li>
                          ))}
                      </ul>
                    </div>
                  </details>
                </section>

                {/* Affinity Map */}
                <section className="space-y-2.5 border-t border-white/10 pt-3">
                  <h3 className="text-[15px] font-semibold text-[#f8f6f0]">
                    Afinidades
                  </h3>
                  <div className="space-y-1.5">
                    {house.residents
                      .filter((other) => other.id !== selectedResident.id)
                      .sort(
                        (a, b) =>
                          (selectedResident.affinities[b.id] ?? 0) -
                          (selectedResident.affinities[a.id] ?? 0),
                      )
                      .map((other) => {
                        const score = selectedResident.affinities[other.id] ?? 0;
                        const pct = Math.min(100, Math.abs(score));
                        return (
                          <button
                            key={other.id}
                            type="button"
                            onClick={() => onSelectResident(other.id)}
                            className={`flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-xs transition-colors hover:bg-white/[0.06] ${
                              other.eliminated ? 'opacity-50' : ''
                            }`}
                          >
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: other.appearance.shirtColor }}
                            />
                            <span
                              className={`w-24 truncate font-medium ${
                                other.eliminated
                                  ? 'text-[#8e99b0] line-through'
                                  : 'text-[#e8edf6]'
                              }`}
                            >
                              {other.nickname}
                            </span>
                            <div className="flex flex-1 items-center">
                              <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                                <div
                                  className={`h-full rounded-full ${
                                    score >= 0 ? 'bg-emerald-400' : 'bg-rose-400'
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                            <span
                              className={`w-10 text-right font-mono text-xs font-semibold tabular-nums ${
                                score > 0
                                  ? 'text-emerald-400'
                                  : score < 0
                                    ? 'text-rose-400'
                                    : 'text-[#8e99b0]'
                              }`}
                            >
                              {score > 0 ? `+${score}` : score}
                            </span>
                          </button>
                        );
                      })}
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* TAB 3: TEIA (INTERACTIVE SVG RELATIONSHIP WEB) */}
          {activeTab === 'teia' && (
            <RelationshipWeb
              residents={house.residents}
              feed={house.feed}
              selectedResidentId={selectedResidentId}
              onOpenResidentSheet={(id) => onSelectResident(id)}
            />
          )}

          {/* TAB 4: DIRETOR (CLEAN 2x2 GRID) */}
          {activeTab === 'diretor' && (
            <div className="flex-1 space-y-5 overflow-y-auto p-4">
              <section className="space-y-3">
                <h2
                  className="text-[15px] font-semibold text-[#f8f6f0]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Eventos da Casa
                </h2>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      onTriggerDirectorEvent(
                        'aviso',
                        'Aviso no Alto-Falante',
                        'Atenção moradores: alguém deixou comida fora da geladeira hoje cedo. Resolvam entre vocês antes do anoitecer.',
                      )
                    }
                    className="flex flex-col items-start gap-2.5 rounded-2xl border border-white/10 bg-white/[0.045] p-3.5 text-left text-xs font-semibold text-[#f8f6f0] transition-colors hover:border-amber-400/45 hover:bg-amber-500/10"
                  >
                    <Megaphone className="h-[18px] w-[18px] text-[#f59e0b]" />
                    <span>Aviso Sonoro</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onTriggerDirectorEvent(
                        'energia',
                        'Falta de Energia',
                        'As luzes da casa caíram para meia-luz de emergência! A energia só retorna em dois momentos.',
                      )
                    }
                    className="flex flex-col items-start gap-2.5 rounded-2xl border border-white/10 bg-white/[0.045] p-3.5 text-left text-xs font-semibold text-[#f8f6f0] transition-colors hover:border-amber-400/45 hover:bg-amber-500/10"
                  >
                    <Zap className="h-[18px] w-[18px] text-amber-300" />
                    <span>Falta de Energia</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onTriggerDirectorEvent(
                        'suprimentos',
                        'Chegada de Suprimentos',
                        'Uma caixa lacrada com +10 porções de comida foi entregue na cozinha.',
                      )
                    }
                    className="flex flex-col items-start gap-2.5 rounded-2xl border border-white/10 bg-white/[0.045] p-3.5 text-left text-xs font-semibold text-[#f8f6f0] transition-colors hover:border-emerald-400/45 hover:bg-emerald-500/10"
                  >
                    <PackagePlus className="h-[18px] w-[18px] text-emerald-400" />
                    <span>Suprimentos +10</span>
                  </button>

                  <button
                    type="button"
                    data-testid="director-vote-btn"
                    disabled={activeResidents.length < 2}
                    onClick={onStartVote}
                    className="flex flex-col items-start gap-2 rounded-2xl border border-rose-400/35 bg-rose-500/12 p-3.5 text-left text-xs font-semibold text-[#f8f6f0] transition-colors hover:border-rose-400/65 hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <div className="flex w-full items-center justify-between">
                      <Vote className="h-[18px] w-[18px] text-rose-400" />
                      <span className="font-mono text-[11px] font-semibold text-rose-300 tabular-nums">
                        {activeResidents.length} ativos
                      </span>
                    </div>
                    <span>Votação Secreta</span>
                  </button>
                </div>
              </section>

              {/* Fogo no Parquinho — 3 Provocações 1-Clique */}
              <section className="space-y-3 border-t border-white/10 pt-4">
                <div className="flex items-center justify-between">
                  <h2
                    className="inline-flex items-center gap-2 text-[15px] font-semibold text-[#f8f6f0]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    <Flame className="h-4 w-4 text-[#f59e0b]" />
                    Fogo no Parquinho
                  </h2>
                  <span className="font-mono text-xs text-[#9aa4b8]">
                    Provocações
                  </span>
                </div>

                {/* 1. Banquete para 1 */}
                <div className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.035] p-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#f8f6f0]">
                      <UtensilsCrossed className="h-4 w-4 text-amber-400" />
                      Banquete para 1
                    </span>
                    <span className="text-[#9aa4b8]">+Inveja na casa</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="relative flex min-w-0 flex-1 items-center">
                      <select
                        aria-label="Escolher morador para o banquete"
                        value={resolvedBanquetId}
                        onChange={(e) => setBanquetTargetId(e.target.value)}
                        className="h-8 w-full cursor-pointer appearance-none rounded-xl border border-white/12 bg-[#080d18]/85 bg-none pr-8 pl-3 text-xs text-[#f8f6f0] [-moz-appearance:none] [-webkit-appearance:none] focus:border-[#f59e0b] focus:outline-none"
                      >
                        {activeResidents.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.nickname}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-2.5 h-4 w-4 text-[#9aa4b8]" />
                    </div>
                    <button
                      type="button"
                      data-testid="director-banquet-btn"
                      disabled={!resolvedBanquetId}
                      onClick={() => onBanquetForOne(resolvedBanquetId)}
                      className="shrink-0 rounded-xl bg-[#f59e0b] px-3 py-1.5 text-xs font-semibold text-[#0b101d] transition-colors hover:bg-[#fbbf24] disabled:opacity-45"
                    >
                      Servir
                    </button>
                  </div>
                </div>

                {/* 2. Trancar Dupla */}
                <div className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.035] p-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#f8f6f0]">
                      <KeyRound className="h-4 w-4 text-violet-300" />
                      Trancar Dupla
                    </span>
                    <span className="text-[#9aa4b8]">2 momentos</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="relative flex items-center">
                      <select
                        aria-label="Primeiro morador para trancar"
                        value={resolvedLockAId}
                        onChange={(e) => setLockResidentAId(e.target.value)}
                        className="h-8 w-full cursor-pointer appearance-none rounded-xl border border-white/12 bg-[#080d18]/85 bg-none pr-7 pl-2.5 text-xs text-[#f8f6f0] [-moz-appearance:none] [-webkit-appearance:none] focus:border-[#f59e0b] focus:outline-none"
                      >
                        {activeResidents.map((r) => (
                          <option key={r.id} value={r.id}>
                            {getShortResidentName(r.nickname)}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-2 h-4 w-4 text-[#9aa4b8]" />
                    </div>
                    <div className="relative flex items-center">
                      <select
                        aria-label="Segundo morador para trancar"
                        value={resolvedLockBId}
                        onChange={(e) => setLockResidentBId(e.target.value)}
                        className="h-8 w-full cursor-pointer appearance-none rounded-xl border border-white/12 bg-[#080d18]/85 bg-none pr-7 pl-2.5 text-xs text-[#f8f6f0] [-moz-appearance:none] [-webkit-appearance:none] focus:border-[#f59e0b] focus:outline-none"
                      >
                        {activeResidents
                          .filter((r) => r.id !== resolvedLockAId)
                          .map((r) => (
                            <option key={r.id} value={r.id}>
                              {getShortResidentName(r.nickname)}
                            </option>
                          ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-2 h-4 w-4 text-[#9aa4b8]" />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#080d18]/80 p-0.5 text-xs">
                      {(
                        [
                          { id: 'quarto_a', label: 'Quarto A' },
                          { id: 'sala_aviso', label: 'Aviso' },
                        ] as const
                      ).map((rm) => (
                        <button
                          key={rm.id}
                          type="button"
                          onClick={() => setLockRoomId(rm.id)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                            lockRoomId === rm.id
                              ? 'bg-white/15 text-[#f8f6f0]'
                              : 'text-[#9aa4b8] hover:text-white'
                          }`}
                        >
                          {rm.label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      data-testid="director-lock-btn"
                      disabled={
                        !resolvedLockAId ||
                        !resolvedLockBId ||
                        resolvedLockAId === resolvedLockBId
                      }
                      onClick={() =>
                        onLockDuo(resolvedLockAId, resolvedLockBId, lockRoomId)
                      }
                      className="shrink-0 rounded-xl border border-violet-400/45 bg-violet-500/20 px-3 py-1.5 text-xs font-semibold text-violet-100 transition-colors hover:bg-violet-500/30 disabled:opacity-45"
                    >
                      Trancar
                    </button>
                  </div>
                </div>

                {/* 3. Soltar Pista */}
                <button
                  type="button"
                  data-testid="director-clue-btn"
                  onClick={onDropSecretClue}
                  className="flex w-full items-center justify-between gap-2 rounded-2xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-3 text-left text-xs font-semibold text-amber-100 transition-colors hover:border-amber-400/55 hover:bg-amber-500/18"
                >
                  <span className="inline-flex items-center gap-2">
                    <Search className="h-4 w-4 text-[#fbbf24]" />
                    Soltar Pista de Segredo
                  </span>
                  <span className="font-mono text-xs text-amber-300 tabular-nums">
                    {remainingCluesCount}/{HOUSE_SECRET_CLUES.length}
                  </span>
                </button>
              </section>

              {/* Custom Free-text Announcement */}
              <form
                onSubmit={handleCustomEventSubmit}
                className="space-y-3 border-t border-white/10 pt-4"
              >
                <h2 className="text-[15px] font-semibold text-[#f8f6f0]">
                  Aviso Livre no Alto-Falante
                </h2>
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="Título curto (opcional)"
                  className="w-full rounded-xl border border-white/12 bg-[#080d18]/80 px-3.5 py-2.5 text-xs text-[#f8f6f0] placeholder:text-[#78849e] focus:border-[#f59e0b] focus:outline-none"
                />
                <textarea
                  rows={3}
                  value={customMessage}
                  onChange={(e) => setCustomMessage(e.target.value)}
                  placeholder="Escreva a mensagem que ecoará na casa..."
                  className="w-full rounded-xl border border-white/12 bg-[#080d18]/80 px-3.5 py-2.5 text-sm leading-relaxed text-[#f8f6f0] placeholder:text-[#78849e] focus:border-[#f59e0b] focus:outline-none"
                />
                {customFormError && (
                  <p className="text-xs text-rose-400">{customFormError}</p>
                )}
                <button
                  type="submit"
                  className="w-full rounded-xl bg-[#f59e0b] px-4 py-2.5 text-xs font-semibold text-[#0b101d] transition-colors hover:bg-[#fbbf24]"
                >
                  Transmitir na Casa
                </button>
              </form>

              {/* API Model & Hybrid Delay Configuration */}
              <section className="space-y-3 border-t border-white/10 pt-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#e6ebf4]">
                    Modelo Gemini
                  </span>
                  <span className="font-mono text-[#9aa4b8] tabular-nums">
                    Chamadas: {house.apiCallCount}
                  </span>
                </div>
                <div className="relative flex items-center">
                  <select
                    aria-label="Selecionar modelo Gemini"
                    value={house.model}
                    onChange={(e) => onChangeModel(e.target.value as GeminiModelId)}
                    className="w-full cursor-pointer appearance-none rounded-xl border border-white/12 bg-[#080d18]/80 bg-none py-2.5 pr-9 pl-3.5 text-xs text-[#f8f6f0] [-moz-appearance:none] [-webkit-appearance:none] focus:border-[#f59e0b] focus:outline-none"
                  >
                    <option value="gemini-3.5-flash-lite">
                      gemini-3.5-flash-lite (Econômico)
                    </option>
                    <option value="gemini-3.8-flash">
                      gemini-3.8-flash (Rápido / Avançado)
                    </option>
                    <option value="gemini-helium">gemini-helium</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-[#9aa4b8]" />
                </div>

                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#e6ebf4]">
                      <Sliders className="h-4 w-4 text-[#9aa4b8]" />
                      Delay da fila (Híbrido)
                    </span>
                    <span className="font-mono tabular-nums text-[#f8f6f0]">
                      {house.hybridDelayMs} ms
                    </span>
                  </div>
                  <input
                    type="range"
                    min={200}
                    max={3000}
                    step={100}
                    value={house.hybridDelayMs}
                    onChange={(e) => onChangeHybridDelay(Number(e.target.value))}
                    className="w-full accent-[#f59e0b]"
                  />
                </div>
              </section>

              {/* Save Export / Import / Reset */}
              <section className="space-y-3 border-t border-white/10 pt-4">
                <h2 className="text-[15px] font-semibold text-[#f8f6f0]">
                  Save da Partida
                </h2>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={onExportSave}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.05] px-3 py-2 text-xs font-medium text-[#f8f6f0] transition-colors hover:bg-white/[0.11]"
                  >
                    <Download className="h-4 w-4" />
                    Exportar
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.05] px-3 py-2 text-xs font-medium text-[#f8f6f0] transition-colors hover:bg-white/[0.11]"
                  >
                    <Upload className="h-4 w-4" />
                    Importar
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json"
                    onChange={handleImportFile}
                    className="hidden"
                  />
                </div>
                {importStatus && (
                  <p className="text-xs text-[#b8c2d6]">{importStatus}</p>
                )}

                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-950/30 px-3 py-2.5 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-950/55"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Reiniciar Casa do Turno 1
                  </button>
                ) : (
                  <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/45 p-3 text-xs">
                    <span className="flex-1 text-rose-100">Confirmar reinício?</span>
                    <button
                      type="button"
                      onClick={() => {
                        onResetHouse();
                        setConfirmReset(false);
                      }}
                      className="rounded-lg bg-rose-500 px-3 py-1 font-semibold text-white"
                    >
                      Sim
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="rounded-lg border border-white/15 px-3 py-1 text-[#d6dbe6]"
                    >
                      Não
                    </button>
                  </div>
                )}
              </section>
            </div>
          )}
        </aside>
      )}
    </>
  );
}
