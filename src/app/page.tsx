'use client';

import { useCallback, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Toast, type ToastData } from '@/components/Toast';

const MonacoEditor = dynamic(() => import('@monaco-editor/react'), { ssr: false });

const LANGUAGES = [
  { value: 'javascript', label: 'JavaScript' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'python', label: 'Python' },
  { value: 'rust', label: 'Rust' },
] as const;

type Language = (typeof LANGUAGES)[number]['value'];

const FOCUS_OPTIONS = [
  { value: 'general',     label: 'General' },
  { value: 'security',    label: 'Security' },
  { value: 'performance', label: 'Performance' },
  { value: 'clean-code',  label: 'Clean Code' },
] as const;

type Focus = (typeof FOCUS_OPTIONS)[number]['value'];

const DEFAULT_CODE: Record<Language, string> = {
  javascript: `function fibonacci(n) {
  if (n <= 1) return n;
  return fibonacci(n - 1) + fibonacci(n - 2);
}

console.log(fibonacci(10));`,
  typescript: `function fibonacci(n: number): number {
  if (n <= 1) return n;
  return fibonacci(n - 1) + fibonacci(n - 2);
}

console.log(fibonacci(10));`,
  python: `def fibonacci(n: int) -> int:
    if n <= 1:
        return n
    return fibonacci(n - 1) + fibonacci(n - 2)

print(fibonacci(10))`,
  rust: `fn fibonacci(n: u32) -> u32 {
    if n <= 1 {
        return n;
    }
    fibonacci(n - 1) + fibonacci(n - 2)
}

fn main() {
    println!("{}", fibonacci(10));
}`,
};

function estimateTokens(text: string) {
  return Math.max(1, Math.ceil(text.length / 4));
}

function formatNumber(n: number) {
  return n.toLocaleString();
}

// Shared toolbar button style — used for Copy, Clear, Reset
const ghostBtn =
  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium ' +
  'text-gray-400 hover:text-gray-200 hover:bg-gray-800 transition-colors duration-150';

export default function Home() {
  const [language, setLanguage] = useState<Language>('javascript');
  const [code, setCode] = useState(DEFAULT_CODE.javascript);
  const [focus, setFocus] = useState<Focus>('general');
  const [review, setReview] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [toasts, setToasts] = useState<ToastData[]>([]);
  const [splitPercent, setSplitPercent] = useState(50);

  const abortControllerRef = useRef<AbortController | null>(null);
  const outputRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLDivElement>(null);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  function addToast(message: string, type: ToastData['type'] = 'info') {
    setToasts((prev) => [...prev, { id: crypto.randomUUID(), message, type }]);
  }

  function handleLanguageChange(lang: Language) {
    setLanguage(lang);
    setCode(DEFAULT_CODE[lang]);
  }

  function handleClear() {
    abortControllerRef.current?.abort();
    setReview('');
    setCode(DEFAULT_CODE[language]);
  }

  function handleStop() {
    abortControllerRef.current?.abort();
  }

  async function handleCopyReview() {
    try {
      await navigator.clipboard.writeText(review);
      addToast('Review copied to clipboard.', 'success');
    } catch {
      addToast('Failed to copy — please select and copy manually.', 'error');
    }
  }

  async function handleReview() {
    abortControllerRef.current = new AbortController();
    setIsStreaming(true);
    setReview('');

    try {
      const response = await fetch('/api/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, language, focus }),
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: 'Unknown error' }));
        addToast(`Error ${response.status}: ${err.error ?? 'Request failed'}`, 'error');
        return;
      }

      if (!response.body) {
        addToast('No response body received from the API.', 'error');
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        setReview((prev) => {
          const next = prev + chunk;
          requestAnimationFrame(() => {
            if (outputRef.current) {
              outputRef.current.scrollTop = outputRef.current.scrollHeight;
            }
          });
          return next;
        });
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        setReview((prev) => prev + '\n\n*Review stopped.*');
      } else {
        addToast(`Unexpected error: ${(err as Error).message}`, 'error');
      }
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  }

  // ── Resizable divider ──────────────────────────────────────────────────────
  function startDrag(e: React.MouseEvent) {
    e.preventDefault();
    const main = mainRef.current;
    if (!main) return;

    const onMove = (e: MouseEvent) => {
      const rect = main.getBoundingClientRect();
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setSplitPercent(Math.min(75, Math.max(25, pct)));
    };

    const onUp = () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  const charCount = code.length;
  const tokenEstimate = estimateTokens(code);

  return (
    <>
      <div className="h-screen bg-gray-950 text-gray-100 flex flex-col overflow-hidden">

        {/* Header */}
        <header className="flex-shrink-0 border-b border-gray-800 px-6 py-3 flex items-center gap-4">
          <h1 className="text-lg font-semibold tracking-tight">Nitpick</h1>
          <div className="ml-auto">
            <button onClick={handleClear} className={ghostBtn}>
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
              </svg>
              Reset
            </button>
          </div>
        </header>

        {/* Main */}
        <main ref={mainRef} className="flex-1 flex flex-col md:flex-row overflow-hidden">

          {/* Left panel — editor */}
          <div
            className="flex flex-col overflow-hidden border-b border-gray-800 md:border-b-0 min-h-[40vh] md:min-h-0"
            style={{ flexBasis: `${splitPercent}%`, flexShrink: 0, flexGrow: 0 }}
          >
            {/* Toolbar */}
            <div className="flex-shrink-0 flex items-center gap-3 px-4 py-3 border-b border-gray-800 bg-gray-900/50">
              <label htmlFor="language-select" className="text-xs font-medium text-gray-400 uppercase tracking-wider">
                Language
              </label>
              <select
                id="language-select"
                value={language}
                onChange={(e) => handleLanguageChange(e.target.value as Language)}
                className="bg-gray-800 border border-gray-700 rounded-md px-3 py-1.5 text-sm text-gray-200 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 cursor-pointer"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.value} value={l.value}>{l.label}</option>
                ))}
              </select>

              <div className="ml-auto">
                {isStreaming ? (
                  <button
                    onClick={handleStop}
                    className="inline-flex items-center gap-2 px-4 py-1.5 rounded-lg text-sm font-medium
                      bg-red-600/20 hover:bg-red-600/30 border border-red-600/40
                      text-red-400 hover:text-red-300 transition-colors duration-150"
                  >
                    <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
                      <rect x="6" y="6" width="12" height="12" rx="1" />
                    </svg>
                    Stop
                  </button>
                ) : (
                  <button
                    onClick={handleReview}
                    disabled={!code.trim()}
                    className="inline-flex items-center gap-2 px-4 py-1.5 rounded-lg text-sm font-medium
                      bg-blue-600 hover:bg-blue-500 active:bg-blue-700
                      disabled:opacity-40 disabled:cursor-not-allowed
                      text-white transition-colors duration-150 shadow-lg shadow-blue-900/30"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
                    </svg>
                    Review Code
                  </button>
                )}
              </div>
            </div>

            {/* Monaco Editor */}
            <div className="flex-1 overflow-hidden">
              <MonacoEditor
                height="100%"
                language={language}
                value={code}
                onChange={(val) => setCode(val ?? '')}
                theme="vs-dark"
                options={{
                  fontSize: 14,
                  minimap: { enabled: false },
                  scrollBeyondLastLine: false,
                  padding: { top: 16, bottom: 16 },
                  fontFamily: 'var(--font-geist-mono), "Fira Code", monospace',
                  fontLigatures: true,
                  lineNumbersMinChars: 3,
                  renderLineHighlight: 'gutter',
                }}
              />
            </div>

            {/* Status bar */}
            <div className="flex-shrink-0 flex items-center gap-3 px-4 py-1.5 border-t border-gray-800 bg-gray-900/30">
              <span className="text-xs text-gray-600">{formatNumber(charCount)} chars</span>
              <span className="text-gray-800 text-xs">·</span>
              <span className="text-xs text-gray-600">~{formatNumber(tokenEstimate)} tokens</span>
            </div>
          </div>

          {/* Drag handle — desktop only */}
          <div
            onMouseDown={startDrag}
            className="hidden md:flex flex-col items-center justify-center w-1 flex-shrink-0 cursor-col-resize group bg-gray-800/40 hover:bg-blue-600/30 transition-colors duration-150"
            title="Drag to resize"
          >
            <div className="w-0.5 h-6 rounded-full bg-gray-600 group-hover:bg-blue-400 transition-colors duration-150" />
          </div>

          {/* Right panel — review output */}
          <div className="flex-1 flex flex-col overflow-hidden min-h-[40vh] md:min-h-0">
            {/* Toolbar */}
            <div className="flex-shrink-0 flex items-center gap-3 px-4 py-3 border-b border-gray-800 bg-gray-900/50">
              <label htmlFor="focus-select" className="text-xs font-medium text-gray-400 uppercase tracking-wider">
                Focus
              </label>
              <select
                id="focus-select"
                value={focus}
                onChange={(e) => setFocus(e.target.value as Focus)}
                disabled={isStreaming}
                className="bg-gray-800 border border-gray-700 rounded-md px-3 py-1.5 text-sm text-gray-200 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {FOCUS_OPTIONS.map((f) => (
                  <option key={f.value} value={f.value}>{f.label}</option>
                ))}
              </select>

              {isStreaming && (
                <span className="flex items-center gap-1.5 text-xs text-blue-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />
                  Streaming…
                </span>
              )}

              {review && !isStreaming && (
                <div className="ml-auto flex items-center gap-1">
                  <button onClick={handleCopyReview} className={ghostBtn}>
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15.666 3.888A2.25 2.25 0 0013.5 2.25h-3c-1.03 0-1.9.693-2.166 1.638m7.332 0c.055.194.084.4.084.612v0a.75.75 0 01-.75.75H9a.75.75 0 01-.75-.75v0c0-.212.03-.418.084-.612m7.332 0c.646.049 1.288.11 1.927.184 1.1.128 1.907 1.077 1.907 2.185V19.5a2.25 2.25 0 01-2.25 2.25H6.75A2.25 2.25 0 014.5 19.5V6.257c0-1.108.806-2.057 1.907-2.185a48.208 48.208 0 011.927-.184" />
                    </svg>
                    Copy
                  </button>
                  <button onClick={() => setReview('')} className={ghostBtn}>
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                    Clear
                  </button>
                </div>
              )}
            </div>

            {/* Output area */}
            <div ref={outputRef} className="flex-1 overflow-y-auto p-4">
              {review ? (
                <div className="prose-review">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{review}</ReactMarkdown>
                  {isStreaming && <span className="streaming-cursor" aria-hidden />}
                </div>
              ) : (
                <div className="h-full flex flex-col items-center justify-center gap-4 select-none px-6">
                  <svg className="w-10 h-10 text-gray-700" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17.25 6.75L22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3l-4.5 16.5" />
                  </svg>
                  <div className="text-center space-y-3 max-w-xs">
                    <p className="text-gray-500 text-sm font-medium">No review yet</p>
                    <ol className="text-gray-600 text-xs text-left space-y-1.5 list-decimal list-inside">
                      <li>Paste or write code in the editor</li>
                      <li>Select a language and focus area</li>
                      <li>Click <span className="text-gray-500">Review Code</span></li>
                    </ol>
                  </div>
                </div>
              )}
            </div>
          </div>
        </main>
      </div>

      <Toast toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
