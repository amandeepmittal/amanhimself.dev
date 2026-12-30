import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { getCollection, type CollectionEntry } from 'astro:content';
import { SITE } from '@config';
import type { PostListItem } from '../types';
import getBlogListPosts from './getBlogListPosts';
import getPageNumbers from './getPageNumbers';
import getPostsByTag from './getPostsByTag';
import getSortedPosts from './getSortedPosts';
import getUniqueTags from './getUniqueTags';
import isIndexedTag from './isIndexedTag';
import { postDescription } from './postDescription';
import { publishedPostFilter } from './postFilter';

export type SitemapSection =
  'Main pages' | 'Apps' | 'Blog archive and tags' | 'Blog posts';

export interface SitemapEntry {
  path: string;
  url: string;
  mdUrl?: string;
  title: string;
  section: SitemapSection;
  type: string;
  lastmod: string;
  summary: string;
}

type StaticPageMeta = {
  title: string;
  section: 'Main pages' | 'Apps';
  type: string;
  lastmod: string;
};

const EXCLUDED_ROUTES = new Set(['/404/', '/search/', '/posts-count/']);
const PROGRAMMATIC_ROUTES = new Set(['/', '/blog/', '/tags/']);

const visibleLastUpdate = (file: string) => {
  const source = readFileSync(resolve(process.cwd(), file), 'utf8');
  const visibleDate = source.match(/^_Last Update: (.+)_\s*$/m)?.[1];
  const date = new Date(`${visibleDate} UTC`);
  const expectedDate = date.toLocaleDateString('en-US', {
    dateStyle: 'long',
    timeZone: 'UTC'
  });
  if (visibleDate !== expectedDate) {
    throw new Error(
      `${file} needs a line with a valid date in this format: _Last Update: December 26, 2026_`
    );
  }
  return formatDate(date);
};

const STATIC_PAGE_META: Record<string, StaticPageMeta> = {
  '/about/': {
    title: 'About',
    section: 'Main pages',
    type: 'Page',
    lastmod: '2026-07-19'
  },
  '/now/': {
    title: 'Now',
    section: 'Main pages',
    type: 'Page',
    get lastmod() {
      return visibleLastUpdate('src/pages/now.md');
    }
  },
  '/ai/': {
    title: 'AI',
    section: 'Main pages',
    type: 'Page',
    lastmod: '2025-12-24'
  },
  '/projects/': {
    title: 'Projects',
    section: 'Main pages',
    type: 'Page',
    lastmod: '2026-09-04'
  },
  '/slash/': {
    title: 'Slashes a.k.a. Other pages',
    section: 'Main pages',
    type: 'Page',
    lastmod: '2026-01-27'
  },
  '/been/': {
    title: 'Been',
    section: 'Main pages',
    type: 'Page',
    lastmod: '2026-01-09'
  },
  '/links/': {
    title: 'All Links',
    section: 'Main pages',
    type: 'Page',
    lastmod: '2025-12-04'
  },
  '/rht/': {
    title: 'RHT: Reading Habit Tracker',
    section: 'Apps',
    type: 'App',
    lastmod: '2026-07-22'
  },
  '/rht/privacy/': {
    title: 'RHT: Reading Habit Tracker Privacy Policy',
    section: 'Apps',
    type: 'Privacy',
    lastmod: '2026-07-16'
  },
  '/rht/support/': {
    title: 'RHT: Reading Habit Tracker Support',
    section: 'Apps',
    type: 'Support',
    lastmod: '2026-07-05'
  },
  '/lasttimei/': {
    title: 'Last Time I',
    section: 'Apps',
    type: 'App',
    lastmod: '2026-02-14'
  },
  '/lasttimei/privacy/': {
    title: 'Last Time I Privacy Policy',
    section: 'Apps',
    type: 'Privacy',
    lastmod: '2026-01-25'
  },
  '/lasttimei/support/': {
    title: 'Last Time I Support',
    section: 'Apps',
    type: 'Support',
    lastmod: '2026-01-25'
  },
  '/skillsbar/': {
    title: 'SkillsBar',
    section: 'Apps',
    type: 'App',
    lastmod: '2026-07-12'
  }
};

const withTrailingSlash = (path: string) =>
  path.endsWith('/') ? path : `${path}/`;

export const staticPageLastmod = (path: string): string | undefined =>
  STATIC_PAGE_META[withTrailingSlash(path)]?.lastmod;

export const staticPageMarkdownPath = (path: string): string | undefined => {
  const route = withTrailingSlash(path);
  if (route === '/') return '/index.md';
  return Object.hasOwn(STATIC_PAGE_META, route)
    ? `${route.slice(0, -1)}.md`
    : undefined;
};

const absolute = (path: string) => new URL(path, SITE.website).href;

const formatDate = (value: Date | string) =>
  new Date(value).toISOString().split('T')[0];

const postDate = (post: PostListItem) =>
  new Date(post.data.modDatetime ?? post.data.pubDatetime);

const latestPostDate = (posts: PostListItem[], fallback: string) => {
  if (posts.length === 0) return fallback;
  const maxTime = Math.max(...posts.map(post => postDate(post).getTime()));
  return formatDate(new Date(maxTime));
};

const walkPageFiles = (dir: string): string[] => {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkPageFiles(fullPath));
    } else if (entry.name.endsWith('.astro') || entry.name.endsWith('.md')) {
      files.push(fullPath);
    }
  }
  return files;
};

const fileToRoute = (pagesDir: string, filePath: string): string | null => {
  const rel = relative(pagesDir, filePath).split('\\').join('/');
  if (rel.includes('[')) return null;
  const withoutExt = rel.replace(/\.(astro|md)$/, '');
  if (withoutExt === 'index') return '/';
  if (withoutExt.endsWith('/index')) {
    return `/${withoutExt.slice(0, -'/index'.length)}/`;
  }
  return `/${withoutExt}/`;
};

const unquoteYaml = (value: string) => {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
  ) {
    return trimmed.slice(1, -1).replace(/''/g, "'").replace(/\\"/g, '"');
  }
  return trimmed;
};

const extractFrontmatterField = (source: string, field: string) => {
  const fmMatch = source.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fmMatch) return undefined;
  const fieldMatch = fmMatch[1].match(new RegExp(`^${field}:\\s*(.+)$`, 'm'));
  return fieldMatch ? unquoteYaml(fieldMatch[1]) : undefined;
};

const extractAstroLayoutDescription = (source: string) => {
  const layoutMatch = source.match(/<Layout\b[\s\S]*?>/);
  if (!layoutMatch) return undefined;
  const descMatch = layoutMatch[0].match(
    /\bdescription=(?:"([^"]+)"|'([^']+)')/
  );
  return descMatch?.[1] ?? descMatch?.[2];
};

const discoverStaticEntries = (): {
  mainEntries: SitemapEntry[];
  appEntries: SitemapEntry[];
} => {
  const pagesDir = resolve(process.cwd(), 'src/pages');
  if (!existsSync(pagesDir)) {
    throw new Error(`Sitemap pages directory not found: ${pagesDir}`);
  }

  const discoveredFiles = new Map<string, string>();
  for (const filePath of walkPageFiles(pagesDir)) {
    const route = fileToRoute(pagesDir, filePath);
    if (
      !route ||
      EXCLUDED_ROUTES.has(route) ||
      PROGRAMMATIC_ROUTES.has(route)
    ) {
      continue;
    }
    discoveredFiles.set(route, filePath);
  }

  const missingMeta = [...discoveredFiles.keys()].filter(
    route => !Object.hasOwn(STATIC_PAGE_META, route)
  );
  if (missingMeta.length > 0) {
    throw new Error(
      `Sitemap metadata missing for discovered page(s): ${missingMeta.join(', ')}. Add them to STATIC_PAGE_META or EXCLUDED_ROUTES in src/utils/sitemapEntries.ts.`
    );
  }

  const staleMeta = Object.keys(STATIC_PAGE_META).filter(
    route => !discoveredFiles.has(route)
  );
  if (staleMeta.length > 0) {
    throw new Error(
      `STATIC_PAGE_META references missing page(s): ${staleMeta.join(', ')}. Remove them from src/utils/sitemapEntries.ts.`
    );
  }

  const mainEntries: SitemapEntry[] = [];
  const appEntries: SitemapEntry[] = [];

  for (const [route, meta] of Object.entries(STATIC_PAGE_META)) {
    const filePath = discoveredFiles.get(route)!;
    const source = readFileSync(filePath, 'utf8');
    const isMarkdown = filePath.endsWith('.md');
    const summary = isMarkdown
      ? extractFrontmatterField(source, 'description')
      : extractAstroLayoutDescription(source);
    if (!summary) {
      throw new Error(
        `Could not extract page description for ${route} from ${filePath}.`
      );
    }

    const { lastmod } = meta;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(lastmod)) {
      throw new Error(`Invalid lastmod "${lastmod}" for ${route}.`);
    }

    const title = isMarkdown
      ? (extractFrontmatterField(source, 'title') ?? meta.title)
      : meta.title;

    const entry: SitemapEntry = {
      path: route,
      url: absolute(route),
      mdUrl: absolute(staticPageMarkdownPath(route)!),
      title,
      section: meta.section,
      type: meta.type,
      lastmod,
      summary
    };

    if (meta.section === 'Main pages') {
      mainEntries.push(entry);
    } else {
      appEntries.push(entry);
    }
  }

  return { mainEntries, appEntries };
};

export async function getSitemapEntries(): Promise<SitemapEntry[]> {
  const allPosts = await getCollection('blog');
  const sortedPosts = getSortedPosts(allPosts);
  const publishedPosts = allPosts.filter(publishedPostFilter);
  const blogListPosts = getBlogListPosts(allPosts);
  const latestLocalPostDate = latestPostDate(sortedPosts, '2026-12-23');
  const latestBlogListDate = latestPostDate(blogListPosts, latestLocalPostDate);

  const { mainEntries: staticMainEntries, appEntries } =
    discoverStaticEntries();

  const homeEntry: SitemapEntry = {
    path: '/',
    url: absolute('/'),
    mdUrl: absolute(staticPageMarkdownPath('/')!),
    title: 'Home',
    section: 'Main pages',
    type: 'Home',
    lastmod: latestBlogListDate,
    summary: SITE.desc
  };

  const mainEntries: SitemapEntry[] = [homeEntry, ...staticMainEntries];

  const blogPageNumbers = getPageNumbers(blogListPosts.length);
  const totalBlogPages = blogPageNumbers.length;
  const totalPostsCount = publishedPosts.length;

  const blogArchiveEntries: SitemapEntry[] = blogPageNumbers.map(pageNum => {
    const path = pageNum === 1 ? '/blog/' : `/blog/${pageNum}/`;
    const title = pageNum === 1 ? 'Blog' : `Blog, page ${pageNum}`;
    const summary =
      pageNum > 1
        ? `Page ${pageNum} of ${totalBlogPages} in the amanhimself.dev blog archive (${totalPostsCount} posts). Articles on code, docs, Expo, React Native, and AI by Aman Mittal.`
        : `Archive of ${totalPostsCount} posts by Aman Mittal on amanhimself.dev covering Expo, React Native, technical writing, docs-as-code, and AI workflows.`;

    return {
      path,
      url: absolute(path),
      title,
      section: 'Blog archive and tags',
      type: 'Archive',
      lastmod: latestBlogListDate,
      summary
    };
  });

  const tags = getUniqueTags(publishedPosts);
  const tagsIndexEntry: SitemapEntry = {
    path: '/tags/',
    url: absolute('/tags/'),
    title: 'Tags',
    section: 'Blog archive and tags',
    type: 'Index',
    lastmod: latestLocalPostDate,
    summary: `Browse all ${tags.length} topic tags across ${totalPostsCount} blog posts on amanhimself.dev, from React Native, Expo, and TypeScript to AI agents and writing.`
  };

  const tagEntries: SitemapEntry[] = tags.flatMap(({ tag, tagName }) => {
    const tagPosts: CollectionEntry<'blog'>[] = getPostsByTag(allPosts, tag);
    if (!isIndexedTag(tagPosts.length)) return [];

    const tagPages = getPageNumbers(tagPosts.length);
    const totalTagPages = tagPages.length;
    const tagLastmod = latestPostDate(tagPosts, latestLocalPostDate);
    const postLabel = tagPosts.length === 1 ? 'post' : 'posts';

    return tagPages.map(pageNum => {
      const path = pageNum === 1 ? `/tags/${tag}/` : `/tags/${tag}/${pageNum}/`;
      const title =
        pageNum === 1 ? `Tag: ${tagName}` : `Tag: ${tagName}, page ${pageNum}`;
      const pageDetail =
        pageNum > 1 ? ` (page ${pageNum} of ${totalTagPages})` : '';
      const summary = `Browse ${tagPosts.length} ${postLabel} tagged "${tagName}" on amanhimself.dev${pageDetail}. Technical guides, engineering notes, and articles written by Aman Mittal.`;

      return {
        path,
        url: absolute(path),
        title,
        section: 'Blog archive and tags',
        type: 'Tag',
        lastmod: tagLastmod,
        summary
      };
    });
  });

  const postEntries: SitemapEntry[] = sortedPosts.map(post => {
    const path = `/blog/${post.id}/`;
    return {
      path,
      url: absolute(path),
      mdUrl: absolute(`/blog/${post.id}.md`),
      title: post.data.title,
      section: 'Blog posts',
      type: 'Post',
      lastmod: formatDate(postDate(post)),
      summary: postDescription(post) || SITE.desc
    };
  });

  return [
    ...mainEntries,
    ...appEntries,
    ...blogArchiveEntries,
    tagsIndexEntry,
    ...tagEntries,
    ...postEntries
  ];
}
