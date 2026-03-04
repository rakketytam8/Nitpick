'use client';

import { useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

const MonacoEditor = dynamic(() => import('@monaco-editor/react'), { ssr: false });

const LANGUAGES = [
  { value: 'javascript', label: 'JavaScript' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'python', label: 'Python' },
  { value: 'rust', label: 'Rust' },
] as const;

type Language = (typeof LANGUAGES)[number]['value'];

const FOCUS_OPTIONS = [
  { value: 'general',    label: 'General' },
  { value: 'security',   label: 'Security' },
  { value: 'performance', label: 'Performance' },
  { value: 'clean-code', label: 'Clean Code' },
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

export default function Home() {
  const [language, setLanguage] = useState<Language>('javascript');
  const [code, setCode] = useState(DEFAULT_CODE.javascript);
  const [focus, setFocus] = useState<Focus>('general');
  const [review, setReview] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);
  const outputRef = useRef<HTMLDivElement>(null);

  function handleLanguageChange(lang: Language) {
    setLanguage(lang);
    setCode(DEFAULT_CODE[lang]);
  }

  function handleStop() {
    abortControllerRef.current?.abort();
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
        setReview(`**Error ${response.status}:** ${err.error ?? 'Request failed'}`);
        return;
      }

      if (!response.body) {
        setReview('**Error:** No response body received.');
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
          // Scroll output panel to bottom as content arrives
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
        setReview(`**Error:** ${(err as Error).message}`);
      }
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  }

  return (
    <div className="h-screen bg-gray-950 text-gray-100 flex flex-col overflow-hidden">
      {/* Header */}
      <header className="flex-shrink-0 border-b border-gray-800 px-6 py-4">
        <h1 className="text-lg font-semibold tracking-tight">
          Nitpick
        </h1>
      </header>

      {/* Main: stacks vertically on mobile, side-by-side on md+ */}
      <main className="flex-1 flex flex-col md:flex-row overflow-hidden">

        {/* Left panel — editor */}
        <div className="flex-1 flex flex-col overflow-hidden border-b border-gray-800 md:border-b-0 md:border-r min-h-[40vh] md:min-h-0">
          {/* Toolbar */}
          <div className="flex-shrink-0 flex items-center gap-3 px-4 py-3 border-b border-gray-800 bg-gray-900/50">
            <label
              htmlFor="language-select"
              className="text-xs font-medium text-gray-400 uppercase tracking-wider"
            >
              Language
            </label>
            <select
              id="language-select"
              value={language}
              onChange={(e) => handleLanguageChange(e.target.value as Language)}
              className="bg-gray-800 border border-gray-700 rounded-md px-3 py-1.5 text-sm text-gray-200 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 cursor-pointer"
            >
              {LANGUAGES.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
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
                    text-white transition-colors duration-150
                    shadow-lg shadow-blue-900/30"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z"
                    />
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
        </div>

        {/* Right panel — review output */}
        <div className="flex-1 flex flex-col overflow-hidden min-h-[40vh] md:min-h-0">
          {/* Toolbar */}
          <div className="flex-shrink-0 flex items-center gap-3 px-4 py-3 border-b border-gray-800 bg-gray-900/50">
            <label
              htmlFor="focus-select"
              className="text-xs font-medium text-gray-400 uppercase tracking-wider"
            >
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
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
            {isStreaming && (
              <span className="flex items-center gap-1.5 text-xs text-blue-400">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />
                Streaming…
              </span>
            )}
            {review && !isStreaming && (
              <button
                onClick={() => setReview('')}
                className="ml-auto text-xs text-gray-500 hover:text-gray-300 transition-colors"
              >
                Clear
              </button>
            )}
          </div>

          {/* Output area */}
          <div ref={outputRef} className="flex-1 overflow-y-auto p-4">
            {review ? (
              <div className="prose-review">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {review}
                </ReactMarkdown>
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center gap-3 select-none">
                <svg
                  className="w-10 h-10 text-gray-700"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M17.25 6.75L22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3l-4.5 16.5"
                  />
                </svg>
                <p className="text-gray-600 text-sm text-center leading-relaxed">
                  Paste your code on the left,
                  <br />
                  then click <span className="text-gray-500">Review Code</span>.
                </p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
