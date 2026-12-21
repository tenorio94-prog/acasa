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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#09090B]/78 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-white/10 bg-[#111113] text-[#FAFAFA] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#18181B] text-[#FAFAFA]">
              <Mic className="h-4 w-4 text-[#A1A1AA]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: resident.appearance.shirtColor }}
                />
                <h2 className="truncate text-[15px] font-semibold tracking-tight text-[#FAFAFA]">
                  Confessionário · {resident.nickname}
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-[#71717A]">
                Humor atual: {getResidentMoodWord(resident.mood)} · Sala do Aviso
                (ninguém lá fora escuta)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar confessionário"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#71717A] transition-colors hover:bg-[#18181B] hover:text-[#FAFAFA]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 p-5">
          {/* Quick 1-click questions */}
          <div className="space-y-2">
            <p className="text-[11px] font-medium text-[#71717A]">
              Perguntas rápidas (1 clique)
            </p>
            <div className="flex flex-col gap-1.5">
              {QUICK_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={loading}
                  onClick={() => void ask(q)}
                  className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#18181B] px-3.5 py-2.5 text-left text-[13px] font-medium text-[#FAFAFA] transition-colors hover:bg-[#222226] disabled:opacity-45"
                >
                  <span>“{q}”</span>
                  <Send className="h-3.5 w-3.5 shrink-0 text-[#71717A]" />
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
            className="space-y-2 border-t border-white/[0.08] pt-4"
          >
            <label
              htmlFor="confessional-input"
              className="block text-[11px] font-medium text-[#71717A]"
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
                className="min-w-0 flex-1 rounded-lg border border-white/[0.08] bg-[#18181B] px-3 py-2 text-[13px] text-[#FAFAFA] placeholder:text-[#71717A] focus:border-white/25 focus:outline-none"
              />
              <button
                type="submit"
                disabled={loading || !customQuestion.trim()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.08] px-3.5 py-2 text-xs font-medium text-[#FAFAFA] transition-colors hover:bg-white/[0.14] disabled:opacity-45 whitespace-nowrap"
              >
                {loading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Perguntar
              </button>
            </div>
          </form>

          {/* Loading state */}
          {loading && (
            <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-[#18181B] px-3.5 py-2.5 text-xs text-[#A1A1AA]">
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#F59E0B]" />
              <span>
                {resident.nickname} fechou a porta da Sala do Aviso e está respondendo...
              </span>
            </div>
          )}

          {/* Error state */}
          {errorMsg && (
            <div className="rounded-xl border border-white/[0.08] border-l-2 border-l-[#F43F5E] bg-[#18181B] px-3.5 py-2.5 text-xs text-[#F43F5E]">
              {errorMsg}
            </div>
          )}

          {/* Answer Card */}
          {lastExchange && !loading && (
            <div
              data-testid="confessional-answer-card"
              className="space-y-2.5 rounded-xl border border-white/[0.08] border-l-2 border-l-[#F59E0B] bg-[#18181B] p-4"
            >
              <p className="text-xs font-medium text-[#A1A1AA]">
                Pergunta: “{lastExchange.question}”
              </p>
              <p className="text-[14px] leading-relaxed text-[#FAFAFA]">
                “{lastExchange.answer}”
              </p>
              {lastExchange.thought && (
                <div className="flex items-start gap-2 rounded-lg border border-white/[0.06] bg-[#111113] px-3 py-2 text-xs leading-relaxed text-[#A1A1AA]">
                  <Eye className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#71717A]" />
                  <span>{lastExchange.thought}</span>
                </div>
              )}
              <div className="flex items-center justify-between pt-1 text-xs text-[#71717A]">
                <span>
                  Salvo no Feed como <strong className="font-medium text-[#FAFAFA]">CONFESSIONÁRIO</strong>
                  {isOfflineMode ? ' (Offline)' : ''}
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  className="font-medium text-[#FAFAFA] hover:underline"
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
