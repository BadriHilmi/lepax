// A cache miss cannot tell us whether a document exists on the server.
export function documentState(exists, fromCache) {
  if (exists) return "ready";
  return fromCache ? "cached" : "missing";
}

export function isOffline(state) {
  return state.isConnected === false || state.isInternetReachable === false;
}

// Only consider queries that can supply rows for this view.
export function feedStatus(streams, keys) {
  if (keys.some((key) => streams[key]?.failed)) return "failed";
  if (keys.some((key) => !streams[key])) return "loading";
  if (keys.some((key) => streams[key].fromCache)) return "cached";
  return "ready";
}

export function feedKeys(groupCount) {
  const people = Array.from({ length: groupCount }, (_, i) => "people" + i);
  const circle = Array.from({ length: groupCount }, (_, i) => "circle" + i);
  const mine = ["hosted", "joined"];
  return {
    Friends: ["public", "hosted", ...people, ...circle],
    Explore: ["public"],
    Upcoming: mine,
    Past: mine,
    Hosting: ["hosted"],
    Drafts: ["hosted"],
    Joined: ["joined"],
    Maybe: ["maybe"],
    Invited: ["invited"],
    people: [...people, ...people.map((_, i) => "availability" + i)],
  };
}
