import test from "node:test";
import assert from "node:assert/strict";
import { searchSpots } from "../utils/spots.js";

const origin = { latitude: 5, longitude: 100 };
const signal = new AbortController().signal;
const feature = (name, city, lon = 100, countrycode = "MY") => ({
  properties: { name, city, countrycode }, geometry: { coordinates: [lon, 5] },
});
const response = data => ({ ok: true, json: async () => data });

test("KLCC autocomplete gives selectable local places without GPS or network", async t => {
  const mock = t.mock.method(globalThis, "fetch", async () => { throw Error("offline"); });
  const { rows, local } = await searchSpots({ text: " klCc " }, signal, "fixture");
  assert.ok(local);
  assert.equal(mock.mock.calls.length, 0);
  assert.equal(rows[0].name, "Kuala Lumpur City Centre (KLCC)");
  assert.ok(rows.some(row => row.name === "KLCC Park"));
  const mall = rows.find(row => row.name === "Suria KLCC");
  assert.ok(Math.abs(mall.coord.latitude - 3.157) < 0.002);
  assert.ok(Math.abs(mall.coord.longitude - 101.712) < 0.002);
  assert.equal(mall.meters, null);
  assert.ok(rows.length <= 6);
});

test("submitted searches show matches while waiting and keep them on failure or no results", async t => {
  let preview;
  const query = { text: "KLCC", submitted: true, onPreview: data => { preview = data; } };
  const mock = t.mock.method(globalThis, "fetch", async () => {
    assert.ok(preview?.rows.length);
    throw Error("timeout");
  });
  const result = await searchSpots(query, signal, "fixture");
  assert.equal(mock.mock.calls.length, 2);
  assert.equal(result.offline, true);
  assert.deepEqual(result.rows, preview.rows);
  mock.mock.mockImplementation(async () => response({ features: [] }));
  assert.deepEqual(await searchSpots(query, signal, ""), preview);
  mock.mock.mockImplementation(async () => response({ features: [feature("Online", "Ipoh")] }));
  assert.equal((await searchSpots(query, signal, "")).rows[0].name, "Online");
});

test("offline categories respect the search pin, radius and ordering", async t => {
  t.mock.method(globalThis, "fetch", async () => ({ ok: false }));
  const origin = { latitude: 3.1574, longitude: 101.7122 };
  const { rows } = await searchSpots({ category: "Malls", origin }, signal, "");
  assert.equal(rows[0].name, "Suria KLCC");
  assert.ok(rows.every((r, i) => r.meters <= 10000 && (!i || r.meters >= rows[i-1].meters)));
});

test("saved pins are deduplicated and confined to the current account", async t => {
  const mock = t.mock.method(globalThis, "fetch", async () => { throw Error("offline"); });
  const pin = { label: "My secret picnic table, Ipoh", pin: origin };
  const saved = { stars: [pin], recent: [pin] };
  const text = "secret picnic";
  const { rows } = await searchSpots({ text, saved }, signal, "");
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0].coord, origin);
  assert.equal(rows[0].label, pin.label);
  assert.equal(mock.mock.calls.length, 0);
  await assert.rejects(searchSpots({ text }, signal, ""), /offline/);
});

test("a cancelled search cannot publish its local fallback", async t => {
  const controller = new AbortController();
  t.mock.method(globalThis, "fetch", async () => {
    controller.abort();
    return response({ features: [] });
  });
  await assert.rejects(searchSpots({ text: "KLCC", submitted: true }, controller.signal, ""));
  await assert.rejects(searchSpots({ text: "KLCC" }, controller.signal, ""));
});

test("Malaysia search without GPS ranks a matching town above a brand", async t => {
  const mock = t.mock.method(globalThis, "fetch", async () => response({ features: [
    feature("Ipoh Kopitiam", "Petaling Jaya"), feature("Kopitiam 1", "Ipoh"),
    feature("Other", "Singapore", 103, "SG"),
  ] }));
  const { rows } = await searchSpots({ text: "kopitiam ipoh" }, signal, "");
  const url = new URL(mock.mock.calls[0].arguments[0]);
  assert.equal(url.searchParams.get("countrycode"), "MY");
  assert.equal(url.searchParams.has("lat"), false);
  assert.deepEqual(rows.map(r => r.address), ["Ipoh", "Petaling Jaya"]);
});

test("nearby cafés are unique, valid, within 10 km and closest first", async t => {
  const mock = t.mock.method(globalThis, "fetch", async () => response({ features: [
    feature("Far", "A", 101), feature("B", "A", 100.01), feature("A", "A"),
    feature("A", "A"), feature("A", "A", 100.0001), feature("Invalid", "A", null),
  ] }));
  const { rows } = await searchSpots({ category: "Cafés", origin }, signal, "");
  assert.equal(new URL(mock.mock.calls[0].arguments[0]).searchParams.get("osm_tag"), "amenity:cafe");
  assert.deepEqual(rows.map(r => r.name), ["A", "B"]);
  assert.equal(rows[0].meters, 0);
  assert.deepEqual(rows[0].coord, origin);
});

test("TomTom Discover receives longitude first and returns venue metadata", async t => {
  const mock = t.mock.method(globalThis, "fetch", async () => response({ results: [{
    title: "Kedai", position: { coordinates: [100, 5] }, subtitles: ["Jalan A"],
    poiTypes: [{ name: "Restaurant" }],
  }] }));
  const result = await searchSpots({ category: "Mamak", origin }, signal, "fixture");
  const body = JSON.parse(mock.mock.calls[0].arguments[1].body);
  assert.deepEqual(body.origin.coordinates, [100, 5]);
  assert.equal(body.geopoliticalView, "Unified");
  assert.deepEqual(body.filters.countryCodesIso2, ["MY"]);
  assert.equal(result.rows[0].label, "Kedai, Jalan A");
  assert.equal(result.rows[0].type, "Restaurant");
});

test("quota errors fall back to Photon", async t => {
  const mock = t.mock.method(globalThis, "fetch", async url =>
    url.includes("tomtom") ? { ok: false } : response({ features: [feature("A", "B")] }));
  const result = await searchSpots({ text: "Kedai", submitted: true }, signal, "fixture");
  assert.equal(mock.mock.calls.length, 2);
  assert.match(result.source, /Photon/);
});

test("cancelled searches do not start a fallback", async t => {
  const controller = new AbortController();
  const mock = t.mock.method(globalThis, "fetch", async () => {
    controller.abort();
    throw new Error("Cancelled");
  });
  await assert.rejects(searchSpots({ category: "Food" }, controller.signal, "fixture"));
  assert.equal(mock.mock.calls.length, 1);
});
