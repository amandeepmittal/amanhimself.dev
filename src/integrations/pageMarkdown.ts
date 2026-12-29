import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import type { AstroIntegration } from 'astro';
import { matches, select, selectAll } from 'hast-util-select';
import rehypeParse from 'rehype-parse';
import rehypeRemark from 'rehype-remark';
import remarkGfm from 'remark-gfm';
import remarkStringify from 'remark-stringify';
import { unified } from 'unified';
import { SITE } from '../config';
import { markdownDocument } from '../utils/markdownDocument';
import { cleanMarkdownForAgents } from '../utils/markdownForAgents';

type HastElement = NonNullable<ReturnType<typeof select>>;
type HastPage = ReturnType<typeof parser.parse>;

interface PageMetadata {
  '@id': string;
  name: string;
  description: string;
  dateModified: string;
}

const NON_CONTENT = '[aria-hidden="true"], img[alt=""], button, script, style';

const parser = unified().use(rehypeParse);
const converter = unified()
  .use(rehypeRemark)
  .use(remarkGfm)
  .use(remarkStringify, { bullet: '-', rule: '-' });

const removeNonContent = (element: HastElement) => {
  element.children = element.children.filter(
    child => child.type !== 'element' || !matches(NON_CONTENT, child)
  );
  for (const child of element.children) {
    if (child.type === 'element') removeNonContent(child);
  }
};

const moveCardLinksToHeadings = (main: HastElement) => {
  for (const link of selectAll('a:has(h2, h3)', main)) {
    const heading = select('h2, h3', link)!;
    heading.children = [{ ...link, children: heading.children }];
    link.tagName = 'div';
  }
};

const trimLinkText = (main: HastElement) => {
  for (const { children } of selectAll('a', main)) {
    const first = children.at(0);
    const last = children.at(-1);
    if (first?.type === 'text') first.value = first.value.trimStart();
    if (last?.type === 'text') last.value = last.value.trimEnd();
  }
};

const readMetadata = (jsonLd: HastElement, url: string): PageMetadata => {
  const [json] = jsonLd.children;
  const graph: PageMetadata[] =
    json.type === 'text' ? JSON.parse(json.value)['@graph'] : [];
  const metadata = graph.find(node => node['@id'] === `${url}#webpage`);
  if (!metadata) throw new Error(`No JSON-LD page node found for ${url}`);
  return metadata;
};

const pageToMarkdown = async (page: HastPage): Promise<string> => {
  const main = select('main', page)!;
  const url = String(select('link[rel="canonical"]', page)!.properties.href);
  const metadata = readMetadata(
    select('script[type="application/ld+json"]', page)!,
    url
  );

  removeNonContent(main);
  moveCardLinksToHeadings(main);
  trimLinkText(main);
  const body = converter.stringify(
    await converter.run({ type: 'root', children: [main] })
  );

  return markdownDocument(
    {
      title: metadata.name,
      description: metadata.description,
      url,
      dateModified: metadata.dateModified.split('T')[0],
      author: SITE.author
    },
    [cleanMarkdownForAgents(body)]
  );
};

export default function pageMarkdown(): AstroIntegration {
  return {
    name: 'page-markdown',
    hooks: {
      'astro:build:done': async ({ dir, pages, logger }) => {
        const written: string[] = [];
        for (const { pathname } of pages) {
          const htmlFile = new URL(`${pathname}index.html`, dir);
          if (!existsSync(htmlFile)) continue;
          const page = parser.parse(await readFile(htmlFile, 'utf8'));
          const link = select('link[type="text/markdown"]', page);
          if (!link) continue;
          const markdownFile = new URL(`.${link.properties.href}`, dir);
          if (existsSync(markdownFile)) continue;
          await writeFile(markdownFile, await pageToMarkdown(page));
          written.push(String(link.properties.href));
        }
        logger.info(`Generated ${written.length} pages: ${written.join(', ')}`);
      }
    }
  };
}
