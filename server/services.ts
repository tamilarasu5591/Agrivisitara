import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';

import { DATA_DIR, SEED_DATA_DIR } from './excelDb.ts';

export const KNOWLEDGE_BASE_PATH = fs.existsSync(path.join(DATA_DIR, 'knowledge_base.json'))
  ? path.join(DATA_DIR, 'knowledge_base.json')
  : path.join(SEED_DATA_DIR, 'knowledge_base.json');

let geminiClient: GoogleGenAI | null = null;
let cachedApiKey = '';

const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';

export function getConfiguredAiProvider(): 'openai' | 'gemini' | null {
  if (process.env.OPENAI_API_KEY?.trim()) return 'openai';
  if (process.env.GEMINI_API_KEY?.trim()) return 'gemini';
  return null;
}

function shouldFallbackToGemini(err: unknown): boolean {
  if (!process.env.GEMINI_API_KEY?.trim()) return false;
  const msg = String((err as any)?.message || '');
  return msg.includes('HTTP 429') || msg.includes('HTTP 401') || msg.includes('HTTP 404');
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!apiKey) {
    throw new Error('No AI API key is configured. Add OPENAI_API_KEY or GEMINI_API_KEY in Settings > Secrets to enable AI features.');
  }
  if (!geminiClient || cachedApiKey !== apiKey) {
    geminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedApiKey = apiKey;
  }
  return geminiClient;
}

function resolveOpenAiModel(): string {
  const raw = process.env.OPENAI_MODEL?.trim() || '';
  if (!raw || raw.toLowerCase() === 'chatgpt' || /\s/.test(raw)) {
    return DEFAULT_OPENAI_MODEL;
  }
  if (!/^(gpt|o1|o3|o4|chatgpt-)/i.test(raw)) {
    return DEFAULT_OPENAI_MODEL;
  }
  return raw;
}

async function callOpenAiJson(params: {
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: any }>;
  maxTokens?: number;
}): Promise<{ data: any; model: string }> {
  const apiKey = process.env.OPENAI_API_KEY?.trim() || '';
  if (!apiKey) {
    throw new Error('No AI API key is configured. Add OPENAI_API_KEY or GEMINI_API_KEY in Settings > Secrets to enable AI features.');
  }
  const preferredModel = resolveOpenAiModel();
  const modelsToTry = preferredModel === DEFAULT_OPENAI_MODEL ? [preferredModel] : [preferredModel, DEFAULT_OPENAI_MODEL];

  let lastError: Error | null = null;
  for (const model of modelsToTry) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: params.messages,
          response_format: { type: 'json_object' },
          temperature: 0.3,
          max_tokens: params.maxTokens ?? 1200,
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        let detail = '';
        try {
          const errBody: any = await res.json();
          detail = String(errBody?.error?.message || '').slice(0, 200);
        } catch {
          detail = '';
        }
        if (res.status === 401) {
          throw new Error('OPENAI_API_KEY was rejected by OpenAI (HTTP 401). Please update it in Settings > Secrets with a valid key.');
        }
        if (res.status === 429) {
          throw new Error(`OpenAI rate limit or quota exceeded (HTTP 429).${detail ? ` ${detail}` : ''}`);
        }
        if (res.status === 404 && model !== DEFAULT_OPENAI_MODEL) {
          lastError = new Error(`OpenAI model "${model}" is unavailable (HTTP 404).`);
          continue;
        }
        throw new Error(`OpenAI request failed (HTTP ${res.status}).${detail ? ` ${detail}` : ''}`);
      }
      const payload: any = await res.json();
      const content = String(payload?.choices?.[0]?.message?.content || '').trim();
      if (!content) {
        throw new Error('OpenAI returned an empty response.');
      }
      return { data: parseAiJson(content, 'OpenAI'), model };
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError || new Error('OpenAI request failed.');
}

function parseAiJson(raw: string, providerLabel: string): any {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    throw new Error(`${providerLabel} returned a malformed JSON response. Please try again.`);
  }
}

export function loadKnowledgeBase(): Record<string, { title: string; keywords: string[]; content: string }> {
  try {
    if (!fs.existsSync(KNOWLEDGE_BASE_PATH)) return {};
    return JSON.parse(fs.readFileSync(KNOWLEDGE_BASE_PATH, 'utf-8'));
  } catch {
    return {};
  }
}

export function retrieveKnowledgeSnippets(query: string, topK = 3) {
  const kb = loadKnowledgeBase();
  const q = query.toLowerCase();
  const words = new Set(q.split(/[^a-z0-9]+/).filter((w) => w.length > 2));
  const scored: { section: string; title: string; content: string; score: number }[] = [];

  for (const [section, entry] of Object.entries(kb)) {
    let score = 0;
    for (const kw of entry.keywords || []) {
      if (q.includes(kw.toLowerCase())) score += 2;
    }
    for (const w of words) {
      if (entry.title.toLowerCase().includes(w) || section.toLowerCase().includes(w)) score += 1;
    }
    if (score > 0) {
      scored.push({ section, title: entry.title, content: entry.content, score });
    }
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, topK);
}

export function validateSafeUrl(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  try {
    const u = new URL(s);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
    return '';
  } catch {
    return '';
  }
}

// Validate image magic bytes & dimensions (PNG / JPEG / WebP) with no native addons
export function detectImageFormatAndSize(buf: Buffer): { mime: string; width: number; height: number } | null {
  if (buf.length < 24) return null;

  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return {
      mime: 'image/png',
      width: buf.readUInt32BE(16),
      height: buf.readUInt32BE(20),
    };
  }

  // WebP (RIFF....WEBP)
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const chunkType = buf.toString('ascii', 12, 16);
    if (chunkType === 'VP8X' && buf.length >= 30) {
      const width = 1 + buf.readUIntLE(24, 3);
      const height = 1 + buf.readUIntLE(27, 3);
      return { mime: 'image/webp', width, height };
    }
    if (chunkType === 'VP8 ' && buf.length >= 30) {
      const width = buf.readUInt16LE(26) & 0x3fff;
      const height = buf.readUInt16LE(28) & 0x3fff;
      return { mime: 'image/webp', width, height };
    }
    if (chunkType === 'VP8L' && buf.length >= 25) {
      const b0 = buf[21], b1 = buf[22], b2 = buf[23], b3 = buf[24];
      const width = 1 + (((b1 & 0x3f) << 8) | b0);
      const height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
      return { mime: 'image/webp', width, height };
    }
    return { mime: 'image/webp', width: 512, height: 512 };
  }

  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let offset = 2;
    while (offset < buf.length - 8) {
      if (buf[offset] !== 0xff) {
        offset++;
        continue;
      }
      const marker = buf[offset + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        offset += 2;
        continue;
      }
      if (marker === 0xd9 || marker === 0xda) break;
      if (offset + 4 > buf.length) break;
      const len = buf.readUInt16BE(offset + 2);
      if (len < 2 || offset + 2 + len > buf.length) break;
      if (
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      ) {
        if (offset + 9 > buf.length) break;
        const height = buf.readUInt16BE(offset + 5);
        const width = buf.readUInt16BE(offset + 7);
        return { mime: 'image/jpeg', width, height };
      }
      offset += 2 + len;
    }
  }
  return null;
}

export async function analyzePlantDiseaseWithAI(params: {
  base64: string;
  mimeType: string;
  cropHint?: string;
}): Promise<{ result: any; provider: 'openai' | 'gemini'; model: string }> {
  const provider = getConfiguredAiProvider();
  if (!provider) {
    throw new Error('No AI API key is configured. Add OPENAI_API_KEY or GEMINI_API_KEY in Settings > Secrets to enable AI features.');
  }

  const prompt = [
    'Analyze this plant leaf photograph carefully for signs of crop disease, pests, nutrient deficiency, or healthy condition.',
    params.cropHint ? `The farmer selected crop: ${params.cropHint}.` : 'Identify the crop if visible.',
    'If the image is NOT a plant/leaf or is too blurry/dark to diagnose reliably, set confidence below 0.50 and explain uncertainty honestly.',
    'Provide practical organic and chemical treatment options following standard Indian ICAR advisory guidance.',
    'Do not fabricate exact dosages; note that farmers should confirm exact spray dosages with local agricultural officers.',
  ].join(' ');

  if (provider === 'openai') {
    const schemaInstruction = [
      'You are an agricultural plant pathology assistant for Indian farmers.',
      'Return strictly valid JSON with these keys:',
      '{',
      '  "crop": string,',
      '  "disease": string,',
      '  "isHealthy": boolean,',
      '  "confidence": number (0 to 1),',
      '  "severity": "none" | "mild" | "moderate" | "severe",',
      '  "topPredictions": [{ "disease": string, "confidence": number }],',
      '  "symptoms": string[],',
      '  "precautions": string[],',
      '  "organicTreatments": string[],',
      '  "chemicalTreatments": string[]',
      '}',
      'Be conservative and honest with confidence scores.',
    ].join('\n');

    try {
      const { data, model } = await callOpenAiJson({
        messages: [
          { role: 'system', content: schemaInstruction },
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              {
                type: 'image_url',
                image_url: { url: `data:${params.mimeType};base64,${params.base64}` },
              },
            ],
          },
        ],
        maxTokens: 1200,
      });
      return { result: data, provider: 'openai', model };
    } catch (err) {
      if (!shouldFallbackToGemini(err)) {
        const msg = String((err as any)?.message || 'OpenAI request failed.');
        if (msg.includes('HTTP 429')) {
          throw new Error(`${msg} Add OpenAI billing credits or set GEMINI_API_KEY in Settings > Secrets to switch to Gemini.`);
        }
        throw err;
      }
      // Fall through to Gemini when OpenAI quota/auth fails and GEMINI_API_KEY is available
    }
  }

  const ai = getGeminiClient();
  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: [
      {
        type: 'image',
        mime_type: params.mimeType,
        data: params.base64,
      },
      {
        type: 'text',
        text: prompt,
      },
    ],
    system_instruction:
      'You are an agricultural plant pathology assistant for Indian farmers. Return strictly structured JSON matching the provided schema. Be conservative and honest with confidence scores.',
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          crop: { type: 'string' },
          disease: { type: 'string' },
          isHealthy: { type: 'boolean' },
          confidence: { type: 'number', description: 'Number between 0 and 1' },
          severity: { type: 'string', description: 'none, mild, moderate, or severe' },
          topPredictions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                disease: { type: 'string' },
                confidence: { type: 'number' },
              },
              required: ['disease', 'confidence'],
            },
          },
          symptoms: { type: 'array', items: { type: 'string' } },
          precautions: { type: 'array', items: { type: 'string' } },
          organicTreatments: { type: 'array', items: { type: 'string' } },
          chemicalTreatments: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'crop', 'disease', 'isHealthy', 'confidence', 'severity',
          'topPredictions', 'symptoms', 'precautions', 'organicTreatments', 'chemicalTreatments',
        ],
      },
    },
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) throw new Error('Gemini returned an empty analysis response.');
  return { result: parseAiJson(text, 'Gemini'), provider: 'gemini', model: 'gemini-helium' };
}

export async function analyzePlantDiseaseWithGemini(params: {
  base64: string;
  mimeType: string;
  cropHint?: string;
}) {
  const { result } = await analyzePlantDiseaseWithAI(params);
  return result;
}

export async function chatWithAIAdvisor(params: {
  message: string;
  history: { role: 'user' | 'model'; content: string }[];
  farmerContext: {
    name?: string;
    location?: string;
    crops?: string[];
    language?: string;
    weatherSummary?: string;
    diseaseSummary?: string;
    marketSummary?: string;
    kbSnippets: { title: string; content: string }[];
  };
}): Promise<{ response: string; suggestedFollowUps: string[]; provider: 'openai' | 'gemini'; model: string }> {
  const provider = getConfiguredAiProvider();
  if (!provider) {
    throw new Error('No AI API key is configured. Add OPENAI_API_KEY or GEMINI_API_KEY in Settings > Secrets to enable AI features.');
  }

  const { farmerContext } = params;
  const kbBlock = farmerContext.kbSnippets.length
    ? farmerContext.kbSnippets.map((s) => `- ${s.title}: ${s.content}`).join('\n')
    : 'No specific knowledge base snippet matched.';

  const systemInstruction = `You are AgriVistara, an expert, empathetic agricultural advisor for Indian farmers.

Current Context:
- Farmer Name: ${farmerContext.name || 'Farmer'}
- Location: ${farmerContext.location || 'India'}
- Primary Crops: ${farmerContext.crops?.length ? farmerContext.crops.join(', ') : 'Not specified'}
- Preferred Language: ${farmerContext.language || 'English'}
- Current Weather: ${farmerContext.weatherSummary || 'Unavailable'}
- Recent Disease Detection: ${farmerContext.diseaseSummary || 'None'}
- Relevant Market Prices (INR): ${farmerContext.marketSummary || 'Unavailable'}

Knowledge Base Reference:
${kbBlock}

Guidelines:
1. Give practical, actionable advice tailored to Indian farming conditions.
2. When discussing treatments, mention both organic and chemical options.
3. For exact pesticide/fertilizer dosages, advise confirming with a local KVK or agricultural officer.
4. Distinguish general advice from verified government scheme information.
5. Never fabricate prices or policies — state clearly if data is missing.
6. Respond in ${farmerContext.language || 'English'} whenever possible.
7. Keep responses clear, well-structured, and easy to read.
8. Include 3 short, relevant follow-up questions in suggestedFollowUps.`;

  if (provider === 'openai') {
    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      {
        role: 'system',
        content: `${systemInstruction}\n\nReturn strictly valid JSON with keys: {"response": string, "suggestedFollowUps": string[]}.`,
      },
      ...params.history.slice(-8).map((m) => ({
        role: (m.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
        content: m.content,
      })),
      { role: 'user', content: params.message },
    ];
    try {
      const { data, model } = await callOpenAiJson({ messages, maxTokens: 1000 });
      const replyText = String(data?.response || '').trim();
      if (!replyText) {
        throw new Error('OpenAI returned an empty chat response.');
      }
      return {
        response: replyText,
        suggestedFollowUps: Array.isArray(data?.suggestedFollowUps) ? data.suggestedFollowUps.slice(0, 3) : [],
        provider: 'openai',
        model,
      };
    } catch (err) {
      if (!shouldFallbackToGemini(err)) {
        const msg = String((err as any)?.message || 'OpenAI request failed.');
        if (msg.includes('HTTP 429')) {
          throw new Error(`${msg} Add OpenAI billing credits or set GEMINI_API_KEY in Settings > Secrets to switch to Gemini.`);
        }
        throw err;
      }
      // Fall through to Gemini when OpenAI quota/auth fails and GEMINI_API_KEY is available
    }
  }

  const ai = getGeminiClient();
  const conversationInput = params.history
    .slice(-8)
    .map((m) => `${m.role === 'user' ? 'Farmer' : 'Advisor'}: ${m.content}`)
    .join('\n');

  const prompt = conversationInput
    ? `Recent conversation:\n${conversationInput}\n\nLatest question from farmer: ${params.message}`
    : params.message;

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: prompt,
    system_instruction: systemInstruction,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          response: { type: 'string' },
          suggestedFollowUps: {
            type: 'array',
            items: { type: 'string' },
          },
        },
        required: ['response', 'suggestedFollowUps'],
      },
    },
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) throw new Error('Gemini returned an empty chat response.');
  const parsed = parseAiJson(text, 'Gemini') as { response: string; suggestedFollowUps: string[] };
  if (!String(parsed?.response || '').trim()) {
    throw new Error('Gemini returned an empty chat response.');
  }
  return { ...parsed, provider: 'gemini', model: 'gemini-helium' };
}

export async function chatWithGeminiAdvisor(params: {
  message: string;
  history: { role: 'user' | 'model'; content: string }[];
  farmerContext: {
    name?: string;
    location?: string;
    crops?: string[];
    language?: string;
    weatherSummary?: string;
    diseaseSummary?: string;
    marketSummary?: string;
    kbSnippets: { title: string; content: string }[];
  };
}) {
  const { response, suggestedFollowUps } = await chatWithAIAdvisor(params);
  return { response, suggestedFollowUps };
}

// --- Open-Meteo Weather Service ---
const WMO_CODES: Record<number, { condition: string; icon: string }> = {
  0: { condition: 'Clear Sky', icon: 'sun' },
  1: { condition: 'Mainly Clear', icon: 'sun' },
  2: { condition: 'Partly Cloudy', icon: 'cloud-sun' },
  3: { condition: 'Overcast', icon: 'cloud' },
  45: { condition: 'Foggy', icon: 'fog' },
  48: { condition: 'Depositing Rime Fog', icon: 'fog' },
  51: { condition: 'Light Drizzle', icon: 'drizzle' },
  53: { condition: 'Moderate Drizzle', icon: 'drizzle' },
  55: { condition: 'Dense Drizzle', icon: 'drizzle' },
  61: { condition: 'Slight Rain', icon: 'rain' },
  63: { condition: 'Moderate Rain', icon: 'rain' },
  65: { condition: 'Heavy Rain', icon: 'rain-heavy' },
  71: { condition: 'Light Snow', icon: 'snow' },
  80: { condition: 'Rain Showers', icon: 'rain' },
  81: { condition: 'Moderate Showers', icon: 'rain' },
  82: { condition: 'Violent Showers', icon: 'rain-heavy' },
  95: { condition: 'Thunderstorm', icon: 'storm' },
  96: { condition: 'Thunderstorm with Hail', icon: 'storm' },
  99: { condition: 'Severe Thunderstorm', icon: 'storm' },
};

export function weatherCodeInfo(code: number) {
  return WMO_CODES[code] || { condition: 'Partly Cloudy', icon: 'cloud-sun' };
}

export function generateWeatherAdvisories(weatherData: any) {
  const advisories: {
    type: string;
    severity: 'high' | 'medium' | 'low';
    title: string;
    message: string;
    note?: string;
  }[] = [];

  const totalRain7d = (weatherData.dailyForecast || []).reduce(
    (sum: number, d: any) => sum + (Number(d.precipitationSum) || 0),
    0
  );
  const maxTemp = Number(weatherData.daily?.temperatureMax ?? weatherData.current?.temperature ?? 0);
  const humidity = Number(weatherData.current?.humidity ?? 0);
  const windSpeed = Number(weatherData.current?.windSpeed ?? 0);

  if (totalRain7d > 50) {
    advisories.push({
      type: 'rainfall',
      severity: 'high',
      title: 'Heavy Rainfall Expected',
      message: 'Ensure proper field drainage and delay fertilizer or pesticide application until showers pass.',
    });
  }
  if (maxTemp > 38) {
    advisories.push({
      type: 'temperature',
      severity: 'high',
      title: 'High Heat Advisory',
      message: 'Crops may face water stress during midday. Prefer early morning or evening irrigation and mulching.',
    });
  }
  if (humidity > 80) {
    advisories.push({
      type: 'humidity',
      severity: 'medium',
      title: 'High Humidity Alert',
      message: 'Moist conditions can favor fungal leaf diseases. Inspect lower foliage regularly and ensure good airflow.',
      note: 'General weather advisory, not a disease diagnosis.',
    });
  }
  if (windSpeed > 30) {
    advisories.push({
      type: 'wind',
      severity: 'medium',
      title: 'Strong Winds',
      message: 'Avoid foliar spraying to prevent drift, and support tall or climbing crops such as banana and tomato.',
    });
  }
  if (totalRain7d < 10) {
    advisories.push({
      type: 'irrigation',
      severity: 'low',
      title: 'Low Rainfall Forecast',
      message: 'Less than 10 mm rainfall expected over the next 7 days. Schedule drip or evening irrigation accordingly.',
    });
  }
  if (advisories.length === 0) {
    advisories.push({
      type: 'normal',
      severity: 'low',
      title: 'Favorable Field Conditions',
      message: 'Current weather is suitable for routine intercultural operations, scouting, and scheduled irrigation.',
    });
  }
  return advisories;
}

const DEFAULT_WEATHER_API_BASE_URL = 'https://api.open-meteo.com/v1';

function resolveWeatherBaseUrl(): string {
  const raw = (process.env.WEATHER_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (!raw) return DEFAULT_WEATHER_API_BASE_URL;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
    }
  } catch {
    // Fall back to default Open-Meteo URL when env var is malformed
  }
  return DEFAULT_WEATHER_API_BASE_URL;
}

export async function fetchOpenMeteo(lat: number, lon: number, locationName?: string) {
  const baseUrl = resolveWeatherBaseUrl();
  const url = new URL(`${baseUrl}/forecast`);
  url.searchParams.set('latitude', String(lat));
  url.searchParams.set('longitude', String(lon));
  url.searchParams.set(
    'current',
    'temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,wind_direction_10m'
  );
  url.searchParams.set(
    'daily',
    'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,sunrise,sunset,uv_index_max'
  );
  url.searchParams.set('hourly', 'temperature_2m,precipitation_probability,weather_code');
  url.searchParams.set('timezone', 'Asia/Kolkata');
  url.searchParams.set('forecast_days', '7');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url.toString(), { signal: controller.signal });
    if (!res.ok) throw new Error(`Open-Meteo returned HTTP ${res.status}`);
    const data: any = await res.json();

    const cur = data.current || {};
    const curInfo = weatherCodeInfo(Number(cur.weather_code ?? 0));

    const dailyRaw = data.daily || {};
    const dailyForecast = (dailyRaw.time || []).map((dateStr: string, idx: number) => {
      const code = Number(dailyRaw.weather_code?.[idx] ?? 0);
      const info = weatherCodeInfo(code);
      return {
        date: dateStr,
        condition: info.condition,
        icon: info.icon,
        tempMax: Math.round(Number(dailyRaw.temperature_2m_max?.[idx] ?? 0) * 10) / 10,
        tempMin: Math.round(Number(dailyRaw.temperature_2m_min?.[idx] ?? 0) * 10) / 10,
        precipitationSum: Math.round(Number(dailyRaw.precipitation_sum?.[idx] ?? 0) * 10) / 10,
        precipitationProbability: Number(dailyRaw.precipitation_probability_max?.[idx] ?? 0),
        sunrise: String(dailyRaw.sunrise?.[idx] || '').slice(11, 16),
        sunset: String(dailyRaw.sunset?.[idx] || '').slice(11, 16),
        uvIndexMax: Number(dailyRaw.uv_index_max?.[idx] ?? 0),
      };
    });

    const hourlyRaw = data.hourly || {};
    const istParts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hour12: false,
    }).formatToParts(new Date());
    const part = (type: string) => istParts.find((p) => p.type === type)?.value || '00';
    const istHour = part('hour') === '24' ? '00' : part('hour');
    const nowIstIso = `${part('year')}-${part('month')}-${part('day')}T${istHour}`;
    const startIdx = Math.max(0, (hourlyRaw.time || []).findIndex((t: string) => t.slice(0, 13) >= nowIstIso));
    const hourlyForecast = (hourlyRaw.time || []).slice(startIdx, startIdx + 24).map((t: string, i: number) => {
      const idx = startIdx + i;
      const info = weatherCodeInfo(Number(hourlyRaw.weather_code?.[idx] ?? 0));
      return {
        time: t.slice(11, 16),
        dateTime: t,
        temperature: Math.round(Number(hourlyRaw.temperature_2m?.[idx] ?? 0) * 10) / 10,
        precipitationProbability: Number(hourlyRaw.precipitation_probability?.[idx] ?? 0),
        condition: info.condition,
        icon: info.icon,
      };
    });

    const payload = {
      location: {
        latitude: lat,
        longitude: lon,
        name: locationName || 'Selected Location',
        country: 'India',
      },
      current: {
        temperature: Math.round(Number(cur.temperature_2m ?? 0) * 10) / 10,
        temperatureUnit: '°C',
        condition: curInfo.condition,
        conditionIcon: curInfo.icon,
        humidity: Number(cur.relative_humidity_2m ?? 0),
        windSpeed: Math.round(Number(cur.wind_speed_10m ?? 0) * 10) / 10,
        windDirection: Number(cur.wind_direction_10m ?? 0),
        precipitation: Number(cur.precipitation ?? 0),
        uvIndex: Number(dailyRaw.uv_index_max?.[0] ?? 0),
        feelsLike: Math.round(Number(cur.apparent_temperature ?? cur.temperature_2m ?? 0) * 10) / 10,
      },
      daily: dailyForecast[0]
        ? {
            temperatureMax: dailyForecast[0].tempMax,
            temperatureMin: dailyForecast[0].tempMin,
            sunrise: dailyForecast[0].sunrise,
            sunset: dailyForecast[0].sunset,
            precipitationProbability: dailyForecast[0].precipitationProbability,
            precipitationSum: dailyForecast[0].precipitationSum,
          }
        : null,
      dailyForecast,
      hourlyForecast,
      fetchedAt: new Date().toISOString(),
      attribution: 'Weather data by Open-Meteo',
    };

    const advisories = generateWeatherAdvisories(payload);
    return { ...payload, advisories };
  } finally {
    clearTimeout(timer);
  }
}

export async function geocodeOpenMeteo(query: string) {
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
  url.searchParams.set('name', query);
  url.searchParams.set('count', '8');
  url.searchParams.set('language', 'en');
  url.searchParams.set('format', 'json');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(url.toString(), { signal: controller.signal });
    if (!res.ok) throw new Error(`Geocoding failed (HTTP ${res.status})`);
    const data: any = await res.json();
    return (data.results || []).map((r: any) => ({
      id: r.id,
      name: r.name,
      admin1: r.admin1 || '',
      country: r.country || '',
      latitude: r.latitude,
      longitude: r.longitude,
    }));
  } finally {
    clearTimeout(timer);
  }
}
