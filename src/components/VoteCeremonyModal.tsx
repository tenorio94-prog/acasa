import {
  ArrowRight,
  CheckCircle2,
  Eye,
  Loader2,
  Scale,
  UserX,
  Vote,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { getShortResidentName } from '../simulation/broadcast';
import type { ResidentState, VoteSessionResult } from '../simulation/types';
import { soundFX } from '../utils/soundEffects';

interface VoteCeremonyModalProps {
  isOpen: boolean;
  residents: ResidentState[];
  isLoading: boolean;
  error: string | null;
  voteResult: VoteSessionResult | null;
  onClose: () => void;
  onConfirmElimination: (result: VoteSessionResult) => void;
  onRetryVote: () => void;
  onFallbackOfflineVote: () => void;
}

export function VoteCeremonyModal({
  isOpen,
  residents,
  isLoading,
  error,
  voteResult,
  onClose,
  onConfirmElimination,
  onRetryVote,
  onFallbackOfflineVote,
}: VoteCeremonyModalProps) {
  const [revealedCount, setRevealedCount] = useState(1);

  useEffect(() => {
    if (isOpen && voteResult) {
      setRevealedCount(Math.min(1, voteResult.ballots.length));
    }
  }, [isOpen, voteResult]);

  const residentMap = useMemo(
    () => new Map(residents.map((r) => [r.id, r])),
    [residents],
  );

  const visibleBallots = useMemo(() => {
    if (!voteResult) return [];
    return voteResult.ballots.slice(0, revealedCount);
  }, [voteResult, revealedCount]);

  const partialTally = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of visibleBallots) {
      counts.set(b.targetId, (counts.get(b.targetId) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([id, count]) => ({
        resident: residentMap.get(id),
        id,
        count,
      }))
      .filter((item) => Boolean(item.resident))
      .sort((a, b) => b.count - a.count);
  }, [visibleBallots, residentMap]);

  if (!isOpen) return null;

  const totalBallots = voteResult?.ballots.length ?? 0;
  const allRevealed = Boolean(voteResult && revealedCount >= totalBallots);
  const latestBallot =
    visibleBallots.length > 0 ? visibleBallots[visibleBallots.length - 1] : null;
  const latestVoter = latestBallot ? residentMap.get(latestBallot.voterId) : null;
  const latestTarget = latestBallot ? residentMap.get(latestBallot.targetId) : null;
  const eliminatedResident = voteResult
    ? residentMap.get(voteResult.eliminatedId) ?? null
    : null;
  const maxShownVotes = Math.max(1, ...partialTally.map((t) => t.count));

  const handleNextVote = () => {
    if (!voteResult) return;
    soundFX.playScenePop();
    setRevealedCount((c) => Math.min(voteResult.ballots.length, c + 1));
  };

  const handleRevealAll = () => {
    if (!voteResult) return;
    soundFX.playSpeakerChime();
    setRevealedCount(voteResult.ballots.length);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Apuração da Votação Secreta"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060912]/78 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[90vh] w-full max-w-[680px] flex-col overflow-hidden rounded-2xl border border-rose-400/25 bg-[#0d1424]/92 text-[#f8f6f0] shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_28px_72px_rgba(0,0,0,0.72)] backdrop-blur-xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-400/35 bg-rose-500/15 text-rose-300">
              <Vote className="h-[18px] w-[18px]" />
            </div>
            <div>
              <h2
                className="text-[17px] font-semibold tracking-tight text-[#f8f6f0]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Votação Secreta · Eliminação
              </h2>
              <p className="text-xs text-[#9aa4b8]">
                {isLoading
                  ? 'Os moradores estão depositando seus votos em sigilo...'
                  : voteResult
                    ? `Apuração ao vivo · ${revealedCount} de ${totalBallots} votos revelados`
                    : 'Conselho de eliminação da casa'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar apuração da votação"
            className="rounded-xl border border-white/10 bg-white/5 p-2 text-[#c8d0e0] transition-colors hover:bg-white/12 hover:text-white"
          >
            <X className="h-[18px] w-[18px]" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {isLoading && (
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-white/10 bg-[#080d18]/75 py-12 text-center">
              <Loader2 className="h-7 w-7 animate-spin text-[#f59e0b]" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#f8f6f0]">
                  Recolhendo votos secretos na Sala do Aviso...
                </p>
                <p className="text-xs text-[#9aa4b8]">
                  Cada morador ativo decide com base em suas memórias, afinidades e vazamentos.
                </p>
              </div>
            </div>
          )}

          {!isLoading && error && (
            <div className="space-y-3 rounded-2xl border border-rose-400/35 bg-rose-950/35 p-4">
              <p className="text-sm font-medium text-rose-100">{error}</p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onRetryVote}
                  className="rounded-xl bg-[#f59e0b] px-3.5 py-2 text-xs font-semibold text-[#0b101d] hover:bg-[#fbbf24]"
                >
                  Tentar novamente
                </button>
                <button
                  type="button"
                  onClick={onFallbackOfflineVote}
                  className="rounded-xl border border-white/15 bg-white/8 px-3.5 py-2 text-xs font-medium text-[#f8f6f0] hover:bg-white/14"
                >
                  Apurar no modo Offline
                </button>
              </div>
            </div>
          )}

          {!isLoading && !error && voteResult && (
            <>
              {/* Latest Revealed Ballot Spotlight */}
              {latestBallot && latestVoter && latestTarget && (
                <div className="space-y-2.5 rounded-2xl border border-amber-400/30 bg-amber-500/[0.07] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: latestVoter.appearance.shirtColor }}
                      />
                      <span className="font-semibold text-[#f8f6f0]">
                        {getShortResidentName(latestVoter.nickname)}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-[#9aa4b8]" />
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-rose-400/35 bg-rose-500/20 px-2 py-0.5 font-semibold text-rose-200">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: latestTarget.appearance.shirtColor }}
                        />
                        {getShortResidentName(latestTarget.nickname)}
                      </span>
                    </div>
                    <span className="font-mono text-xs text-amber-300 tabular-nums">
                      Voto {revealedCount}/{totalBallots}
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed text-[#f8f6f0]">
                    “{latestBallot.reason}”
                  </p>
                </div>
              )}

              {/* Animated Live Tally Bars */}
              <div className="space-y-2.5 rounded-2xl border border-white/10 bg-[#080d18]/75 p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#e6ebf4]">
                    Placar parcial da votação
                  </span>
                  <span className="font-mono text-[#9aa4b8] tabular-nums">
                    {revealedCount}/{totalBallots} urnas abertas
                  </span>
                </div>
                <div className="space-y-2">
                  {partialTally.map((item) => {
                    const res = item.resident!;
                    const pct = Math.round((item.count / maxShownVotes) * 100);
                    const isOut =
                      allRevealed && item.id === voteResult.eliminatedId;
                    return (
                      <div key={item.id} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-2 font-semibold text-[#f8f6f0]">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: res.appearance.shirtColor }}
                            />
                            {res.nickname}
                            {isOut && (
                              <span className="rounded-md bg-rose-500/25 px-1.5 py-0.5 font-mono text-xs font-semibold text-rose-200 uppercase">
                                Eliminado
                              </span>
                            )}
                          </span>
                          <span className="font-mono font-semibold text-[#dbe2ef] tabular-nums">
                            {item.count} {item.count === 1 ? 'voto' : 'votos'}
                          </span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              isOut ? 'bg-rose-500' : 'bg-[#f59e0b]'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Scrollable log of revealed ballots */}
              {visibleBallots.length > 1 && (
                <details className="rounded-2xl border border-white/8 bg-white/[0.025] px-3.5 py-2.5">
                  <summary className="cursor-pointer text-xs font-semibold text-[#b8c2d6]">
                    Ver histórico dos votos revelados ({visibleBallots.length})
                  </summary>
                  <ul className="mt-2.5 space-y-1.5 border-t border-white/8 pt-2.5 text-xs">
                    {visibleBallots.map((b, idx) => {
                      const v = residentMap.get(b.voterId);
                      const t = residentMap.get(b.targetId);
                      return (
                        <li
                          key={`${b.voterId}-${idx}`}
                          className="rounded-xl border border-white/6 bg-[#080d18]/65 px-3 py-2 text-[#cbd5e1]"
                        >
                          <span className="font-semibold text-[#f8f6f0]">
                            {getShortResidentName(v?.nickname ?? b.voterId)}
                          </span>{' '}
                          votou em{' '}
                          <span className="font-semibold text-rose-300">
                            {getShortResidentName(t?.nickname ?? b.targetId)}
                          </span>
                          : “{b.reason}”
                        </li>
                      );
                    })}
                  </ul>
                </details>
              )}

              {/* Final Elimination Verdict */}
              {allRevealed && eliminatedResident && (
                <div className="space-y-3 rounded-2xl border border-rose-400/45 bg-rose-950/35 p-4 shadow-lg">
                  <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-rose-200 uppercase">
                    <UserX className="h-4 w-4 text-rose-400" />
                    Eliminação Confirmada na Apuração
                  </div>

                  {voteResult.tieBreakerNote && (
                    <div className="flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-950/30 px-3 py-2 text-xs leading-relaxed text-amber-200">
                      <Scale className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                      <span>{voteResult.tieBreakerNote}</span>
                    </div>
                  )}

                  <div className="flex items-center gap-3">
                    <span
                      className="h-4 w-4 shrink-0 rounded-full ring-2 ring-rose-300/50"
                      style={{
                        backgroundColor: eliminatedResident.appearance.shirtColor,
                      }}
                    />
                    <p className="text-[16px] font-semibold text-[#f8f6f0]">
                      {eliminatedResident.name} deixa a casa com{' '}
                      {voteResult.tally[eliminatedResident.id] ?? 0}{' '}
                      {(voteResult.tally[eliminatedResident.id] ?? 0) === 1
                        ? 'voto'
                        : 'votos'}
                    </p>
                  </div>

                  <p className="rounded-xl border border-white/10 bg-[#080d18]/75 px-3.5 py-2.5 text-sm italic leading-relaxed text-[#f1efe9]">
                    “{voteResult.farewell}”
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Controls */}
        {!isLoading && !error && voteResult && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-white/10 bg-[#080d18]/75 px-5 py-3.5">
            {!allRevealed ? (
              <>
                <button
                  type="button"
                  onClick={handleRevealAll}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.06] px-3.5 py-2 text-xs font-medium text-[#e6ebf4] transition-colors hover:bg-white/[0.12]"
                >
                  <Eye className="h-4 w-4" />
                  Revelar todos
                </button>
                <button
                  type="button"
                  onClick={handleNextVote}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#f59e0b] px-4 py-2 text-xs font-semibold text-[#0b101d] transition-colors hover:bg-[#fbbf24]"
                >
                  Próximo voto
                  <ArrowRight className="h-4 w-4" />
                </button>
              </>
            ) : (
              <>
                <span className="text-xs text-[#9aa4b8]">
                  A saída é irreversível nesta partida.
                </span>
                <button
                  type="button"
                  onClick={() => onConfirmElimination(voteResult)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-400"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Confirmar Eliminação
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
