import type { APIRoute } from 'astro';
import { type CollectionEntry, getCollection } from 'astro:content';
import { SITE } from '@config';
import postFilter from '@utils/postFilter';
import { postDescription } from '@utils/postDescription';
import { cleanMarkdownForAgents } from '@utils/markdownForAgents';

const llmsUrl = new URL('/llms.txt', SITE.website).href;

const normalize = (value: string) =>
  value.replace(/\s*[\r\n\u2028\u2029]+\s*/g, ' ').trim();

const formatDate = (date: Date) => date.toISOString().split('T')[0];

const formatYamlValue = (value: string | string[]) =>
  Array.isArray(value)
    ? `[${value.map(item => JSON.stringify(item)).join(', ')}]`
    : JSON.stringify(value);

export async function getStaticPaths() {
  const posts = await getCollection('blog');
  return posts.filter(postFilter).map(post => ({
    params: { slug: post.id },
    props: { post }
  }));
}

export const GET: APIRoute = ({ props }) => {
  const { post } = props as { post: CollectionEntry<'blog'> };
  const title = normalize(post.data.title);
  const description = normalize(postDescription(post));
  const author = normalize(post.data.author);
  const tags = post.data.tags.map(normalize).filter(Boolean);
  const { pubDatetime, modDatetime } = post.data;
  const url = new URL(`/blog/${post.id}/`, SITE.website).href;

  const fields: [string, string | string[]][] = [['title', title]];
  if (description) fields.push(['description', description]);
  fields.push(['url', url], ['datePublished', formatDate(pubDatetime)]);
  if (modDatetime && modDatetime.getTime() !== pubDatetime.getTime()) {
    fields.push(['dateModified', formatDate(modDatetime)]);
  }
  if (author) fields.push(['author', author]);
  if (tags.length > 0) fields.push(['tags', tags]);

  const frontmatter = [
    '---',
    ...fields.map(([key, value]) => `${key}: ${formatYamlValue(value)}`),
    '---'
  ].join('\n');

  const body = cleanMarkdownForAgents(post.body ?? '', SITE.website);
  const sections = [
    frontmatter,
    `> Site index: fetch ${llmsUrl} for all posts and pages on ${SITE.title}.`,
    `# ${title}`
  ];
  if (body) sections.push(body);

  return new Response(`${sections.join('\n\n')}\n`, {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' }
  });
};
