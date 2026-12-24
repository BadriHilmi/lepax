import test from "node:test";
import assert from "node:assert/strict";
import { searchSpots } from "../utils/spots.js";

const origin = { latitude: 5, longitude: 100 };
const signal = new AbortController().signal;
const feature = (name, city, lon = 100, countrycode = "MY") => ({
  properties: { name, city, countrycode }, geometry: { coordinates: [lon, 5] },
});
const response = data => ({ ok: true, json: async () => data });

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
    feature("A", "A"), feature("Invalid", "A", null),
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
