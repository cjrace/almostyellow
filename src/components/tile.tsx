import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import styles from "@/styles/tiles.module.css";

interface TileProps {
  // Without one the tile is a button that submits the form around it
  href?: string;
  icon: ReactNode;
  title: string;
  description?: string;
  // A Mantine colour name, such as "yellow", used for the outline and icon
  color: string;
  // How much of the grid it fills: "big" is a 2 by 2 block, "tall" is two
  // rows high, "wide" is two columns wide and the default is a single cell
  size?: "big" | "tall" | "wide";
}

// A link or submit button shown as a tile on the homepage and admin page
export default function Tile({
  href,
  icon,
  title,
  description,
  color,
  size,
}: TileProps) {
  const className = `${styles.tile} ${size ? styles[size] : ""}`;
  const style = {
    "--tile-base": `var(--mantine-color-${color}-5)`,
    "--tile-deep": `var(--mantine-color-${color}-9)`,
  } as CSSProperties;
  const content = (
    <>
      <span className={styles.icon} aria-hidden>
        {icon}
      </span>
      <span className={styles.text}>
        <span className={styles.title}>{title}</span>
        {description ? (
          <span className={styles.description}>{description}</span>
        ) : null}
      </span>
    </>
  );

  return href ? (
    <Link href={href} className={className} style={style}>
      {content}
    </Link>
  ) : (
    <button type="submit" className={className} style={style}>
      {content}
    </button>
  );
}
