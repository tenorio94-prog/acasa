import type { ResidentGender } from '../simulation/types';

interface VoiceProfile {
  pitch: number;
  rate: number;
}

const RESIDENT_VOICE_PROFILES: Record<string, VoiceProfile> = {
  carla: { pitch: 1.06, rate: 1.08 },
  tico: { pitch: 1.02, rate: 1.06 },
  neide: { pitch: 0.94, rate: 0.96 },
  bruno: { pitch: 0.86, rate: 1.08 },
  marina: { pitch: 1.12, rate: 1.02 },
  rafa: { pitch: 0.96, rate: 1.05 },
  julia: { pitch: 1.2, rate: 1.1 },
  arnaldo: { pitch: 0.82, rate: 0.95 },
  bia: { pitch: 1.18, rate: 1.12 },
  diego: { pitch: 0.9, rate: 1.0 },
};

const FEMALE_VOICE_HINTS =
  /maria|luciana|francisca|vitoria|vit[óo]ria|fernanda|camila|raquel|thalita|hel[oó]isa|female|mulher|google portugu[eê]s/i;
const MALE_VOICE_HINTS =
  /daniel|felipe|ricardo|antonio|ant[ôo]nio|fabio|f[áa]bio|humberto|male|homem/i;

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

function pickBrazilianVoice(gender?: ResidentGender): SpeechSynthesisVoice | null {
  if (!isSpeechSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  const ptBrVoices = voices.filter((v) =>
    v.lang.toLowerCase().replace('_', '-').startsWith('pt-br'),
  );
  const ptVoices =
    ptBrVoices.length > 0
      ? ptBrVoices
      : voices.filter((v) => v.lang.toLowerCase().startsWith('pt'));

  if (ptVoices.length === 0) return null;

  if (gender === 'f') {
    const match = ptVoices.find((v) => FEMALE_VOICE_HINTS.test(v.name));
    if (match) return match;
  } else if (gender === 'm') {
    const match = ptVoices.find((v) => MALE_VOICE_HINTS.test(v.name));
    if (match) return match;
  }

  return ptVoices[0];
}

export function stopSpeaking(): void {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore browser speech synthesis cancellation quirks
  }
}

export function speakLine(
  text: string,
  residentId?: string | null,
  gender?: ResidentGender,
): void {
  if (!isSpeechSupported()) return;
  const clean = text.replace(/[“”"]/g, '').trim();
  if (!clean) return;

  try {
    window.speechSynthesis.cancel();
    const utterance = new window.SpeechSynthesisUtterance(clean);
    utterance.lang = 'pt-BR';

    const profile = residentId
      ? RESIDENT_VOICE_PROFILES[residentId] ?? {
          pitch: gender === 'f' ? 1.1 : 0.94,
          rate: 1.03,
        }
      : { pitch: 0.88, rate: 1.0 };

    utterance.pitch = profile.pitch;
    utterance.rate = profile.rate;
    utterance.volume = 0.92;

    const voice = pickBrazilianVoice(gender);
    if (voice) {
      utterance.voice = voice;
    }

    window.speechSynthesis.speak(utterance);
  } catch {
    // Gracefully ignore synthesis errors in restricted environments
  }
}
