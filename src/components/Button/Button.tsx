import { LocaleLink as Link } from "../LocaleLink";
import type { ComponentPropsWithoutRef } from "react";

import styles from "./Button.module.scss";

/**
 * The one button in the codebase. No `className` prop, on purpose: a new look
 * is a new `variant` here, not an override at a call site. Outer spacing is the
 * parent's job. Square corners are the brand rule.
 */

/** `solid` (the default), `inverse` for a dark ground, `outline` for a tinted card. */
type Variant = "solid" | "inverse" | "outline";

/** `sm` is tighter padding; the tap area stays at --size-touch-target either way. */
type Size = "md" | "sm";

/**
 * `href` renders a Link, its absence a button; a union, so a stray `type` or
 * `href` is a type error.
 */
type ButtonProps =
  | ({ href: string; variant?: Variant; size?: Size } & Omit<
      ComponentPropsWithoutRef<typeof Link>,
      "className" | "href"
    >)
  | ({
      href?: never;
      variant?: Variant;
      size?: Size;
      /**
       * Busy and unavailable, but still focusable: `disabled` would drop focus
       * mid-submit. The caller stops a second submit.
       */
      loading?: boolean;
    } & Omit<ComponentPropsWithoutRef<"button">, "className">);

export function Button({ variant = "solid", size = "md", ...props }: ButtonProps) {
  const className = styles.button;

  if (props.href !== undefined) {
    return <Link {...props} className={className} data-variant={variant} data-size={size} />;
  }

  // React warns on `href={undefined}` on a <button>. `type` defaults to
  // "button" so one in a form cannot submit it by accident.
  const { type = "button", loading = false, ...rest } = props;
  delete rest.href;
  return (
    <button
      {...rest}
      type={type}
      className={className}
      data-variant={variant}
      data-size={size}
      aria-busy={loading || undefined}
      aria-disabled={loading || rest["aria-disabled"] || undefined}
    />
  );
}
