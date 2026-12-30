interface Env {
  ASSETS: { fetch: typeof fetch };
}

const ORIGIN = 'https://amanhimself.dev';
const MARKDOWN_TYPE = 'text/markdown; charset=utf-8';
const MARKDOWN_WITHOUT_PAGE = '/sitemap.md';
const Q_VALUE = /^(?:0(?:\.\d*)?|1(?:\.0*)?)$/;
const DISCOVERY_HEADERS = ['Link', 'X-Llms-Txt'] as const;

const NOT_FOUND = `# Page not found

There is no page at this address. Find a valid one here:

- [All pages](${ORIGIN}/sitemap.md)
- [Guide for AI agents](${ORIGIN}/llms.txt)
- [Home](${ORIGIN}/index.md)
`;

const parseAccept = (accept: string) => {
  const ranges: { type: string; quality: number }[] = [];
  for (const range of accept.split(',')) {
    const [type, ...params] = range
      .split(';')
      .map(part => part.trim().toLowerCase());
    if (!type) continue;
    const weight = params.find(param => param.startsWith('q='));
    if (!weight) {
      ranges.push({ type, quality: 1 });
      continue;
    }
    const raw = weight.slice(2);
    if (Q_VALUE.test(raw)) {
      ranges.push({ type, quality: Number(raw) });
    }
  }

  const qualityOf = (...types: string[]) => {
    for (const type of types) {
      let best = -1;
      for (const range of ranges) {
        if (range.type === type && range.quality > best) {
          best = range.quality;
        }
      }
      if (best >= 0) return best;
    }
    return undefined;
  };

  const html = qualityOf('text/html', 'text/*', '*/*') ?? 0;
  const explicitMarkdown = qualityOf('text/markdown');
  const markdown = qualityOf('text/markdown', 'text/*', '*/*') ?? 0;
  return {
    prefersMarkdown:
      markdown > 0 &&
      (markdown > html ||
        (explicitMarkdown !== undefined && explicitMarkdown >= html)),
    acceptsPage: accept.trim() === '' || html > 0 || markdown > 0
  };
};

const pagePathOf = (markdownPath: string) =>
  markdownPath === '/index.md' ? '/' : markdownPath.replace(/\.md$/, '/');

const markdownPathOf = (pagePath: string) =>
  `${pagePath.replace(/\/+$/, '') || '/index'}.md`;

const varyOnAccept = (response: Response) => {
  const negotiated = new Response(response.body, response);
  const vary = negotiated.headers.get('Vary');
  const hasAccept = vary
    ?.split(',')
    .some(field => field.trim().toLowerCase() === 'accept');
  if (!hasAccept) negotiated.headers.append('Vary', 'Accept');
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
  source: Response,
  status: number,
  type: string,
  body: string
) => {
  const headers = new Headers({
    'Content-Type': type,
    'Cache-Control': 'no-store'
  });
  for (const name of DISCOVERY_HEADERS) {
    const value = source.headers.get(name);
    if (value) headers.set(name, value);
  }
  return new Response(request.method === 'HEAD' ? null : body, {
    status,
    headers
  });
};

const withoutConditionalHeaders = (headers: Headers) => {
  const next = new Headers(headers);
  next.delete('If-None-Match');
  next.delete('If-Modified-Since');
  return next;
};

const fetchAsset = async (
  env: Env,
  request: Request,
  targetUrl?: URL,
  needBodyOnNotFound = true
): Promise<Response> => {
  const url = targetUrl ?? request.url;
  const target = targetUrl
    ? new Request(url, {
        method: request.method,
        headers: request.headers,
        redirect: 'manual'
      })
    : request;
  const response = await env.ASSETS.fetch(target);
  if (response.status !== 304) return response;

  const headers = withoutConditionalHeaders(request.headers);
  const check = await env.ASSETS.fetch(
    new Request(url, { method: 'HEAD', headers, redirect: 'manual' })
  );
  if (check.status !== 404) return response;
  if (!needBodyOnNotFound || request.method === 'HEAD') return check;
  return env.ASSETS.fetch(
    new Request(url, { method: 'GET', headers, redirect: 'manual' })
  );
};

let lastModifiedByPage: Map<string, string> | undefined;

const loadLastModifiedByPage = async (env: Env) => {
  if (lastModifiedByPage) return lastModifiedByPage;
  const sitemap = await env.ASSETS.fetch(`${ORIGIN}/sitemap.xml`);
  if (!sitemap.ok) return new Map<string, string>();
  const entries = (await sitemap.text()).matchAll(
    /<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g
  );
  lastModifiedByPage = new Map(
    Array.from(entries, ([, url, date]) => [
      new URL(url).pathname,
      new Date(date).toUTCString()
    ])
  );
  return lastModifiedByPage;
};

const withLastModified = async (
  env: Env,
  path: string,
  response: Response
) => {
  if (!response.ok) return response;
  const pagePath = path.endsWith('.md') ? pagePathOf(path) : path;
  const lastModified = (await loadLastModifiedByPage(env)).get(pagePath);
  if (!lastModified) return response;
  const dated = new Response(response.body, response);
  dated.headers.set('Last-Modified', lastModified);
  return dated;
};

const respond = async (request: Request, env: Env): Promise<Response> => {
    const url = new URL(request.url);
    const isRead = request.method === 'GET' || request.method === 'HEAD';
    const isMarkdownFile = url.pathname.endsWith('.md');
    const isOtherFile = !isMarkdownFile && /\.[^/]+$/.test(url.pathname);
    if (!isRead || isOtherFile) return env.ASSETS.fetch(request);

    if (isMarkdownFile) {
      const file = await fetchAsset(env, request, undefined, false);
      if (file.headers.has('Location')) return file;
      if (file.status === 404) {
        await file.body?.cancel();
        return textResponse(request, file, 404, MARKDOWN_TYPE, NOT_FOUND);
      }
      return file.ok || file.status === 304
        ? linkToPage(file, url.pathname)
        : file;
    }

    const { prefersMarkdown, acceptsPage } = parseAccept(
      request.headers.get('Accept') ?? ''
    );

    if (!prefersMarkdown && acceptsPage) {
      const page = await fetchAsset(env, request);
      return page.headers.has('Location') ? page : varyOnAccept(page);
    }

    const probeHeaders = withoutConditionalHeaders(request.headers);
    const probe = await env.ASSETS.fetch(
      new Request(request.url, {
        method: 'HEAD',
        headers: probeHeaders,
        redirect: 'manual'
      })
    );
    if (probe.headers.has('Location')) return probe;

    if (probe.status === 404) {
      if (prefersMarkdown) {
        return varyOnAccept(
          textResponse(request, probe, 404, MARKDOWN_TYPE, NOT_FOUND)
        );
      }
      const page =
        request.method === 'HEAD'
          ? probe
          : await env.ASSETS.fetch(
              new Request(request.url, {
                method: 'GET',
                headers: probeHeaders,
                redirect: 'manual'
              })
            );
      return varyOnAccept(page);
    }

    if (prefersMarkdown) {
      const markdownUrl = new URL(url);
      markdownUrl.pathname = markdownPathOf(url.pathname);
      const file = await fetchAsset(env, request, markdownUrl, false);
      if (file.headers.has('Location')) return file;
      if (file.ok || file.status === 304) {
        return varyOnAccept(linkToPage(file, markdownUrl.pathname));
      }
      if (file.status !== 404) return varyOnAccept(file);
      await file.body?.cancel();
      const page = await fetchAsset(env, request);
      return varyOnAccept(page);
    }

    return varyOnAccept(
      textResponse(
        request,
        probe,
        406,
        'text/plain; charset=utf-8',
        'This page is available as text/html or text/markdown.\n'
      )
    );
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const response = await respond(request, env);
    return withLastModified(env, new URL(request.url).pathname, response);
  }
};
