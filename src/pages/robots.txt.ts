import type { APIRoute } from 'astro';
import { SITE } from '@config';

const CONTENT_SIGNAL = 'Content-Signal: search=yes, ai-input=yes, ai-train=yes';

const AI_CRAWLERS: [owner: string, userAgents: string[]][] = [
  ['OpenAI', ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User']],
  ['Anthropic', ['ClaudeBot', 'Claude-User', 'Claude-SearchBot']],
  ['Perplexity', ['PerplexityBot', 'Perplexity-User']],
  [
    'Google and Apple usage-control tokens',
    ['Google-Extended', 'Applebot-Extended']
  ],
  [
    'Other AI data crawlers',
    ['CCBot', 'Meta-ExternalAgent', 'Amazonbot', 'Bytespider']
  ]
];

const rulesFor = (userAgent: string) =>
  `User-agent: ${userAgent}\n${CONTENT_SIGNAL}\nAllow: /\n`;

const robots = [
  `# Content signals express how ${SITE.title} content may be used after access.\n# search: building a search index and returning links or excerpts.\n# ai-input: retrieval and grounding for AI-generated answers.\n# ai-train: training or fine-tuning AI models.\n`,
  rulesFor('*'),
  ...AI_CRAWLERS.map(
    ([owner, userAgents]) =>
      `# ${owner}\n${userAgents.map(rulesFor).join('\n')}`
  ),
  `Sitemap: ${new URL('/sitemap-index.xml', SITE.website).href}\n`
].join('\n');

export const GET: APIRoute = () =>
  new Response(robots, {
    headers: { 'Content-Type': 'text/plain' }
  });
