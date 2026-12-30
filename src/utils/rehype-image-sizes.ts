import { statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { imageMetadata } from 'astro/assets/utils';
import { selectAll } from 'hast-util-select';

type Tree = NonNullable<Parameters<typeof selectAll>[1]>;
type ImageSizes = Record<string, number[]>;

const MAX_IMAGE_HEIGHT = 576;

const localSize = async (src: string) => {
  const file = `public${src}`;
  if (!statSync(file, { throwIfNoEntry: false })?.isFile()) return;
  const { width, height } = await imageMetadata(await readFile(file), src);
  return [width, height];
};

export const rehypeImageSizes =
  (remoteSizes: ImageSizes) => async (tree: Tree) => {
    for (const image of selectAll('img', tree)) {
      const src = String(image.properties.src);
      const size = src.startsWith('/')
        ? await localSize(src)
        : remoteSizes[src];
      if (!size) continue;
      const [width, height] = size;
      const scale = Math.min(1, MAX_IMAGE_HEIGHT / height);
      image.properties.width = Math.round(width * scale);
      image.properties.height = Math.round(height * scale);
    }
  };
