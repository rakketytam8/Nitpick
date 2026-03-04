import Anthropic from '@anthropic-ai/sdk';
import { NextRequest } from 'next/server';

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const SYSTEM_PROMPT =
  'You are a senior code reviewer. Analyze the provided code for bugs, security issues, ' +
  'performance problems, readability, and best practices. Be specific and reference line numbers. ' +
  'Format your response in markdown.';

export async function POST(req: NextRequest) {
  let code: string;
  let language: string;

  try {
    const body = await req.json();
    code = body.code;
    language = body.language;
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

  const userMessage = `Please review the following ${language} code:\n\n\`\`\`${language}\n${code}\n\`\`\``;

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();

      try {
        const anthropicStream = client.messages.stream({
          model: 'claude-sonnet-4-5-20250514',
          max_tokens: 2048,
          system: SYSTEM_PROMPT,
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
