/**
 * Browser-side Gemini client for the fully static (GitHub Pages) build.
 *
 * There is no server and no shared API key. Each user optionally enters
 * their own Gemini API key; it is stored only in their browser
 * (localStorage) and sent directly to Google. Without a key, callers
 * fall back to the built-in self-processing engine.
 */

const STORAGE_KEY = 'steam_gemini_api_key';
// Same model the previous server build used.
const MODEL = 'gemini-3.8-flash';

export function getStoredGeminiApiKey(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function askForGeminiApiKey(): string {
  const entered = window.prompt(
    'AI mode needs your own Gemini API key (free from Google AI Studio).\n' +
      'It is stored only in this browser and never uploaded anywhere else.\n' +
      'Leave empty / cancel to use the built-in local engine instead.',
  );
  const key = (entered || '').trim();
  if (key) {
    try {
      localStorage.setItem(STORAGE_KEY, key);
    } catch {
      // storage unavailable; use the key for this call only
    }
  }
  return key;
}

export async function generateGeminiText(
  prompt: string,
  systemInstruction?: string,
  json = false,
): Promise<string> {
  const apiKey = getStoredGeminiApiKey() || askForGeminiApiKey();
  if (!apiKey) {
    throw new Error('No Gemini API key provided — using the local engine.');
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        ...(systemInstruction
          ? { systemInstruction: { parts: [{ text: systemInstruction }] } }
          : {}),
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        ...(json
          ? { generationConfig: { responseMimeType: 'application/json' } }
          : {}),
      }),
    },
  );

  if (!response.ok) {
    if (response.status === 400 || response.status === 401 || response.status === 403) {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // ignore
      }
    }
    throw new Error(`Gemini request failed (HTTP ${response.status}).`);
  }

  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts
    ?.map((part: { text?: string }) => part.text || '')
    .join('');
  if (!text) {
    throw new Error('Gemini returned an empty response.');
  }
  return text;
}

export async function generateGeminiJson<T>(
  prompt: string,
  systemInstruction?: string,
): Promise<T> {
  const text = await generateGeminiText(prompt, systemInstruction, true);
  return JSON.parse(text) as T;
}
