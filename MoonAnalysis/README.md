Moon Lighting Analysis
=======================

A small standalone page for analyzing moonlight conditions at a chosen point on the map.

Click anywhere on the map to drop a pin, then pick a date and time (defaults to now) to see, for that exact moment and location:

* Moon phase and illuminated fraction
* Moon altitude (above/below the horizon) and azimuth/compass direction
* Distance to the Moon
* Moonrise and moonset times for the selected day
* A plain-language assessment of how much moonlight is reaching that spot

Usage
-----

Open `index.html` in a browser (no build step required). It loads Leaflet and OpenStreetMap tiles from a CDN, and computes all Moon data locally in `moon-math.js` using standard low-precision astronomical formulas (no server or API key needed).

Files
-----

* `index.html` — page layout
* `style.css` — styling
* `moon-math.js` — Moon/Sun position, illumination and rise/set calculations
* `app.js` — map interaction and UI wiring
