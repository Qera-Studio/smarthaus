import Image from "next/image";

import { getHomePage } from "../../sanity/content";
import { Button } from "../Button";
import { Words } from "../Words";
import styles from "./Hardware.module.scss";
import { HardwareRows } from "./HardwareRows";

/**
 * The eight systems as native `<details>` rows, one open at a time, the first
 * open in the HTML, so it works without JavaScript (Figma 5193:578; Shivanshu,
 * 2026-12-20). Each row holds its picture; from lg the stylesheet lays it
 * beside the list. HardwareRows adds the turns and their pause.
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
                // Never eager: React would preload it in the head.
                loading="lazy"
              />
            </div>
          </details>
        ))}
      </HardwareRows>
    </section>
  );
}
