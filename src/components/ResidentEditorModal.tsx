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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060912]/75 p-4 backdrop-blur-sm"
    >
      <div className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0d1424]/88 text-[#f8f6f0] shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_24px_64px_rgba(0,0,0,0.65)] backdrop-blur-xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div>
            <h2
              className="text-[17px] font-semibold tracking-tight"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Editor de Moradores
            </h2>
            <p className="text-xs text-[#9aa4b8]">
              Personalize identidade, segredos, instruções livres e afinidades iniciais
              (aplicado ao vivo).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar editor de moradores"
            className="rounded-xl border border-white/10 bg-white/5 p-2 text-[#c8d0e0] transition-colors hover:bg-white/12 hover:text-white"
          >
            <X className="h-[18px] w-[18px]" />
          </button>
        </div>

        {/* Body split: Resident list + Form */}
        <div className="flex min-h-0 flex-1">
          {/* Left cast list */}
          <nav
            aria-label="Lista de moradores para edição"
            className="w-56 shrink-0 overflow-y-auto border-r border-white/10 bg-[#080d18]/75 p-3"
          >
            <div className="space-y-1">
              {residents.map((r) => {
                const active = r.id === activeId;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => handleSelectTab(r.id)}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                      active
                        ? 'bg-[#e59a3c] font-semibold text-[#111318]'
                        : r.eliminated
                          ? 'text-[#7c879e] opacity-65 hover:bg-white/6'
                          : 'text-[#d6dbe6] hover:bg-white/6'
                    }`}
                  >
                    <span
                      className="h-3 w-3 shrink-0 rounded-[3px] border border-black/30"
                      style={{
                        backgroundColor: r.eliminated
                          ? '#475569'
                          : r.appearance.shirtColor,
                      }}
                    />
                    <span className={`flex-1 truncate ${r.eliminated ? 'line-through' : ''}`}>
                      {r.nickname}
                    </span>
                    {r.eliminated && (
                      <span className="shrink-0 text-[11px] font-medium opacity-80">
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
              <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#b4bccd]">Nome completo</span>
                  <input
                    type="text"
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    className="w-full rounded-lg border border-white/12 bg-[#0f131a] px-3 py-2 text-sm text-[#f4f2ee] focus:border-[#e59a3c] focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#b4bccd]">Apelido (etiqueta 3D)</span>
                  <input
                    type="text"
                    value={draft.nickname}
                    onChange={(e) => setDraft({ ...draft, nickname: e.target.value })}
                    className="w-full rounded-lg border border-white/12 bg-[#0f131a] px-3 py-2 text-sm text-[#f4f2ee] focus:border-[#e59a3c] focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#b4bccd]">Idade</span>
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
                    className="w-full rounded-lg border border-white/12 bg-[#0f131a] px-3 py-2 text-sm tabular-nums text-[#f4f2ee] focus:border-[#e59a3c] focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#b4bccd]">Profissão</span>
                  <input
                    type="text"
                    value={draft.profession}
                    onChange={(e) => setDraft({ ...draft, profession: e.target.value })}
                    className="w-full rounded-lg border border-white/12 bg-[#0f131a] px-3 py-2 text-sm text-[#f4f2ee] focus:border-[#e59a3c] focus:outline-none"
                  />
                </label>
              </section>

              {/* Visual / Appearance */}
              <section className="grid grid-cols-2 gap-4 border-t border-white/8 pt-4 sm:grid-cols-5">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#b4bccd]">Roupa</span>
                  <input
                    type="color"
                    value={draft.appearance.shirtColor}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        appearance: { ...draft.appearance, shirtColor: e.target.value },
                      })
                    }
                    className="h-9 w-full cursor-pointer rounded border border-white/12 bg-[#0f131a] p-1"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#b4bccd]">Calça</span>
                  <input
                    type="color"
                    value={draft.appearance.pantsColor}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        appearance: { ...draft.appearance, pantsColor: e.target.value },
                      })
                    }
                    className="h-9 w-full cursor-pointer rounded border border-white/12 bg-[#0f131a] p-1"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#b4bccd]">Pele</span>
                  <input
                    type="color"
                    value={draft.appearance.skinColor}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        appearance: { ...draft.appearance, skinColor: e.target.value },
                      })
                    }
                    className="h-9 w-full cursor-pointer rounded border border-white/12 bg-[#0f131a] p-1"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#b4bccd]">Cabelo</span>
                  <input
                    type="color"
                    value={draft.appearance.hairColor}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        appearance: { ...draft.appearance, hairColor: e.target.value },
                      })
                    }
                    className="h-9 w-full cursor-pointer rounded border border-white/12 bg-[#0f131a] p-1"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#b4bccd]">Acessório / Estilo</span>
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
                      className="h-9 w-full cursor-pointer appearance-none rounded-lg border border-white/12 bg-[#0f131a] bg-none pr-8 pl-2.5 text-xs text-[#f4f2ee] [-moz-appearance:none] [-webkit-appearance:none] focus:border-[#e59a3c] focus:outline-none"
                    >
                      {ACCESSORY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2.5 h-4 w-4 text-[#9aa4b8]" />
                  </div>
                </label>
              </section>

              {/* Personality & Prompts */}
              <section className="grid grid-cols-1 gap-4 border-t border-white/8 pt-4 md:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#b4bccd]">
                    Personalidade e temperamento
                  </span>
                  <textarea
                    rows={2}
                    value={draft.personality}
                    onChange={(e) => setDraft({ ...draft, personality: e.target.value })}
                    className="w-full rounded-lg border border-white/12 bg-[#0f131a] px-3 py-2 text-xs leading-relaxed text-[#f4f2ee] focus:border-[#e59a3c] focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#b4bccd]">
                    Jeito de falar (tom e gírias)
                  </span>
                  <textarea
                    rows={2}
                    value={draft.speakingStyle}
                    onChange={(e) => setDraft({ ...draft, speakingStyle: e.target.value })}
                    className="w-full rounded-lg border border-white/12 bg-[#0f131a] px-3 py-2 text-xs leading-relaxed text-[#f4f2ee] focus:border-[#e59a3c] focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#b4bccd]">
                    Objetivo pessoal secreto
                  </span>
                  <textarea
                    rows={2}
                    value={draft.secretGoal}
                    onChange={(e) => setDraft({ ...draft, secretGoal: e.target.value })}
                    className="w-full rounded-lg border border-white/12 bg-[#0f131a] px-3 py-2 text-xs leading-relaxed text-[#f4f2ee] focus:border-[#e59a3c] focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#b4bccd]">
                    Segredo, medo ou gatilho de conflito
                  </span>
                  <textarea
                    rows={2}
                    value={draft.secretFear}
                    onChange={(e) => setDraft({ ...draft, secretFear: e.target.value })}
                    className="w-full rounded-lg border border-white/12 bg-[#0f131a] px-3 py-2 text-xs leading-relaxed text-[#f4f2ee] focus:border-[#e59a3c] focus:outline-none"
                  />
                </label>
              </section>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#b4bccd]">
                  Instruções customizadas livres (Custom Instructions)
                </span>
                <textarea
                  rows={3}
                  value={draft.customInstructions}
                  onChange={(e) =>
                    setDraft({ ...draft, customInstructions: e.target.value })
                  }
                  placeholder="Ex.: Tente fazer aliança secreta com a Dona Neide e observe quem mexe na geladeira..."
                  className="w-full rounded-lg border border-white/12 bg-[#0f131a] px-3 py-2 text-xs leading-relaxed text-[#f4f2ee] focus:border-[#e59a3c] focus:outline-none"
                />
              </label>

              {/* Needs Sliders */}
              <section className="grid grid-cols-1 gap-4 border-t border-white/8 pt-4 sm:grid-cols-3">
                <label className="block space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#b4bccd]">Energia</span>
                    <span className="font-mono tabular-nums text-[#f4f2ee]">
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
                    className="w-full accent-[#e59a3c]"
                  />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#b4bccd]">Fome (0=cheio, 100=faminto)</span>
                    <span className="font-mono tabular-nums text-[#f4f2ee]">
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
                    className="w-full accent-[#e59a3c]"
                  />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#b4bccd]">Humor</span>
                    <span className="font-mono tabular-nums text-[#f4f2ee]">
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
                    className="w-full accent-[#e59a3c]"
                  />
                </label>
              </section>

              {/* Affinities with the other 9 residents */}
              <section className="space-y-3 border-t border-white/8 pt-4">
                <h3 className="text-xs font-semibold text-[#d6dbe6]">
                  Afinidade com os outros moradores (-100 a +100)
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {residents
                    .filter((other) => other.id !== draft.id)
                    .map((other) => {
                      const val = draft.affinities[other.id] ?? 0;
                      return (
                        <label
                          key={other.id}
                          className="rounded-lg border border-white/8 bg-[#10141c] p-2.5"
                        >
                          <div className="mb-1 flex items-center justify-between text-xs">
                            <span className="truncate font-medium text-[#e4e8f0]">
                              {other.nickname}
                            </span>
                            <span
                              className={`font-mono tabular-nums ${
                                val > 0
                                  ? 'text-emerald-400'
                                  : val < 0
                                    ? 'text-rose-400'
                                    : 'text-[#8c95a8]'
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
                            className="w-full accent-[#e59a3c]"
                          />
                        </label>
                      );
                    })}
                </div>
              </section>
            </div>

            {/* Footer Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#080d18]/75 px-6 py-3.5">
              <div className="text-xs">
                {errorMsg && <span className="text-rose-400">{errorMsg}</span>}
                {!errorMsg && savedFeedback && (
                  <span className="text-emerald-400">{savedFeedback}</span>
                )}
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-white/12 bg-white/5 px-4 py-2 text-xs font-medium text-[#d6dbe6] transition-colors hover:bg-white/10"
                >
                  Fechar
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#f59e0b] px-4 py-2 text-xs font-semibold text-[#0b101d] transition-colors hover:bg-[#fbbf24]"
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
