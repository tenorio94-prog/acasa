import {
  AlertTriangle,
  Apple,
  AudioLines,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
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
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildTurnSummary,
  getShortResidentName,
  type SceneBeat,
} from '../simulation/broadcast';
import { ROOMS } from '../simulation/grid';
import {
  HOUSE_SECRET_CLUES,
  getActiveResidents,
  getEliminatedWord,
  getLockedWord,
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
import { Button } from './ui/button';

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
  sidebarWidth: number;
  unreadCount: number;
  turnError: string | null;
  isMuted: boolean;
  voiceEnabled: boolean;
  onTogglePlay: () => void;
  onNextTurn: () => void;
  onFallbackTurn: () => void;
  onDismissError: () => void;
  onChangeSpeed: (speed: 1 | 2) => void;
  onChangeMode: (mode: SimulationMode) => void;
  onChangeModel: (model: GeminiModelId) => void;
  onChangeHybridDelay: (ms: number) => void;
  onToggleMute: () => void;
  onToggleVoice: () => void;
  onOpenEditor: (residentId?: string) => void;
  onOpenConfessional: (residentId: string) => void;
  onSelectResident: (id: string) => void;
  onChangeTab: (tab: SidebarTab) => void;
  onToggleSidebar: () => void;
  onResizeSidebar: (width: number) => void;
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
  onOpenDayRecap: () => void;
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
  onSelectBeat?: (index: number) => void;
  onPrevBeat: () => void;
  onNextBeat: () => void;
  onToggleBeatPause: () => void;
  onJumpToDrama?: () => void;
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

const STUDIO_ISLAND =
  'bg-[#111114]/82 backdrop-blur-xl border border-white/[0.09] shadow-[0_16px_48px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.08)]';

function renderActionIcon(action?: FeedEntry['action']) {
  switch (action) {
    case 'falar':
      return <MessageCircle className="h-3.5 w-3.5 shrink-0 text-[#B4B4BE]" />;
    case 'sussurrar':
      return <Lock className="h-3.5 w-3.5 shrink-0 text-[#A855F7]" />;
    case 'comer':
      return <Utensils className="h-3.5 w-3.5 shrink-0 text-[#B4B4BE]" />;
    case 'dormir':
      return <Moon className="h-3.5 w-3.5 shrink-0 text-[#B4B4BE]" />;
    case 'andar':
      return <Footprints className="h-3.5 w-3.5 shrink-0 text-[#8A8A96]" />;
    default:
      return <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#8A8A96]" />;
  }
}

/**
 * Broadcast TV Lower-Third + Floating Camera Dock over the full-bleed 3D stage.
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
  onSelectBeat,
  onPrevBeat,
  onNextBeat,
  onToggleBeatPause,
  onJumpToDrama,
  onSelectResident,
}: BroadcastBottomDockProps) {
  const activeBeat = beats[activeBeatIndex] ?? null;
  const totalBeats = beats.length;
  const activeCameraId = directorTvMode ? 'director' : cameraPreset;
  const isFullAnnouncement =
    activeBeat?.kind === 'director' || activeBeat?.kind === 'house';

  return (
    <div className="pointer-events-none flex flex-col items-center gap-2">
      {/* Broadcast TV Lower-Third Scene Capsule */}
      {activeBeat && (
        <div
          aria-live="polite"
          data-testid="broadcast-lower-third"
          className={`pointer-events-auto flex w-full max-w-[820px] items-center gap-3 rounded-2xl px-3.5 py-2.5 ${STUDIO_ISLAND}`}
        >
          {/* Room Tag + Segmented Horizontal Scene Progress Bar */}
          <div className="flex shrink-0 flex-col justify-center gap-1.5">
            <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-[0.09em] text-[#B4B4BE] uppercase">
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                  directorTvMode && !beatPaused
                    ? 'bg-[#F59E0B]'
                    : 'bg-[#8A8A96]'
                }`}
              />
              <span>{ROOMS[activeBeat.roomId]?.shortName ?? 'Casa'}</span>
            </div>

            {totalBeats > 1 ? (
              <div
                role="group"
                aria-label={`Cena ${activeBeatIndex + 1} de ${totalBeats}`}
                data-testid="scene-progress-bar"
                className="flex items-center gap-1"
              >
                {beats.map((beat, idx) => {
                  const isCurrent = idx === activeBeatIndex;
                  const isPast = idx < activeBeatIndex;
                  return (
                    <button
                      key={beat.id}
                      type="button"
                      onClick={() => onSelectBeat?.(idx)}
                      aria-label={`Ir para cena ${idx + 1} de ${totalBeats}`}
                      aria-current={isCurrent ? 'step' : undefined}
                      className="group flex h-2.5 items-center py-0.5 focus:outline-none"
                    >
                      <span
                        className={`block h-1 rounded-full transition-all duration-200 ${
                          isCurrent
                            ? 'w-5 bg-[#F59E0B]'
                            : isPast
                              ? 'w-3 bg-white/35 group-hover:bg-white/60'
                              : 'w-3 bg-white/14 group-hover:bg-white/35'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            ) : (
              <span className="font-mono text-[10px] font-medium tracking-wider text-[#8A8A96] uppercase">
                AO VIVO
              </span>
            )}
          </div>

          <span className="h-7 w-px shrink-0 bg-white/[0.09]" aria-hidden="true" />

          {/* Speaker + Speech + Compact Semantic Delta Pill (never truncates director/leak/elimination announcements!) */}
          <div className="min-w-0 flex-1">
            <p
              data-testid="lower-third-speech"
              className={`${
                isFullAnnouncement
                  ? ''
                  : activeBeat.speech.length > 115
                    ? 'line-clamp-3'
                    : 'line-clamp-2'
              } text-[13px] leading-snug whitespace-normal break-words`}
            >
              {activeBeat.primaryResidentId ? (
                <button
                  type="button"
                  onClick={() => onSelectResident(activeBeat.primaryResidentId!)}
                  className="mr-1.5 inline-flex items-center gap-1.5 align-baseline font-semibold text-[#FAFAFA] transition-colors hover:text-[#F59E0B]"
                >
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: activeBeat.speakerColor }}
                  />
                  <span>{activeBeat.speakerName}:</span>
                </button>
              ) : (
                <span className="mr-1.5 font-semibold text-[#F59E0B]">
                  {activeBeat.speakerName}:
                </span>
              )}

              {activeBeat.kind === 'whisper' && (
                <span className="mr-1.5 inline-flex items-center gap-1 rounded-full bg-[#A855F7]/15 px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-wider text-[#C084FC] uppercase align-baseline">
                  <Lock className="h-2.5 w-2.5" />
                  Segredo
                </span>
              )}

              <span
                className={
                  activeBeat.kind === 'whisper'
                    ? 'italic text-[#FAFAFA]/92'
                    : 'text-[#FAFAFA]/92'
                }
              >
                {activeBeat.kind === 'whisper' || activeBeat.kind === 'speech'
                  ? `“${activeBeat.speech}”`
                  : activeBeat.speech}
              </span>

              {activeBeat.deltaAffinity !== 0 && activeBeat.targetName && (
                <span
                  data-testid="lower-third-delta-pill"
                  className={`ml-2 inline-flex items-center rounded-full px-2 py-0.5 align-baseline font-mono text-[11px] font-medium tabular-nums ${
                    activeBeat.deltaAffinity > 0
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'bg-rose-500/15 text-rose-400'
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

          {/* Discrete Circular < || > Playback Controls + Drama Jump Button */}
          {totalBeats > 1 && (
            <div className="flex shrink-0 items-center gap-1">
              {onJumpToDrama && (
                <button
                  type="button"
                  data-testid="jump-to-drama-btn"
                  onClick={onJumpToDrama}
                  aria-label="Pular para a cena mais quente do turno"
                  title="Pular para o próximo barraco / segredo"
                  className="mr-0.5 inline-flex h-7 items-center gap-1 rounded-full border border-[#F43F5E]/30 bg-[#F43F5E]/12 px-2.5 text-[11px] font-medium text-[#FDA4AF] transition-colors hover:border-[#F43F5E]/55 hover:bg-[#F43F5E]/22 hover:text-[#FAFAFA] whitespace-nowrap"
                >
                  <Flame className="h-3 w-3 text-[#F43F5E]" />
                  <span>Drama</span>
                </button>
              )}
              <button
                type="button"
                onClick={onPrevBeat}
                aria-label="Cena anterior"
                title="Cena anterior"
                className="flex h-7 w-7 items-center justify-center rounded-full border border-white/[0.09] bg-white/[0.04] text-[#B4B4BE] transition-colors hover:border-white/20 hover:bg-white/[0.1] hover:text-[#FAFAFA]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onToggleBeatPause}
                aria-label={beatPaused ? 'Retomar cenas' : 'Pausar cena'}
                title={beatPaused ? 'Retomar cenas' : 'Pausar cena'}
                className="flex h-7 w-7 items-center justify-center rounded-full border border-white/[0.09] bg-white/[0.04] text-[#B4B4BE] transition-colors hover:border-white/20 hover:bg-white/[0.1] hover:text-[#FAFAFA]"
              >
                {beatPaused ? (
                  <Play className="h-3.5 w-3.5" />
                ) : (
                  <Pause className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={onNextBeat}
                aria-label="Próxima cena"
                title="Próxima cena"
                className="flex h-7 w-7 items-center justify-center rounded-full border border-white/[0.09] bg-white/[0.04] text-[#B4B4BE] transition-colors hover:border-white/20 hover:bg-white/[0.1] hover:text-[#FAFAFA]"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Floating Centered Camera Dock with Motion layoutId */}
      <nav
        aria-label="Câmeras e modo de visualização"
        className={`pointer-events-auto flex h-10 max-w-full flex-nowrap items-center gap-0.5 overflow-x-auto whitespace-nowrap rounded-full px-1.5 ${STUDIO_ISLAND}`}
      >
        <button
          type="button"
          onClick={onToggleDirectorTv}
          aria-pressed={directorTvMode}
          className={`relative inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors whitespace-nowrap ${
            directorTvMode
              ? 'text-[#FAFAFA]'
              : 'text-[#B4B4BE] hover:text-[#FAFAFA]'
          }`}
        >
          {activeCameraId === 'director' && (
            <motion.span
              layoutId="camera-dock-active"
              transition={{ type: 'spring', stiffness: 460, damping: 36 }}
              className="absolute inset-0 rounded-full border border-white/[0.11] bg-white/[0.11]"
            />
          )}
          <span className="relative z-10 inline-flex items-center gap-1.5">
            {directorTvMode ? (
              <>
                <span className="h-1.5 w-1.5 rounded-full bg-[#F59E0B]" />
                Diretor TV
              </>
            ) : (
              <>
                <Compass className="h-3.5 w-3.5" />
                Visão Livre
              </>
            )}
          </span>
        </button>

        <span className="mx-1 h-4 w-px shrink-0 bg-white/[0.09]" aria-hidden="true" />

        {CAMERA_BUTTONS.map((btn) => {
          const isActive = !directorTvMode && cameraPreset === btn.id;
          return (
            <button
              key={btn.id}
              type="button"
              onClick={() => onSelectCameraPreset(btn.id)}
              className={`relative inline-flex h-7 shrink-0 items-center rounded-full px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'text-[#FAFAFA]'
                  : 'text-[#B4B4BE] hover:text-[#FAFAFA]'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="camera-dock-active"
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                  className="absolute inset-0 rounded-full border border-white/[0.11] bg-white/[0.11]"
                />
              )}
              <span className="relative z-10">{btn.label}</span>
            </button>
          );
        })}

        <span className="mx-1 h-4 w-px shrink-0 bg-white/[0.09]" aria-hidden="true" />

        <button
          type="button"
          onClick={onToggleBubbles}
          aria-pressed={showBubbles}
          className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors whitespace-nowrap ${
            showBubbles
              ? 'bg-white/[0.09] text-[#FAFAFA]'
              : 'text-[#8A8A96] hover:bg-white/[0.06] hover:text-[#FAFAFA]'
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5" />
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
  sidebarWidth,
  unreadCount,
  turnError,
  isMuted,
  voiceEnabled,
  onTogglePlay,
  onNextTurn,
  onFallbackTurn,
  onDismissError,
  onChangeSpeed,
  onChangeMode,
  onChangeModel,
  onChangeHybridDelay,
  onToggleMute,
  onToggleVoice,
  onOpenEditor,
  onOpenConfessional,
  onSelectResident,
  onChangeTab,
  onToggleSidebar,
  onResizeSidebar,
  onTriggerDirectorEvent,
  onLeakEntry,
  onStartVote,
  onBanquetForOne,
  onLockDuo,
  onDropSecretClue,
  onOpenDayRecap,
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
  const [isResizing, setIsResizing] = useState(false);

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

  // Desktop left-edge drag resize for the floating right inspector panel (accounts for right-3 = 12px)
  useEffect(() => {
    if (!isResizing) return;
    const handlePointerMove = (e: PointerEvent) => {
      onResizeSidebar(window.innerWidth - 12 - e.clientX);
    };
    const handlePointerUp = () => {
      setIsResizing(false);
    };
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [isResizing, onResizeSidebar]);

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

  const summaryDotClass =
    turnSummary.tone === 'tension'
      ? 'bg-[#F43F5E]'
      : turnSummary.tone === 'alliance'
        ? 'bg-[#10B981]'
        : turnSummary.tone === 'secret'
          ? 'bg-[#A855F7]'
          : turnSummary.tone === 'event'
            ? 'bg-[#F59E0B]'
            : 'bg-[#8A8A96]';

  const summaryTagClass =
    turnSummary.tone === 'tension'
      ? 'text-[#F43F5E]'
      : turnSummary.tone === 'alliance'
        ? 'text-[#10B981]'
        : turnSummary.tone === 'secret'
          ? 'text-[#C084FC]'
          : turnSummary.tone === 'event'
            ? 'text-[#F59E0B]'
            : 'text-[#8A8A96]';

  return (
    <>
      {/* TOP IN 3 FLOATING STUDIO ISLANDS (top-3 inset-x-3, h-11, rounded-full) */}
      <header className="pointer-events-none fixed top-3 inset-x-3 z-30 flex items-center justify-between gap-2.5">
        {/* LEFT ISLAND: Brand | Telemetry | Food | Pulsing LIVE dot */}
        <div
          data-testid="hud-island-left"
          className={`pointer-events-auto flex h-11 min-w-0 items-center gap-2.5 rounded-full px-4 ${STUDIO_ISLAND}`}
        >
          <h1 className="shrink-0 text-[15px] font-semibold tracking-tight text-[#FAFAFA] whitespace-nowrap">
            A Casa
          </h1>

          <span className="hidden h-3.5 w-px bg-white/[0.1] sm:inline-block" aria-hidden="true" />

          <div className="flex items-center gap-2.5 text-xs text-[#B4B4BE] whitespace-nowrap">
            <span className="hidden items-center gap-1.5 font-mono text-xs tabular-nums sm:inline-flex">
              <span className="text-[#FAFAFA]">
                Dia {house.day} · {clockLabel}
              </span>
              <span className="hidden text-[#8A8A96] 2xl:inline">
                {getPhaseLabel(house.phase)}
              </span>
              <span className="text-[#8A8A96]">T{house.turn}</span>
            </span>
            <span className="font-mono text-xs text-[#FAFAFA] tabular-nums sm:hidden">
              T{house.turn}
            </span>

            <span className="h-3 w-px bg-white/[0.1]" aria-hidden="true" />

            <span
              title="Estoque de comida na geladeira"
              className={`inline-flex items-center gap-1 font-mono text-xs font-medium tabular-nums ${
                house.foodStock <= 4 ? 'text-[#F43F5E]' : 'text-[#B4B4BE]'
              }`}
            >
              <Apple className="h-3.5 w-3.5" />
              <span className={house.foodStock <= 4 ? 'text-[#F43F5E]' : 'text-[#FAFAFA]'}>
                {house.foodStock}
              </span>
            </span>

            <span className="hidden h-3 w-px bg-white/[0.1] md:inline-block" aria-hidden="true" />

            {/* LIVE · N with real pulsing green halo dot */}
            <span
              data-testid="engine-status-badge"
              title={
                isLiveMode
                  ? `Gemini ativo (${house.apiCallCount} chamadas feitas)`
                  : 'Rodando localmente no modo Demo Offline'
              }
              className="hidden items-center gap-2 font-mono text-[11px] font-medium tracking-wide tabular-nums whitespace-nowrap md:inline-flex"
            >
              <span className="relative flex h-2 w-2">
                {isLiveMode && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#10B981] opacity-75" />
                )}
                <span
                  className={`relative inline-flex h-2 w-2 rounded-full ${
                    isLiveMode ? 'bg-[#10B981]' : 'bg-[#8A8A96]'
                  }`}
                />
              </span>
              <span className={isLiveMode ? 'text-[#10B981]' : 'text-[#8A8A96]'}>
                {isLiveMode ? `LIVE · ${house.apiCallCount}` : 'OFFLINE'}
              </span>
            </span>
          </div>
        </div>

        {/* CENTER ISLAND: Compact Transport Dock (Amber Play w/ Glow | Próximo Turno | 1x/2x | Mode) */}
        <div
          data-testid="hud-island-center"
          className={`pointer-events-auto flex h-11 shrink-0 items-center gap-1 rounded-full px-1.5 ${STUDIO_ISLAND}`}
        >
          <Button
            type="button"
            size="xs"
            variant={isPlaying ? 'destructiveSolid' : 'primary'}
            onClick={onTogglePlay}
            className={`h-8 rounded-full px-3.5 text-xs font-semibold ${
              isPlaying
                ? 'shadow-[0_0_20px_rgba(244,63,94,0.28)]'
                : 'shadow-[0_0_20px_rgba(245,158,11,0.25)]'
            }`}
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                Pausar
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current" />
                Play
              </>
            )}
          </Button>

          <button
            type="button"
            onClick={onNextTurn}
            disabled={isRunningTurn}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-[#FAFAFA] transition-colors hover:bg-white/[0.08] disabled:opacity-45 whitespace-nowrap"
          >
            {isRunningTurn ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#B4B4BE]" />
            ) : (
              <SkipForward className="h-3.5 w-3.5 text-[#B4B4BE]" />
            )}
            <span className="hidden sm:inline">Próximo Turno</span>
          </button>

          <span className="hidden h-4 w-px bg-white/[0.1] md:inline-block" aria-hidden="true" />

          {/* Segmented 1x / 2x Speed with smooth layoutId */}
          <div className="hidden shrink-0 items-center gap-0.5 md:flex">
            {([1, 2] as const).map((spd) => {
              const active = speedMultiplier === spd;
              return (
                <button
                  key={spd}
                  type="button"
                  onClick={() => onChangeSpeed(spd)}
                  className={`relative h-8 rounded-full px-2.5 font-mono text-xs font-medium tabular-nums transition-colors whitespace-nowrap ${
                    active ? 'text-[#FAFAFA]' : 'text-[#8A8A96] hover:text-[#FAFAFA]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="hud-speed-pill"
                      transition={{ type: 'spring', stiffness: 500, damping: 36 }}
                      className="absolute inset-0 rounded-full border border-white/[0.1] bg-white/[0.11]"
                    />
                  )}
                  <span className="relative z-10">{spd}x</span>
                </button>
              );
            })}
          </div>

          <span className="h-4 w-px bg-white/[0.1]" aria-hidden="true" />

          {/* Mode selector inside center transport island — single ChevronDown */}
          <label className="sr-only" htmlFor="mode-select">
            Modo de execução
          </label>
          <div className="relative flex shrink-0 items-center">
            <select
              id="mode-select"
              aria-label="Modo de execução"
              value={house.mode}
              onChange={(e) => onChangeMode(e.target.value as SimulationMode)}
              className="h-8 shrink-0 cursor-pointer appearance-none rounded-full bg-transparent bg-none pr-6 pl-2.5 text-xs font-medium text-[#FAFAFA] whitespace-nowrap transition-colors hover:bg-white/[0.08] [-moz-appearance:none] [-webkit-appearance:none] focus:outline-none"
            >
              <option value="batch">Batch</option>
              <option value="hybrid">Híbrido</option>
              <option value="offline">Demo Offline</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-[#8A8A96]" />
          </div>
        </div>

        {/* RIGHT ISLAND: Model Select (always visible >= 1024px) | Voz | Audio | Elenco | Inspector Toggle */}
        <div
          data-testid="hud-island-right"
          className={`pointer-events-auto flex h-11 shrink-0 items-center gap-1 rounded-full px-2 ${STUDIO_ISLAND}`}
        >
          <label className="sr-only" htmlFor="model-select">
            Modelo Gemini
          </label>
          <div className="relative hidden shrink-0 items-center lg:flex">
            <select
              id="model-select"
              aria-label="Modelo Gemini"
              value={house.model}
              onChange={(e) => onChangeModel(e.target.value as GeminiModelId)}
              className="h-8 shrink-0 cursor-pointer appearance-none rounded-full border border-transparent bg-transparent bg-none pr-6 pl-2 font-mono text-[11px] font-medium text-[#B4B4BE] whitespace-nowrap transition-colors hover:border-white/[0.09] hover:bg-white/[0.07] hover:text-[#FAFAFA] [-moz-appearance:none] [-webkit-appearance:none] focus:outline-none"
            >
              <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite</option>
              <option value="gemini-3.8-flash">gemini-3.8-flash</option>
              <option value="gemini-helium">gemini-helium</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-[#8A8A96]" />
          </div>

          <button
            type="button"
            data-testid="voice-toggle-btn"
            onClick={onToggleVoice}
            aria-pressed={voiceEnabled}
            aria-label={
              voiceEnabled
                ? 'Desativar narração por voz PT-BR'
                : 'Ativar narração por voz PT-BR'
            }
            title={
              voiceEnabled
                ? 'Narração por voz ligada (clique para desligar)'
                : 'Ativar narração das falas por voz (PT-BR)'
            }
            className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2 text-xs font-medium transition-colors whitespace-nowrap ${
              voiceEnabled
                ? 'border border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#F59E0B]'
                : 'text-[#8A8A96] hover:bg-white/[0.08] hover:text-[#FAFAFA]'
            }`}
          >
            <AudioLines className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Voz</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-pressed={isMuted}
            aria-label={isMuted ? 'Ativar áudio da transmissão' : 'Silenciar áudio'}
            title={isMuted ? 'Ativar áudio' : 'Silenciar áudio'}
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${
              isMuted
                ? 'text-[#8A8A96] hover:bg-white/[0.08] hover:text-[#FAFAFA]'
                : 'text-[#B4B4BE] hover:bg-white/[0.08] hover:text-[#FAFAFA]'
            }`}
          >
            {isMuted ? (
              <VolumeX className="h-4 w-4" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onOpenEditor(selectedResident?.id)}
            title="Editar elenco e instruções customizadas"
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2 text-xs font-medium text-[#B4B4BE] transition-colors hover:bg-white/[0.08] hover:text-[#FAFAFA] whitespace-nowrap"
          >
            <Users className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Elenco</span>
          </button>

          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label={sidebarOpen ? 'Recolher painel lateral' : 'Expandir painel lateral'}
            title={sidebarOpen ? 'Recolher painel' : 'Abrir painel'}
            className="relative inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2 text-xs text-[#B4B4BE] transition-colors hover:bg-white/[0.08] hover:text-[#FAFAFA]"
          >
            {sidebarOpen ? (
              <PanelRightClose className="h-4 w-4" />
            ) : (
              <PanelRightOpen className="h-4 w-4" />
            )}
            {!sidebarOpen && unreadCount > 0 && (
              <span
                aria-label={`${unreadCount} novos eventos`}
                className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#F59E0B] px-1 font-mono text-[10px] font-semibold text-[#09090B] tabular-nums"
              >
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* FLOATING ERROR / 429 RECOVERY BANNER */}
      {turnError && (
        <div
          role="alert"
          className={`pointer-events-auto fixed top-16 left-3 z-40 flex max-w-lg flex-wrap items-center gap-3 rounded-2xl px-4 py-3 text-xs text-[#FAFAFA] ${STUDIO_ISLAND}`}
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-[#F43F5E]" />
          <p className="min-w-0 flex-1 text-xs leading-relaxed text-[#FAFAFA]/90">
            {turnError}
          </p>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="xs"
              variant="subtle"
              onClick={onFallbackTurn}
            >
              Continuar turno
            </Button>
            <Button
              type="button"
              size="xs"
              variant="ghost"
              onClick={onDismissError}
            >
              Fechar
            </Button>
          </div>
        </div>
      )}

      {/* FLOATING RIGHT STUDIO INSPECTOR (top-16 right-3 bottom-3, rounded-2xl, smooth collapse/expand) */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.aside
            key="studio-right-inspector"
            aria-label="Painel do Espectador"
            data-testid="floating-right-inspector"
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 24 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            style={{ width: `${sidebarWidth}px` }}
            className={`pointer-events-auto fixed top-16 right-3 bottom-3 z-30 flex max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-2xl text-[#FAFAFA] ${STUDIO_ISLAND}`}
          >
            {/* Left-edge drag resize handle */}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Redimensionar painel lateral"
              onPointerDown={(e) => {
                e.preventDefault();
                setIsResizing(true);
              }}
              className="absolute top-3 bottom-3 left-0 z-40 hidden w-2 cursor-col-resize rounded-full transition-colors hover:bg-white/10 active:bg-[#F59E0B]/40 lg:block"
            />

            {/* Thin-Underline 4-Tab Bar with smooth layoutId */}
            <div
              role="tablist"
              aria-label="Abas do painel lateral"
              className="grid h-11 shrink-0 grid-cols-4 border-b border-white/[0.08] px-2"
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
                    className={`relative flex items-center justify-center text-[13px] font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'text-[#FAFAFA]'
                        : 'text-[#8A8A96] hover:text-[#FAFAFA]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {active && (
                      <motion.span
                        layoutId="inspector-tab-underline"
                        transition={{ type: 'spring', stiffness: 520, damping: 38 }}
                        className="absolute right-2.5 bottom-0 left-2.5 h-[1.5px] rounded-full bg-[#FAFAFA]"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* TAB 1: FEED */}
            {activeTab === 'feed' && (
              <div className="flex min-h-0 flex-1 flex-col">
                {/* 1-Line Turn Summary Highlight */}
                <div className="border-b border-white/[0.08] px-3.5 py-2.5">
                  <div
                    data-testid="turn-summary-banner"
                    className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.04] px-2.5 py-1.5 text-xs"
                  >
                    <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${summaryDotClass}`} />
                    <span
                      className={`shrink-0 font-mono text-[11px] font-medium uppercase tracking-wide ${summaryTagClass}`}
                    >
                      {turnSummary.label}:
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[#FAFAFA]/90">
                      {turnSummary.text}
                    </span>
                  </div>
                </div>

                {/* Filter Bar + Private Thoughts Toggle */}
                <div className="flex items-center gap-1.5 border-b border-white/[0.08] px-3 py-2">
                  <div
                    role="group"
                    aria-label="Filtrar eventos do feed"
                    className="flex min-w-0 flex-1 items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.04] p-0.5"
                  >
                    {FEED_FILTER_BUTTONS.map((btn) => {
                      const active = feedFilter === btn.id;
                      return (
                        <button
                          key={btn.id}
                          type="button"
                          onClick={() => setFeedFilter(btn.id)}
                          className={`relative rounded-lg px-1.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                            active
                              ? 'text-[#FAFAFA]'
                              : 'text-[#8A8A96] hover:text-[#FAFAFA]'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="feed-filter-pill"
                              transition={{ type: 'spring', stiffness: 520, damping: 38 }}
                              className="absolute inset-0 rounded-lg bg-white/[0.11]"
                            />
                          )}
                          <span className="relative z-10">{btn.label}</span>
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
                    className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                      showThoughts
                        ? 'border-white/15 bg-white/[0.11] text-[#F59E0B]'
                        : 'border-white/[0.08] bg-white/[0.04] text-[#8A8A96] hover:bg-white/[0.09] hover:text-[#FAFAFA]'
                    }`}
                  >
                    {showThoughts ? (
                      <Eye className="h-3.5 w-3.5" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                {/* Feed Activity Stream */}
                <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5">
                  {filteredFeed.length === 0 ? (
                    <p className="py-10 text-center text-xs text-[#8A8A96]">
                      Nenhum registro nesta categoria ainda.
                    </p>
                  ) : (
                    filteredFeed.map((entry) => {
                    if (entry.kind === 'elimination') {
                      return (
                        <article
                          key={entry.id}
                          data-testid="feed-elimination-card"
                          className="space-y-2 rounded-xl border border-white/[0.08] border-l-2 border-l-[#F43F5E] bg-[#18181B] p-3"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#F43F5E]" />
                              <UserX className="h-3.5 w-3.5 shrink-0 text-[#F43F5E]" />
                              <span className="font-mono text-[11px] font-medium tracking-wide text-[#F43F5E] uppercase">
                                Eliminação
                              </span>
                              {typeof entry.remainingCount === 'number' && (
                                <span className="font-mono text-[11px] text-[#8A8A96] tabular-nums">
                                  · {entry.remainingCount} na casa
                                </span>
                              )}
                            </div>
                            <span className="shrink-0 font-mono text-[11px] text-[#8A8A96] tabular-nums">
                              T{entry.turn}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            {entry.residentColor && (
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: entry.residentColor }}
                              />
                            )}
                            <p className="text-[13px] font-medium text-[#FAFAFA]">
                              {entry.eventText}
                            </p>
                          </div>

                          {entry.speech && (
                            <p className="rounded-lg border border-white/[0.06] bg-[#111113] px-2.5 py-2 text-[13px] leading-relaxed italic text-[#B4B4BE]">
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
                          className="space-y-2 rounded-xl border border-white/[0.08] border-l-2 border-l-[#F59E0B] bg-[#18181B] p-3"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <Radio className="h-3.5 w-3.5 shrink-0 text-[#F59E0B]" />
                              <span className="font-mono text-[11px] font-medium tracking-wide text-[#F59E0B] uppercase">
                                Vazamento
                              </span>
                              <span className="text-[11px] text-[#8A8A96]">
                                · {entry.leakAnonymous ? 'Anônimo' : 'Com nome'}
                              </span>
                            </div>
                            <span className="shrink-0 font-mono text-[11px] text-[#8A8A96] tabular-nums">
                              T{entry.turn}
                            </span>
                          </div>

                          <p className="text-[13px] leading-relaxed text-[#FAFAFA]">
                            {entry.eventText}
                          </p>

                          {hasFallout && (
                            <div className="flex items-center gap-1.5 font-mono text-[11px] text-[#F43F5E] tabular-nums">
                              <Flame className="h-3 w-3" />
                              <span>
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
                          className="space-y-2 rounded-xl border border-white/[0.08] border-l-2 border-l-[#F59E0B]/70 bg-[#18181B] p-3"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <Mic className="h-3.5 w-3.5 shrink-0 text-[#F59E0B]" />
                              <span className="font-mono text-[11px] font-medium tracking-wide text-[#B4B4BE] uppercase">
                                Confess.
                              </span>
                              <span className="text-white/20">·</span>
                              <button
                                type="button"
                                onClick={() => {
                                  if (entry.residentId) {
                                    onSelectResident(entry.residentId);
                                  }
                                }}
                                className="truncate font-medium text-[#FAFAFA] hover:text-[#F59E0B]"
                              >
                                {getShortResidentName(entry.residentName ?? '')}
                              </button>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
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
                                  className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium transition-colors ${
                                    leakPickerOpen
                                      ? 'border-white/20 bg-[#222226] text-[#FAFAFA]'
                                      : 'border-white/[0.08] bg-white/[0.04] text-[#B4B4BE] hover:bg-[#222226] hover:text-[#FAFAFA]'
                                  }`}
                                >
                                  <Radio className="h-3 w-3" />
                                  Vazar
                                </button>
                              )}
                              <span className="font-mono text-[11px] text-[#8A8A96] tabular-nums">
                                T{entry.turn}
                              </span>
                            </div>
                          </div>
                          {entry.confessionalQuestion && (
                            <p className="text-[11px] text-[#8A8A96]">
                              Pergunta: “{entry.confessionalQuestion}”
                            </p>
                          )}
                          {entry.speech && (
                            <p className="text-[13px] leading-relaxed text-[#FAFAFA]">
                              “{entry.speech}”
                            </p>
                          )}
                          {leakPickerOpen && entry.speech && (
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#111113] px-2.5 py-2 text-xs">
                              <span className="text-[11px] text-[#B4B4BE]">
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
                                  className="rounded-md border border-white/10 bg-white/[0.08] px-2 py-1 text-[11px] font-medium text-[#FAFAFA] hover:bg-white/[0.14]"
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
                                  className="rounded-md border border-white/[0.08] bg-[#18181B] px-2 py-1 text-[11px] font-medium text-[#B4B4BE] hover:bg-[#222226] hover:text-[#FAFAFA]"
                                >
                                  Anônimo
                                </button>
                              </div>
                            </div>
                          )}
                          {showThoughts && entry.thought && (
                            <p className="flex items-start gap-2 rounded-lg border border-white/[0.06] bg-[#111113] px-2.5 py-2 text-xs leading-relaxed text-[#B4B4BE]">
                              <Eye className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8A8A96]" />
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
                          className="space-y-1.5 rounded-xl border border-white/[0.08] border-l-2 border-l-[#F59E0B] bg-[#18181B] p-3"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="inline-flex items-center gap-1.5 font-medium text-[#FAFAFA]">
                              <Megaphone className="h-3.5 w-3.5 text-[#F59E0B]" />
                              Alto-Falante
                            </span>
                            <span className="font-mono text-[11px] text-[#8A8A96] tabular-nums">
                              T{entry.turn} · {entry.timestamp}
                            </span>
                          </div>
                          <p className="text-[13px] leading-relaxed text-[#E4E4E7]">
                            {entry.eventText}
                          </p>
                        </article>
                      );
                    }

                    if (entry.kind === 'house') {
                      return (
                        <article
                          key={entry.id}
                          className="space-y-1.5 rounded-xl border border-white/[0.08] bg-[#18181B] p-3"
                        >
                          <div className="flex items-center justify-between text-xs tabular-nums">
                            <span className="inline-flex items-center gap-1.5 font-medium text-[#E4E4E7]">
                              <AlertTriangle className="h-3.5 w-3.5 text-[#B4B4BE]" />
                              Casa · {ROOMS[entry.roomId].shortName}
                            </span>
                            <span className="font-mono text-[11px] text-[#8A8A96]">
                              T{entry.turn}
                            </span>
                          </div>
                          <p className="text-[13px] leading-relaxed text-[#B4B4BE]">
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
                        className={`space-y-1.5 rounded-xl border border-white/[0.08] bg-[#18181B] p-3 transition-colors hover:bg-[#1D1D21] ${
                          isWhisper ? 'border-l-2 border-l-[#A855F7]/75' : ''
                        }`}
                      >
                        {/* Compact 1-line Header */}
                        <div className="flex items-center justify-between gap-1.5 text-xs">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span
                              className="h-1.5 w-1.5 shrink-0 rounded-full"
                              style={{ backgroundColor: entry.residentColor }}
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (entry.residentId) {
                                  onSelectResident(entry.residentId);
                                }
                              }}
                              className="truncate font-medium text-[#FAFAFA] hover:text-[#F59E0B]"
                            >
                              {getShortResidentName(entry.residentName ?? '')}
                            </button>
                            {renderActionIcon(entry.action)}
                            {isWhisper && (
                              <span className="shrink-0 font-mono text-[10px] font-medium tracking-wider text-[#A855F7] uppercase">
                                Segredo
                              </span>
                            )}
                            <span className="truncate font-mono text-[11px] text-[#8A8A96] tabular-nums">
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
                                className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium transition-colors ${
                                  leakPickerOpen
                                    ? 'border-white/20 bg-[#222226] text-[#FAFAFA]'
                                    : 'border-white/[0.08] bg-white/[0.04] text-[#B4B4BE] hover:bg-[#222226] hover:text-[#FAFAFA]'
                                }`}
                              >
                                <Radio className="h-3 w-3" />
                                Vazar
                              </button>
                            )}
                            {hasAffinityDelta && entry.targetName && (
                              <span
                                className={`shrink-0 font-mono text-[11px] font-medium tabular-nums ${
                                  (entry.deltaAffinity ?? 0) > 0
                                    ? 'text-[#10B981]'
                                    : 'text-[#F43F5E]'
                                }`}
                              >
                                {getShortResidentName(entry.targetName)}{' '}
                                {(entry.deltaAffinity ?? 0) > 0 ? '+' : ''}
                                {entry.deltaAffinity}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Speech Copy */}
                        {entry.speech && (
                          <p
                            className={`text-[13px] leading-relaxed ${
                              isWhisper
                                ? 'italic text-[#E4E4E7]'
                                : 'text-[#E4E4E7]'
                            }`}
                          >
                            “{entry.speech}”
                          </p>
                        )}

                        {isWhisper && leakPickerOpen && entry.speech && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#111113] px-2.5 py-2 text-xs">
                            <span className="text-[11px] text-[#B4B4BE]">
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
                                className="rounded-md border border-white/10 bg-white/[0.08] px-2 py-1 text-[11px] font-medium text-[#FAFAFA] hover:bg-white/[0.14]"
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
                                className="rounded-md border border-white/[0.08] bg-[#18181B] px-2 py-1 text-[11px] font-medium text-[#B4B4BE] hover:bg-[#222226] hover:text-[#FAFAFA]"
                              >
                                Anônimo
                              </button>
                            </div>
                          </div>
                        )}

                        {showThoughts && entry.thought && (
                          <p className="flex items-start gap-2 rounded-lg border border-white/[0.06] bg-[#111113] px-2.5 py-2 text-xs leading-relaxed text-[#B4B4BE]">
                            <Eye
                              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8A8A96]"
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
              {/* Compact 10-resident switcher */}
              <div className="flex flex-wrap gap-1 border-b border-white/[0.08] p-3">
                {house.residents.map((r) => {
                  const active = r.id === selectedResident.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onSelectResident(r.id)}
                      className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                        active
                          ? 'border-white/20 bg-[#222226] text-[#FAFAFA]'
                          : r.eliminated
                            ? 'border-transparent bg-transparent text-[#8A8A96]/60 line-through hover:bg-[#18181B]'
                            : 'border-white/[0.06] bg-[#18181B] text-[#B4B4BE] hover:bg-[#222226] hover:text-[#FAFAFA]'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${r.eliminated ? 'opacity-35' : ''}`}
                        style={{ backgroundColor: r.appearance.shirtColor }}
                      />
                      <span>{getShortResidentName(r.nickname)}</span>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-3.5 p-3.5">
                {/* Resident Header */}
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                          selectedResident.eliminated ? 'opacity-40' : ''
                        }`}
                        style={{
                          backgroundColor: selectedResident.appearance.shirtColor,
                        }}
                      />
                      <h2
                        className={`truncate text-[15px] font-semibold tracking-tight ${
                          selectedResident.eliminated
                            ? 'text-[#8A8A96] line-through'
                            : 'text-[#FAFAFA]'
                        }`}
                      >
                        {selectedResident.name}
                      </h2>
                    </div>
                    <p className="mt-0.5 text-xs text-[#8A8A96]">
                      {selectedResident.age} anos · {selectedResident.profession} ·{' '}
                      {selectedResident.eliminated
                        ? `${getEliminatedWord(selectedResident.gender) === 'eliminada' ? 'Eliminada' : 'Eliminado'} no T${selectedResident.eliminatedTurn ?? house.turn}`
                        : ROOMS[selectedResident.roomId].name}
                    </p>
                    {selectedResident.lockedTurnsRemaining > 0 &&
                      selectedResident.lockedRoomId &&
                      !selectedResident.eliminated && (
                        <span className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#18181B] px-2 py-1 font-mono text-[11px] text-[#E4E4E7] tabular-nums">
                          <KeyRound className="h-3 w-3 text-[#A855F7]" />
                          {getLockedWord(selectedResident.gender) === 'trancada'
                            ? 'Trancada'
                            : 'Trancado'}{' '}
                          em {ROOMS[selectedResident.lockedRoomId].shortName} (
                          {selectedResident.lockedTurnsRemaining}T)
                        </span>
                      )}
                  </div>

                  <Button
                    type="button"
                    size="xs"
                    variant="subtle"
                    onClick={() => onOpenEditor(selectedResident.id)}
                  >
                    <UserPen className="h-3.5 w-3.5 text-[#B4B4BE]" />
                    Editar
                  </Button>
                </div>

                {/* Confessional CTA — Subtle secondary style (no yellow!) */}
                {selectedResident.eliminated ? (
                  <div className="flex items-center justify-center gap-2 rounded-lg border border-white/[0.08] bg-[#18181B] px-3 py-2 text-xs font-medium text-[#F43F5E]">
                    <UserX className="h-3.5 w-3.5" />
                    {getEliminatedWord(selectedResident.gender) === 'eliminada'
                      ? 'Eliminada'
                      : 'Eliminado'}{' '}
                    da casa no Turno{' '}
                    {selectedResident.eliminatedTurn ?? house.turn}
                  </div>
                ) : (
                  <Button
                    type="button"
                    size="md"
                    variant="subtle"
                    onClick={() => onOpenConfessional(selectedResident.id)}
                    className="w-full"
                  >
                    <Mic className="h-4 w-4 text-[#B4B4BE]" />
                    Chamar ao Confessionário
                  </Button>
                )}

                {/* Needs Bars */}
                <section className="space-y-2.5 rounded-xl border border-white/[0.08] bg-[#18181B] p-3.5">
                  {(
                    [
                      {
                        label: 'Energia',
                        value: selectedResident.energy,
                        icon: <Zap className="h-3.5 w-3.5 text-[#8A8A96]" />,
                        barClass:
                          selectedResident.energy <= 30
                            ? 'bg-[#F43F5E]'
                            : 'bg-[#E4E4E7]',
                      },
                      {
                        label: 'Fome',
                        value: selectedResident.hunger,
                        icon: <Utensils className="h-3.5 w-3.5 text-[#8A8A96]" />,
                        barClass:
                          selectedResident.hunger >= 65
                            ? 'bg-[#F43F5E]'
                            : 'bg-[#10B981]',
                      },
                      {
                        label: 'Humor',
                        value: selectedResident.mood,
                        icon: <Smile className="h-3.5 w-3.5 text-[#8A8A96]" />,
                        barClass:
                          selectedResident.mood <= 35
                            ? 'bg-[#F43F5E]'
                            : 'bg-[#10B981]',
                      },
                    ] as const
                  ).map((m) => (
                    <div key={m.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1.5 text-[#B4B4BE]">
                          {m.icon}
                          {m.label}
                        </span>
                        <span className="font-mono text-[11px] font-medium tabular-nums text-[#FAFAFA]">
                          {m.value}/100
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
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
                  <section className="space-y-1.5 rounded-xl border border-white/[0.08] bg-[#18181B] p-3">
                    <h3 className="flex items-center gap-1.5 text-[11px] font-medium text-[#8A8A96]">
                      <Eye className="h-3.5 w-3.5" />
                      Pensamento atual
                    </h3>
                    <p className="text-[13px] leading-relaxed text-[#E4E4E7]">
                      {selectedResident.currentThought}
                    </p>
                  </section>
                )}

                {/* Collapsible Profile Secrets & Memories */}
                <section className="space-y-2">
                  <details className="group rounded-xl border border-white/[0.08] bg-[#18181B] px-3 py-2.5">
                    <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-medium text-[#E4E4E7]">
                      <span>Objetivo, Gatilho e Instrução</span>
                      <ChevronDown className="h-3.5 w-3.5 text-[#8A8A96] transition-transform group-open:rotate-180" />
                    </summary>
                    <div className="mt-2.5 space-y-2 border-t border-white/[0.08] pt-2.5 text-xs leading-relaxed">
                      <div>
                        <span className="font-medium text-[#FAFAFA]">Objetivo: </span>
                        <span className="text-[#B4B4BE]">{selectedResident.secretGoal}</span>
                      </div>
                      <div>
                        <span className="font-medium text-[#FAFAFA]">Gatilho: </span>
                        <span className="text-[#B4B4BE]">{selectedResident.secretFear}</span>
                      </div>
                      {selectedResident.customInstructions && (
                        <div>
                          <span className="font-medium text-[#FAFAFA]">Instrução: </span>
                          <span className="text-[#E4E4E7]">
                            {selectedResident.customInstructions}
                          </span>
                        </div>
                      )}
                    </div>
                  </details>

                  <details className="group rounded-xl border border-white/[0.08] bg-[#18181B] px-3 py-2.5">
                    <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-medium text-[#E4E4E7]">
                      <span>Memórias recentes ({selectedResident.shortMemory.length})</span>
                      <ChevronDown className="h-3.5 w-3.5 text-[#8A8A96] transition-transform group-open:rotate-180" />
                    </summary>
                    <div className="mt-2.5 space-y-2 border-t border-white/[0.08] pt-2.5 text-xs leading-relaxed">
                      <p className="text-[#B4B4BE]">{selectedResident.longMemory}</p>
                      <ul className="space-y-1.5 text-[#B4B4BE]">
                        {[...selectedResident.shortMemory]
                          .reverse()
                          .slice(0, 6)
                          .map((mem, idx) => (
                            <li
                              key={idx}
                              className="rounded-lg border border-white/[0.06] bg-[#111113] px-2.5 py-1.5"
                            >
                              {mem}
                            </li>
                          ))}
                      </ul>
                    </div>
                  </details>
                </section>

                {/* Affinity Map */}
                <section className="space-y-2 border-t border-white/[0.08] pt-3">
                  <h3 className="text-xs font-semibold text-[#FAFAFA]">
                    Afinidades
                  </h3>
                  <div className="space-y-1">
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
                            className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors hover:bg-[#18181B] ${
                              other.eliminated ? 'opacity-45' : ''
                            }`}
                          >
                            <span
                              className="h-1.5 w-1.5 shrink-0 rounded-full"
                              style={{ backgroundColor: other.appearance.shirtColor }}
                            />
                            <span
                              className={`w-20 truncate font-medium ${
                                other.eliminated
                                  ? 'text-[#8A8A96] line-through'
                                  : 'text-[#E4E4E7]'
                              }`}
                            >
                              {getShortResidentName(other.nickname)}
                            </span>
                            <div className="flex flex-1 items-center">
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                                <div
                                  className={`h-full rounded-full ${
                                    score >= 0 ? 'bg-[#10B981]' : 'bg-[#F43F5E]'
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                            <span
                              className={`w-9 text-right font-mono text-[11px] font-medium tabular-nums ${
                                score > 0
                                  ? 'text-[#10B981]'
                                  : score < 0
                                    ? 'text-[#F43F5E]'
                                    : 'text-[#8A8A96]'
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
              championId={house.championId}
              onOpenResidentSheet={(id) => onSelectResident(id)}
            />
          )}

          {/* TAB 4: DIRETOR */}
          {activeTab === 'diretor' && (
            <div className="flex-1 space-y-4 overflow-y-auto p-3.5">
              <section className="space-y-2.5">
                <h2 className="text-[13px] font-semibold tracking-tight text-[#FAFAFA]">
                  Eventos da Casa
                </h2>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onTriggerDirectorEvent(
                        'aviso',
                        'Aviso no Alto-Falante',
                        'Atenção moradores: alguém deixou comida fora da geladeira hoje cedo. Resolvam entre vocês antes do anoitecer.',
                      )
                    }
                    className="flex flex-col items-start gap-2 rounded-xl border border-white/[0.08] bg-[#18181B] p-3 text-left text-xs font-medium text-[#FAFAFA] transition-colors hover:bg-[#222226]"
                  >
                    <Megaphone className="h-4 w-4 text-[#B4B4BE]" />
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
                    className="flex flex-col items-start gap-2 rounded-xl border border-white/[0.08] bg-[#18181B] p-3 text-left text-xs font-medium text-[#FAFAFA] transition-colors hover:bg-[#222226]"
                  >
                    <Zap className="h-4 w-4 text-[#B4B4BE]" />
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
                    className="flex flex-col items-start gap-2 rounded-xl border border-white/[0.08] bg-[#18181B] p-3 text-left text-xs font-medium text-[#FAFAFA] transition-colors hover:bg-[#222226]"
                  >
                    <PackagePlus className="h-4 w-4 text-[#10B981]" />
                    <span>Suprimentos +10</span>
                  </button>

                  <button
                    type="button"
                    data-testid="director-vote-btn"
                    disabled={activeResidents.length < 2}
                    onClick={onStartVote}
                    className="flex flex-col items-start gap-2 rounded-xl border border-white/[0.08] bg-[#18181B] p-3 text-left text-xs font-medium text-[#FAFAFA] transition-colors hover:bg-[#222226] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <div className="flex w-full items-center justify-between">
                      <Vote className="h-4 w-4 text-[#F43F5E]" />
                      <span className="font-mono text-[11px] text-[#8A8A96] tabular-nums">
                        {activeResidents.length} ativos
                      </span>
                    </div>
                    <span>Votação Secreta</span>
                  </button>
                </div>

                {/* Manual Day Recap Trigger (Edição do Dia — 0 API calls) */}
                <button
                  type="button"
                  data-testid="director-day-recap-btn"
                  onClick={onOpenDayRecap}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#18181B] px-3 py-2.5 text-left text-xs font-medium text-[#FAFAFA] transition-colors hover:bg-[#222226]"
                >
                  <span className="inline-flex items-center gap-2">
                    <Clapperboard className="h-3.5 w-3.5 text-[#F59E0B]" />
                    Resumo do Dia (Edição do Dia)
                  </span>
                  <span className="font-mono text-[11px] text-[#8A8A96] tabular-nums">
                    Dia {house.day}
                  </span>
                </button>
              </section>

              {/* Fogo no Parquinho — 3 Provocações 1-Clique */}
              <section className="space-y-2.5 border-t border-white/[0.08] pt-3.5">
                <div className="flex items-center justify-between">
                  <h2 className="inline-flex items-center gap-1.5 text-[13px] font-semibold tracking-tight text-[#FAFAFA]">
                    <Flame className="h-3.5 w-3.5 text-[#F43F5E]" />
                    Fogo no Parquinho
                  </h2>
                  <span className="font-mono text-[11px] text-[#8A8A96]">
                    Provocações
                  </span>
                </div>

                {/* 1. Banquete para 1 */}
                <div className="space-y-2 rounded-xl border border-white/[0.08] bg-[#18181B] p-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#FAFAFA]">
                      <UtensilsCrossed className="h-3.5 w-3.5 text-[#B4B4BE]" />
                      Banquete para 1
                    </span>
                    <span className="text-[11px] text-[#8A8A96]">+Inveja</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="relative flex min-w-0 flex-1 items-center">
                      <select
                        aria-label="Escolher morador para o banquete"
                        value={resolvedBanquetId}
                        onChange={(e) => setBanquetTargetId(e.target.value)}
                        className="h-8 w-full cursor-pointer appearance-none rounded-lg border border-white/[0.08] bg-[#111113] bg-none pr-7 pl-2.5 text-xs text-[#FAFAFA] [-moz-appearance:none] [-webkit-appearance:none] focus:border-white/25 focus:outline-none"
                      >
                        {activeResidents.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.nickname}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-[#8A8A96]" />
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="subtle"
                      data-testid="director-banquet-btn"
                      disabled={!resolvedBanquetId}
                      onClick={() => onBanquetForOne(resolvedBanquetId)}
                    >
                      Servir
                    </Button>
                  </div>
                </div>

                {/* 2. Trancar Dupla */}
                <div className="space-y-2 rounded-xl border border-white/[0.08] bg-[#18181B] p-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#FAFAFA]">
                      <KeyRound className="h-3.5 w-3.5 text-[#A855F7]" />
                      Trancar Dupla
                    </span>
                    <span className="text-[11px] text-[#8A8A96]">2 turnos</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <div className="relative flex items-center">
                      <select
                        aria-label="Primeiro morador para trancar"
                        value={resolvedLockAId}
                        onChange={(e) => setLockResidentAId(e.target.value)}
                        className="h-8 w-full cursor-pointer appearance-none rounded-lg border border-white/[0.08] bg-[#111113] bg-none pr-6 pl-2.5 text-xs text-[#FAFAFA] [-moz-appearance:none] [-webkit-appearance:none] focus:border-white/25 focus:outline-none"
                      >
                        {activeResidents.map((r) => (
                          <option key={r.id} value={r.id}>
                            {getShortResidentName(r.nickname)}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-[#8A8A96]" />
                    </div>
                    <div className="relative flex items-center">
                      <select
                        aria-label="Segundo morador para trancar"
                        value={resolvedLockBId}
                        onChange={(e) => setLockResidentBId(e.target.value)}
                        className="h-8 w-full cursor-pointer appearance-none rounded-lg border border-white/[0.08] bg-[#111113] bg-none pr-6 pl-2.5 text-xs text-[#FAFAFA] [-moz-appearance:none] [-webkit-appearance:none] focus:border-white/25 focus:outline-none"
                      >
                        {activeResidents
                          .filter((r) => r.id !== resolvedLockAId)
                          .map((r) => (
                            <option key={r.id} value={r.id}>
                              {getShortResidentName(r.nickname)}
                            </option>
                          ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-[#8A8A96]" />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-0.5 rounded-lg border border-white/[0.08] bg-[#111113] p-0.5 text-xs">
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
                          className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                            lockRoomId === rm.id
                              ? 'bg-[#222226] text-[#FAFAFA]'
                              : 'text-[#8A8A96] hover:text-[#B4B4BE]'
                          }`}
                        >
                          {rm.label}
                        </button>
                      ))}
                    </div>
                    <Button
                      type="button"
                      size="xs"
                      variant="subtle"
                      data-testid="director-lock-btn"
                      disabled={
                        !resolvedLockAId ||
                        !resolvedLockBId ||
                        resolvedLockAId === resolvedLockBId
                      }
                      onClick={() =>
                        onLockDuo(resolvedLockAId, resolvedLockBId, lockRoomId)
                      }
                    >
                      Trancar
                    </Button>
                  </div>
                </div>

                {/* 3. Soltar Pista */}
                <button
                  type="button"
                  data-testid="director-clue-btn"
                  onClick={onDropSecretClue}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#18181B] px-3 py-2.5 text-left text-xs font-medium text-[#FAFAFA] transition-colors hover:bg-[#222226]"
                >
                  <span className="inline-flex items-center gap-2">
                    <Search className="h-3.5 w-3.5 text-[#B4B4BE]" />
                    Soltar Pista de Segredo
                  </span>
                  <span className="font-mono text-[11px] text-[#8A8A96] tabular-nums">
                    {remainingCluesCount}/{HOUSE_SECRET_CLUES.length}
                  </span>
                </button>
              </section>

              {/* Custom Free-text Announcement */}
              <form
                onSubmit={handleCustomEventSubmit}
                className="space-y-2.5 border-t border-white/[0.08] pt-3.5"
              >
                <h2 className="text-[13px] font-semibold tracking-tight text-[#FAFAFA]">
                  Aviso Livre no Alto-Falante
                </h2>
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="Título curto (opcional)"
                  className="w-full rounded-lg border border-white/[0.08] bg-[#18181B] px-3 py-2 text-xs text-[#FAFAFA] placeholder:text-[#8A8A96] focus:border-white/25 focus:outline-none"
                />
                <textarea
                  rows={3}
                  value={customMessage}
                  onChange={(e) => setCustomMessage(e.target.value)}
                  placeholder="Escreva a mensagem que ecoará na casa..."
                  className="w-full rounded-lg border border-white/[0.08] bg-[#18181B] px-3 py-2 text-[13px] leading-relaxed text-[#FAFAFA] placeholder:text-[#8A8A96] focus:border-white/25 focus:outline-none"
                />
                {customFormError && (
                  <p className="text-xs text-[#F43F5E]">{customFormError}</p>
                )}
                <Button type="submit" size="md" variant="subtle" className="w-full">
                  Transmitir na Casa
                </Button>
              </form>

              {/* API Model & Hybrid Delay Configuration */}
              <section className="space-y-2.5 border-t border-white/[0.08] pt-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#FAFAFA]">
                    Modelo Gemini
                  </span>
                  <span className="font-mono text-[11px] text-[#8A8A96] tabular-nums">
                    Chamadas: {house.apiCallCount}
                  </span>
                </div>
                <div className="relative flex items-center">
                  <select
                    aria-label="Selecionar modelo Gemini"
                    value={house.model}
                    onChange={(e) => onChangeModel(e.target.value as GeminiModelId)}
                    className="w-full cursor-pointer appearance-none rounded-lg border border-white/[0.08] bg-[#18181B] bg-none py-2 pr-8 pl-3 font-mono text-xs text-[#FAFAFA] [-moz-appearance:none] [-webkit-appearance:none] focus:border-white/25 focus:outline-none"
                  >
                    <option value="gemini-3.5-flash-lite">
                      gemini-3.5-flash-lite (Econômico)
                    </option>
                    <option value="gemini-3.8-flash">
                      gemini-3.8-flash (Rápido / Avançado)
                    </option>
                    <option value="gemini-helium">gemini-helium</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-[#8A8A96]" />
                </div>

                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[#B4B4BE]">
                      <Sliders className="h-3.5 w-3.5 text-[#8A8A96]" />
                      Delay da fila (Híbrido)
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-[#FAFAFA]">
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
                    className="w-full accent-[#FAFAFA]"
                  />
                </div>
              </section>

              {/* Save Export / Import / Reset */}
              <section className="space-y-2.5 border-t border-white/[0.08] pt-3.5">
                <h2 className="text-[13px] font-semibold tracking-tight text-[#FAFAFA]">
                  Save da Partida
                </h2>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={onExportSave}
                  >
                    <Download className="h-3.5 w-3.5 text-[#B4B4BE]" />
                    Exportar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload className="h-3.5 w-3.5 text-[#B4B4BE]" />
                    Importar
                  </Button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json"
                    onChange={handleImportFile}
                    className="hidden"
                  />
                </div>
                {importStatus && (
                  <p className="text-xs text-[#B4B4BE]">{importStatus}</p>
                )}

                {!confirmReset ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    onClick={() => setConfirmReset(true)}
                    className="w-full"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reiniciar Casa do Turno 1
                  </Button>
                ) : (
                  <div className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#18181B] p-2.5 text-xs">
                    <span className="flex-1 text-[#FAFAFA]">Confirmar reinício?</span>
                    <button
                      type="button"
                      onClick={() => {
                        onResetHouse();
                        setConfirmReset(false);
                      }}
                      className="rounded-md bg-[#F43F5E] px-2.5 py-1 text-xs font-medium text-[#FAFAFA]"
                    >
                      Sim
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="rounded-md border border-white/[0.08] px-2.5 py-1 text-xs text-[#A1A1AA] hover:text-[#FAFAFA]"
                    >
                      Não
                    </button>
                  </div>
                )}
              </section>
            </div>
          )}
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
