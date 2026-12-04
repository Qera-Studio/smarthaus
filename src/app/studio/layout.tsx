import "../../styles/globals.scss";

/**
 * The Studio's own root layout: the site's pages sit under [lang] with theirs,
 * and the Studio is English and editors' only, with none of the site's chrome.
 */
export default function StudioLayout({ children }: LayoutProps<"/studio">) {
  return (
    <html lang="en" dir="ltr">
      <body>
        <main>{children}</main>
      </body>
    </html>
  );
}
