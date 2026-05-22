import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { Flashcard } from '../types';

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// ─── Summarise ────────────────────────────────────────────────────────────────

export async function summarise(title: string, text: string): Promise<string> {
  if (!text.trim()) return '';

  const message = await anthropic.messages.create({
    model: 'claude-haiku-4-5',
    max_tokens: 150,
    messages: [
      {
        role: 'user',
        content: `Summarise the following web content in 2-3 concise sentences. Focus on the core idea. Be factual and direct.

Title: ${title}

Content:
${text.substring(0, 4000)}

Summary:`,
      },
    ],
  });

  const block = message.content[0];
  return block.type === 'text' ? block.text.trim() : '';
}

// ─── Auto-tag ─────────────────────────────────────────────────────────────────

export async function autoTag(
  title: string,
  summary: string
): Promise<{ tags: string[]; entities: string[] }> {
  const message = await anthropic.messages.create({
    model: 'claude-haiku-4-5',
    max_tokens: 100,
    messages: [
      {
        role: 'user',
        content: `Given this content, respond with JSON only (no markdown):
{
  "tags": ["tag1", "tag2", "tag3"],       // 3-5 broad topic tags (lowercase)
  "entities": ["entity1", "entity2"]      // 2-4 key people/products/companies mentioned
}

Title: ${title}
Summary: ${summary}`,
      },
    ],
  });

  try {
    const block = message.content[0];
    const text = block.type === 'text' ? block.text.trim() : '{}';
    const parsed = JSON.parse(text);
    return {
      tags: Array.isArray(parsed.tags) ? parsed.tags.slice(0, 5) : [],
      entities: Array.isArray(parsed.entities) ? parsed.entities.slice(0, 4) : [],
    };
  } catch {
    return { tags: [], entities: [] };
  }
}

// ─── Embeddings ───────────────────────────────────────────────────────────────

export async function generateEmbedding(text: string): Promise<number[]> {
  const response = await openai.embeddings.create({
    model: 'text-embedding-3-small',
    input: text.substring(0, 8000),
  });
  return response.data[0].embedding;
}

// ─── Flashcards ───────────────────────────────────────────────────────────────

export async function generateFlashcards(
  topic: string,
  bookmarks: Array<{ title: string; summary: string; url: string }>
): Promise<Flashcard[]> {
  const context = bookmarks
    .map((b, i) => `[${i + 1}] ${b.title}\n${b.summary}\nSource: ${b.url}`)
    .join('\n\n');

  const message = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 1500,
    messages: [
      {
        role: 'user',
        content: `You are a learning assistant. Based on the following saved content about "${topic}", generate 6-8 flashcards.

Each card tests a single key idea. Use a question or prompt on the front, a concise answer on the back.
Respond with JSON only (no markdown):
[
  {
    "front": "question or prompt",
    "back": "concise answer",
    "source_url": "url of the source",
    "source_title": "title of the source"
  }
]

Content:
${context}`,
      },
    ],
  });

  try {
    const block = message.content[0];
    const text = block.type === 'text' ? block.text.trim() : '[]';
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

// ─── Synthesis ────────────────────────────────────────────────────────────────

export async function synthesiseTopic(
  topic: string,
  bookmarks: Array<{ title: string; summary: string; url: string }>
): Promise<string> {
  const context = bookmarks
    .map((b) => `## ${b.title}\n${b.summary}\n(${b.url})`)
    .join('\n\n');

  const message = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 1000,
    messages: [
      {
        role: 'user',
        content: `You are a knowledge assistant. Synthesise the following saved content about "${topic}" into a coherent, structured summary.

Write it as a short essay or structured note (with headers if helpful). Highlight key themes, patterns, and the most important insights. Be concise — aim for 300-500 words.

Content:
${context}`,
      },
    ],
  });

  const block = message.content[0];
  return block.type === 'text' ? block.text.trim() : '';
}
