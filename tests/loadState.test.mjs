import test from "node:test";
import assert from "node:assert/strict";
import {
  documentState,
  feedKeys,
  feedStatus,
  isOffline,
} from "../utils/loadState.js";

test("unknown network state does not announce a disconnect", () => {
  assert.equal(isOffline({}), false);
  assert.equal(isOffline({ isConnected: true }), false);
  assert.equal(isOffline({ isConnected: false }), true);
  assert.equal(
    isOffline({ isConnected: true, isInternetReachable: false }),
    true,
  );
  assert.equal(
    isOffline({ isConnected: true, isInternetReachable: true }),
    false,
  );
});

test("a missing cached profile or plan is not evidence that it does not exist", () => {
  assert.equal(documentState(false, true), "cached");
  assert.equal(documentState(false, false), "missing");
  assert.equal(documentState(true, true), "ready");
  assert.equal(documentState(true, false), "ready");
});

test("an empty cached collection can become a confirmed empty view", () => {
  const { Hosting } = feedKeys(0);
  assert.equal(feedStatus({}, Hosting), "loading");
  assert.equal(
    feedStatus({ hosted: { rows: [], fromCache: true } }, Hosting),
    "cached",
  );
  assert.equal(
    feedStatus({ hosted: { rows: [], fromCache: false } }, Hosting),
    "ready",
  );
});

test("failed public plans do not hide personal lists or free friends", () => {
  const keys = feedKeys(1);
  const feeds = {
    public: { failed: true },
    hosted: {},
    joined: {},
    people0: {},
    availability0: {},
    circle0: {},
  };
  for (const name of ["Friends", "Explore"])
    assert.equal(feedStatus(feeds, keys[name]), "failed");
  for (const name of [
    "people",
    "Hosting",
    "Joined",
    "Drafts",
    "Upcoming",
    "Past",
  ])
    assert.equal(feedStatus(feeds, keys[name]), "ready");
});

test("every friend group must resolve before the list is complete", () => {
  const keys = feedKeys(2);
  const feeds = {
    public: {},
    hosted: {},
    people0: {},
    availability0: {},
    people1: {},
    circle0: {},
  };
  assert.equal(feedStatus(feeds, keys.Friends), "loading");
  feeds.circle1 = { fromCache: true };
  assert.equal(feedStatus(feeds, keys.Friends), "cached");
  feeds.circle1 = {};
  assert.equal(feedStatus(feeds, keys.Friends), "ready");
  feeds.people1 = { failed: true };
  assert.equal(feedStatus(feeds, keys.Friends), "failed");
  assert.equal(feedStatus(feeds, keys.Explore), "ready");
  assert.equal(feedStatus({}, feedKeys(0).people), "ready");
});

test("invitations and maybe lists resolve independently", () => {
  const keys = feedKeys(0);
  const feeds = { invited: { failed: true }, maybe: {} };
  assert.equal(feedStatus(feeds, keys.Invited), "failed");
  assert.equal(feedStatus(feeds, keys.Maybe), "ready");
});
