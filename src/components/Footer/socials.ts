/**
 * The social profiles' icons. Which profiles show, their links and their
 * accessible names are content (siteSettings.socials in Sanity); the glyphs
 * are code, one per platform the Studio offers.
 *
 * Icon geometry is inline rather than in public/ so it inherits currentColor,
 * the same reasoning as the Logo component. All paths are authored on a 24x24
 * viewBox. PLACEHOLDER GEOMETRY, except WhatsApp, which is the official
 * full-colour logo as a file: its green bubble and white handset are the
 * mark, so it is not recoloured to the chip's ink. Replace each `path` with
 * the real brand glyph before launch. TikTok and Snapchat are the real glyphs,
 * from Shivanshu's files (2026-12-12), drawn in the chip's ink like the rest
 * and scaled to the 20 in 24 the others draw on (his files fill all 24).
 *
 * WhatsApp's green is under 3:1 on the bone chip, 1.4.11's floor, which its
 * exception for logos allows: a brand mark recoloured to pass is no longer the
 * brand mark (Shivanshu's file, 2026-10-03).
 *
 * A profile not live yet is marked pending in the Studio, and its accessible
 * name must say "(profile coming soon)" while it is: the link lands on the
 * platform's home page, and "Smarthaus on Instagram" would tell a screen-reader
 * user something the link does not do. src/sanity/schema/site-settings.ts
 * enforces that pairing.
 */
import type { SocialPlatform } from "../../sanity/types";

export type SocialIcon = { readonly path: string } | { readonly src: string };

export const SOCIAL_ICONS: Readonly<Record<SocialPlatform, SocialIcon>> = {
  whatsapp: { src: "/whatsapp.svg" },
  instagram: {
    path: "M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5Zm5 5a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0 2a3 3 0 1 1 0 6 3 3 0 0 1 0-6Zm5.5-3a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z",
  },
  facebook: {
    path: "M13 22v-8h3l.5-3H13V9c0-.9.3-1.5 1.5-1.5H17V5h-2.5C11.8 5 10 6.6 10 9.3V11H7v3h3v8h3Z",
  },
  x: {
    path: "M3 3h4.5l4.2 5.8L16.8 3H21l-6.8 8.2L21.5 21H17l-4.5-6.2L6.9 21H3l7.2-8.6L3 3Z",
  },
  linkedin: {
    path: "M5 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM3 9h4v12H3V9Zm7 0h3.8v1.7h.05A4.2 4.2 0 0 1 17.6 8.7c4 0 4.4 2.4 4.4 5.6V21h-4v-5.8c0-1.4 0-3.2-2-3.2s-2.3 1.5-2.3 3.1V21h-4V9Z",
  },
  tiktok: {
    path: "M18.509 6.277C18.373 6.207 18.242 6.131 18.115 6.048C17.745 5.803 17.405 5.515 17.104 5.189C16.35 4.326 16.068 3.451 15.965 2.838H15.968C15.882 2.329 15.918 2 15.924 2H12.489V15.281C12.49 15.459 12.487 15.635 12.482 15.81L12.478 15.875C12.478 15.885 12.477 15.894 12.475 15.905V15.913C12.439 16.389 12.287 16.849 12.031 17.253C11.775 17.656 11.424 17.991 11.009 18.227C10.576 18.475 10.085 18.604 9.587 18.602C7.987 18.602 6.689 17.297 6.689 15.686C6.689 14.074 7.987 12.769 9.587 12.769C9.89 12.769 10.191 12.817 10.479 12.911L10.484 9.413C9.609 9.3 8.72 9.37 7.874 9.618C7.028 9.865 6.242 10.286 5.567 10.853C4.975 11.367 4.477 11.981 4.096 12.666C3.951 12.915 3.403 13.921 3.337 15.551C3.296 16.475 3.574 17.435 3.706 17.831V17.839C3.789 18.072 4.112 18.869 4.639 19.54C5.063 20.078 5.565 20.551 6.127 20.944V20.935L6.135 20.944C7.797 22.073 9.641 21.999 9.641 21.999C9.96 21.986 11.029 21.999 12.243 21.424C13.59 20.786 14.356 19.836 14.356 19.836C14.846 19.268 15.236 18.621 15.508 17.922C15.819 17.104 15.922 16.125 15.922 15.734V8.687C15.964 8.711 16.519 9.078 16.519 9.078C16.519 9.078 17.319 9.591 18.566 9.925C19.46 10.162 20.667 10.213 20.667 10.213V6.802C20.244 6.848 19.387 6.715 18.508 6.278",
  },
  snapchat: {
    path: "M6.857 5.777C6.357 6.897 6.555 8.904 6.635 10.308C6.095 10.607 5.402 10.082 5.009 10.082C4.601 10.082 4.113 10.35 4.036 10.75C3.981 11.038 4.111 11.458 5.037 11.824C5.396 11.966 6.248 12.133 6.446 12.598C6.723 13.251 5.021 16.267 2.347 16.707C2.246 16.724 2.155 16.778 2.092 16.857C2.028 16.937 1.995 17.037 2.001 17.14C2.047 17.952 3.869 18.27 4.677 18.395C4.759 18.507 4.826 18.979 4.932 19.338C4.979 19.499 5.102 19.691 5.417 19.691C5.827 19.691 6.51 19.375 7.698 19.571C8.863 19.765 9.958 21.417 12.061 21.417C14.015 21.417 15.181 19.758 16.303 19.571C16.952 19.464 17.51 19.498 18.133 19.62C18.562 19.704 18.947 19.75 19.07 19.329C19.177 18.965 19.243 18.502 19.324 18.393C20.124 18.269 21.954 17.951 22 17.139C22.005 17.037 21.973 16.936 21.909 16.856C21.845 16.777 21.754 16.723 21.653 16.706C19.025 16.273 17.27 13.266 17.555 12.597C17.751 12.133 18.598 11.968 18.963 11.823C19.641 11.556 19.981 11.227 19.974 10.846C19.965 10.358 19.378 10.068 18.946 10.068C18.507 10.068 17.876 10.588 17.365 10.306C17.445 8.891 17.642 6.893 17.143 5.774C16.197 3.655 14.093 2.583 11.989 2.583C9.899 2.583 7.811 3.64 6.857 5.777Z",
  },
};
