type HastNode = {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
  value?: string;
};

type TransformerContext = {
  options: { lang?: string; meta?: { __raw?: string } };
  meta: { codeFile?: string };
};

const LANGUAGE_LABELS: Record<string, string> = {
  js: 'JavaScript',
  javascript: 'JavaScript',
  mjs: 'JavaScript',
  ts: 'TypeScript',
  typescript: 'TypeScript',
  tsx: 'TSX',
  jsx: 'JSX',
  json: 'JSON',
  jsonc: 'JSON',
  css: 'CSS',
  html: 'HTML',
  xml: 'XML',
  astro: 'Astro',
  md: 'Markdown',
  markdown: 'Markdown',
  yaml: 'YAML',
  yml: 'YAML',
  toml: 'TOML',
  ini: 'INI',
  graphql: 'GraphQL',
  py: 'Python',
  python: 'Python',
  java: 'Java',
  groovy: 'Groovy',
  c: 'C',
  swift: 'Swift',
  kotlin: 'Kotlin',
  diff: 'Diff',
  plaintext: 'Text',
  plain: 'Text',
  text: 'Text',
  txt: 'Text'
};

const TERMINAL_LANGUAGES = new Set([
  'bash',
  'sh',
  'shell',
  'shellscript',
  'zsh',
  'fish',
  'console',
  'powershell'
]);

const FILE_COMMENTS = [
  /^\/\/\s*([\w./@-]+\.\w+)\s*$/,
  /^\/\*\s*([\w./@-]+\.\w+)\s*\*\/$/,
  /^#\s*([\w./@-]+\.\w+)\s*$/,
  /^<!--\s*([\w./@-]+\.\w+)\s*-->$/
];

const FILE_COMMENT_LINES = 3;

export function languageLabel(lang: string): string {
  if (TERMINAL_LANGUAGES.has(lang)) return 'Terminal';
  return LANGUAGE_LABELS[lang] ?? lang.toUpperCase();
}

export function fileFromMeta(meta = ''): string | undefined {
  const titled = meta.match(/title=(?:"([^"]+)"|'([^']+)'|(\S+))/);
  if (titled) return titled[1] ?? titled[2] ?? titled[3];
  const [first] = meta.trim().split(/\s+/);
  return first && !first.includes('=') && !first.startsWith('{')
    ? first
    : undefined;
}

export function fileFromComment(
  code: string
): { file: string; code: string } | undefined {
  const lines = code.split('\n');
  for (
    let index = 0;
    index < Math.min(FILE_COMMENT_LINES, lines.length);
    index++
  ) {
    const match = FILE_COMMENTS.map(pattern =>
      lines[index].trim().match(pattern)
    ).find(Boolean);
    if (match) {
      lines.splice(index, 1);
      return { file: match[1], code: lines.join('\n') };
    }
  }
  return undefined;
}

const element = (
  tagName: string,
  properties: Record<string, unknown>,
  children: HastNode[]
): HastNode => ({ type: 'element', tagName, properties, children });

const text = (value: string): HastNode => ({ type: 'text', value });

export function codeBlockChrome() {
  return {
    name: 'code-block-chrome',
    preprocess(this: TransformerContext, code: string) {
      if (fileFromMeta(this.options.meta?.__raw)) return code;
      const found = fileFromComment(code);
      if (!found) return code;
      this.meta.codeFile = found.file;
      return found.code;
    },
    root(this: TransformerContext, root: HastNode) {
      const pre = root.children?.find(
        node => node.type === 'element' && node.tagName === 'pre'
      );
      if (!pre) return;
      const lang = this.options.lang ?? 'plaintext';
      const file = fileFromMeta(this.options.meta?.__raw) ?? this.meta.codeFile;
      const language = languageLabel(lang);
      const header = element('div', { className: ['code-header'] }, [
        element('span', { className: ['code-title'] }, [
          text(file ?? language)
        ]),
        element('span', { className: ['code-actions'] }, [
          ...(file
            ? [element('span', { className: ['code-lang'] }, [text(language)])]
            : []),
          element(
            'button',
            { type: 'button', className: ['code-copy'], ariaLive: 'polite' },
            [text('Copy')]
          )
        ])
      ]);
      root.children = [
        element('figure', { className: ['code-block'], dataLanguage: lang }, [
          header,
          pre
        ])
      ];
    }
  };
}
