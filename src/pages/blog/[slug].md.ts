import type { APIRoute } from 'astro';
import { type CollectionEntry, getCollection } from 'astro:content';
import { SITE } from '@config';
import postFilter from '@utils/postFilter';
import { postDescription } from '@utils/postDescription';
import { markdownDocument } from '@utils/markdownDocument';
import { cleanMarkdownForAgents } from '@utils/markdownForAgents';

const normalize = (value: string) =>
  value.replace(/\s*[\r\n\u2028\u2029]+\s*/g, ' ').trim();

const formatDate = (date: Date) => date.toISOString().split('T')[0];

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
  const { pubDatetime, modDatetime } = post.data;
  const isModified =
    modDatetime && modDatetime.getTime() !== pubDatetime.getTime();

  const markdown = markdownDocument(
    {
      title,
      description: normalize(postDescription(post)),
      url: new URL(`/blog/${post.id}/`, SITE.website).href,
      datePublished: formatDate(pubDatetime),
      dateModified: isModified ? formatDate(modDatetime) : undefined,
      author: normalize(post.data.author),
      tags: post.data.tags.map(normalize).filter(Boolean)
    },
    [`# ${title}`, cleanMarkdownForAgents(post.body ?? '')]
  );

  return new Response(markdown, {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' }
  });
};
