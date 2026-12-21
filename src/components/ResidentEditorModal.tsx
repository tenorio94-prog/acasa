import { ChevronDown, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AccessoryType, ResidentState } from '../simulation/types';

interface ResidentEditorModalProps {
  isOpen: boolean;
  residents: ResidentState[];
  initialResidentId: string | null;
  onClose: () => void;
  onSaveResident: (updated: ResidentState) => void;
}

const ACCESSORY_OPTIONS: { value: AccessoryType; label: string }[] = [
  { value: 'glasses', label: 'Óculos' },
  { value: 'beanie', label: 'Gorro' },
  { value: 'cap', label: 'Boné' },
  { value: 'bun', label: 'Coque' },
  { value: 'afro', label: 'Black Power' },
  { value: 'bob', label: 'Corte Chanel' },
  { value: 'spiky', label: 'Cabelo Espetado' },
  { value: 'headband', label: 'Faixa Esportiva' },
  { value: 'headphones', label: 'Fones de Ouvido' },
  { value: 'apron', label: 'Avental' },
];

export function ResidentEditorModal({
  isOpen,
  residents,
  initialResidentId,
  onClose,
  onSaveResident,
}: ResidentEditorModalProps) {
  const [activeId, setActiveId] = useState<string>(
    initialResidentId ?? residents[0]?.id ?? 'carla',
  );
  const [draft, setDraft] = useState<ResidentState | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedFeedback, setSavedFeedback] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const targetId = initialResidentId ?? residents[0]?.id ?? 'carla';
    setActiveId(targetId);
    const found = residents.find((r) => r.id === targetId) ?? residents[0];
    if (found) {
      setDraft({
        ...found,
        appearance: { ...found.appearance },
        affinities: { ...found.affinities },
      });
    }
    setErrorMsg('');
    setSavedFeedback('');
  }, [isOpen, initialResidentId, residents]);

  const handleSelectTab = (id: string) => {
    setActiveId(id);
    const found = residents.find((r) => r.id === id);
    if (found) {
      setDraft({
        ...found,
        appearance: { ...found.appearance },
        affinities: { ...found.affinities },
      });
    }
    setErrorMsg('');
    setSavedFeedback('');
  };

  if (!isOpen || !draft) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.name.trim() || !draft.nickname.trim()) {
      setErrorMsg('Preencha o nome completo e o apelido do morador.');
      return;
    }
    setErrorMsg('');
    onSaveResident({
      ...draft,
      name: draft.name.trim(),
      nickname: draft.nickname.trim(),
      profession: draft.profession.trim() || 'Morador',
    });
    setSavedFeedback(`Alterações salvas para ${draft.nickname.trim()}.`);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Editor de Moradores e Instruções Customizadas"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#09090B]/78 p-4 backdrop-blur-sm"
    >
      <div className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#111113] text-[#FAFAFA] shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] px-6 py-4">
          <div>
            <h2 className="text-[15px] font-semibold tracking-tight text-[#FAFAFA]">
              Editor de Moradores
            </h2>
            <p className="text-xs text-[#71717A]">
              Personalize identidade, segredos, instruções livres e afinidades iniciais
              (aplicado ao vivo).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar editor de moradores"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#71717A] transition-colors hover:bg-[#18181B] hover:text-[#FAFAFA]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body split: Resident list + Form */}
        <div className="flex min-h-0 flex-1">
          {/* Left cast list */}
          <nav
            aria-label="Lista de moradores para edição"
            className="w-52 shrink-0 overflow-y-auto border-r border-white/[0.08] bg-[#0D0D10] p-2.5"
          >
            <div className="space-y-0.5">
              {residents.map((r) => {
                const active = r.id === activeId;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => handleSelectTab(r.id)}
                    className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                      active
                        ? 'bg-[#222226] font-medium text-[#FAFAFA]'
                        : r.eliminated
                          ? 'text-[#52525B] hover:bg-[#18181B]'
                          : 'text-[#A1A1AA] hover:bg-[#18181B] hover:text-[#FAFAFA]'
                    }`}
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{
                        backgroundColor: r.eliminated
                          ? '#52525B'
                          : r.appearance.shirtColor,
                      }}
                    />
                    <span className={`flex-1 truncate ${r.eliminated ? 'line-through' : ''}`}>
                      {r.nickname}
                    </span>
                    {r.eliminated && (
                      <span className="shrink-0 font-mono text-[10px] text-[#71717A]">
                        Fora
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Right Form */}
          <form
            onSubmit={handleSave}
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              {/* Identity Grid */}
              <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#71717A]">Nome completo</span>
                  <input
                    type="text"
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    className="w-full rounded-lg border border-white/[0.08] bg-[#18181B] px-3 py-2 text-[13px] text-[#FAFAFA] focus:border-white/25 focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#71717A]">Apelido (etiqueta 3D)</span>
                  <input
                    type="text"
                    value={draft.nickname}
                    onChange={(e) => setDraft({ ...draft, nickname: e.target.value })}
                    className="w-full rounded-lg border border-white/[0.08] bg-[#18181B] px-3 py-2 text-[13px] text-[#FAFAFA] focus:border-white/25 focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#71717A]">Idade</span>
                  <input
                    type="number"
                    min={18}
                    max={90}
                    value={draft.age}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        age: Math.max(18, Math.min(90, Number(e.target.value) || 25)),
                      })
                    }
                    className="w-full rounded-lg border border-white/[0.08] bg-[#18181B] px-3 py-2 font-mono text-[13px] tabular-nums text-[#FAFAFA] focus:border-white/25 focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#71717A]">Profissão</span>
                  <input
                    type="text"
                    value={draft.profession}
                    onChange={(e) => setDraft({ ...draft, profession: e.target.value })}
                    className="w-full rounded-lg border border-white/[0.08] bg-[#18181B] px-3 py-2 text-[13px] text-[#FAFAFA] focus:border-white/25 focus:outline-none"
                  />
                </label>
              </section>

              {/* Visual / Appearance */}
              <section className="grid grid-cols-2 gap-3.5 border-t border-white/[0.08] pt-4 sm:grid-cols-5">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#71717A]">Roupa</span>
                  <input
                    type="color"
                    value={draft.appearance.shirtColor}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        appearance: { ...draft.appearance, shirtColor: e.target.value },
                      })
                    }
                    className="h-9 w-full cursor-pointer rounded-lg border border-white/[0.08] bg-[#18181B] p-1"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#71717A]">Calça</span>
                  <input
                    type="color"
                    value={draft.appearance.pantsColor}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        appearance: { ...draft.appearance, pantsColor: e.target.value },
                      })
                    }
                    className="h-9 w-full cursor-pointer rounded-lg border border-white/[0.08] bg-[#18181B] p-1"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#71717A]">Pele</span>
                  <input
                    type="color"
                    value={draft.appearance.skinColor}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        appearance: { ...draft.appearance, skinColor: e.target.value },
                      })
                    }
                    className="h-9 w-full cursor-pointer rounded-lg border border-white/[0.08] bg-[#18181B] p-1"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#71717A]">Cabelo</span>
                  <input
                    type="color"
                    value={draft.appearance.hairColor}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        appearance: { ...draft.appearance, hairColor: e.target.value },
                      })
                    }
                    className="h-9 w-full cursor-pointer rounded-lg border border-white/[0.08] bg-[#18181B] p-1"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#71717A]">Acessório / Estilo</span>
                  <div className="relative flex items-center">
                    <select
                      value={draft.appearance.accessory}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          appearance: {
                            ...draft.appearance,
                            accessory: e.target.value as AccessoryType,
                          },
                        })
                      }
                      className="h-9 w-full cursor-pointer appearance-none rounded-lg border border-white/[0.08] bg-[#18181B] bg-none pr-8 pl-2.5 text-xs text-[#FAFAFA] [-moz-appearance:none] [-webkit-appearance:none] focus:border-white/25 focus:outline-none"
                    >
                      {ACCESSORY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-[#71717A]" />
                  </div>
                </label>
              </section>

              {/* Personality & Prompts */}
              <section className="grid grid-cols-1 gap-3.5 border-t border-white/[0.08] pt-4 md:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#71717A]">
                    Personalidade e temperamento
                  </span>
                  <textarea
                    rows={2}
                    value={draft.personality}
                    onChange={(e) => setDraft({ ...draft, personality: e.target.value })}
                    className="w-full rounded-lg border border-white/[0.08] bg-[#18181B] px-3 py-2 text-xs leading-relaxed text-[#FAFAFA] focus:border-white/25 focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#71717A]">
                    Jeito de falar (tom e gírias)
                  </span>
                  <textarea
                    rows={2}
                    value={draft.speakingStyle}
                    onChange={(e) => setDraft({ ...draft, speakingStyle: e.target.value })}
                    className="w-full rounded-lg border border-white/[0.08] bg-[#18181B] px-3 py-2 text-xs leading-relaxed text-[#FAFAFA] focus:border-white/25 focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#71717A]">
                    Objetivo pessoal secreto
                  </span>
                  <textarea
                    rows={2}
                    value={draft.secretGoal}
                    onChange={(e) => setDraft({ ...draft, secretGoal: e.target.value })}
                    className="w-full rounded-lg border border-white/[0.08] bg-[#18181B] px-3 py-2 text-xs leading-relaxed text-[#FAFAFA] focus:border-white/25 focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#71717A]">
                    Segredo, medo ou gatilho de conflito
                  </span>
                  <textarea
                    rows={2}
                    value={draft.secretFear}
                    onChange={(e) => setDraft({ ...draft, secretFear: e.target.value })}
                    className="w-full rounded-lg border border-white/[0.08] bg-[#18181B] px-3 py-2 text-xs leading-relaxed text-[#FAFAFA] focus:border-white/25 focus:outline-none"
                  />
                </label>
              </section>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#71717A]">
                  Instruções customizadas livres (Custom Instructions)
                </span>
                <textarea
                  rows={3}
                  value={draft.customInstructions}
                  onChange={(e) =>
                    setDraft({ ...draft, customInstructions: e.target.value })
                  }
                  placeholder="Ex.: Tente fazer aliança secreta com a Dona Neide e observe quem mexe na geladeira..."
                  className="w-full rounded-lg border border-white/[0.08] bg-[#18181B] px-3 py-2 text-xs leading-relaxed text-[#FAFAFA] placeholder:text-[#71717A] focus:border-white/25 focus:outline-none"
                />
              </label>

              {/* Needs Sliders */}
              <section className="grid grid-cols-1 gap-4 border-t border-white/[0.08] pt-4 sm:grid-cols-3">
                <label className="block space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#A1A1AA]">Energia</span>
                    <span className="font-mono tabular-nums text-[#FAFAFA]">
                      {draft.energy}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={draft.energy}
                    onChange={(e) =>
                      setDraft({ ...draft, energy: Number(e.target.value) })
                    }
                    className="w-full accent-[#FAFAFA]"
                  />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#A1A1AA]">Fome (0=cheio, 100=faminto)</span>
                    <span className="font-mono tabular-nums text-[#FAFAFA]">
                      {draft.hunger}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={draft.hunger}
                    onChange={(e) =>
                      setDraft({ ...draft, hunger: Number(e.target.value) })
                    }
                    className="w-full accent-[#FAFAFA]"
                  />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#A1A1AA]">Humor</span>
                    <span className="font-mono tabular-nums text-[#FAFAFA]">
                      {draft.mood}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={draft.mood}
                    onChange={(e) =>
                      setDraft({ ...draft, mood: Number(e.target.value) })
                    }
                    className="w-full accent-[#FAFAFA]"
                  />
                </label>
              </section>

              {/* Affinities with the other 9 residents */}
              <section className="space-y-2.5 border-t border-white/[0.08] pt-4">
                <h3 className="text-xs font-medium text-[#FAFAFA]">
                  Afinidade com os outros moradores (-100 a +100)
                </h3>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {residents
                    .filter((other) => other.id !== draft.id)
                    .map((other) => {
                      const val = draft.affinities[other.id] ?? 0;
                      return (
                        <label
                          key={other.id}
                          className="rounded-lg border border-white/[0.08] bg-[#18181B] p-2.5"
                        >
                          <div className="mb-1 flex items-center justify-between text-xs">
                            <span className="truncate font-medium text-[#E4E4E7]">
                              {other.nickname}
                            </span>
                            <span
                              className={`font-mono tabular-nums ${
                                val > 0
                                  ? 'text-[#10B981]'
                                  : val < 0
                                    ? 'text-[#F43F5E]'
                                    : 'text-[#71717A]'
                              }`}
                            >
                              {val > 0 ? `+${val}` : val}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={-100}
                            max={100}
                            value={val}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                affinities: {
                                  ...draft.affinities,
                                  [other.id]: Number(e.target.value),
                                },
                              })
                            }
                            className="w-full accent-[#FAFAFA]"
                          />
                        </label>
                      );
                    })}
                </div>
              </section>
            </div>

            {/* Footer Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] bg-[#111113] px-6 py-3">
              <div className="text-xs">
                {errorMsg && <span className="text-[#F43F5E]">{errorMsg}</span>}
                {!errorMsg && savedFeedback && (
                  <span className="text-[#10B981]">{savedFeedback}</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-white/[0.08] bg-[#18181B] px-3.5 py-1.5 text-xs font-medium text-[#A1A1AA] transition-colors hover:bg-[#222226] hover:text-[#FAFAFA]"
                >
                  Fechar
                </button>
                <button
                  type="submit"
                  className="rounded-lg border border-white/10 bg-white/[0.08] px-3.5 py-1.5 text-xs font-medium text-[#FAFAFA] transition-colors hover:bg-white/[0.14]"
                >
                  Salvar Alterações
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
