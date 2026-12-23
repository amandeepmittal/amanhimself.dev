import type { APIRoute, GetStaticPaths } from 'astro';
import { SITE } from '@config';

const host = new URL(SITE.website).host;

const entry = (
  name: string,
  displayName: string,
  type: string,
  path: string,
  description: string,
  representativeQueries: string[]
) => ({
  identifier: `urn:air:${host}:blog:${name}`,
  displayName,
  type,
  url: new URL(path, SITE.website).href,
  description,
  representativeQueries
});

const catalog = {
  specVersion: '1.0',
  host: { displayName: SITE.title },
  entries: [
    entry(
      'llms-txt',
      `${SITE.title} index`,
      'text/plain',
      '/llms.txt',
      `Every post by ${SITE.author} with a link to its Markdown version and a summary, plus the main site pages.`,
      [
        `Which posts has ${SITE.author} written about Expo and React Native?`,
        `What has ${SITE.author} written about Claude Code?`,
        `How do I read a post on ${SITE.title} as Markdown?`
      ]
    ),
    entry(
      'sitemap',
      `${SITE.title} sitemap`,
      'text/markdown',
      '/sitemap.md',
      `A Markdown sitemap of the main pages, apps, archive, tags, and blog posts on ${SITE.title} with each page's type, last modified date, and summary. Blog posts link to Markdown files and other pages link to HTML.`,
      [
        `What pages exist on ${SITE.title} and when were they last updated?`,
        `Which apps and slash pages are on ${SITE.title}?`,
        `What is the full list of blog posts and tags on ${SITE.title}?`
      ]
    ),
    entry(
      'rss',
      `${SITE.title} RSS feed`,
      'application/rss+xml',
      '/rss.xml',
      `The 30 newest posts by ${SITE.author}, with the full text of each post.`,
      [
        `What has ${SITE.author} published recently?`,
        `How do I follow new posts on ${SITE.title}?`
      ]
    )
  ]
};

export const getStaticPaths = (() =>
  ['ai-catalog', 'ard'].map(name => ({
    params: { name }
  }))) satisfies GetStaticPaths;

export const GET: APIRoute = () =>
  new Response(`${JSON.stringify(catalog, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/ai-catalog+json' }
  });
