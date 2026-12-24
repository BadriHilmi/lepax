// The free-text field uses Photon. Complete searches and category taps can
// optionally use TomTom Discover, so typing doesn't burn Discover requests.
export const categories = {
  Cafés: ["cafe", "amenity:cafe"],
  Mamak: ["mamak"],
  Food: ["restaurant", "amenity:restaurant"],
  Kopitiam: ["kopitiam"],
  Parks: ["park", "leisure:park"],
  Malls: ["shopping mall", "shop:mall"],
  Cinema: ["cinema", "amenity:cinema"],
  Karaoke: ["karaoke"],
};

function distance(a, b) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.latitude - a.latitude) * rad) / 2) ** 2 +
    Math.cos(a.latitude * rad) *
      Math.cos(b.latitude * rad) *
      Math.sin(((b.longitude - a.longitude) * rad) / 2) ** 2;
  return Math.round(12742000 * Math.asin(Math.sqrt(Math.min(1, h))));
}

function venue(name, parts, coords, type, hours, origin) {
  const [longitude, latitude] = coords ?? [];
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  )
    return null;
  const fields = [...new Set([name, ...parts].filter(Boolean))];
  if (!fields.length) return null;
  const coord = { latitude, longitude };
  return {
    id: [fields[0], latitude, longitude].join("/"),
    name: fields[0],
    address: fields.slice(1).join(", "),
    label: fields.join(", "),
    coord,
    type,
    hours,
    meters: origin ? distance(origin, coord) : null,
  };
}

async function request(url, options, signal) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal.addEventListener("abort", cancel);
  const timeout = setTimeout(cancel, 6000);
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    if (!response.ok) throw new Error("Search unavailable");
    return await response.json();
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", cancel);
  }
}

async function photon(query, tag, origin, signal) {
  const near = origin
    ? "&lat=" + origin.latitude + "&lon=" + origin.longitude
    : "";
  const path =
    tag && origin
      ? "reverse?radius=10&osm_tag=" + encodeURIComponent(tag)
      : "api/?countrycode=MY&q=" + encodeURIComponent(query);
  const data = await request(
    "https://photon.komoot.io/" + path + near + "&limit=12&lang=en",
    {},
    signal,
  );
  return data.features.flatMap(({ properties: p, geometry }) => {
    if (!p || (p.countrycode && p.countrycode.toUpperCase() !== "MY"))
      return [];
    if (tag && origin && !p.name) return [];
    const address = [p.street, p.district, p.city ?? p.county, p.state];
    return [
      venue(
        p.name,
        address,
        geometry?.coordinates,
        p.osm_value?.replace(/_/g, " "),
        p.extra?.opening_hours,
        origin,
      ),
    ];
  });
}

// TomTom schedules use the venue's local clock. Only Malaysian venues are requested.
export function malaysiaHours(days, now = Date.now()) {
  const local = new Date(now + 8 * 3600000);
  const today = local.toISOString().slice(0, 10);
  const yesterday = new Date(local.getTime() - 86400000)
    .toISOString()
    .slice(0, 10);
  const ranges = (date) =>
    days
      ?.find((d) => d.date === date)
      ?.timeRanges?.filter(
        (r) => /^\d{2}:\d{2}$/.test(r.start) && /^\d{2}:\d{2}$/.test(r.end),
      ) || [];
  const clock = local.toISOString().slice(11, 16);
  const overnight = ranges(yesterday).find(
    (r) => r.start > r.end && clock < r.end,
  );
  const current =
    overnight ||
    ranges(today).find(
      (r) => r.start <= clock && (r.end > clock || r.start > r.end),
    );
  if (current) return "Open until " + current.end;
  const next = ranges(today).find((r) => r.start > clock);
  if (next) return "Opens at " + next.start;
  return ranges(today).length
    ? "Today " +
        ranges(today)
          .map((r) => r.start + "–" + r.end)
          .join(", ")
    : "";
}

async function discover(query, category, origin, signal, key) {
  const point = origin && {
    type: "point",
    coordinates: [origin.longitude, origin.latitude],
  };
  const data = await request(
    "https://api.tomtom.com/maps/orbis/places/discover",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "TomTom-Api-Version": "3",
        "TomTom-Api-Key": key,
        Attributes: "results(title,position,subtitles,poiTypes,openingHours)",
      },
      body: JSON.stringify({
        // TomTom may infer MY from the request IP, which is not a supported view.
        geopoliticalView: "Unified",
        query,
        maxResults: 10,
        filters: {
          countryCodesIso2: ["MY"],
          ...(category && { types: ["poi"] }),
        },
        ...(point && { origin: point, preferences: { geometry: point } }),
      }),
    },
    signal,
  );
  return data.results.map((p) => {
    const hours = malaysiaHours(p.openingHours);
    return venue(
      p.title,
      p.subtitles ?? [],
      p.position?.coordinates,
      p.poiTypes?.[0]?.name,
      hours,
      origin,
    );
  });
}

export async function searchSpots(
  { text, category, origin, submitted },
  signal,
  key = process.env.EXPO_PUBLIC_TOMTOM_API_KEY,
) {
  const [query, tag] = category ? categories[category] : [text.trim()];
  const clean = (rows) => {
    const unique = new Map();
    for (const row of rows) {
      if (row && !(category && row.meters > 10000)) unique.set(row.id, row);
    }
    const list = [...unique.values()];
    if (category && origin) list.sort((a, b) => a.meters - b.meters);
    // A venue can have a different town in its name (e.g. Ipoh Kopitiam in PJ).
    if (!category) {
      const terms = query.toLowerCase().split(/\s+/);
      const townMatch = (row) =>
        row.address
          .toLowerCase()
          .split(", ")
          .some(
            (part) =>
              terms.length > 1 && query.toLowerCase().endsWith(" " + part),
          );
      list.sort((a, b) => Number(townMatch(b)) - Number(townMatch(a)));
    }
    return list.slice(0, 6);
  };
  if (key && (category || submitted)) {
    try {
      const rows = clean(await discover(query, category, origin, signal, key));
      if (rows.length) return { rows, source: "TomTom" };
    } catch {
      // Offline, quota exhausted or provider unavailable. Try Photon once.
    }
  }
  if (signal.aborted) throw new Error("Cancelled");
  return {
    rows: clean(await photon(query, tag, origin, signal)),
    source: "OpenStreetMap · Photon",
  };
}
