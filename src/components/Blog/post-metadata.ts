import { seoInput, type PageMetadataInput } from "../../lib/metadata";
import type { Locale } from "../../lib/locale";
import { postModified, postPath } from "../../sanity/content";
import type { Post } from "../../sanity/types";

/** An article's metadata input: its own seo field, picture, date and byline. */
export function postInput(post: Post, locale?: Locale): PageMetadataInput {
  return {
    ...seoInput(postPath(post.slug), post.seo, locale),
    image: { src: post.image.src, alt: post.image.alt },
    article: {
      published: post.date,
      modified: postModified(post),
      author: post.author,
    },
  };
}
