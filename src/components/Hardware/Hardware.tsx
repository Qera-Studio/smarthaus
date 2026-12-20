import Image from "next/image";

import { getHomePage } from "../../sanity/content";
import { Button } from "../Button";
import { Words } from "../Words";
import styles from "./Hardware.module.scss";
import { HardwareRows } from "./HardwareRows";

/**
 * What goes in the house, between the process cards and the care: the eight
 * systems in a list that opens one row at a time, with the open row's picture
 * beside it (Figma 5193:578; Shivanshu, 2026-12-20, in place of a carousel
 * that moved on every five seconds). They take turns every 4s, with a pause
 * button (Shivanshu, 2026-12-21).
 *
 * Each row is a native `<details>`, the first open in the HTML, so the list
 * works by keyboard and without JavaScript; HardwareRows says what little a
 * script adds. A row's picture is inside it: under its words on a phone, and
 * from lg the stylesheet lays it beside the list.
 */
export async function Hardware() {
  const { hardware } = await getHomePage();
  return (
    <section className={styles.hardware} aria-labelledby="hardware">
      <div className={styles.lead}>
        <h2 className={styles.leadHeading} id="hardware" data-reveal="" data-reveal-words="">
          <Words text={hardware.heading} />
        </h2>
        <p className={styles.leadBody} data-reveal="">
          {hardware.lead}
        </p>
      </div>

      <HardwareRows>
        {hardware.items.map((item, i) => (
          <details key={item.id} name="hardware" className={styles.row} open={i === 0}>
            <summary className={styles.name}>
              <h3 className={styles.title}>{item.title}</h3>
            </summary>
            <div className={styles.copy}>
              <p className={styles.body}>{item.description}</p>
              {item.href && (
                <Button href={item.href} size="sm">
                  {item.cta}
                </Button>
              )}
            </div>
            <div className={styles.frame}>
              <Image
                src={item.image.src}
                alt={item.image.alt}
                width={item.image.width}
                height={item.image.height}
                sizes="(min-width: 1440px) 706px, (min-width: 1024px) 55vw, 100vw"
                className={styles.image}
                // Never eager: React preloads an eager <img> in the head, and
                // this section is far down the page (2026-12-04).
                loading="lazy"
              />
            </div>
          </details>
        ))}
      </HardwareRows>
    </section>
  );
}
