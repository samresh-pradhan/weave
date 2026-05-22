import { JSDOM } from 'jsdom';
import { Readability } from '@mozilla/readability';

export interface FetchedContent {
  title: string;
  text: string;
  imageUrl?: string;
  author?: string;
  excerpt?: string;
}

export async function fetchPageContent(url: string): Promise<FetchedContent> {
  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (compatible; WeaveBot/1.0; +https://weave.app)',
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const html = await response.text();
    const dom = new JSDOM(html, { url });
    const reader = new Readability(dom.window.document);
    const article = reader.parse();

    if (!article) {
      // Fallback: grab title and meta description
      const titleEl = dom.window.document.querySelector('title');
      const metaDesc = dom.window.document.querySelector(
        'meta[name="description"]'
      );
      const ogImage = dom.window.document.querySelector(
        'meta[property="og:image"]'
      );
      return {
        title: titleEl?.textContent?.trim() || url,
        text: metaDesc?.getAttribute('content') || '',
        imageUrl: ogImage?.getAttribute('content') || undefined,
      };
    }

    // Extract og:image if available
    const ogImage = dom.window.document.querySelector(
      'meta[property="og:image"]'
    );

    return {
      title: article.title || url,
      text: article.textContent?.substring(0, 8000) || '', // cap at 8k chars
      imageUrl: ogImage?.getAttribute('content') || undefined,
      author: article.byline || undefined,
      excerpt: article.excerpt || undefined,
    };
  } catch (err) {
    console.warn(`Failed to fetch ${url}:`, err);
    return {
      title: url,
      text: '',
    };
  }
}
