import { background, shapes, sphere } from "@/worldmap/shapes";
import type { VisitStatus } from "@/worldmap/visits";
import styles from "@/styles/worldmap.module.css";

// The world map's outlines, drawn on the server so the shapes never reach the
// browser's JavaScript. Each country carries its code, who has been and
// whether Cam has driven there, and the CSS in worldmap.module.css colours it
// for the chosen view.
export default function WorldMapShapes({
  statuses,
  drove,
}: {
  statuses: Record<string, VisitStatus>;
  drove: ReadonlySet<string>;
}) {
  return (
    <>
      <path d={sphere} className={styles.ocean} />
      {background.map((d) => (
        <path key={d} d={d} className={styles.land} />
      ))}
      {shapes.map(({ code, d }) => (
        <path
          key={code}
          id={`wm-country-${code}`}
          d={d}
          className={styles.country}
          data-code={code}
          data-status={statuses[code] ?? "none"}
          data-drove={drove.has(code) ? "true" : undefined}
        />
      ))}
      {/* Dots for countries too small to see, drawn above every outline */}
      {shapes.map(({ code, marker }) =>
        marker ? (
          <circle
            key={code}
            id={`wm-marker-${code}`}
            cx={marker[0]}
            cy={marker[1]}
            r={9}
            className={styles.marker}
            data-code={code}
            data-status={statuses[code] ?? "none"}
            data-drove={drove.has(code) ? "true" : undefined}
          />
        ) : null,
      )}
    </>
  );
}
