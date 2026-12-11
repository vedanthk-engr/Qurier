import { nextGateId, type Circuit, type GateType, type QuantumGate } from '../quantum';

export type LlmProvider = 'gemini' | 'openai';

export interface LlmConfig {
  provider: LlmProvider;
  apiKey: string;
}

const VALID_SINGLE: Set<GateType> = new Set(['H', 'X', 'Y', 'Z', 'S', 'T', 'SX', 'RX', 'RY', 'RZ']);
const MAX_GATES = 48;

function cleanText(raw: unknown, fallback: string, maxLen = 120): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\u0000-\u001f\u007f<>`]/g, ' ').trim();
  return cleaned ? cleaned.slice(0, maxLen) : fallback;
}

function sanitizeGates(rawGates: unknown, maxQ: number): QuantumGate[] {
  if (!Array.isArray(rawGates)) return [];
  const out: QuantumGate[] = [];

  for (const item of rawGates) {
    if (out.length >= MAX_GATES) break;
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const typeRaw = String(obj.type ?? '').toUpperCase() as GateType;
    const targetsRaw = Array.isArray(obj.targets) ? obj.targets.map(Number) : [];
    const paramsRaw = Array.isArray(obj.params) ? obj.params.map(Number) : undefined;

    if (typeRaw === 'CNOT' || typeRaw === 'SWAP') {
      if (
        targetsRaw.length === 2 &&
        Number.isInteger(targetsRaw[0]) &&
        Number.isInteger(targetsRaw[1]) &&
        targetsRaw[0] !== targetsRaw[1] &&
        targetsRaw[0] >= 0 &&
        targetsRaw[1] >= 0 &&
        targetsRaw[0] < maxQ &&
        targetsRaw[1] < maxQ
      ) {
        out.push({
          id: nextGateId('ai'),
          type: typeRaw,
          targets: targetsRaw,
          origin: 'logical',
          note: cleanText(obj.note, 'LLM synthesized gate', 80),
        });
      }
    } else if (VALID_SINGLE.has(typeRaw)) {
      if (
        targetsRaw.length >= 1 &&
        Number.isInteger(targetsRaw[0]) &&
        targetsRaw[0] >= 0 &&
        targetsRaw[0] < maxQ
      ) {
        out.push({
          id: nextGateId('ai'),
          type: typeRaw,
          targets: [targetsRaw[0]],
          params:
            paramsRaw && paramsRaw.every(Number.isFinite)
              ? paramsRaw.slice(0, 1).map((v) => Math.max(-6.3, Math.min(6.3, v)))
              : undefined,
          origin: 'logical',
          note: cleanText(obj.note, 'LLM synthesized gate', 80),
        });
      }
    }
  }

  return out;
}

export async function generateCircuitWithLLM(
  prompt: string,
  maxQubits: number,
  config: LlmConfig,
): Promise<{ circuit: Circuit; rationale: string }> {
  const safePrompt = cleanText(prompt, 'Create a 3-qubit GHZ state', 500);
  const sys = `You are a quantum circuit architect. Return ONLY raw JSON with keys: "name" (string), "nQubits" (integer 2..${maxQubits}), "rationale" (1-sentence string), and "gates" (array of { "type": "H"|"X"|"Y"|"Z"|"S"|"T"|"RX"|"RY"|"RZ"|"CNOT"|"SWAP", "targets": number[], "params"?: number[], "note"?: string }). Keep gates <= 24.`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000);

  let rawText = '';

  try {
    if (config.provider === 'gemini') {
      const res = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent',
        {
          method: 'POST',
          referrerPolicy: 'no-referrer',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': config.apiKey,
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `${sys}\n\nUser request: ${safePrompt}` }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
          }),
        },
      );
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    } else {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        referrerPolicy: 'no-referrer',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          temperature: 0.2,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: sys },
            { role: 'user', content: safePrompt },
          ],
        }),
      });
      if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      rawText = data.choices?.[0]?.message?.content ?? '';
    }
  } finally {
    clearTimeout(timeoutId);
  }

  if (rawText.length > 32768) {
    throw new Error('LLM response exceeded safe payload limit');
  }

  const parsed = JSON.parse(rawText) as {
    name?: string;
    nQubits?: number;
    rationale?: string;
    gates?: unknown;
  };
  const nQubits = Math.max(2, Math.min(maxQubits, Math.round(Number(parsed.nQubits) || 3)));
  const gates = sanitizeGates(parsed.gates, nQubits);
  if (gates.length === 0) {
    throw new Error('LLM returned no valid gates');
  }

  return {
    circuit: {
      name: cleanText(parsed.name, 'LLM Quantum Circuit', 48),
      nQubits,
      gates,
    },
    rationale: cleanText(parsed.rationale, 'Synthesized by live LLM planner.', 160),
  };
}
