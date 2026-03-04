# Nitpick

An AI-powered code review tool that streams real-time feedback on your code using Claude. Paste any code snippet, choose a language and review focus, and get detailed, markdown-formatted analysis — token by token — directly in the browser.

Built as a frontend engineering portfolio project demonstrating streaming APIs, real-time UI updates, and a polished developer-tool aesthetic.

---

## Screenshot

![Nitpick screenshot](./public/screenshot.png)

> _Replace this placeholder with an actual screenshot once the app is running._

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | [Next.js 14](https://nextjs.org/) (App Router) |
| Language | TypeScript |
| Styling | Tailwind CSS |
| Code Editor | [Monaco Editor](https://github.com/suren-atoyan/monaco-react) (`@monaco-editor/react`) |
| AI Provider | [Anthropic Claude](https://www.anthropic.com/) (`claude-sonnet-4-6`) |
| Markdown Rendering | `react-markdown` + `remark-gfm` |
| Runtime | Node.js via Next.js API Routes |

---

## Features

- **Real-time streaming** — AI review tokens stream into the output panel as they are generated, with a blinking cursor and live "Streaming…" indicator
- **Monaco Editor** — the same editor that powers VS Code, with syntax highlighting for JavaScript, TypeScript, Python, and Rust
- **Review focus areas** — tailor the AI's analysis toward General, Security, Performance, or Clean Code concerns
- **Resizable panels** — drag the divider between the editor and output panels to suit your workflow (desktop)
- **Abort mid-stream** — cancel an in-progress review at any time with the Stop button
- **Copy review** — copy the full markdown review to your clipboard in one click
- **Token estimate** — a live character and estimated token count below the editor
- **Toast notifications** — non-intrusive error and success feedback using a custom toast system (no external library)
- **Dark theme** — purpose-built dark UI designed for developer tooling

---

## Setup

### Prerequisites

- Node.js 18+
- An [Anthropic API key](https://console.anthropic.com/)

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/your-username/nitpick.git
cd nitpick

# 2. Install dependencies
npm install

# 3. Configure environment variables
cp .env.local.example .env.local
```

### Environment Variables

Create a `.env.local` file in the project root with the following:

```env
ANTHROPIC_API_KEY=your_api_key_here
```

| Variable | Required | Description |
|---|---|---|
| `ANTHROPIC_API_KEY` | Yes | Your Anthropic API key from [console.anthropic.com](https://console.anthropic.com/) |

> **Note:** `.env.local` is gitignored by default and will never be committed.

### Running Locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Building for Production

```bash
npm run build
npm start
```

---

## Project Structure

```
src/
├── app/
│   ├── api/
│   │   └── review/
│   │       └── route.ts        # POST endpoint — calls Claude, streams response
│   ├── globals.css             # Tailwind base + custom prose/animation styles
│   ├── layout.tsx              # Root layout and metadata
│   └── page.tsx                # Main application page (client component)
└── components/
    └── Toast.tsx               # Custom toast notification component
```

---

## Architecture — Streaming Pattern

The streaming pipeline connects the Anthropic API to the browser in three stages:

```
Browser                  Next.js API Route              Anthropic API
  │                            │                              │
  │── POST /api/review ────────▶│                              │
  │   { code, language, focus } │── messages.stream() ────────▶│
  │                            │                              │
  │                            │◀── content_block_delta ──────│
  │◀── ReadableStream chunk ───│   (text_delta events)        │
  │                            │◀── content_block_delta ──────│
  │◀── ReadableStream chunk ───│                              │
  │         ...                │         ...                  │
  │                            │◀── message_stop ─────────────│
  │◀── stream end ─────────────│                              │
```

### API Route (`src/app/api/review/route.ts`)

The route uses the Anthropic SDK's `messages.stream()` method, which returns an async iterable of server-sent events. A `ReadableStream` wraps this iterable and enqueues only `text_delta` payloads — raw text chunks — to avoid SSE framing overhead on the client side.

```ts
const stream = new ReadableStream({
  async start(controller) {
    for await (const event of anthropicStream) {
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        controller.enqueue(encoder.encode(event.delta.text));
      }
    }
    controller.close();
  },
});
```

Three response headers ensure the stream is not buffered by any intermediate proxy:

```
Content-Type: text/event-stream
Cache-Control: no-cache, no-transform
X-Accel-Buffering: no
```

### Client (`src/app/page.tsx`)

The browser reads the stream with the Fetch API's `ReadableStream` reader. Each decoded chunk is appended to React state, which triggers a re-render that updates the `react-markdown` output in place. An `AbortController` is passed to `fetch()` so the Stop button can terminate both the HTTP request and the Anthropic stream simultaneously.

```ts
const reader = response.body.getReader();
while (true) {
  const { done, value } = await reader.read();
  if (done) break;
  setReview(prev => prev + decoder.decode(value, { stream: true }));
}
```

### System Prompt Strategy

The API route composes the system prompt dynamically from two parts:

1. **Base prompt** — always present; instructs Claude to act as a senior code reviewer, reference line numbers, and format output as markdown
2. **Focus prompt** — appended based on the selected focus area (General / Security / Performance / Clean Code), directing Claude's emphasis while still flagging critical issues outside that focus

---

## Future Improvements

These are natural next steps for extending the project:

### Product
- **Review history sidebar** — persist previous reviews to `localStorage` or a database so users can revisit past sessions
- **Diff view** — show suggested code changes as an inline diff rather than prose descriptions
- **Multiple file support** — allow uploading or pasting multiple related files for cross-file analysis
- **Share links** — generate a shareable URL for a specific review using a short ID stored server-side

### AI / Prompt Engineering
- **Custom instructions** — let users provide additional context (e.g. "this is a Node.js microservice" or "we follow the Google style guide")
- **Follow-up questions** — turn the output panel into a conversation thread so users can ask Claude to elaborate on a specific finding
- **Severity tagging** — prompt Claude to classify each issue as `critical`, `warning`, or `suggestion` and render them with color-coded badges
- **Multi-model support** — let users switch between Claude models (Haiku for speed, Opus for depth) via a dropdown

### Engineering
- **Rate limiting** — add per-IP request limits on the API route to protect API key usage in production
- **Edge runtime** — migrate the API route to the Next.js Edge Runtime for lower latency cold starts
- **Authentication** — add Clerk or NextAuth so users have private review histories
- **Testing** — add Playwright end-to-end tests for the streaming flow and Jest unit tests for the prompt composition logic
- **Deployment** — one-click deploy configuration for Vercel with environment variable documentation
