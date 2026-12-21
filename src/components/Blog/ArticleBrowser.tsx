"use client";

import { useRef, useState } from "react";

import { searchText } from "../../lib/search-text";
import { usePage } from "../../lib/use-page";

import { ArticleCard, type PostSummary } from "./ArticleCard";
import styles from "./Blog.module.scss";

/**
 * Whether an article answers a search: every word typed, in its title or its
 * tags, by the stored name or the one shown (an Arabic page shows "الأمن" for
 * Security). Compared through searchText, so Arabic spelt either way matches.
 */
export function matches(
  post: PostSummary,
  query: string,
  tag: string,
  label: (tag: string) => string = (name) => name,
): boolean {
  if (tag && !post.tags.includes(tag)) return false;
  const haystack = searchText(
    `${post.title} ${post.tags.join(" ")} ${post.tags.map(label).join(" ")}`,
  );
  return searchText(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word));
}

/**
 * The articles page's search and tag filter, choosing among the articles the
 * server sent: nothing is fetched, and without JavaScript all are listed. While
 * narrowing, the featured panel gives way to plain rows.
 */
export function ArticleBrowser({
  heading,
  posts,
  tags,
}: {
  heading: string;
  posts: readonly PostSummary[];
  /** The tags worth offering: those some article carries, in the schema's order. */
  tags: readonly string[];
}) {
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const { locale, t } = usePage();
  const label = (name: string) => t.tags[name] ?? name;

  const narrowing = query.trim() !== "" || tag !== "";
  const shown = posts.filter((post) => matches(post, query, tag, label));
  const [featured, ...rest] = shown;

  return (
    <>
      <header className={styles.indexHead}>
        <h1 className={styles.indexTitle}>{heading}</h1>
        {/* role, not <search>, which older Safari and jsdom lack. The button
            only blurs the field, closing a phone's keyboard. */}
        <form
          className={styles.controls}
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            field.current?.blur();
          }}
        >
          <div className={styles.searchField}>
            <label className="visually-hidden" htmlFor="blog-search">
              {t.blog.searchLabel}
            </label>
            <input
              ref={field}
              className={styles.search}
              id="blog-search"
              type="search"
              placeholder={t.blog.searchPlaceholder}
              autoComplete="off"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <button className={styles.searchButton} type="submit" aria-label={t.blog.search}>
              <span className={styles.searchIcon} aria-hidden="true" />
            </button>
          </div>
          <div className={styles.selectField}>
            <label className="visually-hidden" htmlFor="blog-tag">
              {t.blog.filterLabel}
            </label>
            <select
              className={styles.select}
              id="blog-tag"
              value={tag}
              onChange={(event) => setTag(event.target.value)}
            >
              <option value="">{t.blog.allTags}</option>
              {tags.map((name) => (
                <option key={name} value={name}>
                  {label(name)}
                </option>
              ))}
            </select>
          </div>
        </form>
      </header>

      {/* Announced as the list narrows. */}
      <p className="visually-hidden" role="status">
        {narrowing ? t.blog.found(shown.length) : ""}
      </p>

      {shown.length === 0 ? (
        <div className={styles.empty}>
          <p>{t.blog.noMatch}</p>
          <button
            className={styles.clear}
            type="button"
            onClick={() => {
              setQuery("");
              setTag("");
            }}
          >
            {t.blog.clear}
          </button>
        </div>
      ) : narrowing ? (
        <ul className={styles.grid} data-ruled="">
          {shown.map((post) => (
            <li key={post.slug}>
              <ArticleCard post={post} level="h2" locale={locale} />
            </li>
          ))}
        </ul>
      ) : (
        <>
          <ArticleCard post={featured!} level="h2" featured locale={locale} />
          {rest.length > 0 ? (
            <ul className={styles.grid} data-ruled="">
              {rest.map((post) => (
                <li key={post.slug}>
                  <ArticleCard post={post} level="h2" locale={locale} />
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
    </>
  );
}
