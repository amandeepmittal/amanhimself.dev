import { SITE } from '../config';

interface Chunk {
  fenced: boolean;
  text: string;
}

const FENCE_RE = /^ {0,3}(`{3,}|~{3,})(.*)$/;

const splitFencedChunks = (body: string): Chunk[] => {
  const lines = body.split('\n');
  const chunks: Chunk[] = [];
  let buffer: string[] = [];
  let fence: { char: string; len: number } | null = null;

  const flush = (fenced: boolean) => {
    if (buffer.length > 0) {
      chunks.push({ fenced, text: buffer.join('\n') });
      buffer = [];
    }
  };

  for (const line of lines) {
    const match = line.match(FENCE_RE);
    if (!fence) {
      if (match) {
        const marker = match[1];
        const rest = match[2];
        if (!(marker[0] === '`' && rest.includes('`'))) {
          flush(false);
          fence = { char: marker[0], len: marker.length };
          buffer.push(line);
          continue;
        }
      }
      buffer.push(line);
    } else {
      buffer.push(line);
      if (
        match &&
        match[1][0] === fence.char &&
        match[1].length >= fence.len &&
        match[2].trim() === ''
      ) {
        flush(true);
        fence = null;
      }
    }
  }

  flush(fence !== null);
  return chunks;
};

const findInlineCodeEnd = (text: string, start: number): number => {
  let ticks = 0;
  while (start + ticks < text.length && text[start + ticks] === '`') {
    ticks += 1;
  }
  let pos = start + ticks;
  while (pos < text.length) {
    if (text[pos] === '\n') {
      let next = pos + 1;
      while (
        next < text.length &&
        (text[next] === ' ' || text[next] === '\t')
      ) {
        next += 1;
      }
      if (next < text.length && text[next] === '\n') return -1;
    }
    if (text[pos] === '`') {
      let run = 0;
      while (pos + run < text.length && text[pos + run] === '`') {
        run += 1;
      }
      if (run === ticks) return pos + run;
      pos += run;
    } else {
      pos += 1;
    }
  }
  return -1;
};

interface InlineSegment {
  code: boolean;
  text: string;
}

const splitInlineCode = (text: string): InlineSegment[] => {
  const segments: InlineSegment[] = [];
  let segStart = 0;
  let i = 0;

  while (i < text.length) {
    if (text[i] === '`') {
      const end = findInlineCodeEnd(text, i);
      if (end !== -1) {
        if (i > segStart) {
          segments.push({ code: false, text: text.slice(segStart, i) });
        }
        segments.push({ code: true, text: text.slice(i, end) });
        i = end;
        segStart = i;
        continue;
      }
      while (i < text.length && text[i] === '`') i += 1;
      continue;
    }
    i += 1;
  }

  if (segStart < text.length) {
    segments.push({ code: false, text: text.slice(segStart) });
  }
  return segments;
};

const resolveUrl = (raw: string, siteUrl: string): string => {
  const trimmed = raw.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return new URL(trimmed, siteUrl).href;
  }
  return trimmed;
};

const escapeLinkText = (text: string): string =>
  text
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/(?<!\\)([[\]])/g, '\\$1');

const convertAnchors = (text: string, siteUrl: string): string =>
  text.replace(
    /<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a>/gi,
    (_, dq: string | undefined, sq: string | undefined, inner: string) => {
      const href = dq ?? sq ?? '';
      const label = escapeLinkText(inner.replace(/<[^>]+>/g, ''));
      const url = resolveUrl(href, siteUrl);
      return label ? `[${label}](${url})` : url;
    }
  );

const formatHtmlBlockquote = (inner: string, siteUrl: string): string => {
  const converted = splitInlineCode(inner)
    .map(part =>
      part.code
        ? part.text
        : convertAnchors(part.text, siteUrl)
            .replace(/<br\s*\/?>\s*<br\s*\/?>/gi, '\n\n')
            .replace(/<\/p>\s*<p\b[^>]*>/gi, '\n\n')
            .replace(/<\/p>/gi, '\n\n')
            .replace(/<p\b[^>]*>/gi, '')
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/&mdash;/gi, '--')
    )
    .join('');

  const lines = converted
    .split('\n')
    .map(line => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .split('\n');

  return lines.map(line => (line ? `> ${line}` : '>')).join('\n');
};

const convertBlockquotesOutsideInlineCode = (
  text: string,
  siteUrl: string
): string => {
  const openRe = /<blockquote\b[^>]*>/i;
  const closeRe = /<\/blockquote>/i;
  let out = '';
  let i = 0;

  while (i < text.length) {
    if (text[i] === '`') {
      const end = findInlineCodeEnd(text, i);
      if (end !== -1) {
        out += text.slice(i, end);
        i = end;
        continue;
      }
      while (i < text.length && text[i] === '`') {
        out += '`';
        i += 1;
      }
      continue;
    }

    if (text[i] === '<') {
      const slice = text.slice(i);
      const openMatch = slice.match(openRe);
      if (openMatch && openMatch.index === 0) {
        const bodyStart = i + openMatch[0].length;
        let scan = bodyStart;
        let closeStart = -1;
        let closeEnd = -1;

        while (scan < text.length) {
          if (text[scan] === '`') {
            const end = findInlineCodeEnd(text, scan);
            if (end !== -1) {
              scan = end;
              continue;
            }
          }
          if (text[scan] === '<') {
            const closeMatch = text.slice(scan).match(closeRe);
            if (closeMatch && closeMatch.index === 0) {
              closeStart = scan;
              closeEnd = scan + closeMatch[0].length;
              break;
            }
          }
          scan += 1;
        }

        if (closeStart !== -1) {
          const inner = text.slice(bodyStart, closeStart);
          out += formatHtmlBlockquote(inner, siteUrl);
          i = closeEnd;
          continue;
        }
      }
    }

    out += text[i];
    i += 1;
  }

  return out;
};

const readAttribute = (attrs: string, name: string): string | undefined => {
  const re = new RegExp(
    `\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>` + '`' + `]+))`,
    'i'
  );
  const match = attrs.match(re);
  if (!match) return undefined;
  return match[1] ?? match[2] ?? match[3];
};

const convertImgTags = (text: string, siteUrl: string): string =>
  text
    .replace(/<img\b([^>]*)>/gi, (full, attrs: string) => {
      const src = readAttribute(attrs, 'src');
      if (!src) return full;
      const alt = readAttribute(attrs, 'alt') ?? '';
      return `![${escapeLinkText(alt)}](${resolveUrl(src, siteUrl)})`;
    })
    .replace(/(!\[[^\]]*\]\([^)]+\))[ \t]+(?=!\[)/g, '$1\n\n');

const absolutizeMarkdownUrls = (text: string, siteUrl: string): string => {
  let out = '';
  let i = 0;

  while (i < text.length) {
    if (text[i] === '`') {
      const end = findInlineCodeEnd(text, i);
      if (end !== -1) {
        out += text.slice(i, end);
        i = end;
        continue;
      }
      while (i < text.length && text[i] === '`') {
        out += '`';
        i += 1;
      }
      continue;
    }

    if (text[i] === '[') {
      let j = i + 1;
      let depth = 1;
      while (j < text.length && depth > 0) {
        if (text[j] === '\\' && j + 1 < text.length) {
          j += 2;
          continue;
        }
        if (text[j] === '`') {
          const end = findInlineCodeEnd(text, j);
          if (end !== -1) {
            j = end;
            continue;
          }
        }
        if (text[j] === '[') depth += 1;
        else if (text[j] === ']') depth -= 1;
        j += 1;
      }

      if (depth === 0 && text[j] === '(') {
        const label = absolutizeMarkdownUrls(text.slice(i + 1, j - 1), siteUrl);
        let k = j + 1;
        while (k < text.length && /[ \t]/.test(text[k])) k += 1;

        const destStart = k;
        let destEnd = k;
        let isAngle = false;

        if (text[k] === '<') {
          isAngle = true;
          const closeAngle = text.indexOf('>', k + 1);
          if (closeAngle !== -1) destEnd = closeAngle + 1;
        } else {
          let parenDepth = 0;
          while (k < text.length) {
            if (text[k] === '\\' && k + 1 < text.length) {
              k += 2;
              continue;
            }
            if (text[k] === '(') {
              parenDepth += 1;
            } else if (text[k] === ')') {
              if (parenDepth === 0) break;
              parenDepth -= 1;
            } else if (/\s/.test(text[k])) {
              break;
            }
            k += 1;
          }
          destEnd = k;
        }

        const rawDest = text.slice(destStart, destEnd);
        const unwrapped = isAngle ? rawDest.slice(1, -1) : rawDest;
        if (unwrapped.startsWith('/') && !unwrapped.startsWith('//')) {
          const resolved = resolveUrl(unwrapped, siteUrl);
          const formattedDest = isAngle ? `<${resolved}>` : resolved;
          out += `[${label}](${text.slice(j + 1, destStart)}${formattedDest}`;
          i = destEnd;
          continue;
        }
      }
    }

    out += text[i];
    i += 1;
  }

  return out;
};

const cleanProseChunk = (text: string, siteUrl: string): string => {
  const withoutScriptsAndComments = splitInlineCode(text)
    .map(part =>
      part.code
        ? part.text
        : part.text
            .replace(/<!--[\s\S]*?-->/g, '')
            .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    )
    .join('');

  const withBlockquotes = convertBlockquotesOutsideInlineCode(
    withoutScriptsAndComments,
    siteUrl
  );

  const withMarkdownMedia = splitInlineCode(withBlockquotes)
    .map(part =>
      part.code
        ? part.text
        : convertImgTags(
            convertAnchors(
              part.text
                .replace(/<\/?div\b[^>]*>/gi, '')
                .replace(/^[ \t]*<br\s*\/?>[ \t]*$/gim, ''),
              siteUrl
            ),
            siteUrl
          )
    )
    .join('');

  return absolutizeMarkdownUrls(withMarkdownMedia, siteUrl)
    .replace(/^[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n');
};

export const cleanMarkdownForAgents = (
  body: string,
  siteUrl: string = SITE.website
): string => {
  const chunks = splitFencedChunks(body.replace(/\r\n/g, '\n'));
  const cleaned = chunks.map(chunk =>
    chunk.fenced ? chunk.text : cleanProseChunk(chunk.text, siteUrl)
  );
  return cleaned.join('\n').trim();
};
