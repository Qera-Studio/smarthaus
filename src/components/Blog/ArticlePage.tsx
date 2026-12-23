import Image from "next/image";
import { LocaleLink as Link } from "../LocaleLink";

import { ui } from "../../content/ui";
import { formatDate } from "../../lib/date";
import { readMinutes } from "../../lib/reading-time";
import { requestLocale } from "../../lib/request-locale";
import type { Post } from "../../sanity/types";
import { ArticleBody } from "./ArticleBody";
import styles from "./Blog.module.scss";
import { byTags, RelatedArticles } from "./RelatedArticles";

export { RELATED } from "./RelatedArticles";

/**
 * The articles to read next: the newest others, those that share a tag with
 * this one first.
 */
export function related(post: Post, posts: readonly Post[]): Post[] {
  return byTags(
    post.tags,
    posts.filter((other) => other.slug !== post.slug),
  );
}

/** One article (Figma 4898:2609). Its main picture is the LCP, fetched at high priority. */
export async function ArticlePage({ post, posts }: { post: Post; posts: readonly Post[] }) {
  const locale = await requestLocale();
  const t = ui(locale);
  const hero = (
    <div className={styles.hero}>
      <Image
        src={post.image.src}
        width={post.image.width}
        height={post.image.height}
        alt={post.image.alt}
        sizes="(min-width: 65rem) 1000px, 100vw"
        loading="eager"
        fetchPriority="high"
      />
    </div>
  );
  return (
    <div className={styles.page} data-blog-article="">
      <Link className={styles.back} href="/blog">
        <span className={styles.backIcon} aria-hidden="true" />
        {t.back}
      </Link>

      <article className={styles.article}>
        <h1 className={styles.title}>{post.title}</h1>

        <dl className={styles.meta}>
          <div>
            <dt>{t.blog.by}</dt>
            <dd>{post.author}</dd>
          </div>
          <div>
            <dt>{t.blog.tagsLabel}</dt>
            <dd>
              <ul className={styles.tags}>
                {post.tags.map((tag) => (
                  <li key={tag}>{t.tags[tag] ?? tag}</li>
                ))}
              </ul>
            </dd>
          </div>
          <div>
            <dt>{t.blog.dateLabel}</dt>
            <dd>
              <time dateTime={post.date}>{formatDate(post.date, locale)}</time>
            </dd>
          </div>
          {/* Only once an editor marks a change in substance; never on the cards (row 237). */}
          {post.updated ? (
            <div>
              <dt>{t.blog.updatedLabel}</dt>
              <dd>
                <time dateTime={post.updated}>{formatDate(post.updated, locale)}</time>
              </dd>
            </div>
          ) : null}
          <div>
            <dt>{t.blog.read}</dt>
            <dd>{t.blog.minutes(readMinutes(post.body, locale))}</dd>
          </div>
        </dl>

        {/* A figure only once an editor writes a caption (row 237); until then the picture alone. */}
        {post.imageCaption ? (
          <figure className={styles.heroFigure}>
            {hero}
            <figcaption>{post.imageCaption}</figcaption>
          </figure>
        ) : (
          hero
        )}

        <ArticleBody nodes={post.body} />
      </article>

      <RelatedArticles heading={t.blog.related} posts={related(post, posts)} locale={locale} />
    </div>
  );
}
