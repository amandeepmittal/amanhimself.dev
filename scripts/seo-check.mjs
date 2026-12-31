#!/usr/bin/env node

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { select, selectAll } from 'hast-util-select';
import rehypeParse from 'rehype-parse';
import { unified } from 'unified';

const DIST = process.argv[2] ?? 'dist';
const ORIGIN = 'https://amanhimself.dev';
const DAY_MS = 24 * 60 * 60 * 1000;
const DESCRIPTION_MIN_LENGTH = 40;
const DESCRIPTION_MAX_LENGTH = 160;
const INDEXABLE_PAGES_LEFT_OUT_OF_SITEMAP = new Set(['/posts-count/']);

const PAGE_FIELDS = ['@id', 'url', 'name', 'description', 'isPartOf', 'author'];
const APP_FIELDS = [
  '@id',
  'name',
  'url',
  'description',
  'image',
  'applicationCategory',
  'operatingSystem',
  'offers'
];
const GRAPH_NODE_FIELDS = {
  WebSite: ['@id', 'name', 'url', 'description', 'author', 'publisher'],
  Person: ['@id', 'name', 'url', 'image', 'sameAs'],
  BlogPosting: [
    '@id',
    'headline',
    'description',
    'url',
    'image',
    'datePublished',
    'dateModified',
    'author',
    'publisher',
    'isPartOf'
  ],
  WebPage: PAGE_FIELDS,
  ProfilePage: [...PAGE_FIELDS, 'mainEntity'],
  CollectionPage: PAGE_FIELDS,
  SearchResultsPage: PAGE_FIELDS,
  FAQPage: [...PAGE_FIELDS, 'mainEntity'],
  MobileApplication: [...APP_FIELDS, 'installUrl'],
  SoftwareApplication: [...APP_FIELDS, 'downloadUrl'],
  BreadcrumbList: ['itemListElement']
};
const NESTED_NODE_FIELDS = {
  Person: ['name'],
  ListItem: ['position', 'name', 'item'],
  Question: ['name', 'acceptedAnswer'],
  Answer: ['text'],
  Offer: ['price', 'priceCurrency'],
  ContactPoint: ['contactType', 'email'],
  SearchAction: ['target', 'query-input'],
  EntryPoint: ['urlTemplate']
};
const PAGE_TYPES = new Set([
  'BlogPosting',
  'WebPage',
  'ProfilePage',
  'CollectionPage',
  'SearchResultsPage',
  'FAQPage'
]);
const URL_FIELDS = new Set([
  '@id',
  'url',
  'image',
  'item',
  'sameAs',
  'installUrl',
  'downloadUrl',
  'license',
  'urlTemplate'
]);
const DATE_FIELDS = new Set(['datePublished', 'dateModified']);
const ISO_DATE_TIME =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
const CONTENT_SIGNAL =
  /^Content-Signal: search=(yes|no), ai-input=(yes|no), ai-train=(yes|no)$/m;
const MARKDOWN_PAGE =
  /^---\n(?<frontmatter>[\s\S]*?)\n---\n\n> Site index: .+\n\n\S/;

const problems = [];
const fail = (where, what) => problems.push(`${where}: ${what}`);
const show = value => JSON.stringify(value) ?? 'missing';
const readDist = file => readFileSync(join(DIST, file), 'utf8');
const parser = unified().use(rehypeParse);

const isEmpty = value =>
  value === undefined ||
  value === null ||
  (typeof value === 'string' && !value.trim()) ||
  (Array.isArray(value) && value.length === 0);

const isBuilt = url => {
  const path = decodeURI(new URL(url).pathname);
  const file = join(DIST, path.endsWith('/') ? `${path}index.html` : path);
  return statSync(file, { throwIfNoEntry: false })?.isFile() ?? false;
};

const checkUrl = (where, field, value) => {
  if (!URL.canParse(value) || !value.startsWith('https://')) {
    fail(where, `${field} is ${show(value)}, not a full https URL`);
  } else if (new URL(value).origin === ORIGIN && !isBuilt(value)) {
    fail(where, `${field} points to ${value}, which the build did not create`);
  }
};

const isReference = node =>
  Boolean(node['@id']) &&
  Object.keys(node).every(field => field === '@id' || field === '@type');

const checkReference = (where, id, ids) => {
  if (!String(id).includes('#')) checkUrl(where, '@id', id);
  else if (!ids.has(id)) {
    fail(where, `structured data refers to unknown @id ${show(id)}`);
  }
};

const checkJsonLdNode = (where, node, ids, requiredFields) => {
  const type = node['@type'];
  if (!Object.hasOwn(requiredFields, type)) {
    fail(where, `structured data type ${show(type)} is not one this site uses`);
  } else {
    for (const field of requiredFields[type]) {
      if (isEmpty(node[field])) fail(where, `${type}.${field} is missing`);
    }
  }

  for (const [field, value] of Object.entries(node)) {
    for (const item of [value].flat()) {
      if (item && typeof item === 'object') {
        if (isReference(item)) checkReference(where, item['@id'], ids);
        else checkJsonLdNode(where, item, ids, NESTED_NODE_FIELDS);
      } else if (URL_FIELDS.has(field)) {
        checkUrl(where, `${type}.${field}`, item);
      } else if (
        DATE_FIELDS.has(field) &&
        !(ISO_DATE_TIME.test(item) && Date.parse(item))
      ) {
        fail(where, `${type}.${field} is ${show(item)}, not a full ISO date`);
      }
    }
  }

  if (Date.parse(node.dateModified) < Date.parse(node.datePublished)) {
    fail(where, `${type}.dateModified is earlier than datePublished`);
  }
  if (type === 'BreadcrumbList') {
    const positions = [node.itemListElement].flat().map(item => item?.position);
    if (positions.some((position, index) => position !== index + 1)) {
      fail(where, `breadcrumb positions are ${show(positions)}, not 1, 2, 3`);
    }
  }
};

const checkJsonLd = (path, head) => {
  const scripts = selectAll('script[type="application/ld+json"]', head);
  if (scripts.length !== 1) {
    fail(path, `${scripts.length} structured data blocks, not 1`);
    return;
  }

  let data;
  try {
    data = JSON.parse(scripts[0].children[0]?.value ?? '');
  } catch (error) {
    fail(path, `structured data is not valid JSON: ${error.message}`);
    return;
  }

  const graph = data['@graph'];
  if (data['@context'] !== 'https://schema.org' || !Array.isArray(graph)) {
    fail(path, 'structured data needs the schema.org @context and a @graph');
    return;
  }

  const ids = new Set(graph.map(node => node['@id']));
  for (const node of graph) {
    checkJsonLdNode(path, node, ids, GRAPH_NODE_FIELDS);
  }
  for (const type of ['WebSite', 'Person']) {
    if (!graph.some(node => node['@type'] === type)) {
      fail(path, `structured data has no ${type}`);
    }
  }
  const pageNode = graph.find(node => PAGE_TYPES.has(node['@type']));
  if (pageNode?.url !== ORIGIN + path) {
    fail(path, 'structured data does not describe this page');
  }
};

const checkMarkdown = (path, head) => {
  const href = select('link[type="text/markdown"]', head)?.properties.href;
  if (!href) {
    if (select('meta[property="og:type"][content="article"]', head)) {
      fail(path, 'post has no link to its Markdown version');
    }
    return;
  }
  if (!existsSync(join(DIST, href))) {
    fail(path, `Markdown version ${href} does not exist`);
    return;
  }

  const frontmatter = readDist(href).match(MARKDOWN_PAGE)?.groups.frontmatter;
  if (!frontmatter) {
    fail(href, 'Markdown version is empty or malformed');
    return;
  }
  for (const field of ['title', 'description']) {
    if (!new RegExp(`^${field}: "[^"]`, 'm').test(frontmatter)) {
      fail(href, `Markdown version has no ${field}`);
    }
  }
  if (!frontmatter.includes(`url: "${ORIGIN}${path}"`)) {
    fail(href, `Markdown version does not name ${ORIGIN}${path} as its url`);
  }
};

const checkPage = file => {
  const path = `/${file.slice(0, -'index.html'.length)}`;
  const html = readDist(file);
  const head = parser.parse(html.slice(0, html.indexOf('</head>')));
  const contents = selector =>
    selectAll(selector, head).map(meta => String(meta.properties.content));

  const titles = selectAll('title', head).map(
    title => title.children[0]?.value.trim() ?? ''
  );
  if (titles.length !== 1 || !titles[0]) {
    fail(path, `title is ${show(titles)}, not one title`);
  }

  const descriptions = contents('meta[name="description"]');
  const [description = ''] = descriptions;
  if (descriptions.length !== 1 || !description.trim()) {
    fail(path, 'needs one meta description');
  } else if (
    description.length < DESCRIPTION_MIN_LENGTH ||
    description.length > DESCRIPTION_MAX_LENGTH
  ) {
    fail(
      path,
      `description is ${description.length} characters, not ${DESCRIPTION_MIN_LENGTH} to ${DESCRIPTION_MAX_LENGTH}: ${show(description)}`
    );
  }

  const canonicals = selectAll('link[rel="canonical"]', head).map(
    link => link.properties.href
  );
  if (canonicals.length !== 1 || canonicals[0] !== ORIGIN + path) {
    fail(path, `canonical is ${show(canonicals)}, not ${ORIGIN}${path}`);
  }
  if (!select('link[rel="llms-txt"][href="/llms.txt"]', head)) {
    fail(path, 'no link to /llms.txt');
  }
  if (!select('link[type="application/rss+xml"][href="/rss.xml"]', head)) {
    fail(path, 'no link to /rss.xml');
  }
  if (select('html.false, html.undefined', head)) {
    fail(path, '<html> has a class named "false" or "undefined"');
  }

  checkJsonLd(path, head);
  checkMarkdown(path, head);

  return {
    path,
    title: titles[0],
    description,
    noindex: contents('meta[name="robots"]').some(value =>
      value.includes('noindex')
    )
  };
};

const checkDuplicates = (pages, field) => {
  const pathsByValue = Map.groupBy(pages, page => page[field]);
  for (const [value, matches] of pathsByValue) {
    if (value && matches.length > 1) {
      const paths = matches.map(page => page.path).join(', ');
      fail(paths, `these pages share the ${field} ${show(value)}`);
    }
  }
};

const checkSitemap = pages => {
  const entries = [
    ...readDist('sitemap.xml').matchAll(/<url>([\s\S]*?)<\/url>/g)
  ].map(([, entry]) => ({
    url: entry.match(/<loc>([^<]*)<\/loc>/)?.[1],
    lastmod: entry.match(/<lastmod>([^<]*)<\/lastmod>/)?.[1]
  }));
  const urls = new Set(entries.map(entry => entry.url));
  if (urls.size !== entries.length) {
    fail('sitemap.xml', 'lists the same URL more than once');
  }

  const pagesByUrl = new Map(pages.map(page => [ORIGIN + page.path, page]));
  for (const { url, lastmod } of entries) {
    const page = pagesByUrl.get(url);
    if (!page) fail('sitemap.xml', `lists ${show(url)}, which is not a page`);
    else if (page.noindex) fail('sitemap.xml', `lists ${url}, a noindex page`);

    const time = Date.parse(lastmod);
    if (!time || new Date(time).toISOString().slice(0, 10) !== lastmod) {
      fail('sitemap.xml', `${url} has lastmod ${show(lastmod)}, not a date`);
    } else if (time > Date.now() + DAY_MS) {
      fail('sitemap.xml', `${url} has lastmod ${lastmod}, in the future`);
    }
  }

  for (const { path, noindex } of pages) {
    if (
      !noindex &&
      !urls.has(ORIGIN + path) &&
      !INDEXABLE_PAGES_LEFT_OUT_OF_SITEMAP.has(path)
    ) {
      fail('sitemap.xml', `does not list ${ORIGIN}${path}`);
    }
  }
};

const checkRobots = () => {
  const robots = readDist('robots.txt');
  const groups = robots
    .split(/^(?=User-agent: )/m)
    .filter(group => group.startsWith('User-agent: '));
  if (!/^User-agent: \*$/m.test(robots)) {
    fail('robots.txt', 'has no "User-agent: *"');
  }
  for (const group of groups) {
    if (!CONTENT_SIGNAL.test(group)) {
      fail('robots.txt', `no Content-Signal for "${group.split('\n')[0]}"`);
    }
  }
  if (!robots.split('\n').includes(`Sitemap: ${ORIGIN}/sitemap.xml`)) {
    fail('robots.txt', 'does not name the sitemap');
  }
};

const pages = readdirSync(DIST, { recursive: true })
  .filter(file => file.endsWith('index.html'))
  .map(checkPage);
checkDuplicates(pages, 'title');
checkDuplicates(pages, 'description');
checkSitemap(pages);
checkRobots();
for (const file of ['llms.txt', 'rss.xml']) {
  if (!existsSync(join(DIST, file))) fail(file, 'does not exist');
}

if (problems.length) {
  console.error(`seo-check: problems found: ${problems.length}`);
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}
console.log(`seo-check: ${pages.length} pages, no problems`);
