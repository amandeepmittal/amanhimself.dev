import { defineConfig } from 'astro/config';
import { unified } from '@astrojs/markdown-remark';
import tailwindcss from '@tailwindcss/vite';
import react from '@astrojs/react';
import rehypeRaw from 'rehype-raw';
import { SITE } from './src/config';
import remoteImageSizes from './src/data/remoteImageSizes.json';
import pageMarkdown from './src/integrations/pageMarkdown';
import { remarkReadingTime } from './src/utils/remark-reading-time';
import { rehypeImageSizes } from './src/utils/rehype-image-sizes';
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
      remarkPlugins: [remarkReadingTime],
      rehypePlugins: [rehypeRaw, [rehypeImageSizes, remoteImageSizes]]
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
