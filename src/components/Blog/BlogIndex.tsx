import { BLOG_TAGS } from "../../sanity/schema/blog";
import { requestLocale } from "../../lib/request-locale";
import { getBlogPage, getPosts } from "../../sanity/content";
import { ArticleBrowser } from "./ArticleBrowser";
import { summary } from "./ArticleCard";
import styles from "./Blog.module.scss";

/** The articles page (Figma 4900:2914); ArticleBrowser chooses among the cards. */
export async function BlogIndex() {
  const [{ heading }, posts, locale] = await Promise.all([
    getBlogPage(),
    getPosts(),
    requestLocale(),
  ]);
  const used = new Set(posts.flatMap((post) => post.tags));
  return (
    <div className={styles.index} data-blog-index="">
      <ArticleBrowser
        heading={heading}
        posts={posts.map((post) => summary(post, locale))}
        tags={BLOG_TAGS.filter((tag) => used.has(tag))}
      />
    </div>
  );
}
