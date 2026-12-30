/**
 * Frontend API adapter for the Portfolio AI Chatbot.
 * Streams live SSE tokens from POST /api/chat (Express + OpenAI backend).
 * Falls back cleanly to the local preview responder if the backend is offline.
 */

export const SUGGESTED_QUESTIONS = [
  'Tell me about your technical background.',
  'What projects have you worked on?',
  'Explain your GRC platform experience.',
  'What technologies do you specialize in?',
  'Tell me about your experience with .NET and React.',
  'What kind of roles are you interested in?',
];

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const CHAT_ENDPOINT = `${API_BASE}/api/chat`;
const VISITOR_KEY = 'harish_portfolio_visitor_id';
const SESSION_KEY = 'harish_portfolio_session_id';

export function getVisitorId() {
  try {
    let id = window.localStorage.getItem(VISITOR_KEY);
    if (!id) {
      id = (window.crypto?.randomUUID?.() || `v-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
      window.localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    return `v-${Date.now()}`;
  }
}

export function getStoredSessionId() {
  try {
    return window.localStorage.getItem(SESSION_KEY) || null;
  } catch {
    return null;
  }
}

export function setStoredSessionId(sessionId) {
  try {
    if (sessionId) window.localStorage.setItem(SESSION_KEY, sessionId);
    else window.localStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage issues
  }
}

const MOCK_RESPONSES = [
  {
    match: /^(hi|hello|hey|hii+|yo|good (morning|afternoon|evening))[\s!?.]*$/i,
    answer:
      "Hi! I'm **Harish.AI**. Ask me anything about Harish Kumar's **skills**, **projects** (like the GRC platform), **experience**, or **resume**.",
    sources: [{ title: 'Portfolio — Profile', type: 'portfolio' }],
  },
  {
    match: /\b(grc|rule|governance|risk|compliance)\b/i,
    answer: [
      'The **GRC Application** is a configurable Governance, Risk, and Compliance platform featuring a dynamic rule engine for complex business logic, including **nested conditions**.',
      '',
      '- **Stack:** `.NET Core`, `SQL Server`, `React Query Builder`, `JSON`',
      '- **Highlight:** Enables defining, storing, and evaluating nested rule trees dynamically without hardcoding business rules.',
      '- **Live link:** [joyitsolutions.co/grc](https://joyitsolutions.co/grc/)',
    ].join('\n'),
    sources: [{ title: 'Portfolio — GRC Application', type: 'portfolio' }],
  },
  {
    match: /\b(project|projects|work|built|portfolio|j-?star|pim|green metrics|parking)\b/i,
    answer: [
      'Here are the featured projects listed on this portfolio:',
      '',
      '1. **J-Star Workforce Management Platform** — Staff scheduling, task assignment, attendance tracking, and real-time operations.',
      '2. **JOY PIM** — AI-powered product information & digital asset management across channels ([joypim.com](https://joypim.com/)).',
      '3. **Green Metrics** — Centralized ESG data collection, tracking, and compliance reporting ([greenmetrics.co](https://greenmetrics.co/)).',
      '4. **GRC Application** — Dynamic rule engine with nested conditions using `.NET Core`, `SQL Server`, and `React Query Builder` ([live](https://joyitsolutions.co/grc/)).',
      '5. **AI Digital Parking System** — Real-time slot detection using `Python` and `OpenCV`.',
    ].join('\n'),
    sources: [{ title: 'Portfolio — Projects', type: 'portfolio' }],
  },
  {
    match: /\.net|\b(react|full.?stack|api|apis|backend)\b/i,
    answer: [
      'Harish actively builds full-stack systems combining **.NET backend APIs** with **React** frontends:',
      '',
      '- **Backend:** `C# / .NET Core`, `Entity Framework`, `REST APIs`, `Node.js`, `System Design`',
      '- **Databases:** `SQL Server`, `PostgreSQL`',
      '- **Frontend & Mobile:** `React.js`, `React Native`, `JavaScript`, `Tailwind CSS`, `Framer Motion`',
      '',
      'Currently at **JOY IT Solutions** (May 2025 – Present), he focuses on scalable `.NET` APIs and React web/mobile apps.',
    ].join('\n'),
    sources: [
      { title: 'Portfolio — Experience', type: 'portfolio' },
      { title: 'Portfolio — Skills', type: 'portfolio' },
    ],
  },
  {
    match: /\b(technolog\w*|skill|skills|stack|python|ai|sagemaker|opencv|nlp)\b/i,
    answer: [
      'Harish specializes across three core areas:',
      '',
      '- **Core & Backend:** `C# / .NET Core`, `Entity Framework`, `REST APIs`, `Node.js`, `System Design`',
      '- **Data & AI:** `Python`, `OpenCV`, `Amazon SageMaker`, `SQL Server`, `PostgreSQL`',
      '- **Frontend & Web:** `React.js`, `JavaScript`, `Tailwind CSS`, `Framer Motion`',
    ].join('\n'),
    sources: [{ title: 'Portfolio — Skills', type: 'portfolio' }],
  },
  {
    match: /\b(role|roles|hire|open|opportunit\w*|contact|email|reach)\b/i,
    answer: [
      'Harish is open to **backend developer roles** and **AI-driven product opportunities** focused on scalable APIs and intelligent systems.',
      '',
      '- **Email:** `harishpalani2023@gmail.com`',
      '- **GitHub:** [github.com/Harish-Gen](https://github.com/Harish-Gen/)',
      '- **LinkedIn:** [linkedin.com/in/im-harishkumar](https://www.linkedin.com/in/im-harishkumar/)',
      '',
      'You can also send a direct message using the **Let’s Talk** form below.',
    ].join('\n'),
    sources: [{ title: 'Portfolio — Contact', type: 'portfolio' }],
  },
  {
    match: /\b(background|about|experience|journey|career|history|who)\b/i,
    answer: [
      'Harish Kumar is a **Software Engineer** specializing in scalable backend APIs and AI-powered systems.',
      '',
      '- **May 2025 – Present:** Software Engineer at **JOY IT Solutions** — `.NET`, `SQL Server`, `PostgreSQL`, `React.js`, and `React Native`.',
      '- **Apr 2024 – May 2025:** Analyst at **Objectways Technologies** — NLP-based AI projects with `Amazon SageMaker` and large dataset analysis.',
      '- **Mar 2023 – Jul 2023:** Full Stack Developer (Intern) at **Infognana Solutions** — `JavaScript` and `Node.js` web apps & APIs.',
    ].join('\n'),
    sources: [
      { title: 'Portfolio — About', type: 'portfolio' },
      { title: 'Portfolio — Experience', type: 'portfolio' },
    ],
  },
];

async function streamMockFallback({ message, onToken, signal }) {
  const hit = MOCK_RESPONSES.find((entry) => entry.match.test(message));
  const reply = hit
    ? { content: hit.answer, sources: [...hit.sources, { title: 'Offline Fallback', type: 'preview' }] }
    : {
        content: [
          'I can answer questions about **Harish’s background, skills, work experience, and projects** based on this portfolio.',
          '',
          'The AI backend is currently offline, so try starting `server/` with your `GEMINI_API_KEY` — or ask about his **GRC platform**, **skills**, or **experience**.',
        ].join('\n'),
        sources: [{ title: 'Offline Fallback', type: 'preview' }],
      };

  await new Promise((resolve, reject) => {
    const timer = window.setTimeout(resolve, 300);
    signal?.addEventListener('abort', () => {
      window.clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    }, { once: true });
  });

  const words = reply.content.split(/(\s+)/);
  let accumulated = '';
  for (let i = 0; i < words.length; i += 1) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    accumulated += words[i];
    onToken?.(accumulated);
    if (words[i].trim()) {
      await new Promise((resolve) => window.setTimeout(resolve, 14));
    }
  }
  return reply;
}

/**
 * Parses an SSE stream from POST /api/chat (events: token, done, error).
 */
export async function streamChatReply({ message, history = [], onToken, signal }) {
  const visitorId = getVisitorId();
  const sessionId = getStoredSessionId();
  let response;
  try {
    response = await fetch(CHAT_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        'x-visitor-id': visitorId,
      },
      body: JSON.stringify({
        message,
        sessionId,
        visitorId,
        history: history
          .filter((m) => (m.role === 'user' || m.role === 'assistant') && m.id !== 'welcome')
          .slice(-8)
          .map(({ role, content }) => ({ role, content })),
      }),
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    // Backend unreachable — gracefully fall back to offline preview responder
    return streamMockFallback({ message, onToken, signal });
  }

  if (!response.ok || !response.body) {
    if (response.status >= 500 || response.status === 404 || response.status === 502) {
      return streamMockFallback({ message, onToken, signal });
    }
    const errBody = await response.json().catch(() => ({}));
    throw new Error(errBody.error || `Request failed (${response.status})`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let accumulated = '';
  let finalSources = [];

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() ?? '';

    for (const block of blocks) {
      const eventMatch = block.match(/^event:\s*(.+)$/m);
      const dataMatch = block.match(/^data:\s*(.+)$/m);
      if (!eventMatch || !dataMatch) continue;

      const eventName = eventMatch[1].trim();
      let payload;
      try {
        payload = JSON.parse(dataMatch[1]);
      } catch {
        continue;
      }

      if (eventName === 'token' && typeof payload.delta === 'string') {
        accumulated += payload.delta;
        onToken?.(accumulated);
      } else if (eventName === 'done') {
        accumulated = typeof payload.content === 'string' ? payload.content : accumulated;
        finalSources = Array.isArray(payload.sources) ? payload.sources : [];
        if (payload.sessionId) setStoredSessionId(payload.sessionId);
      } else if (eventName === 'error') {
        throw new Error(payload.error || 'AI response error');
      }
    }
  }

  return { content: accumulated, sources: finalSources };
}
