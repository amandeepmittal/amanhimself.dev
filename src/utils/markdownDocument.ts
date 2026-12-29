import { SITE } from '../config';

const llmsUrl = new URL('/llms.txt', SITE.website).href;

const formatYamlValue = (value: string | string[]) =>
  Array.isArray(value)
    ? `[${value.map(item => JSON.stringify(item)).join(', ')}]`
    : JSON.stringify(value);

export const markdownDocument = (
  fields: Record<string, string | string[] | undefined>,
  sections: string[]
): string => {
  const frontmatter = Object.entries(fields).flatMap(([key, value]) =>
    value?.length ? [`${key}: ${formatYamlValue(value)}`] : []
  );

  return `${[
    ['---', ...frontmatter, '---'].join('\n'),
    `> Site index: fetch ${llmsUrl} for all posts and pages on ${SITE.title}.`,
    ...sections.filter(Boolean)
  ].join('\n\n')}\n`;
};
