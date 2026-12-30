import { defineConfig } from 'astro/config';
import { unified } from '@astrojs/markdown-remark';
import tailwindcss from '@tailwindcss/vite';
import react from '@astrojs/react';
import { SITE } from './src/config';
import pageMarkdown from './src/integrations/pageMarkdown';
import { remarkReadingTime } from './src/utils/remark-reading-time';
import { codeBlockChrome } from './src/utils/code-block';

// https://astro.build/config
export default defineConfig({
  site: SITE.website,
  // Astro 7 defaults: compressHTML switched to 'jsx' (strips spaces between
  // inline elements) and markdown moved off remark. Keep the v6 behavior.
  compressHTML: true,
  build: {
    inlineStylesheets: 'always'
  },
  integrations: [react(), pageMarkdown()],
  markdown: {
    processor: unified({
      remarkPlugins: [remarkReadingTime]
    }),
    shikiConfig: {
      themes: {
        light: 'github-light-high-contrast',
        dark: 'github-dark-default'
      },
      wrap: true,
      transformers: [codeBlockChrome()]
    }
  },
  vite: {
    plugins: [tailwindcss()],
    optimizeDeps: {
      exclude: ['@resvg/resvg-js']
    }
  },
  scopedStyleStrategy: 'where'
});
