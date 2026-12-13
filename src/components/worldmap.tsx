"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Box,
  Group,
  List,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import styles from "@/styles/worldmap.module.css";
import {
  countryName,
  describeVisit,
  isCountryCode,
  isMapView,
  statusInView,
  statusLabels,
  statusOf,
  travellerNames,
  type CountryVisits,
  type MapView,
  type VisitStatus,
} from "@/worldmap/visits";

// The views of the map have the same parts of the world in each
export interface MapRegion {
  value: string;
  label: string;
  viewBox: string;
  // How far apart the stripes are, and the radius of the dots for small
  // countries, in map units. Zoomed-in views need smaller ones to look the
  // same on screen.
  stripe: number;
  marker: number;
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
];

// Fills for each status, matching the patterns below. Cam's stripes lean one
// way and Laura's the other, so they differ by more than colour.
const mapFills: Record<VisitStatus, string> = {
  both: "url(#wm-both)",
  cam: "url(#wm-cam)",
  laura: "url(#wm-laura)",
  none: "var(--wm-land)",
};

const legendFills: Record<VisitStatus, string> = {
  both: "url(#wm-legend-both)",
  cam: "url(#wm-legend-cam)",
  laura: "url(#wm-legend-laura)",
  none: "var(--wm-land)",
};

// Patterns are named "<prefix>-cam" and so on. The map and the legend have
// their own, as the map's stripes depend on how far it is zoomed in.
function Patterns({ prefix, stripe }: { prefix: string; stripe: number }) {
  const width = stripe * 0.45;
  const half = stripe / 2;
  const camLine = (
    <line
      x1={half}
      y1={0}
      x2={half}
      y2={stripe}
      strokeWidth={width}
      className={styles.camStripe}
    />
  );
  // Laura's stripes are yellow with a darker edge, so they still stand out
  // from light land. Drawn across the tile, as they cross Cam's in "both".
  const lauraLines = (across: boolean) => {
    const ends = across
      ? { x1: 0, y1: half, x2: stripe, y2: half }
      : { x1: half, y1: 0, x2: half, y2: stripe };
    return (
      <>
        <line {...ends} strokeWidth={width} className={styles.lauraEdge} />
        <line
          {...ends}
          strokeWidth={width * 0.55}
          className={styles.lauraStripe}
        />
      </>
    );
  };
  const pattern = (id: string, angle: number, lines: React.ReactNode) => (
    <pattern
      id={id}
      patternUnits="userSpaceOnUse"
      width={stripe}
      height={stripe}
      patternTransform={`rotate(${String(angle)})`}
    >
      <rect
        width={stripe}
        height={stripe}
        className={styles.stripeBackground}
      />
      {lines}
    </pattern>
  );

  return (
    <defs>
      {pattern(`${prefix}-cam`, 45, camLine)}
      {pattern(`${prefix}-laura`, -45, lauraLines(false))}
      {/* Both people's stripes crossing */}
      {pattern(
        `${prefix}-both`,
        45,
        <>
          {camLine}
          {lauraLines(true)}
        </>,
      )}
    </defs>
  );
}

function Swatch({ status }: { status: VisitStatus }) {
  return (
    <svg
      width={36}
      height={22}
      viewBox="0 0 36 22"
      className={styles.swatch}
      aria-hidden
    >
      <rect width={36} height={22} style={{ fill: legendFills[status] }} />
    </svg>
  );
}

function countriesWith(visits: CountryVisits[], status: VisitStatus) {
  return visits
    .filter((visit) => statusOf(visit) === status)
    .map((visit) => countryName(visit.code))
    .sort((a, b) => a.localeCompare(b, "en"));
}

function CountryList({ title, names }: { title: string; names: string[] }) {
  return (
    <Stack gap="xs">
      <Title order={3} size="h4">
        {title} ({names.length})
      </Title>
      {names.length > 0 ? (
        <List size="sm" spacing={2}>
          {names.map((name) => (
            <List.Item key={name}>{name}</List.Item>
          ))}
        </List>
      ) : (
        <Text size="sm" c="dimmed">
          None yet
        </Text>
      )}
    </Stack>
  );
}

export default function WorldMap({ visits, regions, children }: WorldMapProps) {
  // The view lives in the address, so it can be shared and is still there
  // after going back
  const viewParam = useSearchParams().get("view");
  const view: MapView = isMapView(viewParam) ? viewParam : "combined";
  const [regionValue, setRegionValue] = useState(regions[0].value);
  const [picked, setPicked] = useState<string | null>(null);
  const [pointedAt, setPointedAt] = useState<string | null>(null);
  const mapRef = useRef<SVGSVGElement>(null);

  const region =
    regions.find((option) => option.value === regionValue) ?? regions[0];
  const statuses = new Map(
    visits.map((visit) => [visit.code, statusOf(visit)]),
  );
  const statusFor = (code: string) => statuses.get(code) ?? "none";

  const camCount = visits.filter((visit) => visit.cam).length;
  const lauraCount = visits.filter((visit) => visit.laura).length;
  const bothCount = visits.filter((visit) => visit.cam && visit.laura).length;

  // Mouse users see a country's details as they point at it, and anyone can
  // tap or click one to keep its details showing. The lists below the map
  // give the same details to keyboard and screen reader users.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const codeAt = (event: Event) => {
      const target = event.target as Element | null;
      const code = target?.closest("[data-code]")?.getAttribute("data-code");
      return isCountryCode(code) ? code : null;
    };
    const onPointerOver = (event: PointerEvent) => {
      if (event.pointerType === "mouse") setPointedAt(codeAt(event));
    };
    const onPointerLeave = () => {
      setPointedAt(null);
    };
    const onClick = (event: MouseEvent) => {
      setPicked(codeAt(event));
    };

    map.addEventListener("pointerover", onPointerOver);
    map.addEventListener("pointerleave", onPointerLeave);
    map.addEventListener("click", onClick);
    return () => {
      map.removeEventListener("pointerover", onPointerOver);
      map.removeEventListener("pointerleave", onPointerLeave);
      map.removeEventListener("click", onClick);
    };
  }, []);

  function changeView(value: string) {
    const next = value as MapView;
    const url = new URL(window.location.href);
    if (next === "combined") url.searchParams.delete("view");
    else url.searchParams.set("view", next);
    // Next.js only picks up the new address if the state isn't its own
    window.history.replaceState(null, "", url);
  }

  const shown = pointedAt ?? picked;
  // The picked country is drawn again on top so its edge isn't hidden. The
  // copy only gets the styles that don't depend on the view, so its fill is
  // set here.
  const shownStatus = shown ? statusInView(statusFor(shown), view) : "none";
  const highlight = shown
    ? `#wm-country-${shown}, #wm-marker-${shown} { fill: ${mapFills[shownStatus]}; stroke: var(--mantine-color-text); stroke-width: 2.5px; }` +
      (shownStatus === "none"
        ? ""
        : ` #wm-marker-${shown} { display: inline; }`)
    : "";

  // The legend for this view, with how many countries each style covers
  const legend: { status: VisitStatus; label: string; count?: number }[] =
    view === "combined"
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
          { status: "none", label: statusLabels.none },
        ]
      : [
          {
            status: view,
            label: `${travellerNames[view]} has been`,
            count: view === "cam" ? camCount : lauraCount,
          },
          { status: "none", label: statusLabels.none },
        ];

  const summary = `World map of the countries we have been to. Cam has been to ${String(camCount)} and Laura to ${String(lauraCount)}, ${String(bothCount)} of them together. The countries are listed below the map.`;

  return (
    <Stack gap="md" className={styles.root}>
      <Group gap="lg" align="flex-end">
        <Box>
          <Text id="wm-view-label" fw={500} size="sm" mb={6}>
            Whose countries
          </Text>
          <SegmentedControl
            aria-labelledby="wm-view-label"
            value={view}
            onChange={changeView}
            data={viewOptions}
          />
        </Box>
        <Box>
          <Text id="wm-region-label" fw={500} size="sm" mb={6}>
            Part of the world
          </Text>
          <SegmentedControl
            aria-labelledby="wm-region-label"
            value={region.value}
            onChange={setRegionValue}
            data={regions.map(({ value, label }) => ({ value, label }))}
          />
        </Box>
      </Group>

      {/* Only holds the legend's patterns */}
      <svg width={0} height={0} aria-hidden style={{ position: "absolute" }}>
        <Patterns prefix="wm-legend" stripe={8} />
      </svg>
      <Group gap="md" component="ul" m={0} p={0}>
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
              {count === undefined ? "" : ` (${String(count)})`}
            </Text>
          </Group>
        ))}
      </Group>

      <div className={styles.frame}>
        <svg
          ref={mapRef}
          viewBox={region.viewBox}
          className={styles.map}
          data-view={view}
          role="img"
          aria-label={summary}
          style={
            {
              // Keep the dots for small countries the same size on screen
              "--wm-marker-r": `${String(region.marker)}px`,
            } as React.CSSProperties
          }
        >
          <Patterns prefix="wm" stripe={region.stripe} />
          {children}
          {shown ? (
            <>
              <style>{highlight}</style>
              <use href={`#wm-country-${shown}`} className={styles.highlight} />
              <use href={`#wm-marker-${shown}`} className={styles.highlight} />
            </>
          ) : null}
        </svg>
      </div>

      <Text id="wm-details" role="status" size="sm" mih="1.5em">
        {/* Always says who has been, whichever view is showing, so picking a
            country left blank in Cam's view can still say Laura has been */}
        {shown
          ? describeVisit(shown, statusFor(shown))
          : "Point at or tap a country to see who has been."}
      </Text>

      <Title order={2} size="h3">
        {view === "combined"
          ? "The countries we've been to"
          : `${travellerNames[view]}'s countries`}
      </Title>
      {view === "combined" ? (
        <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="lg">
          <CountryList
            title={statusLabels.both}
            names={countriesWith(visits, "both")}
          />
          <CountryList
            title={statusLabels.cam}
            names={countriesWith(visits, "cam")}
          />
          <CountryList
            title={statusLabels.laura}
            names={countriesWith(visits, "laura")}
          />
        </SimpleGrid>
      ) : (
        <CountryList
          title={`${travellerNames[view]} has been to`}
          names={visits
            .filter((visit) => visit[view])
            .map((visit) => countryName(visit.code))
            .sort((a, b) => a.localeCompare(b, "en"))}
        />
      )}
    </Stack>
  );
}
