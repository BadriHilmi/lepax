export const topics = ["datePoll", "placePoll", "activityPoll"];

export function validPollHours(hours) {
  return Number.isSafeInteger(hours) && hours > 0;
}

export function parsePollHours(text) {
  const hours = Number(text);
  return /^\d+$/.test(text) && validPollHours(hours) ? hours : null;
}

export function isUndecided(poll) {
  return poll?.winner === null && !!poll.votes && Array.isArray(poll.options);
}

export function pollDeadline(plan, poll) {
  const start = Date.parse(plan.date);
  // Legacy polls had no timer. They still close at the plan start.
  if (poll.hours == null) return start;
  const created = poll.startedAt?.toMillis?.() ?? poll.startedAt;
  if (!Number.isFinite(created)) return 0;
  return Math.min(start, created + poll.hours * 3600000);
}

export function remainingTime(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const pad = (n) => String(n).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  return (
    (hours ? hours + ":" : "") +
    pad(Math.floor(seconds / 60) % 60) +
    ":" +
    pad(seconds % 60)
  );
}

export function openTopics(plan, now) {
  return topics.filter(
    (k) => isUndecided(plan[k]) && pollDeadline(plan, plan[k]) > now,
  );
}

export function canVote(plan, uid) {
  return (
    !!uid &&
    (plan.hostId === uid ||
      plan.invited?.includes(uid) ||
      plan.joinedBy?.includes(uid) ||
      plan.maybeBy?.includes(uid) ||
      false)
  );
}

export function activityResult(plan) {
  const poll = plan.activityPoll;
  return Number.isInteger(poll?.winner)
    ? poll.options?.[poll.winner]?.label || ""
    : "";
}

export function normalizeOption(topic, value, now = Date.now()) {
  if (topic === "datePoll") {
    const at = Math.floor(value?.at / 60000) * 60000;
    if (!(at > now) || !Number.isFinite(new Date(at).getTime()))
      throw new Error("Pick a future date and time.");
    return { at };
  }
  const label = value?.label?.trim().replace(/\s+/g, " ");
  if (!label || label.length > 240)
    throw new Error("Use a name between 1 and 240 characters.");
  if (topic === "activityPoll") return { label };
  const pin = value.pin;
  if (
    pin &&
    !(
      Number.isFinite(pin.latitude) &&
      Math.abs(pin.latitude) <= 90 &&
      Number.isFinite(pin.longitude) &&
      Math.abs(pin.longitude) <= 180
    )
  )
    throw new Error("Choose another map pin.");
  return {
    label,
    pin: pin ? { latitude: pin.latitude, longitude: pin.longitude } : null,
  };
}

export function uniqueOptions(topic, rows, now) {
  const options = rows.map((row) => normalizeOption(topic, row, now));
  const keys = options.map((o) => o.at ?? o.label.toLowerCase());
  if (new Set(keys).size !== keys.length)
    throw new Error("That option is already on the list.");
  return options;
}

// Results are frozen when a winner is chosen. Until then, count current members only.
export function tally(plan, topic, now) {
  const poll = plan[topic];
  const counts = poll.options.map(() => 0);
  if (!isUndecided(poll)) return { counts: poll.counts, leaders: [] };
  const eligible = new Set([
    plan.hostId,
    ...(plan.joinedBy || []),
    ...(plan.invited || []),
    ...(plan.maybeBy || []),
  ]);
  for (const [uid, index] of Object.entries(poll.votes)) {
    if (eligible.has(uid) && Number.isInteger(index) && poll.options[index])
      counts[index]++;
  }
  const available = counts.map((n, i) => (poll.options[i].at <= now ? 0 : n));
  const max = Math.max(...available);
  return {
    counts,
    leaders: max ? available.flatMap((n, i) => (n === max ? [i] : [])) : [],
  };
}

export function pollChange(plan, uid, topic, action, now = Date.now()) {
  if (!topics.includes(topic) || !plan || !(Date.parse(plan.date) > now))
    throw new Error("This plan is no longer upcoming.");
  const poll = plan[topic];
  const host = uid === plan.hostId;
  if (action.type !== "vote" && !host)
    throw new Error("Only the host can manage polls.");
  if (action.type === "start") {
    if (poll) throw new Error("This poll already exists.");
    const { hours = 1 } = action;
    if (!validPollHours(hours))
      throw new Error("Enter a whole number of hours starting at 1.");
    if (action.options.length < 2 || action.options.length > 5)
      throw new Error("Add 2 to 5 options.");
    const options = uniqueOptions(topic, action.options, now);
    if (
      topic === "placePoll" &&
      plan.mode === "online" &&
      options.some((o) => o.pin)
    )
      throw new Error("Online platforms cannot have a map pin.");
    return {
      [topic]: {
        id: action.id,
        options,
        votes: {},
        winner: null,
        hours,
        startedAt: now,
      },
      pollEnd: Date.parse(plan.date),
    };
  }
  if (!poll || poll.id !== action.id)
    throw new Error("This poll has changed. Try again.");
  if (action.type === "remove") return { [topic]: null };
  if (!isUndecided(poll)) throw new Error("Voting has closed.");
  const index = action.index;
  const option = poll.options[index];
  if (action.type === "vote") {
    if (now >= pollDeadline(plan, poll)) throw new Error("Voting has closed.");
    if (!canVote(plan, uid)) throw new Error("Join or RSVP Maybe to vote.");
    const votes = { ...poll.votes };
    if (index === null) delete votes[uid];
    else {
      if (!Number.isInteger(index) || !option || option.at <= now)
        throw new Error("Choose an available option.");
      votes[uid] = index;
    }
    return { [topic]: { ...poll, votes } };
  }
  const { counts, leaders } = tally(plan, topic, now);
  if (action.type !== "confirm" || !leaders.includes(index))
    throw new Error("The results changed. Review the leading choices.");
  const fields = {
    [topic]: { id: poll.id, options: poll.options, counts, winner: index },
  };
  if (topic === "datePoll") {
    fields.date = new Date(option.at).toISOString();
    fields.pollEnd = option.at;
  }
  if (topic === "placePoll") {
    fields.location = option.label;
    fields.locationCoord = plan.mode === "online" ? null : option.pin;
    if (plan.mode === "online" && plan.location !== option.label)
      fields.link = "";
  }
  return fields;
}

function differentPlace(a, b) {
  return (
    a.location !== b.location ||
    a.mode !== b.mode ||
    a.locationCoord?.latitude !== b.locationCoord?.latitude ||
    a.locationCoord?.longitude !== b.locationCoord?.longitude
  );
}

// Preserve unrelated polls during a manual edit, including votes cast while editing.
export function pollEdits(plan, data, original) {
  if (
    original &&
    (plan.date !== original.date || differentPlace(plan, original))
  ) {
    throw new Error(
      "The time or place changed while you were editing. Reopen the plan to see the latest details.",
    );
  }
  const fields = {};
  if (plan.pollEnd) fields.pollEnd = Date.parse(data.date);
  function changed(topic) {
    if (isUndecided(plan[topic]))
      throw new Error(
        "Finish or cancel the related poll before changing this detail.",
      );
    if (plan[topic]) fields[topic] = null;
  }
  if (Date.parse(plan.date) !== Date.parse(data.date) && plan.date)
    changed("datePoll");
  if (differentPlace(plan, data)) changed("placePoll");
  return fields;
}
