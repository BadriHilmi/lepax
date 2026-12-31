// ─── Default region (KL) ──────────────────────────────────────────────────────
const DEFAULT_LAT = 3.139;
const DEFAULT_LNG = 101.6869;
const DEFAULT_ZOOM = 14;

// ─── Build Leaflet HTML ───────────────────────────────────────────────────────
// Important: build once per meaningful state change, not on every tiny UI update.
export function buildMapHTML({
  lat,
  lng,
  destLat,
  destLng,
  userLat,
  userLng,
  mode,
  markerTitle,
  showRoute,
}) {
  const hasMarker = typeof lat === "number" && typeof lng === "number";
  const hasDest = typeof destLat === "number" && typeof destLng === "number";
  const hasUser = typeof userLat === "number" && typeof userLng === "number";

  const centerLat = hasMarker ? lat : hasUser ? userLat : DEFAULT_LAT;
  const centerLng = hasMarker ? lng : hasUser ? userLng : DEFAULT_LNG;

  const safeMarkerTitle = JSON.stringify(markerTitle || "Location").replace(
    /</g,
    "\\u003c",
  );

  return `
<!DOCTYPE html>
<html>
<head>
  <meta
    name="viewport"
    content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"
  />
  <link
    rel="stylesheet"
    href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
    crossorigin="anonymous" integrity="sha384-sHL9NAb7lN7rfvG5lfHpm643Xkcjzp4jFvuavGOndn6pjVqS6ny56CAt3nsEVT4H"
  />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"
    crossorigin="anonymous" integrity="sha384-cxOPjt7s7Iz04uaHJceBmS+qpjv2JkIHNVcuOrM+YHwZOmJGBXI00mdUXEq65HTH"></script>
  <script src="https://unpkg.com/protomaps-leaflet@5.1.0/dist/protomaps-leaflet.js"
    crossorigin="anonymous" integrity="sha384-pAKrddYWxjFAIJwatOtmmtq9ebz3ZwluHCEg3pqOMpOporUofLqz/l5hs+0LAWaH"></script>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body, #map { width: 100%; height: 100%; background: #f4f1ea; }
    .leaflet-control-attribution { font-size:10px; background:#fffefaf2 !important; border-radius:6px 0 0; }
    .leaflet-control-attribution a { color:#0F4D46; }
    .leaflet-touch .leaflet-bar, .leaflet-bar { border:1px solid #174c4333; border-radius:13px; overflow:hidden; box-shadow:0 2px 7px #203a3633; }
    .leaflet-bar.leaflet-control-zoom a { width:42px; height:42px; line-height:42px; background:#fffefa; color:#0F4D46; border-color:#dde7e2; }
    .leaflet-bar.leaflet-control-zoom a:active { background:#DDF1E7; }
    .spot-index { background:#F4B942; color:#252323; border:2px solid white; font:bold 14px/26px sans-serif; text-align:center; border-radius:50%; box-shadow:0 2px 5px #29413955; }
    .map-pin svg { filter:drop-shadow(0 2px 3px #16343255); }
    .leaflet-container { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  </style>
</head>
<body>
  <div id="map"></div>

  <script>
    (function () {
      if (!window.L) { postMessage({type:"mapError"}); return; }
      var map = L.map("map", {
        zoomControl: true,
        attributionControl: true,
        maxZoom: 19,
        minZoom: 2
      }).setView([${centerLat}, ${centerLng}], ${DEFAULT_ZOOM});

      window.__LEPAX_MAP__ = map;
      window.__LEPAX_PICKED_MARKER__ = null;
      window.__LEPAX_DEST_MARKER__ = null;
      window.__LEPAX_USER_MARKER__ = null;
      window.__LEPAX_ROUTE_LINE__ = null;

      const attribution = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
      map.attributionControl.setPrefix(false);

      // Shortbread geometry is painted locally, including the labels. Keep
      // tiny paths and buildings out of the overview until users zoom in.
      function vectorLayer(P) {
        const kinds = (list) => (z, feature) => list.includes(feature.props.kind);
        const park = kinds(["forest", "wood", "park", "garden", "grass", "meadow",
          "grassland", "scrub", "golf_course", "recreation_ground", "playground"]);
        const arterial = kinds(["motorway", "trunk", "primary", "secondary",
          "motorway_link", "trunk_link", "primary_link", "secondary_link"]);
        const local = kinds(["residential", "unclassified", "tertiary", "tertiary_link", "living_street", "pedestrian"]);
        const lane = kinds(["service", "track", "footway", "cycleway", "path", "steps"]);
        const rail = kinds(["rail", "light_rail", "monorail", "tram"]);
        const fill = (dataLayer, color, minzoom = 0, filter) => ({
          dataLayer, minzoom, filter, symbolizer: new P.PolygonSymbolizer({fill: color})
        });
        const line = (dataLayer, color, width, minzoom, filter) => ({
          dataLayer, minzoom, filter, symbolizer: new P.LineSymbolizer({
            color, width, lineJoin: "round", lineCap: "round"
          })
        });
        const place = (dataLayer, filter, minzoom, font, color) => ({
          dataLayer, minzoom, filter, symbolizer: new P.Padding(7, new P.CenteredTextSymbolizer({
            font, fill: color, stroke: "#fffefa", width: 2.3, maxLineChars: 18, lineHeight: 1.3
          }))
        });
        const roadName = (minzoom, filter, font) => ({
          dataLayer: "street_labels", minzoom, filter,
          symbolizer: new P.LineLabelSymbolizer({
            font, fill: "#545654", stroke: "#fffefa", width: 2,
            position: P.LineLabelPlacement.Center, repeatDistance: 390
          })
        });
        const roadWidth = (z) => Math.min(20, Math.max(1.2, 5 * Math.pow(1.46, z-14)));
        return P.leafletLayer({
          url: "https://vector.openstreetmap.org/shortbread_v1/{z}/{x}/{y}.mvt",
          maxDataZoom: 14, maxZoom: 19, attribution,
          devicePixelRatio: Math.min(3, window.devicePixelRatio || 1),
          backgroundColor: "#f4f1ea",
          paintRules: [
            fill("land", "#ede9e2", 12, kinds(["commercial", "retail", "industrial"])),
            fill("land", "#bde4cb", 0, park),
            fill("land", "#a7d8bc", 0, kinds(["forest", "wood"])),
            fill("ocean", "#9ad7e7"),
            fill("water_polygons", "#9ad7e7"),
            line("water_lines", "#9ad7e7", (z) => Math.max(1, z-11), 9),
            fill("buildings", "#e2ddd4", 16),
            line("streets", "#c3c0c5", (z) => z < 15 ? 1.5 : 2.5, 12, rail),
            line("streets", "#fffcf8", (z) => roadWidth(z)*0.25, 16, lane),
            line("streets", "#e1ded5", (z) => roadWidth(z)*0.72+1.4, 13, local),
            line("streets", "#ffffff", (z) => roadWidth(z)*0.72, 13, local),
            line("streets", "#e8ba70", (z) => roadWidth(z)+1.4, 5, arterial),
            line("streets", "#ffe0a2", roadWidth, 5, arterial)
          ],
          labelRules: [
            place("place_labels", kinds(["country","state","city","town"]), 3, "bold 16px sans-serif", "#274c45"),
            place("place_labels", kinds(["suburb","quarter","village","neighbourhood","hamlet"]), 12, "bold 14px sans-serif", "#28534d"),
            roadName(13, arterial, "500 12px sans-serif"),
            place("public_transport", kinds(["station"]), 14, "600 12px sans-serif", "#375e9a"),
            place("water_polygons_labels", (z,f) => z >= 16 || f.props.way_area > 20000, 14, "italic 12px sans-serif", "#267589"),
            roadName(15, local, "500 12px sans-serif"),
            place("pois", kinds(["park","mall","university","hospital","school","museum","stadium"]), 15, "600 12px sans-serif", "#17766a"),
            place("pois", kinds(["restaurant","cafe","fast_food","hotel","supermarket"]), 17, "500 12px sans-serif", "#835336")
          ]
        });
      }

      let base;
      let timeout;
      function useRaster() {
        clearTimeout(timeout);
        if (base instanceof L.TileLayer) return;
        if (base) map.removeLayer(base);
        base = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution, detectRetina: true, maxZoom: 20, maxNativeZoom: L.Browser.retina ? 18 : 19
        });
        // Distinguish a partial tile failure from a completely blank map.
        let loaded = false;
        base.on("loading", () => { loaded = false; });
        base.on("tileload", () => { loaded = true; });
        base.on("load", () => { if (!loaded) postMessage({type:"mapError"}); });
        base.addTo(map);
      }
      try {
        base = vectorLayer(window.protomapsL);
        // The canvas layer handles fetch errors internally, without firing
        // Leaflet tileerror. Observe the source so a failed tile can fall back.
        const source = base.views.get("").tileCache.source;
        const getTile = source.get.bind(source);
        source.get = async (...args) => {
          try {
            const data = await getTile(...args);
            // Keep the stop name, hiding line codes in compact map labels.
            for (const stop of data.get("public_transport") || []) {
              if (typeof stop.props.name === "string") {
                stop.props.name = stop.props.name.replace(/^(?:[A-Z]{1,3}[0-9]+[A-Z]? +)+/, "");
              }
            }
            clearTimeout(timeout);
            return data;
          } catch (error) {
            if (error.name !== "AbortError") useRaster();
            throw error;
          }
        };
        timeout = setTimeout(useRaster, 9500);
        base.addTo(map);
      } catch {
        useRaster();
      }

      function pin(color) {
        return L.divIcon({
          className: "map-pin",
          html: '<svg width="34" height="42" viewBox="0 0 34 42" aria-hidden="true">' +
            '<path d="M17 40C14 35 2 26 2 17a15 15 0 1 1 30 0c0 9-12 18-15 23Z" fill="' + color + '" stroke="#fff" stroke-width="3"/>' +
            '<circle cx="17" cy="17" r="5.5" fill="#fff"/></svg>',
          iconSize: [34,42], iconAnchor: [17,40], popupAnchor: [0,-36]
        });
      }
      const greenIcon = pin("#17766a");
      const accentIcon = pin("#e4572e");

      var userIcon = L.divIcon({
        className: "",
        html: '<div style="width:16px;height:16px;border-radius:50%;background:#46B6B0;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3);"></div>',
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });

      function postMessage(payload) {
        if (
          window.ReactNativeWebView &&
          typeof window.ReactNativeWebView.postMessage === "function"
        ) {
          window.ReactNativeWebView.postMessage(JSON.stringify(payload));
        }
      }

      function popup(title) {
        const text = document.createElement("span");
        text.textContent = title;
        return text;
      }

      function setPickedMarker(lat, lng, title) {
        if (window.__LEPAX_PICKED_MARKER__) {
          window.__LEPAX_PICKED_MARKER__.setLatLng([lat, lng]);
          window.__LEPAX_PICKED_MARKER__.bindPopup(popup(title));
        } else {
          window.__LEPAX_PICKED_MARKER__ = L.marker([lat, lng], { icon: greenIcon })
            .addTo(map)
            .bindPopup(popup(title));
        }
      }

      function setDestinationMarker(lat, lng) {
        if (window.__LEPAX_DEST_MARKER__) {
          window.__LEPAX_DEST_MARKER__.setLatLng([lat, lng]);
        } else {
          window.__LEPAX_DEST_MARKER__ = L.marker([lat, lng], { icon: accentIcon })
            .addTo(map)
            .bindPopup("Destination");
        }
      }

      function setUserMarker(lat, lng) {
        if (window.__LEPAX_USER_MARKER__) {
          window.__LEPAX_USER_MARKER__.setLatLng([lat, lng]);
        } else {
          window.__LEPAX_USER_MARKER__ = L.marker([lat, lng], { icon: userIcon })
            .addTo(map)
            .bindPopup("You are here");
        }
      }

      function setRoute(startLat, startLng, endLat, endLng) {
        if (window.__LEPAX_ROUTE_LINE__) {
          map.removeLayer(window.__LEPAX_ROUTE_LINE__);
          window.__LEPAX_ROUTE_LINE__ = null;
        }

        window.__LEPAX_ROUTE_LINE__ = L.polyline(
          [[startLat, startLng], [endLat, endLng]],
          {
            color: "#17766A",
            weight: 3,
            dashArray: "8, 6",
            opacity: 0.85,
          }
        ).addTo(map);
      }

      ${
        hasMarker
          ? `
      setPickedMarker(${lat}, ${lng}, ${safeMarkerTitle});
      `
          : ""
      }

      ${
        hasDest
          ? `
      setDestinationMarker(${destLat}, ${destLng});
      `
          : ""
      }

      ${
        hasUser
          ? `
      setUserMarker(${userLat}, ${userLng});
      `
          : ""
      }

      ${
        showRoute && hasMarker && hasDest
          ? `
      setRoute(${lat}, ${lng}, ${destLat}, ${destLng});
      `
          : ""
      }

      ${
        mode === "pick"
          ? `
      map.on("click", function (e) {
        var nextLat = e.latlng.lat;
        var nextLng = e.latlng.lng;

        setPickedMarker(nextLat, nextLng, ${safeMarkerTitle});

        postMessage({
          type: "pick",
          lat: nextLat,
          lng: nextLng
        });
      });
      `
          : ""
      }

      const results = L.layerGroup().addTo(map);
      window.showResults = function(points) {
        results.clearLayers();
        points.forEach(function(point,index){
          const marker = L.marker(point,{icon:L.divIcon({className:"spot-index",iconSize:[30,30],html:String(index+1)})});
          marker.addTo(results).on("click",function(){postMessage({type:"result",index:index});});
        });
        if(points.length) map.fitBounds(points,{padding:[52,52],maxZoom:16});
      };
      window.addEventListener("resize", function(){ map.invalidateSize(); });
      map.whenReady(function () {
        postMessage({ type: "ready" });
      });

      // Expose small bridge helpers for React Native injectJavaScript
      window.__LEPAX_UPDATE_MARKER_TITLE__ = function (title) {
        if (window.__LEPAX_PICKED_MARKER__) {
          window.__LEPAX_PICKED_MARKER__.bindPopup(popup(title));
        }
      };

      window.__LEPAX_SET_PICKED_COORD__ = function (lat, lng, title, shouldPan) {
        setPickedMarker(lat, lng, title);
        if (shouldPan) {
          map.panTo([lat, lng]);
        }
      };

      window.__LEPAX_SET_USER_COORD__ = function (lat, lng) {
        setUserMarker(lat, lng);
      };
    })();
  </script>
</body>
</html>
  `;
}
