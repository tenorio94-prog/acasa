import { Eye, Loader2, Mic, Send, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ResidentState } from '../simulation/types';
import { getResidentMoodWord } from './ResidentMesh';

interface ConfessionalModalProps {
  isOpen: boolean;
  resident: ResidentState | null;
  isOfflineMode: boolean;
  onClose: () => void;
  onSubmitQuestion: (
    resident: ResidentState,
    question: string,
  ) => Promise<{ answer: string; thought: string }>;
}

const QUICK_QUESTIONS = [
  'Quem é mais falso aqui?',
  'O que você está escondendo?',
  'Em quem você confia?',
];

export function ConfessionalModal({
  isOpen,
  resident,
  isOfflineMode,
  onClose,
  onSubmitQuestion,
}: ConfessionalModalProps) {
  const [customQuestion, setCustomQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastExchange, setLastExchange] = useState<{
    question: string;
    answer: string;
    thought: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setCustomQuestion('');
    setErrorMsg('');
    setLastExchange(null);
  }, [isOpen, resident?.id]);

  if (!isOpen || !resident) return null;

  const ask = async (questionText: string) => {
    const clean = questionText.trim();
    if (!clean || loading) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const result = await onSubmitQuestion(resident, clean);
      setLastExchange({
        question: clean,
        answer: result.answer,
        thought: result.thought,
      });
      setCustomQuestion('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível ouvir a resposta agora.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Confessionário com ${resident.name}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060912]/75 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-amber-400/25 bg-[#0d1424]/92 text-[#f8f6f0] shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_24px_64px_rgba(0,0,0,0.65)] backdrop-blur-xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-amber-500/[0.06] px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-amber-300">
              <Mic className="h-[18px] w-[18px]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className="h-3 w-3 shrink-0 rounded-full ring-2 ring-white/20"
                  style={{ backgroundColor: resident.appearance.shirtColor }}
                />
                <h2
                  className="truncate text-[17px] font-semibold text-[#f8f6f0]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Confessionário · {resident.nickname}
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-[#b2bdd1]">
                Humor atual: {getResidentMoodWord(resident.mood)} · Sala do Aviso
                (ninguém lá fora escuta)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar confessionário"
            className="rounded-xl border border-white/10 bg-white/5 p-2 text-[#c8d0e0] transition-colors hover:bg-white/12 hover:text-white"
          >
            <X className="h-[18px] w-[18px]" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 p-5">
          {/* Quick 1-click questions */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#9aa4b8]">
              Perguntas rápidas (1 clique)
            </p>
            <div className="flex flex-col gap-2">
              {QUICK_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={loading}
                  onClick={() => void ask(q)}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-left text-sm font-medium text-[#edf1f8] transition-colors hover:border-amber-400/45 hover:bg-amber-500/10 disabled:opacity-50"
                >
                  <span>“{q}”</span>
                  <Send className="h-4 w-4 shrink-0 text-amber-300/80" />
                </button>
              ))}
            </div>
          </div>

          {/* Custom free question */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void ask(customQuestion);
            }}
            className="space-y-2 border-t border-white/10 pt-4"
          >
            <label
              htmlFor="confessional-input"
              className="block text-xs font-medium text-[#9aa4b8]"
            >
              Ou faça uma pergunta livre
            </label>
            <div className="flex gap-2">
              <input
                id="confessional-input"
                type="text"
                value={customQuestion}
                onChange={(e) => setCustomQuestion(e.target.value)}
                disabled={loading}
                placeholder={`Pergunte algo direto para ${resident.nickname}...`}
                className="min-w-0 flex-1 rounded-xl border border-white/12 bg-[#080d18]/90 px-3.5 py-2.5 text-sm text-[#f8f6f0] placeholder:text-[#6e7991] focus:border-amber-400/60 focus:outline-none"
              />
              <button
                type="submit"
                disabled={loading || !customQuestion.trim()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#f59e0b] px-4 py-2.5 text-xs font-semibold text-[#0b101d] transition-colors hover:bg-[#fbbf24] disabled:opacity-50 whitespace-nowrap"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Perguntar
              </button>
            </div>
          </form>

          {/* Loading state */}
          {loading && (
            <div className="flex items-center gap-2.5 rounded-xl border border-amber-400/25 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-amber-300" />
              <span>
                {resident.nickname} fechou a porta da Sala do Aviso e está respondendo...
              </span>
            </div>
          )}

          {/* Error state */}
          {errorMsg && (
            <div className="rounded-xl border border-rose-400/35 bg-rose-950/40 px-4 py-3 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          {/* Answer Card */}
          {lastExchange && !loading && (
            <div
              data-testid="confessional-answer-card"
              className="space-y-3 rounded-2xl border border-amber-400/35 bg-gradient-to-b from-amber-500/12 to-[#10182b]/90 p-4"
            >
              <p className="text-xs font-medium text-amber-300">
                Pergunta: “{lastExchange.question}”
              </p>
              <p className="text-sm leading-relaxed text-[#f8f6f0]">
                “{lastExchange.answer}”
              </p>
              {lastExchange.thought && (
                <div className="flex items-start gap-2 rounded-xl border border-white/8 bg-[#080d18]/70 px-3 py-2 text-xs leading-relaxed text-[#b2bdd1]">
                  <Eye className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <span>{lastExchange.thought}</span>
                </div>
              )}
              <div className="flex items-center justify-between pt-1 text-xs text-[#9aa4b8]">
                <span>
                  Salvo no Feed como card <strong className="text-amber-300">CONFESSIONÁRIO</strong>
                  {isOfflineMode ? ' (Offline)' : ''}
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  className="font-semibold text-amber-300 hover:text-amber-200"
                >
                  Ver no Feed
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
