import assert from "node:assert/strict";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { buildMapHTML } from "../utils/mapDocument.js";

// Exercise the WebView bootstrap without contacting either tile server.
function startMap(density, vectors = true) {
  const html = buildMapHTML({ mode: "pick", markerTitle: "Plan location" });
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const messages = [];
  const layers = [];
  const map = {
    setView() {
      return this;
    },
    attributionControl: { setPrefix() {} },
    on() {},
    removeLayer() {},
    whenReady(ready) {
      ready();
    },
  };
  class Layer {
    constructor(options) {
      this.options = options;
    }
    on() {}
    addTo() {
      layers.push(this);
      return this;
    }
  }
  const source = { get: async (data) => data };
  class Raster extends Layer {}
  const L = {
    map: () => map,
    Browser: { retina: density > 1 },
    TileLayer: Raster,
    tileLayer: (_, options) => new Raster(options),
    divIcon() {},
    layerGroup: () => ({ addTo() {} }),
  };
  const protomapsL = {
    PolygonSymbolizer: class {},
    LineSymbolizer: class {},
    LineLabelSymbolizer: class {},
    LineLabelPlacement: { Center: 2 },
    CenteredTextSymbolizer: class {},
    Padding: class {},
    leafletLayer(options) {
      const layer = new Layer(options);
      layer.views = new Map([["", { tileCache: { source } }]]);
      return layer;
    },
  };
  const window = {
    L,
    devicePixelRatio: density,
    protomapsL: vectors ? protomapsL : undefined,
    addEventListener() {},
    ReactNativeWebView: {
      postMessage: (msg) => messages.push(JSON.parse(msg)),
    },
  };
  runInNewContext(script, { L, window, setTimeout() {}, clearTimeout() {} });
  assert.deepEqual(messages, [{ type: "ready" }]);
  return { layers, source };
}

test("map draws at phone density and shortens crowded rail station labels", async () => {
  const { layers, source } = startMap(2.625);
  assert.equal(layers[0].options.devicePixelRatio, 2.625);
  assert.equal(startMap(4).layers[0].options.devicePixelRatio, 3);
  const station = { props: { name: "AG7 SP7 KJ13 Masjid Jamek" } };
  await source.get(new Map([["public_transport", [station]]]));
  assert.equal(station.props.name, "Masjid Jamek");
});

test("missing vector renderer and failed tile requests use the retina fallback", async () => {
  assert.equal(startMap(2, false).layers[0].options.detectRetina, true);
  const { source, layers } = startMap(2);
  await assert.rejects(
    source.get(
      Promise.reject(Object.assign(new Error(), { name: "AbortError" })),
    ),
  );
  assert.equal(layers.length, 1);
  await assert.rejects(source.get(Promise.reject(new Error("Offline"))));
  assert.equal(layers[1].options.detectRetina, true);
});
