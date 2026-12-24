import { SITE } from '@config';

export interface BreadcrumbItem {
  name: string;
  url: string;
  lowercase?: boolean;
}

const SEGMENT_LABELS: Record<string, string> = {
  about: 'About',
  ai: 'AI',
  been: 'Been',
  blog: 'Blog',
  lasttimei: 'Last Time I',
  links: 'Links',
  now: 'Now',
  'posts-count': 'Post counts',
  projects: 'Projects',
  rht: 'RHT',
  search: 'Search',
  skillsbar: 'SkillsBar',
  slash: 'Slashes',
  tags: 'Tags'
};

const normalizePathname = (pathname: string) => {
  if (
    pathname === '/' ||
    pathname.endsWith('/') ||
    pathname.endsWith('.html')
  ) {
    return pathname;
  }
  return `${pathname}/`;
};

export const buildBreadcrumbs = (
  pathname: string,
  current?: string
): BreadcrumbItem[] => {
  const trimmed = pathname.replace(/\/+$/, '');
  const segments = trimmed.split('/').slice(1).filter(Boolean);

  let isBlogPage = false;
  if (
    segments[0] === 'blog' &&
    segments.length === 2 &&
    /^\d+$/.test(segments[1])
  ) {
    segments.splice(0, 2, `Blog (page ${segments[1]})`);
    isBlogPage = true;
  }

  if (
    segments[0] === 'tags' &&
    segments.length === 3 &&
    /^\d+$/.test(segments[2])
  ) {
    const pageNum = Number(segments[2]);
    segments.splice(
      1,
      2,
      pageNum === 1 ? segments[1] : `${segments[1]} (page ${pageNum})`
    );
  }

  const normalizedPath = normalizePathname(pathname);
  const lastIndex = segments.length - 1;

  return [
    { name: 'Home', url: '/' },
    ...segments.map((segment, index) => {
      const isLast = index === lastIndex;
      const decoded = decodeURIComponent(segment);
      const mapped = index === 0 ? SEGMENT_LABELS[segment] : undefined;
      const name = isLast
        ? (current ?? mapped ?? decoded)
        : (mapped ?? decoded);
      const url = isLast ? normalizedPath : `/${segment}/`;
      const lowercase =
        isLast && !current && !isBlogPage && index > 0 && !mapped;
      return { name, url, ...(lowercase ? { lowercase: true } : {}) };
    })
  ];
};

export const breadcrumbListNode = (pathname: string, current?: string) => ({
  '@type': 'BreadcrumbList',
  itemListElement: buildBreadcrumbs(pathname, current).map((crumb, index) => ({
    '@type': 'ListItem',
    position: index + 1,
    name: crumb.name,
    item: new URL(crumb.url, SITE.website).href
  }))
});
