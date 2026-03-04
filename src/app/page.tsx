'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';

const MonacoEditor = dynamic(() => import('@monaco-editor/react'), { ssr: false });

const LANGUAGES = [
  { value: 'javascript', label: 'JavaScript' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'python', label: 'Python' },
  { value: 'rust', label: 'Rust' },
] as const;

type Language = (typeof LANGUAGES)[number]['value'];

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
  const [review, setReview] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  function handleLanguageChange(lang: Language) {
    setLanguage(lang);
    setCode(DEFAULT_CODE[lang]);
  }

  async function handleReview() {
    setIsLoading(true);
    setReview('');
    // Streaming logic wired up in a later step
    setIsLoading(false);
  }

  return (
    <div className="h-screen bg-gray-950 text-gray-100 flex flex-col overflow-hidden">
      {/* Header */}
      <header className="flex-shrink-0 border-b border-gray-800 px-6 py-4">
        <h1 className="text-lg font-semibold tracking-tight">
          <span className="text-blue-400">Code</span>Review AI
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

        {/* Center — Review Code button */}
        <div className="flex-shrink-0 flex items-center justify-center px-4 py-4 md:px-3 md:py-0 bg-gray-950">
          <button
            onClick={handleReview}
            disabled={isLoading || !code.trim()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium
              bg-blue-600 hover:bg-blue-500 active:bg-blue-700
              disabled:opacity-40 disabled:cursor-not-allowed
              text-white transition-colors duration-150
              shadow-lg shadow-blue-900/30 whitespace-nowrap"
          >
            {isLoading ? (
              <>
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Reviewing…
              </>
            ) : (
              <>
                <svg
                  className="w-4 h-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z"
                  />
                </svg>
                Review Code
              </>
            )}
          </button>
        </div>

        {/* Right panel — review output */}
        <div className="flex-1 flex flex-col overflow-hidden min-h-[40vh] md:min-h-0">
          {/* Toolbar */}
          <div className="flex-shrink-0 flex items-center px-4 py-3 border-b border-gray-800 bg-gray-900/50">
            <span className="text-xs font-medium text-gray-400 uppercase tracking-wider">
              Review Output
            </span>
            {review && (
              <button
                onClick={() => setReview('')}
                className="ml-auto text-xs text-gray-500 hover:text-gray-300 transition-colors"
              >
                Clear
              </button>
            )}
          </div>

          {/* Output area */}
          <div className="flex-1 overflow-y-auto p-4">
            {review ? (
              <p className="text-sm text-gray-300 leading-relaxed whitespace-pre-wrap">
                {review}
              </p>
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
