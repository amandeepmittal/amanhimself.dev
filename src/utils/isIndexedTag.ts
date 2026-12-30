const MIN_INDEXED_TAG_POSTS = 4;

const isIndexedTag = (postCount: number) => postCount >= MIN_INDEXED_TAG_POSTS;

export default isIndexedTag;
