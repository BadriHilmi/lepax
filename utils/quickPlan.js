// All dates use the device calendar, like the manual picker.
const weekdays = [
  "sunday|sun|ahad",
  "monday|mon|isnin",
  "tuesday|tue|tues|selasa",
  "wednesday|wed|rabu",
  "thursday|thu|thurs|khamis",
  "friday|fri|jumaat|jumat",
  "saturday|sat|sabtu",
];
const months = [
  "jan|january|januari",
  "feb|february|februari",
  "mar|march|mac",
  "apr|april",
  "may|mei",
  "jun|june",
  "jul|july|julai",
  "aug|august|ogos",
  "sep|sept|september",
  "oct|october|okt|oktober",
  "nov|november",
  "dec|december|dis|disember",
];
const matchGroup = (list, word) =>
  list.findIndex((group) => group.split("|").includes(word.toLowerCase()));
const weekdayRE = new RegExp(
  "\\b(?:(next|this) )?(" +
    weekdays.join("|") +
    ")(?: (minggu depan|depan|ini|ni))?\\b",
  "i",
);
const calendarRE = new RegExp(
  "\\b(\\d{1,2})(?:st|nd|rd|th)? (" + months.join("|") + ")(?: (\\d{4}))?\\b",
  "i",
);
const relativeRE =
  /\b(day after tomorrow|lusa|tomorrow|tmr[w]?|tomo|esok|besok|esk|sok|today|tonight|hari (?:ini|ni)|(?:malam|pagi|petang|tengah hari) (?:ini|ni))\b/i;
function calendar(text, now) {
  const day = new Date(now);
  day.setHours(0, 0, 0, 0);
  const numeric = text.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/);
  const named = text.match(calendarRE);
  if (numeric || named) {
    const [token, d, m, year] = named || [];
    const month = numeric ? +numeric[2] - 1 : matchGroup(months, m);
    const date = +(numeric?.[1] || d);
    const y = numeric?.[3] || year;
    day.setFullYear(Number(y) || now.getFullYear(), month, date);
    if (!y && day < new Date(now.getFullYear(), now.getMonth(), now.getDate()))
      day.setFullYear(day.getFullYear() + 1);
    return {
      token: numeric?.[0] || token,
      day: day.getMonth() === month && day.getDate() === date ? day : null,
    };
  }
  const relative = text.match(relativeRE)?.[0];
  if (relative) {
    const offset = /lusa|day after/i.test(relative)
      ? 2
      : /tomorrow|tmr|tomo|sok|esk/i.test(relative)
        ? 1
        : 0;
    day.setDate(day.getDate() + offset);
    return { day, token: relative };
  }
  const weekday = text.match(weekdayRE);
  if (!weekday) return { day: null, token: "" };
  const target = matchGroup(weekdays, weekday[2]);
  let offset = (target - day.getDay() + 7) % 7;
  if (/next|depan/i.test(weekday[0]))
    offset = 7 + ((target + 6) % 7) - ((day.getDay() + 6) % 7);
  day.setDate(day.getDate() + offset);
  return { day, token: weekday[0] };
}

const numbers = [
  "satu|one",
  "dua|two",
  "tiga|three",
  "empat|four",
  "lima|five",
  "enam|six",
  "tujuh|seven",
  "lapan|eight",
  "sembilan|nine",
  "sepuluh|ten",
  "sebelas|eleven",
  "dua belas|twelve",
];
const spoken = new RegExp(
  "\\b(pukul|jam|at) (dua belas|" + numbers.join("|") + ")\\b",
  "gi",
);
const spokenWithPeriod = new RegExp(
  "\\b(dua belas|" + numbers.join("|") + ")(?= (?:am|pm|pagi|malam|petang)\\b)",
  "gi",
);
const periodRE =
  /\b(tonight|malam|pagi|petang|tengah hari|morning|afternoon|evening|night|noon|midnight)\b/i;
function clock(input) {
  let text = input
    .replace(spokenWithPeriod, (_, n) => String(matchGroup(numbers, n) + 1))
    .replace(
      spoken,
      (_, prefix, n) => prefix + " " + (matchGroup(numbers, n) + 1),
    );
  text = text.replace(/\s+/g, " ").trim();
  const period = text.match(periodRE)?.[0];
  const candidates = Array.from(
    text.matchAll(
      /\b(?:(pukul|jam|at) )?(\d{1,2})(?:(?:[:.](\d{2}))| (setengah|half))?\s*(a\.?m\.?|p\.?m\.?|pagi|petang|malam|tengah hari)?(?=\s|$|[.,!?;])/gi,
    ),
  );
  const match =
    candidates.find((x) => x[1] || x[3] || x[4] || x[5]) ||
    (period ? candidates[0] : null);
  let time = "",
    assumed = false;
  if (match) {
    let hour = +match[2];
    const min = match[4] ? 30 : Number(match[3] || 0);
    const part = match[5] || period;
    if (hour < 24 && min < 60 && !(match[5] && (hour > 12 || hour === 0))) {
      if (hour <= 12 && hour > 0) {
        if (part)
          hour =
            (hour % 12) +
            (/^(pagi|a\.?m|morning|midnight)/i.test(part) ? 0 : 12);
        else if (hour < 12 && !match[2].startsWith("0")) {
          assumed = true;
          if (hour <= 10 && !/\b(?:breakfast|sarapan|brunch)\b/i.test(input))
            hour += 12;
        }
      }
      time =
        (hour % 12 || 12) +
        ":" +
        String(min).padStart(2, "0") +
        (hour >= 12 ? " PM" : " AM");
      text =
        text.slice(0, match.index) +
        " " +
        text.slice(match.index + match[0].length);
    }
  } else if (period && /^(noon|midnight)$/i.test(period))
    time = /noon/i.test(period) ? "12:00 PM" : "12:00 AM";
  return {
    time,
    assumed,
    text: text.replace(periodRE, " ").replace(/\s+/g, " ").trim(),
  };
}
const vibeRules = [
  ["gaming", /gaming|games?|valorant|dota|mlbb|pubg|minecraft|fortnite|roblox/],
  ["movies", /movies?|wayang|cinema|filem|netflix/],
  ["sports", /badminton|futsal|bola|pickleball|jogging|tennis|gym|sukan/],
  [
    "foodie",
    /makan|mamak|dinner|lunch|breakfast|brunch|kopi|coffee|cafe|café|teh tarik|food|sarapan|supper/,
  ],
  ["nature", /park|taman|pantai|hiking|picnic|piknik|beach/],
  [
    "chill",
    /lepa[kx]|chill|santai|bersantai|tenang|rilek|relax|sembang|borak|hang out|hangout/,
  ],
  ["budget", /murah|jimat|cheap/],
  ["adventure", /hiking|camping|mendaki/],
  ["roadtrip", /road ?trip|balik kampung/],
  ["culture", /museum|muzium|galeri|gallery/],
  ["nightlife", /clubbing|karaoke/],
  ["wellness", /yoga|spa/],
];
const tidy = (s) =>
  s.replace(/^[\s,.;:!?-]+|[\s,.;:!?-]+$/g, "").replace(/\s+/g, " ");
const platforms = ["Discord", "Google Meet", "Zoom", "WhatsApp"];
function stop(input) {
  const { time, text, assumed } = clock(input);
  let words = tidy(
    text.replace(
      /\b(?:jom|let's|lets|we|kita|nak|lah|je|jer|saja|sahaja|pls|please|online|this|on|hari|ni|ini)\b/gi,
      " ",
    ),
  );
  const marker = words.match(
    /\b(?:kat|dekat|di|at|in|near|pergi|ke|to)\s+(.+)/i,
  );
  let location = "",
    activity = words;
  if (marker) {
    const [venue, ...after] = marker[1].split(
      /\s+(?=(?:tengok|watch|makan|main|for|untuk|play|lepak|chill|sembang)\b)/i,
    );
    location = tidy(venue);
    activity = tidy(
      words.slice(0, marker.index) +
        " " +
        after.join(" ").replace(/^(?:for|untuk) /i, ""),
    );
  } else {
    const venue = words.match(
      /\b(?:mamak|klcc|sunway pyramid|mid valley|pelita|zus coffee|starbucks|pavilion|taman|pantai)\b.*$/i,
    );
    if (venue) {
      location = tidy(venue[0]);
      activity = tidy(words.slice(0, venue.index));
    }
  }
  activity =
    activity.replace(/^(?:pergi|go|at|kat|di|dekat|to|in|ke)\s*$/i, "") ||
    "Lepak";
  return {
    time,
    assumed,
    location,
    activity: activity[0].toUpperCase() + activity.slice(1),
  };
}

export function parseQuickPlan(
  input,
  { now = new Date(), friends = [], places = [] } = {},
) {
  let text = input
    .replace(/https?:\/\/\S+/gi, " ")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\bmlm\b/gi, "malam")
    .replace(/\b(?:ptg|ptng)\b/gi, "petang")
    .replace(/\bpkl\b/gi, "pukul")
    .replace(/\bdkt\b/gi, "dekat")
    .replace(/\bmkn\b/gi, "makan")
    .replace(/\blpk\b/gi, "lepak")
    .replace(/\b([ap])\.m\./gi, "$1m");
  const notes = [];
  if (/https?:\/\//i.test(input))
    notes.push("Links skipped. Add a shareable link manually.");
  const vibes = vibeRules
    .filter(([, rule]) =>
      new RegExp("\\b(?:" + rule.source + ")\\b", "i").test(text),
    )
    .map(([v]) => v)
    .slice(0, 3);
  const money = text.match(
    /\b(?:(?:budget|bajet)\s*)?(?:rm\s*(\d+(?:\.\d{1,2})?)|(\d+(?:\.\d{1,2})?)\s*ringgit|(?:budget|bajet)\s+(\d+(?:\.\d{1,2})?))\b(?: (?:per person|each|seorang|sorang|per pax))?/i,
  );
  const budget = money?.[1] || money?.[2] || money?.[3] || "";
  if (money) text = text.replace(money[0], " ");
  const { day, token } = calendar(text, now);
  if (token) text = text.replace(token, token.match(periodRE)?.[0] || " ");
  const names = [];
  text = text
    .replace(
      /\b(?:with|dengan|dgn|ajak|invite|bersama)\s+(@?[\w.]+(?:(?:\s+(?:dan|and|&)\s+|\s*,\s*(?!(?:\d+(?:pm|am)?|then|lepas|pastu|pukul|jam|at|kat|di|dekat|malam|pagi|petang)\b))@?[\w.]+)*)/gi,
      (_, list) => {
        names.push(...list.split(/\s+(?:and|dan|&)\s+|\s*,\s*/i));
        return " ";
      },
    )
    .replace(/@([\w.]+)/g, (_, name) => {
      names.push(name);
      return " ";
    });
  const guests = [];
  for (const name of names) {
    const key = name.replace(/^@|[.]+$/g, "").toLowerCase();
    if (!key) continue;
    const matches = friends.filter((f) => f.username?.toLowerCase() === key);
    if (matches.length === 1) {
      if (!guests.includes(matches[0])) guests.push(matches[0]);
    } else notes.push("Check guest “" + key + "” manually.");
  }
  const platform = platforms.find((p) =>
    new RegExp("\\b" + p + "\\b", "i").test(text),
  );
  const online = !!platform || /\bonline\b/i.test(text);
  if (platform)
    text = text.replace(
      new RegExp("\\b(?:(?:on|kat|di|via|at|dekat) )?" + platform + "\\b", "i"),
      " ",
    );
  const rows = text
    .replace(/\s+/g, " ")
    .split(
      /\b(?:and then|then|after that|lepas (?:tu|itu)|pastu|pastuh|selepas itu|kemudian|seterusnya)\b|[;→]|,\s*(?=(?:malam|pagi|petang) (?:pergi|makan|main|lepak|tengok|jalan|singgah)\b)/i,
    )
    .filter((x) => tidy(x))
    .map(stop);
  const first = rows[0] || stop("");
  const location = online ? platform || "" : first.location;
  const saved = online
    ? []
    : places.filter((x) => x.label.toLowerCase() === location.toLowerCase());
  const pin = saved.length === 1 ? saved[0].pin : null;
  if (rows.some((x) => x.assumed))
    notes.push("Check AM/PM for times without a day period.");
  if (day && first.time) {
    const [h, m] = first.time.split(/[: ]/);
    day.setHours((+h % 12) + (first.time.endsWith("PM") ? 12 : 0), +m, 0, 0);
  }
  const date = day && first.time && day > now ? day : null;
  if (!date) notes.push("Pick a future date and time in step 2.");
  if (!location)
    notes.push(
      online ? "Choose a platform in step 2." : "Add a place in step 2.",
    );
  else if (!online && !pin)
    notes.push("Search the venue in step 2 to add a map pin.");
  return {
    title: first.activity + (location ? " • " + location : ""),
    date,
    day,
    time: first.time,
    online,
    location,
    pin,
    budget,
    guests,
    vibes,
    notes,
    itinerary:
      rows.length > 1
        ? rows.map(({ activity, time, location }) => ({
            activity,
            time,
            location,
          }))
        : [],
  };
}
