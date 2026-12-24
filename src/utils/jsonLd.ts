import { SITE, SOCIALS } from '@config';

export type JsonLdNode = Record<string, unknown>;

export interface FaqEntry {
  question: string;
  answer: string;
}

const absolute = (path: string) => new URL(path, SITE.website).href;

export const WEBSITE_ID = absolute('/#website');
export const PERSON_ID = absolute('/about/#person');

export const toIsoDateTime = (value: Date | string): string => {
  if (value instanceof Date) return value.toISOString();
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return `${value}T00:00:00Z`;
  return new Date(value).toISOString();
};

const EXTRA_SAME_AS = [
  'https://medium.com/@amanhimself',
  'https://dev.to/amanhimself',
  'https://www.goodreads.com/author/show/17657541.Aman_Mittal'
];

const PERSON_SAME_AS = Array.from(
  new Set([
    ...SOCIALS.filter(
      social => social.active && social.href.startsWith('https://')
    ).map(social => social.href),
    ...EXTRA_SAME_AS
  ])
);

export const PERSON_NODE: JsonLdNode = {
  '@type': 'Person',
  '@id': PERSON_ID,
  name: SITE.author,
  alternateName: '@amanhimself',
  url: absolute('/about/'),
  image: absolute('/avatar.jpg'),
  email: 'mailto:amanmittal.work@gmail.com',
  jobTitle: 'Documentation Engineer and Technical Writer',
  description:
    'Technical writer and documentation engineer focused on developer documentation, API references, tutorials, and docs-as-code workflows.',
  knowsAbout: [
    'Technical Writing',
    'Developer Documentation',
    'Docs-as-Code',
    'Expo',
    'React Native',
    'TypeScript',
    'JavaScript',
    'AI Agents'
  ],
  contactPoint: {
    '@type': 'ContactPoint',
    contactType: 'general',
    email: 'amanmittal.work@gmail.com',
    url: absolute('/about/')
  },
  sameAs: PERSON_SAME_AS
};

export const WEBSITE_NODE: JsonLdNode = {
  '@type': 'WebSite',
  '@id': WEBSITE_ID,
  name: SITE.title,
  url: SITE.website,
  description: SITE.desc,
  inLanguage: 'en',
  author: { '@id': PERSON_ID },
  publisher: { '@id': PERSON_ID },
  potentialAction: {
    '@type': 'SearchAction',
    target: {
      '@type': 'EntryPoint',
      urlTemplate: absolute('/search/?q={search_term_string}')
    },
    'query-input': 'required name=search_term_string'
  }
};

export const APP_ENTITIES = {
  rht: {
    '@type': 'MobileApplication',
    '@id': absolute('/rht/#app'),
    name: 'RHT: Reading Habit Tracker',
    url: absolute('/rht/'),
    applicationCategory: 'LifestyleApplication',
    operatingSystem: 'iOS, Android',
    description:
      'Build a daily reading habit with one tap a day. Streaks, heatmaps, monthly recaps, and a local-first shelf with no account, on iOS and Android.',
    image: absolute('/rht-icon.png'),
    installUrl: [
      'https://apps.apple.com/us/app/rht-reading-habit-tracker/id6792475195',
      'https://play.google.com/store/apps/details?id=com.amanhimself.readinghabittracker'
    ],
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD'
    },
    author: { '@id': PERSON_ID },
    publisher: { '@id': PERSON_ID }
  },
  lasttimei: {
    '@type': 'MobileApplication',
    '@id': absolute('/lasttimei/#app'),
    name: 'Last Time I',
    url: absolute('/lasttimei/'),
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'iOS, Android',
    description:
      'Track when you last did important tasks. A simple app for iOS and Android for remembering the things you tend to forget.',
    image: absolute('/lasttimei-icon.png'),
    installUrl: [
      'https://apps.apple.com/app/id6758254177',
      'https://play.google.com/store/apps/details?id=com.amanhimself.lastimeiapp'
    ],
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD'
    },
    author: { '@id': PERSON_ID },
    publisher: { '@id': PERSON_ID }
  },
  skillsbar: {
    '@type': 'SoftwareApplication',
    '@id': absolute('/skillsbar/#app'),
    name: 'SkillsBar',
    url: absolute('/skillsbar/'),
    applicationCategory: 'DeveloperApplication',
    operatingSystem: 'macOS 14+',
    description:
      'Free macOS menu bar app to browse, search, pin, and track Claude Code and Codex skills, plugins, project workspaces, collections, and agents.',
    image: absolute('/skillsbar-icon.png'),
    downloadUrl: 'https://github.com/amandeepmittal/skillsbar/releases/latest',
    sameAs: 'https://github.com/amandeepmittal/skillsbar',
    license: 'https://opensource.org/licenses/Apache-2.0',
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD'
    },
    author: { '@id': PERSON_ID },
    publisher: { '@id': PERSON_ID }
  }
} as const;

export const buildGraph = (nodes: JsonLdNode[] = []) => ({
  '@context': 'https://schema.org',
  '@graph': [...nodes, WEBSITE_NODE, PERSON_NODE]
});

export const webPageNode = ({
  type = 'WebPage',
  path,
  name,
  description,
  dateModified,
  mainEntityId,
  aboutId
}: {
  type?: 'WebPage' | 'ProfilePage' | 'CollectionPage' | 'SearchResultsPage';
  path: string;
  name: string;
  description?: string;
  dateModified?: Date | string;
  mainEntityId?: string;
  aboutId?: string;
}): JsonLdNode => {
  const url = absolute(path);
  return {
    '@type': type,
    '@id': `${url}#webpage`,
    url,
    name,
    ...(description ? { description } : {}),
    inLanguage: 'en',
    isPartOf: { '@id': WEBSITE_ID },
    author: { '@id': PERSON_ID },
    ...(dateModified ? { dateModified: toIsoDateTime(dateModified) } : {}),
    ...(mainEntityId ? { mainEntity: { '@id': mainEntityId } } : {}),
    ...(aboutId ? { about: { '@id': aboutId } } : {})
  };
};

export const faqPageNode = ({
  path,
  name,
  description,
  dateModified,
  aboutId,
  faqs
}: {
  path: string;
  name: string;
  description: string;
  dateModified?: Date | string;
  aboutId: string;
  faqs: FaqEntry[];
}): JsonLdNode => {
  const url = absolute(path);
  return {
    '@type': 'FAQPage',
    '@id': `${url}#webpage`,
    url,
    name,
    description,
    inLanguage: 'en',
    isPartOf: { '@id': WEBSITE_ID },
    about: { '@id': aboutId },
    author: { '@id': PERSON_ID },
    ...(dateModified ? { dateModified: toIsoDateTime(dateModified) } : {}),
    mainEntity: faqs.map(item => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer
      }
    }))
  };
};
