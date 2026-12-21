import { Crown, RotateCcw, Sparkles, Trophy, X } from 'lucide-react';
import { getShortResidentName } from '../simulation/broadcast';
import { getAverageReceivedAffinity } from '../simulation/rules';
import type { ResidentState } from '../simulation/types';

interface GrandFinaleModalProps {
  isOpen: boolean;
  finalists: ResidentState[];
  allResidents: ResidentState[];
  championId: string | null;
  day: number;
  turn: number;
  onCrownChampion: (residentId: string) => void;
  onNewSeason: () => void;
  onClose: () => void;
}

const CONFETTI_PIECES = [
  { left: '8%', delay: '0s', duration: '3.2s', color: '#F59E0B' },
  { left: '16%', delay: '0.4s', duration: '2.9s', color: '#FAFAFA' },
  { left: '25%', delay: '0.15s', duration: '3.5s', color: '#10B981' },
  { left: '34%', delay: '0.6s', duration: '3.1s', color: '#F59E0B' },
  { left: '43%', delay: '0.25s', duration: '2.8s', color: '#A855F7' },
  { left: '52%', delay: '0.5s', duration: '3.4s', color: '#FBBF24' },
  { left: '61%', delay: '0.1s', duration: '3.0s', color: '#FAFAFA' },
  { left: '70%', delay: '0.45s', duration: '3.3s', color: '#10B981' },
  { left: '79%', delay: '0.3s', duration: '2.9s', color: '#F59E0B' },
  { left: '88%', delay: '0.55s', duration: '3.2s', color: '#F43F5E' },
  { left: '94%', delay: '0.2s', duration: '3.6s', color: '#FBBF24' },
];

export function GrandFinaleModal({
  isOpen,
  finalists,
  allResidents,
  championId,
  day,
  turn,
  onCrownChampion,
  onNewSeason,
  onClose,
}: GrandFinaleModalProps) {
  if (!isOpen || finalists.length !== 2) return null;

  const champion = championId
    ? finalists.find((f) => f.id === championId) ?? null
    : null;

  const summarizeFinalist = (finalist: ResidentState) => {
    const others = allResidents.filter((r) => r.id !== finalist.id);
    const ranked = [...others].sort(
      (a, b) => (finalist.affinities[b.id] ?? 0) - (finalist.affinities[a.id] ?? 0),
    );
    const topAlly = ranked[0] ?? null;
    const topRival = ranked[ranked.length - 1] ?? null;
    const avgHouseAffinity = getAverageReceivedAffinity(finalist.id, allResidents);
    return {
      topAlly,
      topAllyScore: topAlly ? finalist.affinities[topAlly.id] ?? 0 : 0,
      topRival,
      topRivalScore: topRival ? finalist.affinities[topRival.id] ?? 0 : 0,
      avgHouseAffinity,
    };
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Grande Final da Temporada"
      data-testid="grand-finale-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#09090B]/85 p-4 backdrop-blur-md"
    >
      <div className="relative flex max-h-[90vh] w-full max-w-[660px] flex-col overflow-hidden rounded-2xl border border-white/[0.12] bg-[#111114]/96 text-[#FAFAFA] shadow-[0_28px_80px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.1)]">
        {/* Subtle CSS Confetti when Champion is crowned */}
        {champion && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
          >
            {CONFETTI_PIECES.map((piece, i) => (
              <span
                key={i}
                className="animate-confetti-fall absolute -top-3 h-2.5 w-1.5 rounded-sm opacity-85"
                style={{
                  left: piece.left,
                  backgroundColor: piece.color,
                  animationDelay: piece.delay,
                  animationDuration: piece.duration,
                }}
              />
            ))}
          </div>
        )}

        {/* Header */}
        <div className="relative z-20 flex items-start justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-mono text-[10px] font-semibold tracking-[0.12em] text-[#F59E0B] uppercase">
              <Trophy className="h-3.5 w-3.5" />
              <span>
                Grande Final · Dia {day} · Turno {turn}
              </span>
            </div>
            <h2 className="text-lg font-semibold tracking-tight text-[#FAFAFA]">
              {champion
                ? `${champion.nickname} venceu a temporada de A Casa!`
                : 'A decisão final está nas suas mãos'}
            </h2>
            <p className="text-xs text-[#B4B4BE]">
              {champion
                ? 'A porta externa finalmente se abriu após o confinamento.'
                : 'Restaram apenas 2 moradores na casa. Como público, escolha quem leva o título da temporada.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar Grande Final"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#8A8A96] transition-colors hover:bg-white/[0.08] hover:text-[#FAFAFA]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Finalists Comparison */}
        <div className="relative z-20 flex-1 space-y-4 overflow-y-auto p-5">
          {champion && (
            <div className="flex items-center gap-3 rounded-xl border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-4 py-3">
              <Crown className="h-5 w-5 shrink-0 text-[#F59E0B]" />
              <div className="min-w-0 text-xs">
                <p className="font-semibold text-[#FAFAFA]">
                  {champion.gender === 'f' ? 'Campeã' : 'Campeão'} da Temporada:{' '}
                  {champion.name}
                </p>
                <p className="mt-0.5 text-[#B4B4BE]">
                  Sobreviveu a {day} {day === 1 ? 'dia' : 'dias'} ({turn} turnos) na casa fechada.
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {finalists.map((finalist) => {
              const stats = summarizeFinalist(finalist);
              const isChampion = champion?.id === finalist.id;
              const isRunnerUp = Boolean(champion && !isChampion);
              const crownLabel =
                finalist.gender === 'f' ? 'Coroar Campeã' : 'Coroar Campeão';

              return (
                <div
                  key={finalist.id}
                  className={`flex flex-col justify-between gap-3 rounded-xl border p-4 transition-all ${
                    isChampion
                      ? 'border-[#F59E0B]/55 bg-[#18181D] shadow-[0_0_28px_rgba(245,158,11,0.16)]'
                      : isRunnerUp
                        ? 'border-white/[0.07] bg-[#141418] opacity-65'
                        : 'border-white/[0.09] bg-[#18181B]'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <div
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 font-mono text-sm font-semibold text-[#FAFAFA]"
                        style={{
                          backgroundColor: `${finalist.appearance.shirtColor}30`,
                          borderColor: isChampion
                            ? '#F59E0B'
                            : finalist.appearance.shirtColor,
                        }}
                      >
                        {isChampion ? (
                          <Crown className="h-5 w-5 text-[#F59E0B]" />
                        ) : (
                          getShortResidentName(finalist.nickname)
                            .slice(0, 2)
                            .toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate text-[15px] font-semibold text-[#FAFAFA]">
                          {finalist.name}
                        </h3>
                        <p className="truncate text-xs text-[#8A8A96]">
                          {finalist.age} anos · {finalist.profession}
                        </p>
                      </div>
                    </div>

                    <p className="text-xs leading-relaxed text-[#B4B4BE]">
                      {finalist.longMemory}
                    </p>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg border border-white/[0.07] bg-[#111114] px-2.5 py-2">
                        <span className="block text-[10px] text-[#8A8A96]">
                          Maior aliado
                        </span>
                        <span className="mt-0.5 block truncate font-medium text-[#10B981]">
                          {stats.topAlly
                            ? `${getShortResidentName(stats.topAlly.nickname)} (${stats.topAllyScore > 0 ? '+' : ''}${stats.topAllyScore})`
                            : '—'}
                        </span>
                      </div>
                      <div className="rounded-lg border border-white/[0.07] bg-[#111114] px-2.5 py-2">
                        <span className="block text-[10px] text-[#8A8A96]">
                          Maior rival
                        </span>
                        <span className="mt-0.5 block truncate font-medium text-[#F43F5E]">
                          {stats.topRival
                            ? `${getShortResidentName(stats.topRival.nickname)} (${stats.topRivalScore > 0 ? '+' : ''}${stats.topRivalScore})`
                            : '—'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs text-[#8A8A96]">
                      <span>Média na casa</span>
                      <span className="font-mono font-medium text-[#FAFAFA] tabular-nums">
                        {stats.avgHouseAffinity >= 0 ? '+' : ''}
                        {stats.avgHouseAffinity}
                      </span>
                    </div>
                  </div>

                  {!champion && (
                    <button
                      type="button"
                      onClick={() => onCrownChampion(finalist.id)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#F59E0B] px-3.5 py-2 text-xs font-semibold text-[#09090B] shadow-[0_0_20px_rgba(245,158,11,0.25)] transition-colors hover:bg-[#FBBF24]"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {crownLabel}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="relative z-20 flex items-center justify-between gap-3 border-t border-white/[0.08] bg-[#0D0D10]/90 px-5 py-3">
          <span className="text-xs text-[#8A8A96]">
            {champion
              ? 'Temporada encerrada com sucesso.'
              : 'Escolha o vencedor para encerrar a temporada.'}
          </span>
          {champion ? (
            <button
              type="button"
              onClick={onNewSeason}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#F59E0B] px-4 py-2 text-xs font-semibold text-[#09090B] transition-colors hover:bg-[#FBBF24]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Nova Temporada
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-white/[0.09] bg-white/[0.05] px-3.5 py-1.5 text-xs font-medium text-[#B4B4BE] transition-colors hover:bg-white/[0.1] hover:text-[#FAFAFA]"
            >
              Decidir depois
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
