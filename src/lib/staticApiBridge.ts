/**
 * Static API bridge.
 *
 * STEAM Lab used to run an Express server (server.ts) exposing /api/*
 * endpoints for Gemini AI and short share links. The site is now fully
 * static on GitHub Pages, so those calls are answered in the browser:
 *
 * - /api/ai/generate-context    -> Gemini with the user's own key
 * - /api/ai/generate-activities -> Gemini with the user's own key
 * - /api/share-project (POST)   -> returns the self-contained encoded
 *                                  project token as the share id
 * - /api/share-project/:id      -> decodes that token back to a project
 *
 * Without a Gemini key the AI calls reject and the UI falls back to the
 * built-in self-processing engine, exactly as it did when the server had
 * no key configured. Old short share ids (s_xxxxxx) cannot be resolved
 * anymore because there is no server-side store; new links carry the
 * whole project in the URL.
 */
import { generateGeminiJson, generateGeminiText } from './geminiClient';
import { deserializeProjectState } from './shareProject';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function handleGenerateContext(init?: RequestInit): Promise<Response> {
  const { topic = '', currentProject = null } = JSON.parse(
    String(init?.body || '{}'),
  );
  const prompt = `Provide deep, engaging STEAM educational context for:
Topic / Hardware: "${topic || currentProject?.intent || 'Arduino physical computing'}"
Components involved: ${JSON.stringify(currentProject?.selectedComponentIds || [])}

Reply with a JSON object with exactly these fields:
- "analogy": an intuitive, memorable analogy comparing this electronic mechanism to biology, nature, or everyday life.
- "application": concrete real-world industrial, aerospace, automotive, or medical applications of this sensor/actuator logic.
- "science": the fundamental physics, chemistry, or mathematics behind it.
- "careerLink": exciting real-world STEAM careers utilizing these skills.
- "discussionQuestions": an array of 2 thought-provoking questions for students.`;
  const data = await generateGeminiJson(
    prompt,
    'You are a master science communicator and STEAM university professor. Explain physical computing and electronics with vivid, accurate analogies and industrial applications.',
  );
  return jsonResponse({ success: true, data, engine: 'gemini-ai' });
}

async function handleGenerateActivities(init?: RequestInit): Promise<Response> {
  const { currentProject = null, customFocus = '' } = JSON.parse(
    String(init?.body || '{}'),
  );
  const prompt = `Generate customized STEAM Level-Up extension activities and debugging challenges for:
Project Goal: "${currentProject?.intent || 'Physical Computing Lab'}"
Hardware: ${JSON.stringify(currentProject?.selectedComponentIds || [])}
Custom Focus: "${customFocus}"

Format as rich, motivating Markdown with:
1. Tier 1: Tinkerer Challenge (5-10 minutes, quick parameter/timing tweak)
2. Tier 2: Engineer Challenge (15-20 minutes, algorithmic upgrade or secondary sensor/actuator condition)
3. Tier 3: Inventor Challenge (open-ended creative prototype)
4. Hardware Debugging Scenario: a common beginner mistake and how to diagnose it.
5. Assessment Rubric: 3 clear evaluation points for mastery.`;
  const activities = await generateGeminiText(
    prompt,
    'You are an expert STEAM curriculum director creating hands-on maker education challenges with clear tiers and debugging labs.',
  );
  return jsonResponse({ success: true, activities, engine: 'gemini-ai' });
}

function handleCreateShare(init?: RequestInit): Response {
  const { encodedPayload } = JSON.parse(String(init?.body || '{}'));
  if (!encodedPayload) {
    return jsonResponse({ error: 'Missing encoded project payload.' }, 400);
  }
  // The token itself is the id: the link is fully self-contained.
  return jsonResponse({
    success: true,
    shareId: encodedPayload,
    shareUrl: `${window.location.origin}${window.location.pathname}?p=${encodedPayload}`,
  });
}

function handleGetShare(shareId: string): Response {
  try {
    const { project, studentName, studentNotes, ruleConfig } =
      deserializeProjectState(decodeURIComponent(shareId));
    return jsonResponse({ project, studentName, studentNotes, ruleConfig });
  } catch {
    return jsonResponse(
      { error: 'Shared project not found. Old short links no longer work on the static site.' },
      404,
    );
  }
}

export function installStaticApiBridge(): void {
  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : input.url;
    const path = url.startsWith('http') ? new URL(url).pathname : url;

    if (!path.startsWith('/api/')) {
      return originalFetch(input, init);
    }

    try {
      if (path === '/api/ai/generate-context') {
        return await handleGenerateContext(init);
      }
      if (path === '/api/ai/generate-activities') {
        return await handleGenerateActivities(init);
      }
      if (path === '/api/share-project') {
        return handleCreateShare(init);
      }
      if (path.startsWith('/api/share-project/')) {
        return handleGetShare(path.slice('/api/share-project/'.length));
      }
      if (path === '/api/health') {
        return jsonResponse({ status: 'ok', mode: 'static-github-pages' });
      }
      return jsonResponse({ error: `Unknown static endpoint: ${path}` }, 404);
    } catch (err) {
      return jsonResponse(
        { success: false, error: err instanceof Error ? err.message : String(err) },
        500,
      );
    }
  };
}
