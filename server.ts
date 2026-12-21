import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_MODELS = new Set([
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-helium',
]);

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const DECISION_ITEM_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string', description: 'ID exato do morador.' },
    acao: {
      type: 'string',
      enum: ['andar', 'falar', 'interagir', 'dormir', 'comer', 'sussurrar'],
      description: 'Ação escolhida pelo morador neste momento.',
    },
    destino: {
      type: 'object',
      properties: {
        x: { type: 'integer', description: 'Coordenada X entre 1 e 20.' },
        z: { type: 'integer', description: 'Coordenada Z entre 1 e 14.' },
      },
      required: ['x', 'z'],
    },
    fala: {
      type: 'string',
      description:
        'Fala curta em português do Brasil ouvida por quem está perto (ou string vazia se em silêncio). Máximo 140 caracteres.',
    },
    pensamento_interno: {
      type: 'string',
      description:
        'Pensamento privado e honesto da pessoa, nunca ouvido pelos outros moradores. Máximo 160 caracteres.',
    },
    alvo_id: {
      type: 'string',
      nullable: true,
      description: 'ID de outro morador com quem interage/fala, ou null.',
    },
    delta_afinidade: {
      type: 'integer',
      description: 'Variação de afinidade com alvo_id entre -15 e +15 (0 se sem alvo).',
    },
    resumo_memoria: {
      type: 'string',
      description: 'Resumo curto atualizado da memória de longo prazo desta pessoa.',
    },
  },
  required: [
    'id',
    'acao',
    'destino',
    'fala',
    'pensamento_interno',
    'alvo_id',
    'delta_afinidade',
    'resumo_memoria',
  ],
};

const SYSTEM_INSTRUCTION = `Você escreve as decisões, falas e pensamentos internos de 10 pessoas reais confinadas voluntariamente em uma casa fechada no Brasil após um acordo misterioso. A porta externa só abre quando o alto-falante da Sala do Aviso anunciar o fim da temporada.

REGRAS ABSOLUTAS DE IMERSÃO:
1. Nenhum morador sabe que está em um jogo, simulação, experimento, programa de computador ou que é uma IA.
2. É ESTRITAMENTE PROIBIDO usar palavras como "IA", "prompt", "turno", "simulação", "modelo", "sistema", "NPC", "jogo", "código" ou "algoritmo" em qualquer fala, pensamento ou resumo de memória.
3. Escreva exclusivamente em português do Brasil natural, respeitando o jeito de falar, sotaque/bordões e personalidade de cada morador.

ANTI-TELEPATIA RIGOROSA (CRÍTICO):
4. No JSON de cada morador, existem dois blocos separados:
   - "fatos_visiveis_ao_morador": o ÚNICO conjunto de fatos externos que esta pessoa viu, ouviu ou lembra.
   - "segredo_privado_somente_dele": pensamentos, segredos, objetivos e gatilhos EXCLUSIVOS desta pessoa.
5. É ESTRITAMENTE PROIBIDO que um morador adivinhe, cite, suspeite com exatidão ou reaja ao "segredo_privado_somente_dele" de OUTRO morador, a menos que o outro tenha falado isso explicitamente em voz alta ou sussurrado para ele (e isso apareça na "memoria_recente" ou em "pessoas_visiveis_ou_audiveis"). NUNCA vaze segredos entre personagens!

FOCO NARRATIVO, ANTI-REPETIÇÃO E CIRCULAÇÃO ORGÂNICA:
6. ANTI-REPETIÇÃO E COOLDOWN DE CONFLITO OBRIGATÓRIOS: Cada morador recebe "falas_ja_ditas_proibido_repetir" e "conflitos_saturados_mude_assunto". É ESTRITAMENTE PROIBIDO repetir a mesma acusação (como falar de mala ou biscoito de novo), metáfora ou bordão já dito antes! Se um conflito com outra pessoa aparecer em "conflitos_saturados_mude_assunto" (2+ momentos seguidos), o morador DEVE mudar de tática, encerrar/resolver aquele assunto ou mudar de alvo/conversa imediatamente.
7. CIRCULAÇÃO ENTRE CÔMODOS: Observe "turnos_seguidos_no_mesmo_comodo", "trancado_no_comodo" e "incentivo_circulacao". Se "trancado_no_comodo" estiver preenchido, o morador NÃO PODE sair daquele cômodo e deve reagir/confrontar quem está trancado com ele. Caso contrário, após 2 ou mais momentos no mesmo cômodo, mova-se para OUTRO cômodo e interaja com pessoas diferentes.
8. NÃO faça todos os moradores falarem de cama e geladeira ao mesmo tempo!
   - Comida e camas só devem entrar em pauta quando a necessidade apertar (fome > 60, energia < 45, estoque crítico <= 5 ou período Noite) — ou para Seu Arnaldo, que naturalmente audita a cozinha.
   - Nos demais momentos, priorize os arcos pessoais, suspeitas, vazamentos recentes no alto-falante, eliminações e relações cruzadas de cada morador.
9. Use "sussurrar" quando um morador quiser confidenciar um segredo, fazer pacto ou fofocar com uma pessoa específica por perto.
10. A casa tem um grid lógico de x: 1..20 e z: 1..14:
   - Quarto A (4 camas): x 1..5, z 1..5 (camas em (2,2), (4,2), (2,5))
   - Quarto B (4 camas): x 7..11, z 1..5 (camas em (8,2), (10,2), (8,5))
   - Banheiro: x 13..15, z 1..5
   - Sala do Aviso (telefone/alto-falante): x 17..20, z 1..5 (pedestal em (18,2))
   - Corredor: x 1..15, z 7
   - Cozinha/Copa: x 1..7, z 8..14 (geladeira em (2,9), fogão em (2,12), mesa em (4,10)/(5,10))
   - Sala de Estar: x 8..14, z 8..14 (sofá em (11,11), TV em (9,11))
   - Quintal/Piscina: x 15..20, z 7..14 (espreguiçadeiras em (16,12)/(17,13))`;

const CONFESSIONAL_SCHEMA = {
  type: 'object',
  properties: {
    resposta: {
      type: 'string',
      description:
        'Resposta sincera e reservada do morador no confessionário em português do Brasil natural. Máximo 220 caracteres.',
    },
    pensamento_interno: {
      type: 'string',
      description:
        'Pensamento íntimo após responder no confessionário. Máximo 160 caracteres.',
    },
  },
  required: ['resposta', 'pensamento_interno'],
};

const CONFESSIONAL_SYSTEM_INSTRUCTION = `Você interpreta um morador real falando a sós no Confessionário (Sala do Aviso) de uma casa fechada no Brasil. Nenhum outro morador consegue ouvir o que é dito aqui dentro.

REGRAS ABSOLUTAS:
1. O morador é uma pessoa real — NUNCA sabe que está em um jogo, simulação, teste ou que é uma IA.
2. É ESTRITAMENTE PROIBIDO usar palavras como "IA", "prompt", "turno", "simulação", "modelo", "sistema", "NPC", "jogo", "código" ou "algoritmo".
3. Fale em português do Brasil natural, no tom e gírias exatos desse morador, sendo muito mais sincero, estratégico ou vulnerável do que lá fora na sala.
4. Respeite anti-telepatia: ele só comenta o que realmente viu, ouviu ou suspeita, além dos próprios segredos e medos.`;

const VOTE_SCHEMA = {
  type: 'object',
  properties: {
    votos: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          votante_id: { type: 'string', description: 'ID exato do morador que está votando.' },
          alvo_id: { type: 'string', description: 'ID exato de OUTRO morador ativo escolhido para sair.' },
          justificativa: {
            type: 'string',
            description: '1 frase curta e natural (máx 125 caracteres) explicando o voto baseada em afinidades, memórias e vazamentos.',
          },
        },
        required: ['votante_id', 'alvo_id', 'justificativa'],
      },
    },
    despedidas: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'ID do morador votado.' },
          frase_despedida: {
            type: 'string',
            description: 'Frase final marcante e curta de despedida caso este morador seja eliminado (máx 150 caracteres).',
          },
        },
        required: ['id', 'frase_despedida'],
      },
    },
  },
  required: ['votos', 'despedidas'],
};

const VOTE_SYSTEM_INSTRUCTION = `Você conduz uma votação secreta real de eliminação entre pessoas confinadas em uma casa fechada no Brasil. Cada morador ativo vota secretamente em OUTRO morador ativo para deixar a casa imediatamente.

REGRAS ABSOLUTAS:
1. Nenhum morador sabe que é uma IA ou que está em um jogo/simulação. É ESTRITAMENTE PROIBIDO usar palavras como "IA", "prompt", "turno", "simulação", "modelo", "sistema", "NPC", "jogo", "código" ou "algoritmo".
2. Cada votante só pode escolher outro morador ATIVO (nunca votar em si mesmo) e deve basear o voto nas próprias afinidades, memórias recentes, brigas e vazamentos reais no alto-falante.
3. Escreva justificativas curtas, humanas e afiadas em português do Brasil natural (máx 125 caracteres), respeitando o jeito de falar de cada personagem.
4. Em "despedidas", escreva uma frase final dramática e curta para cada morador que recebeu voto, no caso de ele ser o eliminado.`;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRateLimitError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { status?: number; code?: number; message?: string };
  if (e.status === 429 || e.code === 429) return true;
  return /429|RESOURCE_EXHAUSTED|quota|rate limit/i.test(String(e.message ?? ''));
}

async function callGeminiWithBackoff(
  ai: GoogleGenAI,
  model: string,
  input: string,
  schema: Record<string, unknown>,
  maxRetries = 2,
  systemInstruction = SYSTEM_INSTRUCTION,
) {
  let attempt = 0;
  let lastError: unknown;

  while (attempt <= maxRetries) {
    try {
      const interaction = await ai.interactions.create({
        model,
        input,
        system_instruction: systemInstruction,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
      });
      const text = interaction.output_text?.trim();
      if (!text) {
        throw new Error('Resposta vazia recebida do modelo.');
      }
      return JSON.parse(text);
    } catch (err) {
      lastError = err;
      if (isRateLimitError(err) && attempt < maxRetries) {
        const backoffMs = 1200 * Math.pow(2, attempt);
        await sleep(backoffMs);
        attempt += 1;
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      hasApiKey: Boolean(
        process.env.GEMINI_API_KEY &&
          process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY',
      ),
    });
  });

  app.post('/api/simulate/turn', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Chave Gemini não configurada no servidor.',
        code: 'MISSING_API_KEY',
      });
      return;
    }

    const { mode, model: rawModel, residents, houseSummary } = req.body ?? {};
    const model = ALLOWED_MODELS.has(rawModel)
      ? rawModel
      : 'gemini-3.5-flash-lite';

    if (!Array.isArray(residents) || residents.length === 0) {
      res.status(400).json({ error: 'Lista de moradores inválida.' });
      return;
    }

    try {
      if (mode === 'single' && residents.length === 1) {
        const prompt = `Situação geral da casa:\n${JSON.stringify(houseSummary)}\n\nBloco isolado do morador (respeite a separação entre fatos_visiveis_ao_morador e segredo_privado_somente_dele):\n${JSON.stringify(residents[0])}\n\nRetorne APENAS o objeto JSON com a decisão deste morador.`;
        const result = await callGeminiWithBackoff(
          ai,
          model,
          prompt,
          DECISION_ITEM_SCHEMA,
        );
        res.json({ decisions: [result], apiCalls: 1, model });
        return;
      }

      // Batch mode: all residents in a single structured call with strict anti-telepathy framing
      const batchSchema = {
        type: 'object',
        properties: {
          decisoes: {
            type: 'array',
            items: DECISION_ITEM_SCHEMA,
          },
        },
        required: ['decisoes'],
      };

      const prompt = `Situação geral da casa:\n${JSON.stringify(houseSummary)}\n\nMoradores (ATENÇÃO ANTI-TELEPATIA: cada pessoa SÓ conhece o próprio "fatos_visiveis_ao_morador" e o próprio "segredo_privado_somente_dele". NUNCA deixe um morador adivinhar o "segredo_privado_somente_dele" de outro morador!):\n${JSON.stringify(residents)}\n\nRetorne um JSON com "decisoes" contendo exatamente 1 decisão para cada um dos ${residents.length} moradores listados.`;

      const parsed = await callGeminiWithBackoff(ai, model, prompt, batchSchema);
      const decisions = Array.isArray(parsed?.decisoes)
        ? parsed.decisoes
        : Array.isArray(parsed)
          ? parsed
          : [];

      res.json({ decisions, apiCalls: 1, model });
    } catch (err: unknown) {
      const rateLimited = isRateLimitError(err);
      const status = rateLimited ? 429 : 500;
      const message =
        err instanceof Error ? err.message : 'Erro ao consultar o modelo.';
      res.status(status).json({
        error: rateLimited
          ? 'Limite de cota atingido (429). Aguarde alguns segundos ou use o botão Continuar turno.'
          : message,
        code: rateLimited ? 'RATE_LIMITED' : 'UPSTREAM_ERROR',
      });
    }
  });

  app.post('/api/simulate/confessional', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Chave Gemini não configurada no servidor.',
        code: 'MISSING_API_KEY',
      });
      return;
    }

    const { model: rawModel, resident, question, houseSummary } = req.body ?? {};
    const model = ALLOWED_MODELS.has(rawModel)
      ? rawModel
      : 'gemini-3.5-flash-lite';

    if (!resident || typeof question !== 'string' || !question.trim()) {
      res.status(400).json({ error: 'Dados inválidos para o confessionário.' });
      return;
    }

    try {
      const prompt = `Situação geral da casa:\n${JSON.stringify(houseSummary)}\n\nPerfil e memórias isoladas do morador no Confessionário:\n${JSON.stringify(resident)}\n\nPergunta feita no Confessionário (ninguém lá fora está ouvindo):\n"${question.trim()}"\n\nRetorne APENAS o JSON com "resposta" e "pensamento_interno".`;

      const parsed = await callGeminiWithBackoff(
        ai,
        model,
        prompt,
        CONFESSIONAL_SCHEMA,
        2,
        CONFESSIONAL_SYSTEM_INSTRUCTION,
      );

      res.json({
        resposta: String(parsed?.resposta ?? ''),
        pensamento_interno: String(parsed?.pensamento_interno ?? ''),
        apiCalls: 1,
        model,
      });
    } catch (err: unknown) {
      const rateLimited = isRateLimitError(err);
      const status = rateLimited ? 429 : 500;
      const message =
        err instanceof Error ? err.message : 'Erro ao consultar o confessionário.';
      res.status(status).json({
        error: rateLimited
          ? 'Limite de cota atingido (429). Tente novamente em alguns segundos.'
          : message,
        code: rateLimited ? 'RATE_LIMITED' : 'UPSTREAM_ERROR',
      });
    }
  });

  app.post('/api/simulate/vote', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Chave Gemini não configurada no servidor.',
        code: 'MISSING_API_KEY',
      });
      return;
    }

    const { model: rawModel, residents, houseSummary } = req.body ?? {};
    const model = ALLOWED_MODELS.has(rawModel)
      ? rawModel
      : 'gemini-3.5-flash-lite';

    if (!Array.isArray(residents) || residents.length < 2) {
      res.status(400).json({ error: 'É preciso pelo menos 2 moradores ativos para votar.' });
      return;
    }

    try {
      const prompt = `Situação geral da casa no momento da votação secreta:\n${JSON.stringify(houseSummary)}\n\nMoradores ATIVOS elegíveis para votar e receber votos (respeite anti-telepatia: cada votante só decide com base nas próprias memórias, vazamentos e afinidades):\n${JSON.stringify(residents)}\n\nRetorne o JSON com exatamente ${residents.length} votos em "votos" (1 por morador ativo, sem votar em si mesmo) e "despedidas" para os moradores mais votados.`;

      const parsed = await callGeminiWithBackoff(
        ai,
        model,
        prompt,
        VOTE_SCHEMA,
        2,
        VOTE_SYSTEM_INSTRUCTION,
      );

      res.json({
        votos: Array.isArray(parsed?.votos) ? parsed.votos : [],
        despedidas: Array.isArray(parsed?.despedidas) ? parsed.despedidas : [],
        apiCalls: 1,
        model,
      });
    } catch (err: unknown) {
      const rateLimited = isRateLimitError(err);
      const status = rateLimited ? 429 : 500;
      const message =
        err instanceof Error ? err.message : 'Erro ao apurar a votação secreta.';
      res.status(status).json({
        error: rateLimited
          ? 'Limite de cota atingido (429). Aguarde alguns segundos ou tente novamente.'
          : message,
        code: rateLimited ? 'RATE_LIMITED' : 'UPSTREAM_ERROR',
      });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`A Casa server listening on http://localhost:${PORT}`);
  });
}

startServer();
