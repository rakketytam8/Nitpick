import Anthropic from '@anthropic-ai/sdk';
import { NextRequest } from 'next/server';

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const BASE_PROMPT =
  'You are a senior code reviewer. Be specific and reference line numbers where relevant. ' +
  'Format your response in markdown.';

const FOCUS_PROMPTS: Record<string, string> = {
  general:
    'Analyze the code thoroughly covering bugs, security vulnerabilities, performance issues, ' +
    'readability, and best practices. Provide a balanced review across all areas.',
  security:
    'Focus primarily on security vulnerabilities — injection flaws, authentication issues, ' +
    'insecure data handling, exposure of sensitive information, and insecure dependencies. ' +
    'Still note any critical bugs or glaring issues outside security.',
  performance:
    'Focus primarily on performance — algorithmic complexity, unnecessary computations, ' +
    'memory usage, I/O inefficiencies, caching opportunities, and scalability concerns. ' +
    'Still note any critical bugs or security issues you spot.',
  'clean-code':
    'Focus primarily on code quality — naming clarity, function length and responsibility, ' +
    'code duplication, abstraction levels, readability, and adherence to SOLID principles. ' +
    'Still note any critical bugs or security issues you spot.',
};

export async function POST(req: NextRequest) {
  let code: string;
  let language: string;
  let focus: string;

  try {
    const body = await req.json();
    code = body.code;
    language = body.language;
    focus = body.focus ?? 'general';
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  if (!code || typeof code !== 'string') {
    return new Response(JSON.stringify({ error: '"code" is required and must be a string' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  if (!language || typeof language !== 'string') {
    return new Response(JSON.stringify({ error: '"language" is required and must be a string' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const focusPrompt = FOCUS_PROMPTS[focus] ?? FOCUS_PROMPTS.general;
  const systemPrompt = `${BASE_PROMPT}\n\n${focusPrompt}`;
  const userMessage = `Please review the following ${language} code:\n\n\`\`\`${language}\n${code}\n\`\`\``;

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();

      try {
        const anthropicStream = client.messages.stream({
          model: 'claude-sonnet-4-6',
          max_tokens: 2048,
          system: systemPrompt,
          messages: [{ role: 'user', content: userMessage }],
        });

        for await (const event of anthropicStream) {
          if (
            event.type === 'content_block_delta' &&
            event.delta.type === 'text_delta'
          ) {
            controller.enqueue(encoder.encode(event.delta.text));
          }
        }
      } catch (err) {
        const message =
          err instanceof Anthropic.APIError
            ? `Anthropic API error ${err.status}: ${err.message}`
            : 'An unexpected error occurred';
        controller.enqueue(encoder.encode(`\n\n**Error:** ${message}`));
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    },
  });
}
