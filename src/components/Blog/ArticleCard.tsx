import Image from "next/image";
import { LocaleLink as Link } from "../LocaleLink";

import { ui } from "../../content/ui";
import { formatDate } from "../../lib/date";
import type { Locale } from "../../lib/locale";
import { readMinutes } from "../../lib/reading-time";
import type { Post } from "../../sanity/types";
import styles from "./Blog.module.scss";

/**
 * What a card shows of an article: enough to choose it, not its text. The
 * text stays on the server; only how long it takes to read comes along.
 *
 * The date comes written, not to be written again in the browser: browsers
 * write a date their own way (Safari puts a comma in an Arabic one that Node
 * and Chrome leave out), and the articles page's island would then draw a
 * card unlike the server's, a hydration error on every iPhone (2026-12-05).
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
 * One article, as a card: its picture, its title, its first tag, its date,
 * how long it takes to read, and the arrow that says it opens. The title is the link and the link covers
 * the card, so the whole card is one target with one name. The picture keeps
 * its own alt text, as every picture on the site does (2026-12-03); the arrow
 * is drawn, and hidden from screen readers.
 *
 * `featured` is the newest article on the articles page: wide, with its
 * excerpt. `level` is the heading the title is, which depends on the page.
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
          // The featured picture is the articles page's largest paint, so it
          // is fetched at once and first; lazy, it waited for layout to be
          // asked for at all (Next's own warning, 2026-11-14).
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
          <span>{post.tags[0] ? (t.tags[post.tags[0]] ?? post.tags[0]) : null}</span>
          <span className={styles.dot} aria-hidden="true" />
          <time dateTime={post.date}>{post.dateText}</time>
          <span className={`${styles.dot} ${styles.dotRead}`} aria-hidden="true" />
          <span className={styles.cardRead}>{t.blog.minRead(post.minutes)}</span>
          <span className={styles.open} aria-hidden="true" />
        </p>
      </div>
    </article>
  );
}
