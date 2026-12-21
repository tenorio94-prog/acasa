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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#09090B]/80 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[90vh] w-full max-w-[660px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#111113] text-[#FAFAFA] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#18181B] text-[#F43F5E]">
              <Vote className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-[15px] font-semibold tracking-tight text-[#FAFAFA]">
                Votação Secreta · Eliminação
              </h2>
              <p className="text-xs text-[#71717A] tabular-nums">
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
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#71717A] transition-colors hover:bg-[#18181B] hover:text-[#FAFAFA]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-3.5 overflow-y-auto p-5">
          {isLoading && (
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-white/[0.08] bg-[#18181B] py-12 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-[#F59E0B]" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-[#FAFAFA]">
                  Recolhendo votos secretos na Sala do Aviso...
                </p>
                <p className="text-xs text-[#71717A]">
                  Cada morador ativo decide com base em suas memórias, afinidades e vazamentos.
                </p>
              </div>
            </div>
          )}

          {!isLoading && error && (
            <div className="space-y-3 rounded-xl border border-white/[0.08] border-l-2 border-l-[#F43F5E] bg-[#18181B] p-4">
              <p className="text-sm text-[#FAFAFA]">{error}</p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onRetryVote}
                  className="rounded-lg border border-white/10 bg-white/[0.08] px-3 py-1.5 text-xs font-medium text-[#FAFAFA] hover:bg-white/[0.14]"
                >
                  Tentar novamente
                </button>
                <button
                  type="button"
                  onClick={onFallbackOfflineVote}
                  className="rounded-lg border border-white/[0.08] bg-[#111113] px-3 py-1.5 text-xs font-medium text-[#A1A1AA] hover:text-[#FAFAFA]"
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
                <div className="space-y-2 rounded-xl border border-white/[0.08] border-l-2 border-l-[#F59E0B] bg-[#18181B] p-4">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: latestVoter.appearance.shirtColor }}
                      />
                      <span className="font-medium text-[#FAFAFA]">
                        {getShortResidentName(latestVoter.nickname)}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-[#71717A]" />
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#111113] px-2 py-0.5 font-medium text-[#F43F5E]">
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: latestTarget.appearance.shirtColor }}
                        />
                        {getShortResidentName(latestTarget.nickname)}
                      </span>
                    </div>
                    <span className="font-mono text-xs text-[#A1A1AA] tabular-nums">
                      Voto {revealedCount}/{totalBallots}
                    </span>
                  </div>
                  <p className="text-[14px] leading-relaxed text-[#FAFAFA]">
                    “{latestBallot.reason}”
                  </p>
                </div>
              )}

              {/* Live Tally Bars */}
              <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-[#18181B] p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#FAFAFA]">
                    Placar parcial da votação
                  </span>
                  <span className="font-mono text-[11px] text-[#71717A] tabular-nums">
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
                          <span className="inline-flex items-center gap-2 font-medium text-[#FAFAFA]">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: res.appearance.shirtColor }}
                            />
                            {res.nickname}
                            {isOut && (
                              <span className="font-mono text-[11px] font-medium text-[#F43F5E] uppercase">
                                {res.gender === 'f' ? 'Eliminada' : 'Eliminado'}
                              </span>
                            )}
                          </span>
                          <span className="font-mono text-xs font-medium text-[#A1A1AA] tabular-nums">
                            {item.count} {item.count === 1 ? 'voto' : 'votos'}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              isOut ? 'bg-[#F43F5E]' : 'bg-[#E4E4E7]'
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
                <details className="rounded-xl border border-white/[0.08] bg-[#18181B] px-3.5 py-2.5">
                  <summary className="cursor-pointer text-xs font-medium text-[#A1A1AA]">
                    Ver histórico dos votos revelados ({visibleBallots.length})
                  </summary>
                  <ul className="mt-2.5 space-y-1.5 border-t border-white/[0.08] pt-2.5 text-xs">
                    {visibleBallots.map((b, idx) => {
                      const v = residentMap.get(b.voterId);
                      const t = residentMap.get(b.targetId);
                      return (
                        <li
                          key={`${b.voterId}-${idx}`}
                          className="rounded-lg border border-white/[0.06] bg-[#111113] px-3 py-2 text-[#A1A1AA]"
                        >
                          <span className="font-medium text-[#FAFAFA]">
                            {getShortResidentName(v?.nickname ?? b.voterId)}
                          </span>{' '}
                          votou em{' '}
                          <span className="font-medium text-[#F43F5E]">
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
                <div className="space-y-3 rounded-xl border border-white/[0.08] border-l-2 border-l-[#F43F5E] bg-[#18181B] p-4">
                  <div className="flex items-center gap-2 font-mono text-[11px] font-medium tracking-wide text-[#F43F5E] uppercase">
                    <UserX className="h-3.5 w-3.5" />
                    Eliminação Confirmada na Apuração
                  </div>

                  {voteResult.tieBreakerNote && (
                    <div className="flex items-start gap-2 rounded-lg border border-white/[0.06] bg-[#111113] px-3 py-2 text-xs leading-relaxed text-[#A1A1AA]">
                      <Scale className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F59E0B]" />
                      <span>{voteResult.tieBreakerNote}</span>
                    </div>
                  )}

                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{
                        backgroundColor: eliminatedResident.appearance.shirtColor,
                      }}
                    />
                    <p className="text-[15px] font-semibold text-[#FAFAFA] tabular-nums">
                      {eliminatedResident.name} deixa a casa com{' '}
                      {voteResult.tally[eliminatedResident.id] ?? 0}{' '}
                      {(voteResult.tally[eliminatedResident.id] ?? 0) === 1
                        ? 'voto'
                        : 'votos'}
                    </p>
                  </div>

                  <p className="rounded-lg border border-white/[0.06] bg-[#111113] px-3.5 py-2.5 text-[13px] italic leading-relaxed text-[#E4E4E7]">
                    “{voteResult.farewell}”
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Controls */}
        {!isLoading && !error && voteResult && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-white/[0.08] bg-[#111113] px-5 py-3">
            {!allRevealed ? (
              <>
                <button
                  type="button"
                  onClick={handleRevealAll}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#18181B] px-3 py-1.5 text-xs font-medium text-[#A1A1AA] transition-colors hover:bg-[#222226] hover:text-[#FAFAFA]"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Revelar todos
                </button>
                <button
                  type="button"
                  onClick={handleNextVote}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.08] px-3.5 py-1.5 text-xs font-medium text-[#FAFAFA] transition-colors hover:bg-white/[0.14]"
                >
                  Próximo voto
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </>
            ) : (
              <>
                <span className="text-xs text-[#71717A]">
                  A saída é irreversível nesta partida.
                </span>
                <button
                  type="button"
                  onClick={() => onConfirmElimination(voteResult)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#F43F5E] px-3.5 py-1.5 text-xs font-semibold text-[#FAFAFA] transition-colors hover:bg-[#FB7185]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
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
