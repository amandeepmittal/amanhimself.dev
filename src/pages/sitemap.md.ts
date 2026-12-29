import type { APIRoute } from 'astro';
import { SITE } from '@config';
import {
  getSitemapEntries,
  type SitemapEntry,
  type SitemapSection
} from '@utils/sitemapEntries';

const SECTIONS: SitemapSection[] = [
  'Main pages',
  'Apps',
  'Blog archive and tags',
  'Blog posts'
];

const absolute = (path: string) => new URL(path, SITE.website).href;

const cleanInline = (text: string) => text.replace(/\s+/g, ' ').trim();

const escapeLinkLabel = (text: string) =>
  cleanInline(text).replace(/\[/g, '\\[').replace(/\]/g, '\\]');

const formatEntry = (entry: SitemapEntry) => {
  const href = entry.mdUrl ?? entry.url;
  const label = escapeLinkLabel(entry.title);
  const summary = cleanInline(entry.summary);
  return `- [${label}](${href}) | Type: ${entry.type} | Lastmod: ${entry.lastmod} | Summary: ${summary}`;
};

export const GET: APIRoute = async () => {
  const entries = await getSitemapEntries();
  const sections = SECTIONS.map(section => {
    const items = entries.filter(entry => entry.section === section);
    return [`## ${section}`, '', ...items.map(formatEntry)].join('\n');
  });

  const intro = `A page index for agents with each page's type, last modified date, and summary. Main pages, apps, and blog posts link to their Markdown (\`.md\`) files. Blog archive and tag pages link to HTML. See [llms.txt](${absolute('/llms.txt')}) for a shorter overview or [sitemap.xml](${absolute('/sitemap.xml')}) for the XML sitemap.`;

  const body = [
    `# ${SITE.title} sitemap`,
    '',
    intro,
    '',
    sections.join('\n\n'),
    ''
  ].join('\n');

  return new Response(body, {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' }
  });
};
