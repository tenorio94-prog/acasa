import {
  ArrowRight,
  Clapperboard,
  Flame,
  Lock,
  Radio,
  TrendingDown,
  TrendingUp,
  UserX,
  X,
} from 'lucide-react';
import { getShortResidentName } from '../simulation/broadcast';
import { getEliminatedWord } from '../simulation/rules';
import type { DayRecapSummary } from '../simulation/types';

interface DayRecapModalProps {
  recap: DayRecapSummary | null;
  isEndOfDay: boolean;
  onClose: () => void;
}

export function DayRecapModal({
  recap,
  isEndOfDay,
  onClose,
}: DayRecapModalProps) {
  if (!recap) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Edição do Dia ${recap.day}`}
      data-testid="day-recap-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#09090B]/82 p-4 backdrop-blur-md"
    >
      <div className="flex max-h-[88vh] w-full max-w-[600px] flex-col overflow-hidden rounded-2xl border border-white/[0.11] bg-[#111114]/96 text-[#FAFAFA] shadow-[0_24px_72px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.08)]">
        {/* Cinematic Episode Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 font-mono text-[10px] font-semibold tracking-[0.12em] text-[#F59E0B] uppercase">
              <Clapperboard className="h-3.5 w-3.5" />
              <span>Edição do Dia · Episódio {recap.day}</span>
            </div>
            <h2 className="text-lg font-semibold tracking-tight text-[#FAFAFA]">
              {recap.episodeTitle}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar resumo do dia"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#8A8A96] transition-colors hover:bg-white/[0.08] hover:text-[#FAFAFA]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Top 3 Cenas Marcantes */}
          <section className="space-y-2.5">
            <h3 className="font-mono text-[11px] font-medium tracking-wider text-[#8A8A96] uppercase">
              Top {Math.max(1, recap.topScenes.length)} Cenas Marcantes
            </h3>

            {recap.topScenes.length === 0 ? (
              <div className="rounded-xl border border-white/[0.08] bg-[#18181B] px-4 py-4 text-xs text-[#B4B4BE]">
                O dia começou tranquilo — avance alguns turnos para registrar mais cenas marcantes.
              </div>
            ) : (
              <div className="space-y-2">
                {recap.topScenes.map((scene, idx) => {
                  const borderAccent =
                    scene.tone === 'elimination' || scene.tone === 'tension'
                      ? 'border-l-[#F43F5E]'
                      : scene.tone === 'secret'
                        ? 'border-l-[#A855F7]'
                        : 'border-l-[#F59E0B]';
                  const tagColor =
                    scene.tone === 'elimination' || scene.tone === 'tension'
                      ? 'text-[#F43F5E]'
                      : scene.tone === 'secret'
                        ? 'text-[#C084FC]'
                        : 'text-[#F59E0B]';

                  return (
                    <article
                      key={scene.id}
                      className={`rounded-xl border border-white/[0.08] border-l-2 ${borderAccent} bg-[#18181B] px-3.5 py-2.5`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span
                          className={`inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider uppercase ${tagColor}`}
                        >
                          {scene.tone === 'elimination' ? (
                            <UserX className="h-3 w-3" />
                          ) : scene.tone === 'secret' ? (
                            <Lock className="h-3 w-3" />
                          ) : scene.tone === 'tension' ? (
                            <Flame className="h-3 w-3" />
                          ) : (
                            <Radio className="h-3 w-3" />
                          )}
                          <span>
                            #{idx + 1} · {scene.tag}
                          </span>
                        </span>
                        <span className="font-mono text-[11px] text-[#8A8A96] tabular-nums">
                          T{scene.turn}
                        </span>
                      </div>
                      <p className="mt-1 text-[13px] font-semibold text-[#FAFAFA]">
                        {scene.title}
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-[#B4B4BE]">
                        {scene.summary}
                      </p>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Variação no Termômetro */}
          <section className="space-y-2">
            <h3 className="font-mono text-[11px] font-medium tracking-wider text-[#8A8A96] uppercase">
              Variação no Termômetro
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {recap.biggestRiser && (
                <div className="rounded-xl border border-white/[0.08] bg-[#18181B] p-3">
                  <div className="flex items-center justify-between text-[11px] font-medium text-[#8A8A96]">
                    <span className="inline-flex items-center gap-1.5 text-[#10B981]">
                      <TrendingUp className="h-3.5 w-3.5" />
                      Quem mais subiu
                    </span>
                    <span className="font-mono text-[#10B981] tabular-nums">
                      {recap.biggestRiser.delta >= 0
                        ? `+${recap.biggestRiser.delta}`
                        : recap.biggestRiser.delta}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#FAFAFA]">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{
                          backgroundColor:
                            recap.biggestRiser.resident.appearance.shirtColor,
                        }}
                      />
                      {getShortResidentName(recap.biggestRiser.resident.nickname)}
                    </span>
                    <span className="font-mono text-xs text-[#B4B4BE] tabular-nums">
                      média {recap.biggestRiser.current >= 0 ? '+' : ''}
                      {recap.biggestRiser.current}
                    </span>
                  </div>
                </div>
              )}

              {recap.biggestFaller && (
                <div className="rounded-xl border border-white/[0.08] bg-[#18181B] p-3">
                  <div className="flex items-center justify-between text-[11px] font-medium text-[#8A8A96]">
                    <span className="inline-flex items-center gap-1.5 text-[#F43F5E]">
                      <TrendingDown className="h-3.5 w-3.5" />
                      Quem mais caiu
                    </span>
                    <span className="font-mono text-[#F43F5E] tabular-nums">
                      {recap.biggestFaller.delta > 0
                        ? `+${recap.biggestFaller.delta}`
                        : recap.biggestFaller.delta}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#FAFAFA]">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{
                          backgroundColor:
                            recap.biggestFaller.resident.appearance.shirtColor,
                        }}
                      />
                      {getShortResidentName(recap.biggestFaller.resident.nickname)}
                    </span>
                    <span className="font-mono text-xs text-[#B4B4BE] tabular-nums">
                      média {recap.biggestFaller.current >= 0 ? '+' : ''}
                      {recap.biggestFaller.current}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Eliminations of the day if any */}
          {recap.eliminationsToday.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.08] bg-[#18181B] px-3.5 py-2.5 text-xs text-[#B4B4BE]">
              <UserX className="h-3.5 w-3.5 shrink-0 text-[#F43F5E]" />
              <span>
                Deixaram a casa hoje:{' '}
                {recap.eliminationsToday
                  .map(
                    (r) =>
                      `${r.nickname} (${getEliminatedWord(r.gender)} no T${r.eliminatedTurn ?? 1})`,
                  )
                  .join(', ')}
                .
              </span>
            </div>
          )}
        </div>

        {/* Footer CTA */}
        <div className="flex items-center justify-between gap-3 border-t border-white/[0.08] bg-[#0D0D10]/90 px-5 py-3">
          <span className="text-xs text-[#8A8A96]">
            Resumo gerado localmente · 0 chamadas de API
          </span>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#F59E0B] px-4 py-2 text-xs font-semibold text-[#09090B] shadow-[0_0_20px_rgba(245,158,11,0.28)] transition-colors hover:bg-[#FBBF24]"
          >
            <span>{isEndOfDay ? 'Iniciar Próximo Dia' : 'Continuar na Casa'}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
