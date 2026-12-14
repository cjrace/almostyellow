"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ActionIcon,
  Group,
  NativeSelect,
  SegmentedControl,
  Stack,
  Tabs,
  Text,
  VisuallyHidden,
} from "@mantine/core";
import {
  IconList,
  IconMap,
  IconMinus,
  IconPlus,
  IconWorld,
} from "@tabler/icons-react";
import WorldMapList from "@/components/worldmaplist";
import styles from "@/styles/worldmap.module.css";
import {
  countryName,
  describeVisit,
  droveWords,
  isCountryCode,
  isMapView,
  statusInView,
  statusLabels,
  statusOf,
  travellerNames,
  whoHasBeen,
  type CountryVisits,
  type MapView,
  type VisitStatus,
} from "@/worldmap/visits";

// A part of the world the map can show
export interface MapRegion {
  value: string;
  label: string;
  viewBox: string;
}

interface WorldMapProps {
  visits: CountryVisits[];
  regions: MapRegion[];
  // The outlines from worldmapshapes.tsx, drawn on the server
  children: React.ReactNode;
}

const viewOptions: { value: MapView; label: string }[] = [
  { value: "combined", label: "Combined" },
  { value: "cam", label: "Cam" },
  { value: "laura", label: "Laura" },
  { value: "drove", label: "Cam drove" },
];

// The map, or the same countries written out
type Show = "map" | "list";

// How wide the map is drawn, as a multiple of the size that fills its frame
const zoomLevels = [1, 2, 4];

// How near a tap must be to a small country's dot to pick it, in screen
// pixels. 12 makes each dot a 24 pixel target, however small it is drawn.
const tapReach = 12;

// The dots' radius on screen: smaller on a narrow map, where big dots would
// cover each other and the countries around them
function markerRadius(drawnWidth: number) {
  return Math.min(5, Math.max(3, drawnWidth / 220));
}

const fills: Record<VisitStatus, string> = {
  both: "var(--wm-both)",
  cam: "var(--wm-cam)",
  laura: "var(--wm-laura)",
  none: "var(--wm-land)",
};

function Swatch({ status }: { status: VisitStatus }) {
  return (
    <svg
      width={36}
      height={22}
      viewBox="0 0 36 22"
      className={styles.swatch}
      aria-hidden
    >
      <rect width={36} height={22} style={{ fill: fills[status] }} />
    </svg>
  );
}

// What a country's label on the map says
function Label({
  code,
  status,
  drove,
}: {
  code: string;
  status: VisitStatus;
  drove: boolean;
}) {
  return (
    <>
      <span className={styles.dot} data-status={status} />
      <span>
        <strong>{countryName(code)}</strong>
        <br />
        {whoHasBeen(status).replace(/^n/, "N")}
        {drove ? (
          <>
            <br />
            {droveWords}
          </>
        ) : null}
      </span>
    </>
  );
}

function parseViewBox(viewBox: string) {
  const [x, y, width, height] = viewBox.split(" ").map(Number);
  return { x, y, width, height };
}

// Where the countries shown in this view are, as a share of the region, so a
// map wider than its frame can start on them
function visitedCentre(svg: SVGSVGElement, viewBox: string, view: MapView) {
  const box = parseViewBox(viewBox);
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const path of svg.querySelectorAll<SVGPathElement>("path[data-code]")) {
    const status = path.dataset.status as VisitStatus | undefined;
    const drove = path.dataset.drove === "true";
    if (!status || statusInView(status, view, drove) === "none") continue;
    const bounds = path.getBBox();
    // Only the parts inside the region count
    const l = Math.max(bounds.x, box.x);
    const t = Math.max(bounds.y, box.y);
    const r = Math.min(bounds.x + bounds.width, box.x + box.width);
    const b = Math.min(bounds.y + bounds.height, box.y + box.height);
    if (l > r || t > b) continue;
    [left, top, right, bottom] = [
      Math.min(left, l),
      Math.min(top, t),
      Math.max(right, r),
      Math.max(bottom, b),
    ];
  }
  if (left === Infinity) return { x: 0.5, y: 0.5 };
  return {
    x: ((left + right) / 2 - box.x) / box.width,
    y: ((top + bottom) / 2 - box.y) / box.height,
  };
}

// The country a tap or click picks. Small countries' dots are hard to hit,
// so the nearest dot within reach wins, then the country under the pointer,
// then the nearest small country within reach that nobody has been to.
function pickAt(svg: SVGSVGElement, event: MouseEvent): string | null {
  const matrix = svg.getScreenCTM();
  let nearestShown: [string, number] | null = null;
  let nearestAny: [string, number] | null = null;
  if (matrix) {
    for (const marker of svg.querySelectorAll<SVGCircleElement>(
      "circle[data-code]",
    )) {
      const code = marker.dataset.code ?? "";
      const centre = new DOMPoint(
        marker.cx.baseVal.value,
        marker.cy.baseVal.value,
      ).matrixTransform(matrix);
      const distance = Math.hypot(
        centre.x - event.clientX,
        centre.y - event.clientY,
      );
      if (distance > tapReach) continue;
      if (!nearestAny || distance < nearestAny[1]) {
        nearestAny = [code, distance];
      }
      const shown = getComputedStyle(marker).display !== "none";
      if (shown && (!nearestShown || distance < nearestShown[1])) {
        nearestShown = [code, distance];
      }
    }
  }
  if (nearestShown) return nearestShown[0];
  const target = event.target as Element | null;
  const direct = target?.closest("[data-code]")?.getAttribute("data-code");
  if (isCountryCode(direct)) return direct;
  return nearestAny ? nearestAny[0] : null;
}

export default function WorldMap({ visits, regions, children }: WorldMapProps) {
  // The choices live in the address, so they can be shared and are still
  // there after going back
  const params = useSearchParams();
  const viewParam = params.get("view");
  const view: MapView = isMapView(viewParam) ? viewParam : "combined";
  const show: Show = params.get("show") === "list" ? "list" : "map";
  const region =
    regions.find((option) => option.value === params.get("region")) ??
    regions[0];
  const [picked, setPicked] = useState<string | null>(null);
  // The corner of the map a picked country's label goes in, away from the
  // tap, so it doesn't cover the country
  const [corner, setCorner] = useState({ top: false, right: false });
  const [pointedAt, setPointedAt] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  // How wide the map is drawn on screen, to keep the dots the same size
  const [drawnWidth, setDrawnWidth] = useState(0);
  // Whether there is more of the map to swipe to on each side
  const [more, setMore] = useState({ start: false, end: false });
  const mapRef = useRef<SVGSVGElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  // The middle of the frame, as a share of the map, so zooming and switching
  // between the map and the list keep the same place in view. Null until the
  // map first shows a region, when it starts on the countries in it.
  const centreRef = useRef<{ x: number; y: number } | null>(null);

  const zoomIndex = zoomLevels.indexOf(zoom);
  const box = parseViewBox(region.viewBox);

  const statuses = new Map(
    visits.map((visit) => [visit.code, statusOf(visit)]),
  );
  const statusFor = (code: string) => statuses.get(code) ?? "none";
  const droveIn = new Set(
    visits.filter((visit) => visit.camDrove).map((visit) => visit.code),
  );

  const camCount = visits.filter((visit) => visit.cam).length;
  const lauraCount = visits.filter((visit) => visit.laura).length;
  const bothCount = visits.filter((visit) => visit.cam && visit.laura).length;

  // Mouse users see a label by the pointer as they point at a country, and
  // anyone can tap or click one to keep its label showing. The list gives
  // the same details to keyboard and screen reader users.
  useEffect(() => {
    const map = mapRef.current;
    const viewer = viewerRef.current;
    if (!map || !viewer) return;

    // Moves the label with the mouse, and picks the same country a click
    // there would, so a small country's dot shows when the mouse is near it
    const onPointerMove = (event: PointerEvent) => {
      const tooltip = tooltipRef.current;
      if (event.pointerType !== "mouse" || !tooltip) return;
      const bounds = viewer.getBoundingClientRect();
      const x = event.clientX - bounds.left;
      const y = event.clientY - bounds.top;
      tooltip.style.left = `${String(x)}px`;
      tooltip.style.top = `${String(y)}px`;
      // Kept inside the map near its right and top edges
      tooltip.dataset.flip = String(x > bounds.width - 220);
      tooltip.dataset.below = String(y < 72);
      setPointedAt(pickAt(map, event));
    };
    const onPointerLeave = () => {
      setPointedAt(null);
    };
    const onClick = (event: MouseEvent) => {
      const bounds = viewer.getBoundingClientRect();
      setCorner({
        top: event.clientY > bounds.top + bounds.height / 2,
        right: event.clientX < bounds.left + bounds.width / 2,
      });
      setPicked(pickAt(map, event));
    };
    // Escape puts away a picked country's label
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPicked(null);
    };

    map.addEventListener("pointermove", onPointerMove);
    map.addEventListener("pointerleave", onPointerLeave);
    map.addEventListener("click", onClick);
    viewer.addEventListener("keydown", onKeyDown);
    return () => {
      viewer.removeEventListener("keydown", onKeyDown);
      map.removeEventListener("pointermove", onPointerMove);
      map.removeEventListener("pointerleave", onPointerLeave);
      map.removeEventListener("click", onClick);
    };
  }, []);

  // Measures the map, for the dots, as the window and zoom change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const observer = new ResizeObserver(([entry]) => {
      // Nothing to measure while the list shows
      if (entry.contentRect.width > 0) setDrawnWidth(entry.contentRect.width);
    });
    observer.observe(map);
    return () => {
      observer.disconnect();
    };
  }, []);

  function noteEdges(frame: HTMLDivElement) {
    const start = frame.scrollLeft > 1;
    const end = frame.scrollLeft + frame.clientWidth < frame.scrollWidth - 1;
    setMore((current) =>
      current.start === start && current.end === end ? current : { start, end },
    );
  }

  // Puts the remembered middle back in the middle after the map changes size
  // or comes back into view
  useLayoutEffect(() => {
    const frame = frameRef.current;
    const map = mapRef.current;
    if (!frame || !map || show !== "map") return;
    centreRef.current ??= visitedCentre(map, region.viewBox, view);
    frame.scrollLeft =
      centreRef.current.x * frame.scrollWidth - frame.clientWidth / 2;
    frame.scrollTop =
      centreRef.current.y * frame.scrollHeight - frame.clientHeight / 2;
    noteEdges(frame);
  }, [zoom, show, region.viewBox, view, drawnWidth]);

  function onScroll() {
    const frame = frameRef.current;
    if (!frame || frame.scrollWidth === 0) return;
    centreRef.current = {
      x: (frame.scrollLeft + frame.clientWidth / 2) / frame.scrollWidth,
      y: (frame.scrollTop + frame.clientHeight / 2) / frame.scrollHeight,
    };
    noteEdges(frame);
  }

  function step(by: number) {
    const next = zoomIndex + by;
    if (next < 0 || next >= zoomLevels.length) return;
    setZoom(zoomLevels[next]);
  }

  // Puts a choice in the address, leaving out the one shown without it
  function setParam(name: string, value: string, fallback: string) {
    const url = new URL(window.location.href);
    if (value === fallback) url.searchParams.delete(name);
    else url.searchParams.set(name, value);
    // Next.js only picks up the new address if the state isn't its own
    window.history.replaceState(null, "", url);
  }

  function changeRegion(value: string) {
    centreRef.current = null;
    setZoom(1);
    setPicked(null);
    setParam("region", value, regions[0].value);
  }

  const shown = pointedAt ?? picked;
  // The picked country is drawn again on top so its edge isn't hidden. The
  // copy only gets the styles that don't depend on the view, so its fill is
  // set here.
  const shownStatus = shown
    ? statusInView(statusFor(shown), view, droveIn.has(shown))
    : "none";
  const highlight = shown
    ? `#wm-country-${shown}, #wm-marker-${shown} { fill: ${fills[shownStatus]}; stroke: var(--mantine-color-text); stroke-width: 2.5px; }` +
      (shownStatus === "none"
        ? ""
        : ` #wm-marker-${shown} { display: inline; }`)
    : "";

  // The key for this view, with how many countries each colour covers. Land
  // nobody has been to needs no explaining.
  const legend: { status: VisitStatus; label: string; count: number }[] =
    view === "drove"
      ? [{ status: "cam", label: "Cam has driven", count: droveIn.size }]
      : view === "combined"
        ? [
            { status: "both", label: statusLabels.both, count: bothCount },
            {
              status: "cam",
              label: statusLabels.cam,
              count: camCount - bothCount,
            },
            {
              status: "laura",
              label: statusLabels.laura,
              count: lauraCount - bothCount,
            },
          ]
        : [
            {
              status: view,
              label: `${travellerNames[view]} has been`,
              count: view === "cam" ? camCount : lauraCount,
            },
          ];

  // The dots' radius in map units, so they look the same size at any zoom.
  // Zooming in makes the map wider, but the dots stay the size they were.
  const markerUnits =
    drawnWidth > 0
      ? (markerRadius(drawnWidth / zoom) * box.width) / drawnWidth
      : (5 * box.width) / 1000;

  const summary = `World map of the countries we have been to. Cam has been to ${String(camCount)} and Laura to ${String(lauraCount)}, ${String(bothCount)} of them both, and Cam has driven in ${String(droveIn.size)}. Choose List to read the countries by name.`;

  return (
    <Tabs
      value={show}
      onChange={(value) => {
        setParam("show", value ?? "map", "map");
      }}
      className={styles.root}
      // Plain hidden panels, not React's Activity, which hydrates the map
      // after this component's effects look for it
      keepMountedMode="display-none"
    >
      {/* Side by side on wider screens, to leave room for the map */}
      <Group justify="space-between" align="end" gap="sm" mb="md">
        <Tabs.List>
          <Tabs.Tab value="map" leftSection={<IconMap size={18} />}>
            Map
          </Tabs.Tab>
          <Tabs.Tab value="list" leftSection={<IconList size={18} />}>
            List
          </Tabs.Tab>
        </Tabs.List>

        {/* Applies to the map and the list alike */}
        <SegmentedControl
          aria-label="Which countries"
          className={styles.whose}
          classNames={{ label: styles.whoseLabel }}
          value={view}
          onChange={(value) => {
            setParam("view", value, "combined");
          }}
          data={viewOptions}
        />
      </Group>

      {/* Stays on the page while the list shows, as the map's event
          listeners are only added once */}
      <Tabs.Panel value="map">
        <Stack gap="sm">
          {/* The key is next to the colours it explains */}
          <Group justify="space-between" gap="sm">
            <Group gap="md" component="ul" m={0} p={0} aria-label="Key">
              {legend.map(({ status, label, count }) => (
                <Group
                  key={status}
                  component="li"
                  gap={8}
                  wrap="nowrap"
                  style={{ listStyle: "none" }}
                >
                  <Swatch status={status} />
                  <Text size="sm">
                    {label}
                    {` (${String(count)})`}
                  </Text>
                </Group>
              ))}
            </Group>

            <Group gap="xs" wrap="nowrap" className={styles.tools}>
              <NativeSelect
                aria-label="Part of the world"
                leftSection={<IconWorld size={18} />}
                value={region.value}
                onChange={(event) => {
                  changeRegion(event.currentTarget.value);
                }}
                data={regions.map(({ value, label }) => ({ value, label }))}
                miw="11rem"
              />
              {/* Left focusable at the ends, so focus isn't lost there */}
              <Group gap={4} wrap="nowrap">
                <ActionIcon
                  variant="default"
                  size="lg"
                  aria-label="Zoom out"
                  aria-disabled={zoomIndex === 0}
                  onClick={() => {
                    step(-1);
                  }}
                >
                  <IconMinus size={18} />
                </ActionIcon>
                <ActionIcon
                  variant="default"
                  size="lg"
                  aria-label="Zoom in"
                  aria-disabled={zoomIndex === zoomLevels.length - 1}
                  onClick={() => {
                    step(1);
                  }}
                >
                  <IconPlus size={18} />
                </ActionIcon>
              </Group>
            </Group>
          </Group>

          <div
            ref={viewerRef}
            className={styles.viewer}
            data-more-start={more.start}
            data-more-end={more.end}
          >
            {/* Swiped or scrolled to move around a zoomed map. It can take
                focus, so that the arrow keys can too. */}
            <div
              ref={frameRef}
              className={styles.frame}
              role="region"
              aria-label="Map, scroll to move around it"
              // eslint-disable-next-line jsx-a11y-x/no-noninteractive-tabindex
              tabIndex={0}
              data-region={region.value}
              onScroll={onScroll}
              style={
                {
                  "--wm-ratio": box.width / box.height,
                  "--wm-zoom": zoom,
                } as React.CSSProperties
              }
            >
              <svg
                ref={mapRef}
                viewBox={region.viewBox}
                className={styles.map}
                data-view={view}
                role="img"
                aria-label={summary}
                style={
                  {
                    "--wm-marker-r": `${String(markerUnits)}px`,
                  } as React.CSSProperties
                }
              >
                {children}
                {shown ? (
                  <>
                    <style>{highlight}</style>
                    <use
                      href={`#wm-country-${shown}`}
                      className={styles.highlight}
                    />
                    <use
                      href={`#wm-marker-${shown}`}
                      className={styles.highlight}
                    />
                  </>
                ) : null}
              </svg>
            </div>

            {/* Labels on the map itself, next to where people are looking.
                The same words are announced below for screen readers. */}
            <div
              ref={tooltipRef}
              className={`${styles.label} ${styles.tooltip}`}
              hidden={!pointedAt}
              aria-hidden
            >
              {pointedAt ? (
                <Label
                  code={pointedAt}
                  status={statusFor(pointedAt)}
                  drove={droveIn.has(pointedAt)}
                />
              ) : null}
            </div>
            <div
              className={`${styles.label} ${styles.pinned}`}
              hidden={!picked || !!pointedAt}
              aria-hidden
              data-testid="wm-picked"
              data-top={corner.top}
              data-right={corner.right}
            >
              {picked ? (
                <Label
                  code={picked}
                  status={statusFor(picked)}
                  drove={droveIn.has(picked)}
                />
              ) : null}
            </div>
          </div>

          <Text size="sm" c="dimmed">
            Point at or tap a country to see who has been.
          </Text>
          <VisuallyHidden id="wm-details" role="status">
            {shown
              ? describeVisit(shown, statusFor(shown), droveIn.has(shown))
              : ""}
          </VisuallyHidden>
        </Stack>
      </Tabs.Panel>

      <Tabs.Panel value="list">
        <WorldMapList visits={visits} view={view} />
      </Tabs.Panel>
    </Tabs>
  );
}
