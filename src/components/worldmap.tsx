"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ActionIcon,
  Group,
  List,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { IconMinus, IconPlus } from "@tabler/icons-react";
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
  // The radius of the dots for small countries, in map units. Zoomed-in views
  // need smaller ones to look the same on screen.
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

// The map, or the same countries written out. The map's colours are solid,
// so they are easy to see, and the list says the same without them.
type Show = "map" | "list";

const showOptions: { value: Show; label: string }[] = [
  { value: "map", label: "Map" },
  { value: "list", label: "List" },
];

// How wide the map is drawn, as a multiple of its frame
const zoomLevels = [1, 2, 4];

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
  // The view, and whether it shows as a map or a list, live in the address, so
  // they can be shared and are still there after going back
  const params = useSearchParams();
  const viewParam = params.get("view");
  const view: MapView = isMapView(viewParam) ? viewParam : "combined";
  const show: Show = params.get("show") === "list" ? "list" : "map";
  const [regionValue, setRegionValue] = useState(regions[0].value);
  const [picked, setPicked] = useState<string | null>(null);
  const [pointedAt, setPointedAt] = useState<string | null>(null);
  const mapRef = useRef<SVGSVGElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  // Null until a zoom button is used. A phone held upright then starts the
  // world map twice as wide as the screen, as the whole of it is too small
  // there to tap.
  const [chosenZoom, setChosenZoom] = useState<number | null>(null);
  // Matches the styles in worldmap.module.css
  const uprightPhone = useMediaQuery(
    "(max-width: 47.99em) and (orientation: portrait)",
  );

  const region =
    regions.find((option) => option.value === regionValue) ?? regions[0];
  const zoom = chosenZoom ?? (uprightPhone && region.value === "world" ? 2 : 1);
  const zoomIndex = zoomLevels.indexOf(zoom);
  const [, , boxWidth, boxHeight] = region.viewBox.split(" ").map(Number);

  const statuses = new Map(
    visits.map((visit) => [visit.code, statusOf(visit)]),
  );
  const statusFor = (code: string) => statuses.get(code) ?? "none";

  const camCount = visits.filter((visit) => visit.cam).length;
  const lauraCount = visits.filter((visit) => visit.laura).length;
  const bothCount = visits.filter((visit) => visit.cam && visit.laura).length;

  // Mouse users see a country's details as they point at it, and anyone can
  // tap or click one to keep its details showing. The list gives the same
  // details to keyboard and screen reader users.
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

  // Where the middle of the frame is, as a share of the map, so zooming
  // keeps the same place in view. Starts in the middle: Europe and Africa.
  const centreRef = useRef({ x: 0.5, y: 0.5 });
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    frame.scrollLeft =
      centreRef.current.x * frame.scrollWidth - frame.clientWidth / 2;
    frame.scrollTop =
      centreRef.current.y * frame.scrollHeight - frame.clientHeight / 2;
  }, [zoom, show]);

  function step(by: number) {
    const next = zoomIndex + by;
    const frame = frameRef.current;
    if (next < 0 || next >= zoomLevels.length || !frame) return;
    centreRef.current = {
      x: (frame.scrollLeft + frame.clientWidth / 2) / frame.scrollWidth,
      y: (frame.scrollTop + frame.clientHeight / 2) / frame.scrollHeight,
    };
    setChosenZoom(zoomLevels[next]);
  }

  function changeRegion(value: string) {
    centreRef.current = { x: 0.5, y: 0.5 };
    setChosenZoom(null);
    setRegionValue(value);
  }

  // Puts a choice in the address, leaving out the one shown without it
  function setParam(name: string, value: string, fallback: string) {
    const url = new URL(window.location.href);
    if (value === fallback) url.searchParams.delete(name);
    else url.searchParams.set(name, value);
    // Next.js only picks up the new address if the state isn't its own
    window.history.replaceState(null, "", url);
  }

  const shown = pointedAt ?? picked;
  // The picked country is drawn again on top so its edge isn't hidden. The
  // copy only gets the styles that don't depend on the view, so its fill is
  // set here.
  const shownStatus = shown ? statusInView(statusFor(shown), view) : "none";
  const highlight = shown
    ? `#wm-country-${shown}, #wm-marker-${shown} { fill: ${fills[shownStatus]}; stroke: var(--mantine-color-text); stroke-width: 2.5px; }` +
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

  const summary = `World map of the countries we have been to. Cam has been to ${String(camCount)} and Laura to ${String(lauraCount)}, ${String(bothCount)} of them together. Choose List to read the countries by name.`;

  return (
    <Stack gap="sm" className={styles.root}>
      {/* The choices are short and say what they are, so they have no visible
          labels, which leaves more of a phone's screen for the map */}
      <Group gap="xs">
        <SegmentedControl
          aria-label="Whose countries"
          className={styles.whose}
          value={view}
          onChange={(value) => {
            setParam("view", value, "combined");
          }}
          data={viewOptions}
        />
        <SegmentedControl
          aria-label="Show as"
          value={show}
          onChange={(value) => {
            setParam("show", value, "map");
          }}
          data={showOptions}
        />
        {show === "map" ? (
          <SegmentedControl
            aria-label="Part of the world"
            value={region.value}
            onChange={changeRegion}
            data={regions.map(({ value, label }) => ({ value, label }))}
          />
        ) : null}
      </Group>

      {/* Stays on the page while the list shows, as the map's event
          listeners are only added once */}
      <div hidden={show !== "map"}>
        <Stack gap="sm">
          <div className={styles.viewer}>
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
              data-zoomed={chosenZoom ?? undefined}
              style={
                {
                  "--wm-ratio": boxWidth / boxHeight,
                  "--wm-zoom": chosenZoom ?? undefined,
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
                    // Keep the dots for small countries the same size on screen
                    "--wm-marker-r": `${String(region.marker / zoom)}px`,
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
            {/* Left focusable at the ends, so focus isn't lost there */}
            <Stack gap={4} className={styles.zoom}>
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
            </Stack>
          </div>

          <Text id="wm-details" role="status" size="sm" mih="1.5em">
            {/* Always says who has been, whichever view is showing, so picking a
                country left blank in Cam's view can still say Laura has been */}
            {shown
              ? describeVisit(shown, statusFor(shown))
              : "Point at or tap a country to see who has been."}
          </Text>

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
        </Stack>
      </div>

      {show === "list" ? (
        <Stack gap="md">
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
      ) : null}
    </Stack>
  );
}
