import Image from "next/image";
import { LocaleLink as Link } from "../LocaleLink";

import { ui } from "../../content/ui";
import { formatDate } from "../../lib/date";
import type { Locale } from "../../lib/locale";
import { readMinutes } from "../../lib/reading-time";
import type { Post } from "../../sanity/types";
import styles from "./Blog.module.scss";

/**
 * A card's share of an article, without its text. The date is formatted on the
 * server: Safari formats Arabic dates differently from Node, a hydration error.
 */
export type PostSummary = Pick<Post, "slug" | "title" | "date" | "tags" | "excerpt" | "image"> & {
  minutes: number;
  dateText: string;
};

export const summary = (
  { slug, title, date, tags, excerpt, image, body }: Post,
  locale: Locale = "en",
): PostSummary => ({
  slug,
  title,
  date,
  tags,
  excerpt,
  image,
  minutes: readMinutes(body, locale),
  dateText: formatDate(date, locale),
});

/**
 * One article as a card. The title's link covers the card, so it is one target
 * with one name. `featured` is the articles page's wide newest card, with its
 * excerpt; `level` is the title's heading level.
 */
export function ArticleCard({
  post,
  level,
  featured = false,
  locale = "en",
}: {
  post: PostSummary;
  level: "h2" | "h3";
  featured?: boolean;
  /** The page's: a card is drawn on the server and in the articles page's island alike. */
  locale?: Locale;
}) {
  const Heading = level;
  const t = ui(locale);
  return (
    <article className={styles.card} data-featured={featured ? "" : undefined}>
      <div className={styles.cardMedia}>
        <Image
          src={post.image.src}
          width={post.image.width}
          height={post.image.height}
          alt={post.image.alt}
          sizes={
            featured
              ? "(min-width: 64rem) 65vw, 100vw"
              : "(min-width: 64rem) 30vw, (min-width: 40rem) 50vw, 100vw"
          }
          // The featured picture is the articles page's LCP.
          loading={featured ? "eager" : undefined}
          fetchPriority={featured ? "high" : undefined}
        />
      </div>
      <div className={styles.cardText}>
        <Heading className={styles.cardTitle}>
          <Link className={styles.cardLink} href={`/blog/${post.slug}`}>
            {post.title}
          </Link>
        </Heading>
        {featured ? <p className={styles.cardExcerpt}>{post.excerpt}</p> : null}
        <p className={styles.cardMeta}>
          <bdi>{post.tags[0] ? (t.tags[post.tags[0]] ?? post.tags[0]) : null}</bdi>
          <span className={styles.dot}> </span>
          <time dateTime={post.date}>{post.dateText}</time>
          <span className={styles.dot}> </span>
          <span>{t.blog.minRead(post.minutes)}</span>
          <span className={styles.open} aria-hidden="true" />
        </p>
      </div>
    </article>
  );
}
