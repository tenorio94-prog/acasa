import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { ConfessionalModal } from './components/ConfessionalModal';
import { DayRecapModal } from './components/DayRecapModal';
import { GrandFinaleModal } from './components/GrandFinaleModal';
import { House3D, type CameraPreset } from './components/House3D';
import { BroadcastBottomDock, HUD, type SidebarTab } from './components/HUD';
import { ResidentEditorModal } from './components/ResidentEditorModal';
import { VoteCeremonyModal } from './components/VoteCeremonyModal';
import {
  executeSimulationTurn,
  requestConfessionalResponse,
  requestVoteSession,
} from './simulation/apiClient';
import { buildTurnBeats, findHottestBeatIndex } from './simulation/broadcast';
import {
  applyBanquetForOne,
  applyConfessionalEntry,
  applyDirectorEvent,
  applyDropSecretClue,
  applyElimination,
  applyLeakToSpeaker,
  applyLockDuoInRoom,
  applyTurnDecisions,
  buildDayRecap,
  createInitialHouseState,
  generateOfflineDecisions,
  generateOfflineVoteSession,
  getActiveResidents,
} from './simulation/rules';
import {
  loadHouseState,
  parseImportedSave,
  saveHouseState,
} from './simulation/storage';
import type {
  DayRecapSummary,
  DirectorEvent,
  FeedEntry,
  GeminiModelId,
  HouseState,
  ResidentState,
  SimulationMode,
  VoteSessionResult,
} from './simulation/types';
import { soundFX } from './utils/soundEffects';
import { speakLine, stopSpeaking } from './utils/voiceNarrator';

export default function App() {
  const [house, setHouse] = useState<HouseState>(() => loadHouseState());
  const [isPlaying, setIsPlaying] = useState(false);
  const [isRunningTurn, setIsRunningTurn] = useState(false);
  const [speedMultiplier, setSpeedMultiplier] = useState<1 | 2>(1);
  const [selectedResidentId, setSelectedResidentId] = useState<string | null>(
    null,
  );
  const [activeTab, setActiveTab] = useState<SidebarTab>('feed');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarWidth, setSidebarWidth] = useState(340);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showBubbles, setShowBubbles] = useState(true);
  const [directorTvMode, setDirectorTvMode] = useState(true);
  const [activeBeatIndex, setActiveBeatIndex] = useState(0);
  const [beatPaused, setBeatPaused] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [cameraPresetVersion, setCameraPresetVersion] = useState(0);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorResidentId, setEditorResidentId] = useState<string | null>(null);
  const [confessionalResidentId, setConfessionalResidentId] = useState<
    string | null
  >(null);
  const [voteModalOpen, setVoteModalOpen] = useState(false);
  const [voteLoading, setVoteLoading] = useState(false);
  const [voteError, setVoteError] = useState<string | null>(null);
  const [voteResult, setVoteResult] = useState<VoteSessionResult | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [dayRecapModal, setDayRecapModal] = useState<{
    recap: DayRecapSummary;
    isEndOfDay: boolean;
  } | null>(null);
  const [finaleModalOpen, setFinaleModalOpen] = useState(false);
  const [turnError, setTurnError] = useState<string | null>(null);

  const houseRef = useRef(house);
  houseRef.current = house;
  const sidebarOpenRef = useRef(sidebarOpen);
  sidebarOpenRef.current = sidebarOpen;
  const runningRef = useRef(false);
  const voteRunningRef = useRef(false);
  const lastAudioBeatRef = useRef<string>('');
  const lastSpokenBeatRef = useRef<string>('');
  const wasDirectorTvBeforeConfessionalRef = useRef(true);
  const lastAnnouncementIdRef = useRef<string | null>(
    house.activeAnnouncement?.id ?? null,
  );

  const activeResidents = useMemo(
    () => getActiveResidents(house.residents),
    [house.residents],
  );

  // Unlock Web Audio context cleanly on first user interaction
  useEffect(() => {
    const unlockOnce = () => {
      soundFX.unlock();
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    return () => window.removeEventListener('pointerdown', unlockOnce);
  }, []);

  // Sync mute toggle with Web Audio engine
  useEffect(() => {
    soundFX.setMuted(isMuted);
  }, [isMuted]);

  // Stop Web Speech synthesis cleanly on unmount
  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  // Automatic localStorage persistence
  useEffect(() => {
    saveHouseState(house);
  }, [house]);

  // Open Grand Finale modal automatically whenever exactly 2 active residents remain without a champion yet
  useEffect(() => {
    if (activeResidents.length === 2 && !house.championId) {
      setIsPlaying(false);
      setFinaleModalOpen(true);
    }
  }, [activeResidents.length, house.championId]);

  // Build prioritized scene beats for the current turn (1 to 5 scenes), honoring Leak/Lock priority spotlights
  const prioritySpotlightForTurn =
    house.prioritySpotlightTurn === house.turn
      ? house.prioritySpotlightIds
      : undefined;

  const beats = useMemo(
    () =>
      buildTurnBeats(
        house.turn,
        house.feed,
        house.residents,
        prioritySpotlightForTurn,
      ),
    [house.turn, house.feed, house.residents, prioritySpotlightForTurn],
  );

  // Reset beat index to scene 1 whenever a new turn or Director announcement arrives
  const beatSignature = `${house.turn}:${house.activeAnnouncement?.id ?? ''}`;
  useEffect(() => {
    setActiveBeatIndex(0);
    setBeatPaused(false);
    stopSpeaking();
    lastSpokenBeatRef.current = '';
  }, [beatSignature]);

  // Clamp beat index defensively
  const safeBeatIndex =
    beats.length > 0 ? Math.min(activeBeatIndex, beats.length - 1) : 0;
  const activeBeat = beats[safeBeatIndex] ?? null;

  // Play subtle synthetic audio cues when Director TV scenes or speaker announcements change
  useEffect(() => {
    const annId = house.activeAnnouncement?.id ?? null;
    if (annId && annId !== lastAnnouncementIdRef.current) {
      lastAnnouncementIdRef.current = annId;
      soundFX.playSpeakerChime();
    }
  }, [house.activeAnnouncement?.id]);

  useEffect(() => {
    if (!directorTvMode || !activeBeat) return;
    if (activeBeat.turn <= 1 && !activeBeat.primaryResidentId) return;
    if (lastAudioBeatRef.current === activeBeat.id) return;
    lastAudioBeatRef.current = activeBeat.id;

    if (activeBeat.kind === 'whisper') {
      soundFX.playSecretTone();
    } else if (activeBeat.kind === 'director') {
      soundFX.playSpeakerChime();
    } else if (activeBeat.kind === 'speech' || activeBeat.kind === 'house') {
      soundFX.playScenePop();
    }
  }, [directorTvMode, activeBeat]);

  // Optional PT-BR Voice Narration for active Director TV scene
  useEffect(() => {
    if (!voiceEnabled || !directorTvMode || !activeBeat) {
      stopSpeaking();
      lastSpokenBeatRef.current = '';
      return;
    }
    if (lastSpokenBeatRef.current === activeBeat.id) return;
    lastSpokenBeatRef.current = activeBeat.id;

    const speakerResident = activeBeat.primaryResidentId
      ? houseRef.current.residents.find((r) => r.id === activeBeat.primaryResidentId)
      : null;

    speakLine(
      activeBeat.speech,
      activeBeat.primaryResidentId,
      speakerResident?.gender,
    );
  }, [voiceEnabled, directorTvMode, activeBeat]);

  // Clear unread badge whenever sidebar opens
  useEffect(() => {
    if (sidebarOpen) {
      setUnreadCount(0);
    }
  }, [sidebarOpen]);

  const countRelevantNewEntries = useCallback(
    (prevFeedLen: number, nextState: HouseState) => {
      if (sidebarOpenRef.current) return;
      const newCount = nextState.feed
        .filter((e) => e.turn === nextState.turn)
        .filter(
          (e) =>
            e.kind === 'director' ||
            e.kind === 'house' ||
            e.kind === 'confessional' ||
            Boolean(e.speech) ||
            e.action === 'sussurrar',
        ).length;
      if (newCount > 0 || nextState.feed.length > prevFeedLen) {
        setUnreadCount((c) => c + Math.max(1, newCount));
      }
    },
    [],
  );

  const startVoteSession = useCallback(async (snapshot?: HouseState) => {
    if (voteRunningRef.current) return;
    const targetHouse = snapshot ?? houseRef.current;
    if (getActiveResidents(targetHouse.residents).length < 2) return;

    voteRunningRef.current = true;
    soundFX.unlock();
    soundFX.playSpeakerChime();
    setIsPlaying(false);
    setVoteModalOpen(true);
    setVoteLoading(true);
    setVoteError(null);
    setVoteResult(null);

    try {
      const result = await requestVoteSession(targetHouse);
      if (result.apiCalls > 0) {
        setHouse((prev) => ({
          ...prev,
          apiCallCount: prev.apiCallCount + result.apiCalls,
        }));
      }
      setVoteResult(result);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Erro ao apurar os votos com o Gemini.';
      setVoteError(msg);
    } finally {
      voteRunningRef.current = false;
      setVoteLoading(false);
    }
  }, []);

  const triggerEndOfDayRecapIfNeeded = useCallback(
    (prev: HouseState, next: HouseState) => {
      if (next.day > prev.day) {
        const recap = buildDayRecap(prev.day, next, prev.dayStartAffinities);
        setIsPlaying(false);
        setDayRecapModal({ recap, isEndOfDay: true });
      }
    },
    [],
  );

  const runNextTurn = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    setIsRunningTurn(true);
    setTurnError(null);

    try {
      const current = houseRef.current;
      const prevLen = current.feed.length;
      const { decisions, apiCalls } = await executeSimulationTurn(current);
      const next = applyTurnDecisions(current, decisions, apiCalls);
      setHouse(next);
      countRelevantNewEntries(prevLen, next);
      triggerEndOfDayRecapIfNeeded(current, next);

      // Automatically open Secret Voting Ceremony when T10 trust meeting triggers
      if (
        next.turn === 10 &&
        next.activeAnnouncement?.type === 'votacao' &&
        getActiveResidents(next.residents).length >= 2
      ) {
        void startVoteSession(next);
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Erro ao executar o turno. Tente novamente ou continue no modo local.';
      setTurnError(msg);
      setIsPlaying(false);
    } finally {
      runningRef.current = false;
      setIsRunningTurn(false);
    }
  }, [countRelevantNewEntries, startVoteSession, triggerEndOfDayRecapIfNeeded]);

  const handleFallbackTurn = useCallback(() => {
    setTurnError(null);
    const prev = houseRef.current;
    const prevLen = prev.feed.length;
    const offlineDecisions = generateOfflineDecisions(prev);
    const next = applyTurnDecisions(prev, offlineDecisions, 0);
    setHouse(next);
    countRelevantNewEntries(prevLen, next);
    triggerEndOfDayRecapIfNeeded(prev, next);
    if (
      next.turn === 10 &&
      next.activeAnnouncement?.type === 'votacao' &&
      getActiveResidents(next.residents).length >= 2
    ) {
      void startVoteSession(next);
    }
  }, [countRelevantNewEntries, startVoteSession, triggerEndOfDayRecapIfNeeded]);

  // Sequential Scene Beat Playback (~3.5s per scene in 1x, ~2.0s in 2x)
  useEffect(() => {
    if (!directorTvMode) return;
    if (beatPaused && !isPlaying) return;
    if (isRunningTurn) return;

    const beatMs = speedMultiplier === 2 ? 2000 : 3500;
    const hasMoreBeats = safeBeatIndex < beats.length - 1;

    if (hasMoreBeats) {
      const timer = window.setTimeout(() => {
        setActiveBeatIndex((idx) => Math.min(idx + 1, beats.length - 1));
      }, beatMs);
      return () => window.clearTimeout(timer);
    }

    if (isPlaying) {
      const timer = window.setTimeout(() => {
        if (!runningRef.current) {
          void runNextTurn();
        }
      }, beatMs);
      return () => window.clearTimeout(timer);
    }
  }, [
    directorTvMode,
    beatPaused,
    isPlaying,
    isRunningTurn,
    speedMultiplier,
    safeBeatIndex,
    beats.length,
    runNextTurn,
  ]);

  // Auto-play loop when in Visão Livre
  useEffect(() => {
    if (!isPlaying || directorTvMode) return;
    const baseMs = house.mode === 'offline' ? 2800 : 5200;
    const intervalMs = Math.round(baseMs / speedMultiplier);
    const id = window.setInterval(() => {
      if (!runningRef.current) {
        void runNextTurn();
      }
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [isPlaying, directorTvMode, speedMultiplier, house.mode, runNextTurn]);

  const handleSelectResident = useCallback((id: string) => {
    setSelectedResidentId(id);
    setActiveTab('morador');
    setSidebarOpen(true);
  }, []);

  const handleSaveResident = useCallback((updated: ResidentState) => {
    setHouse((prev) => ({
      ...prev,
      residents: prev.residents.map((r) => (r.id === updated.id ? updated : r)),
    }));
  }, []);

  const handleTriggerDirectorEvent = useCallback(
    (type: DirectorEvent['type'], title: string, message: string) => {
      soundFX.playSpeakerChime();
      setHouse((prev) => {
        const next = applyDirectorEvent(prev, type, title, message);
        if (!sidebarOpenRef.current) {
          setUnreadCount((c) => c + 1);
        }
        return next;
      });
      setDirectorTvMode(true);
      setActiveTab('feed');
    },
    [],
  );

  const handleLeakEntry = useCallback((entry: FeedEntry, anonymous: boolean) => {
    soundFX.unlock();
    soundFX.playSpeakerChime();
    setHouse((prev) => {
      const next = applyLeakToSpeaker(prev, entry, anonymous);
      if (!sidebarOpenRef.current) {
        setUnreadCount((c) => c + 1);
      }
      return next;
    });
    setDirectorTvMode(true);
    setSelectedResidentId(null);
    setActiveTab('feed');
  }, []);

  const handleBanquetForOne = useCallback((residentId: string) => {
    soundFX.unlock();
    soundFX.playSpeakerChime();
    setHouse((prev) => applyBanquetForOne(prev, residentId));
    setDirectorTvMode(true);
    setActiveTab('feed');
  }, []);

  const handleLockDuo = useCallback(
    (
      residentAId: string,
      residentBId: string,
      roomId: 'quarto_a' | 'sala_aviso',
    ) => {
      soundFX.unlock();
      soundFX.playSpeakerChime();
      setHouse((prev) =>
        applyLockDuoInRoom(prev, residentAId, residentBId, roomId),
      );
      setDirectorTvMode(true);
      setActiveTab('feed');
    },
    [],
  );

  const handleDropSecretClue = useCallback(() => {
    soundFX.unlock();
    soundFX.playSpeakerChime();
    setHouse((prev) => applyDropSecretClue(prev));
    setDirectorTvMode(true);
    setSelectedResidentId(null);
    setActiveTab('feed');
  }, []);

  const handleConfirmElimination = useCallback((result: VoteSessionResult) => {
    soundFX.playSpeakerChime();
    setHouse((prev) => {
      const next = applyElimination(prev, result);
      if (getActiveResidents(next.residents).length === 2) {
        setFinaleModalOpen(true);
      }
      return next;
    });
    setVoteModalOpen(false);
    setVoteResult(null);
    setVoteError(null);
    setDirectorTvMode(true);
    setActiveTab('feed');
    setSidebarOpen(true);
  }, []);

  const handleOpenManualDayRecap = useCallback(() => {
    const current = houseRef.current;
    const recap = buildDayRecap(current.day, current, current.dayStartAffinities);
    setDayRecapModal({ recap, isEndOfDay: false });
  }, []);

  const handleCrownChampion = useCallback((residentId: string) => {
    soundFX.unlock();
    soundFX.playSpeakerChime();
    setHouse((prev) => ({
      ...prev,
      championId: residentId,
    }));
  }, []);

  const handleFallbackOfflineVote = useCallback(() => {
    setVoteError(null);
    const offlineResult = generateOfflineVoteSession(houseRef.current);
    setVoteResult(offlineResult);
  }, []);

  const handleOpenConfessional = useCallback((residentId: string) => {
    soundFX.unlock();
    soundFX.playSpeakerChime();
    setIsPlaying(false);
    setDirectorTvMode((prev) => {
      wasDirectorTvBeforeConfessionalRef.current = prev;
      return false;
    });
    // Preserve selectedResidentId so the Morador tab behind the modal stays synced on this resident!
    setSelectedResidentId(residentId);
    setCameraPreset('sala_aviso');
    setCameraPresetVersion((v) => v + 1);
    setConfessionalResidentId(residentId);
  }, []);

  const handleCloseConfessional = useCallback(() => {
    setConfessionalResidentId(null);
    if (wasDirectorTvBeforeConfessionalRef.current) {
      setDirectorTvMode(true);
      setCameraPreset('overview');
      setCameraPresetVersion((v) => v + 1);
    }
  }, []);

  const handleSubmitConfessional = useCallback(
    async (resident: ResidentState, question: string) => {
      const current = houseRef.current;
      const result = await requestConfessionalResponse(
        current,
        resident,
        question,
      );
      setHouse((prev) =>
        applyConfessionalEntry(
          prev,
          resident.id,
          question,
          result.answer,
          result.thought,
          result.apiCalls,
        ),
      );
      setActiveTab('feed');
      setSidebarOpen(true);
      return { answer: result.answer, thought: result.thought };
    },
    [],
  );

  const handleExportSave = useCallback(() => {
    const blob = new Blob([JSON.stringify(houseRef.current, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `a-casa-dia${houseRef.current.day}-turno${houseRef.current.turn}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const handleImportSave = useCallback((jsonText: string): boolean => {
    const parsed = parseImportedSave(jsonText);
    if (!parsed) return false;
    setIsPlaying(false);
    setTurnError(null);
    setHouse(parsed);
    setUnreadCount(0);
    return true;
  }, []);

  const handleResetHouse = useCallback(() => {
    setIsPlaying(false);
    setTurnError(null);
    stopSpeaking();
    const fresh = createInitialHouseState();
    setHouse(fresh);
    setSelectedResidentId(null);
    setConfessionalResidentId(null);
    setDayRecapModal(null);
    setFinaleModalOpen(false);
    setUnreadCount(0);
    setCameraPreset('overview');
    setCameraPresetVersion((v) => v + 1);
  }, []);

  const handleSelectCameraPreset = useCallback((preset: CameraPreset) => {
    setSelectedResidentId(null);
    setDirectorTvMode(false);
    setCameraPreset(preset);
    setCameraPresetVersion((v) => v + 1);
  }, []);

  const handleToggleDirectorTv = useCallback(() => {
    setDirectorTvMode((prev) => {
      const next = !prev;
      if (next) {
        setSelectedResidentId(null);
        setBeatPaused(false);
      }
      return next;
    });
  }, []);

  const confessionalResident = confessionalResidentId
    ? house.residents.find((r) => r.id === confessionalResidentId) ?? null
    : null;

  return (
    <div
      className="relative h-screen w-screen overflow-hidden bg-[#09090B] text-[#FAFAFA]"
      data-turn={house.turn}
      data-phase={house.phase}
      data-mode={house.mode}
    >
      {/* Full-Bleed 100% Spatial 3D Stage */}
      <main className="fixed inset-0 h-screen w-screen">
        <House3D
          house={house}
          selectedResidentId={selectedResidentId}
          cameraPreset={cameraPreset}
          cameraPresetVersion={cameraPresetVersion}
          directorTvMode={directorTvMode}
          activeBeat={activeBeat}
          showBubbles={showBubbles}
          rightSafeInset={sidebarOpen ? sidebarWidth + 24 : 16}
          onSelectResident={handleSelectResident}
        />

        {/* Subtle Theatrical Radial Vignette for focus & floating control legibility */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[5] bg-[radial-gradient(ellipse_at_center,transparent_48%,rgba(9,9,11,0.54)_100%)]"
        />
      </main>

      {/* Floating Top 3 Islands + Floating Right Inspector */}
      <HUD
        house={house}
        isPlaying={isPlaying}
        isRunningTurn={isRunningTurn}
        speedMultiplier={speedMultiplier}
        selectedResidentId={selectedResidentId}
        activeTab={activeTab}
        sidebarOpen={sidebarOpen}
        sidebarWidth={sidebarWidth}
        unreadCount={unreadCount}
        turnError={turnError}
        isMuted={isMuted}
        voiceEnabled={voiceEnabled}
        onTogglePlay={() => setIsPlaying((p) => !p)}
        onNextTurn={() => void runNextTurn()}
        onFallbackTurn={handleFallbackTurn}
        onDismissError={() => setTurnError(null)}
        onChangeSpeed={setSpeedMultiplier}
        onChangeMode={(mode: SimulationMode) =>
          setHouse((prev) => ({ ...prev, mode }))
        }
        onChangeModel={(model: GeminiModelId) =>
          setHouse((prev) => ({ ...prev, model }))
        }
        onChangeHybridDelay={(hybridDelayMs: number) =>
          setHouse((prev) => ({ ...prev, hybridDelayMs }))
        }
        onToggleMute={() => {
          soundFX.unlock();
          setIsMuted((m) => !m);
        }}
        onToggleVoice={() => {
          setVoiceEnabled((prev) => {
            if (prev) stopSpeaking();
            return !prev;
          });
        }}
        onOpenEditor={(id) => {
          setEditorResidentId(id ?? selectedResidentId ?? 'carla');
          setEditorOpen(true);
        }}
        onOpenConfessional={handleOpenConfessional}
        onSelectResident={handleSelectResident}
        onChangeTab={setActiveTab}
        onToggleSidebar={() => setSidebarOpen((o) => !o)}
        onResizeSidebar={(nextWidth: number) =>
          setSidebarWidth(Math.max(300, Math.min(480, Math.round(nextWidth))))
        }
        onTriggerDirectorEvent={handleTriggerDirectorEvent}
        onLeakEntry={handleLeakEntry}
        onStartVote={() => void startVoteSession()}
        onBanquetForOne={handleBanquetForOne}
        onLockDuo={handleLockDuo}
        onDropSecretClue={handleDropSecretClue}
        onOpenDayRecap={handleOpenManualDayRecap}
        onExportSave={handleExportSave}
        onImportSave={handleImportSave}
        onResetHouse={handleResetHouse}
      />

      {/* Floating Broadcast TV Bottom Dock (Lower-Third + Camera Bar) */}
      <div
        style={
          {
            '--sidebar-offset': `${sidebarWidth + 12}px`,
          } as CSSProperties
        }
        className={`pointer-events-none fixed inset-x-0 bottom-3 z-20 px-3 transition-[padding] duration-200 ${
          sidebarOpen ? 'lg:pr-[var(--sidebar-offset)]' : ''
        }`}
      >
        <BroadcastBottomDock
          directorTvMode={directorTvMode}
          cameraPreset={cameraPreset}
          showBubbles={showBubbles}
          beats={beats}
          activeBeatIndex={safeBeatIndex}
          beatPaused={beatPaused}
          onToggleDirectorTv={handleToggleDirectorTv}
          onSelectCameraPreset={handleSelectCameraPreset}
          onToggleBubbles={() => setShowBubbles((b) => !b)}
          onSelectBeat={(idx) => {
            stopSpeaking();
            setBeatPaused(true);
            setActiveBeatIndex(idx);
          }}
          onPrevBeat={() => {
            stopSpeaking();
            setBeatPaused(true);
            setActiveBeatIndex((i) =>
              i > 0 ? i - 1 : Math.max(0, beats.length - 1),
            );
          }}
          onNextBeat={() => {
            stopSpeaking();
            setBeatPaused(true);
            setActiveBeatIndex((i) =>
              beats.length > 0 ? (i + 1) % beats.length : 0,
            );
          }}
          onToggleBeatPause={() => setBeatPaused((p) => !p)}
          onJumpToDrama={() => {
            stopSpeaking();
            setDirectorTvMode(true);
            setBeatPaused(true);
            setActiveBeatIndex(findHottestBeatIndex(beats));
          }}
          onSelectResident={handleSelectResident}
        />
      </div>

      <ResidentEditorModal
        isOpen={editorOpen}
        residents={house.residents}
        initialResidentId={editorResidentId}
        onClose={() => setEditorOpen(false)}
        onSaveResident={handleSaveResident}
      />

      <ConfessionalModal
        isOpen={Boolean(confessionalResident)}
        resident={confessionalResident}
        isOfflineMode={house.mode === 'offline'}
        onClose={handleCloseConfessional}
        onSubmitQuestion={handleSubmitConfessional}
      />

      <VoteCeremonyModal
        isOpen={voteModalOpen}
        residents={house.residents}
        isLoading={voteLoading}
        error={voteError}
        voteResult={voteResult}
        onClose={() => {
          setVoteModalOpen(false);
          setVoteError(null);
        }}
        onRetryVote={() => void startVoteSession()}
        onFallbackOfflineVote={handleFallbackOfflineVote}
        onConfirmElimination={handleConfirmElimination}
      />

      <DayRecapModal
        recap={dayRecapModal?.recap ?? null}
        isEndOfDay={dayRecapModal?.isEndOfDay ?? false}
        onClose={() => setDayRecapModal(null)}
      />

      <GrandFinaleModal
        isOpen={finaleModalOpen && activeResidents.length === 2}
        finalists={activeResidents}
        allResidents={house.residents}
        championId={house.championId}
        day={house.day}
        turn={house.turn}
        onCrownChampion={handleCrownChampion}
        onNewSeason={handleResetHouse}
        onClose={() => setFinaleModalOpen(false)}
      />
    </div>
  );
}
