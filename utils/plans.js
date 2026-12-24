export function chunks(ids, size = 10) {
  const groups = [];
  const unique = [...new Set(ids.filter(Boolean))];
  for (let i = 0; i < unique.length; i += size)
    groups.push(unique.slice(i, i + size));
  return groups;
}

export function distanceKm(a, b) {
  if (
    ![a?.latitude, a?.longitude, b?.latitude, b?.longitude].every(
      Number.isFinite,
    )
  )
    return null;
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.latitude - a.latitude) * rad) / 2) ** 2 +
    Math.cos(a.latitude * rad) *
      Math.cos(b.latitude * rad) *
      Math.sin(((b.longitude - a.longitude) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function planLists(plans, uid, friendIds, now) {
  const friends = new Set(friendIds);
  const all = [...new Map(plans.map((p) => [p.id, p])).values()];
  const mine = all.filter((p) => p.hostId === uid || p.joinedBy?.includes(uid));
  const upcoming = (rows) =>
    rows
      .filter((p) => Date.parse(p.date) >= now)
      .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const invited = upcoming(
    all.filter(
      (p) =>
        p.invited?.includes(uid) &&
        !p.joinedBy?.includes(uid) &&
        !p.declinedBy?.includes(uid),
    ),
  );
  return {
    invited,
    maybe: upcoming(all.filter((p) => p.maybeBy?.includes(uid))),
    friends: upcoming(
      all.filter(
        (p) =>
          (p.visibility === "friends" || p.visibility === "public") &&
          (p.hostId === uid || friends.has(p.hostId)),
      ),
    ),
    explore: upcoming(all.filter((p) => p.visibility === "public")),
    upcoming: upcoming(mine),
    drafts: mine.filter((p) => p.hostId === uid && !p.date),
    past: mine
      .filter((p) => Date.parse(p.date) < now)
      .sort((a, b) => Date.parse(b.date) - Date.parse(a.date)),
  };
}

export function matchesDay(date, filter, now) {
  if (filter === "Any day") return true;
  const today = new Date(now);
  const target = new Date(date);
  if (filter === "Today") return target.toDateString() === today.toDateString();
  const sunday = new Date(today);
  sunday.setDate(today.getDate() + ((7 - today.getDay()) % 7));
  sunday.setHours(23, 59, 59, 999);
  return (
    [0, 6].includes(target.getDay()) && target >= today && target <= sunday
  );
}

export function countdown(date, now) {
  const minutes = Math.max(0, Math.ceil((Date.parse(date) - now) / 60000));
  if (minutes < 60) return minutes ? minutes + " min" : "Now";
  if (minutes < 1440)
    return Math.floor(minutes / 60) + "h " + (minutes % 60) + "m";
  return (
    Math.floor(minutes / 1440) + "d " + Math.floor((minutes % 1440) / 60) + "h"
  );
}
