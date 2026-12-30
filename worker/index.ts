interface Env {
  ASSETS: { fetch: typeof fetch };
}

const ORIGIN = 'https://amanhimself.dev';
const MARKDOWN_TYPE = 'text/markdown; charset=utf-8';
const MARKDOWN_WITHOUT_PAGE = '/sitemap.md';

const NOT_FOUND = `# Page not found

There is no page at this address. Find a valid one here:

- [All pages](${ORIGIN}/sitemap.md)
- [Guide for AI agents](${ORIGIN}/llms.txt)
- [Home](${ORIGIN}/index.md)
`;

const parseAccept = (accept: string) => {
  const ranges = accept.split(',').map(range => {
    const [type, ...params] = range
      .split(';')
      .map(part => part.trim().toLowerCase());
    const weight = params.find(param => param.startsWith('q='));
    return { type, quality: weight ? Number(weight.slice(2)) || 0 : 1 };
  });
  const qualityOf = (...types: string[]) =>
    types
      .map(type => ranges.find(range => range.type === type)?.quality)
      .find(quality => quality !== undefined) ?? 0;

  const html = qualityOf('text/html', 'text/*', '*/*');
  const markdown = qualityOf('text/markdown');
  return {
    prefersMarkdown: markdown > 0 && markdown >= html,
    acceptsPage: accept.trim() === '' || html > 0 || markdown > 0
  };
};

const pagePathOf = (markdownPath: string) =>
  markdownPath === '/index.md' ? '/' : markdownPath.replace(/\.md$/, '/');

const markdownPathOf = (pagePath: string) =>
  `${pagePath.replace(/\/+$/, '') || '/index'}.md`;

const varyOnAccept = (response: Response) => {
  const negotiated = new Response(response.body, response);
  negotiated.headers.append('Vary', 'Accept');
  negotiated.headers.set('Cloudflare-CDN-Cache-Control', 'no-store');
  return negotiated;
};

const linkToPage = (response: Response, markdownPath: string) => {
  if (markdownPath === MARKDOWN_WITHOUT_PAGE) return response;
  const linked = new Response(response.body, response);
  linked.headers.append(
    'Link',
    `<${ORIGIN}${pagePathOf(markdownPath)}>; rel="canonical"`
  );
  return linked;
};

const textResponse = (
  request: Request,
  status: number,
  type: string,
  body: string
) =>
  new Response(request.method === 'HEAD' ? null : body, {
    status,
    headers: { 'Content-Type': type }
  });

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const isRead = request.method === 'GET' || request.method === 'HEAD';
    const isMarkdownFile = url.pathname.endsWith('.md');
    const isOtherFile = !isMarkdownFile && /\.[^/]+$/.test(url.pathname);
    if (!isRead || isOtherFile) return env.ASSETS.fetch(request);

    if (isMarkdownFile) {
      const file = await env.ASSETS.fetch(request);
      return file.status === 404
        ? textResponse(request, 404, MARKDOWN_TYPE, NOT_FOUND)
        : linkToPage(file, url.pathname);
    }

    const page = await env.ASSETS.fetch(request);
    const isRedirect = page.headers.has('Location');
    if (isRedirect) return page;

    const { prefersMarkdown, acceptsPage } = parseAccept(
      request.headers.get('Accept') ?? ''
    );
    if (page.status === 404)
      return varyOnAccept(
        prefersMarkdown
          ? textResponse(request, 404, MARKDOWN_TYPE, NOT_FOUND)
          : page
      );

    if (prefersMarkdown) {
      const markdownUrl = new URL(url);
      markdownUrl.pathname = markdownPathOf(url.pathname);
      const file = await env.ASSETS.fetch(new Request(markdownUrl, request));
      if (file.ok || file.status === 304)
        return varyOnAccept(linkToPage(file, markdownUrl.pathname));
    }

    if (!acceptsPage)
      return varyOnAccept(
        textResponse(
          request,
          406,
          'text/plain; charset=utf-8',
          'This page is available as text/html or text/markdown.\n'
        )
      );
    return varyOnAccept(page);
  }
};
