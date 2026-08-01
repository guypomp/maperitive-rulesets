/*
 * MoonMath - geocentric/topocentric Moon position, illumination and
 * rise/set calculations.
 *
 * Implements the standard low-precision solar/lunar formulas described in
 * "Astronomy on the Personal Computer" (Montenbruck & Pfleger) and
 * Jean Meeus' "Astronomical Algorithms", as summarized at
 * http://aa.quae.nl/en/reken/hemelpositie.html. These are textbook
 * formulas (accurate to a few arc-minutes for the Moon's position and a
 * couple of minutes for rise/set), reimplemented here from scratch.
 */
(function (global) {
	'use strict';

	var RAD = Math.PI / 180;
	var DAY_MS = 1000 * 60 * 60 * 24;
	var J1970 = 2440588;
	var J2000 = 2451545;
	var OBLIQUITY = RAD * 23.4397; // obliquity of the ecliptic

	function toJulian(date) {
		return date.valueOf() / DAY_MS - 0.5 + J1970;
	}

	function toDays(date) {
		return toJulian(date) - J2000;
	}

	function rightAscension(l, b) {
		return Math.atan2(
			Math.sin(l) * Math.cos(OBLIQUITY) - Math.tan(b) * Math.sin(OBLIQUITY),
			Math.cos(l)
		);
	}

	function declination(l, b) {
		return Math.asin(
			Math.sin(b) * Math.cos(OBLIQUITY) +
			Math.cos(b) * Math.sin(OBLIQUITY) * Math.sin(l)
		);
	}

	function siderealTime(d, lw) {
		return RAD * (280.16 + 360.9856235 * d) - lw;
	}

	function astroRefraction(h) {
		// Correction for atmospheric refraction near the horizon (radians in, radians out)
		if (h < 0) h = 0;
		return 0.0002967 / Math.tan(h + 0.00312536 / (h + 0.08901179));
	}

	function solarMeanAnomaly(d) {
		return RAD * (357.5291 + 0.98560028 * d);
	}

	function eclipticLongitude(M) {
		var C = RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
		var P = RAD * 102.9372; // perihelion of Earth's orbit
		return M + C + P + Math.PI;
	}

	function sunCoords(d) {
		var M = solarMeanAnomaly(d);
		var L = eclipticLongitude(M);
		return {
			ra: rightAscension(L, 0),
			dec: declination(L, 0)
		};
	}

	function moonCoords(d) {
		var L = RAD * (218.316 + 13.176396 * d); // mean ecliptic longitude
		var M = RAD * (134.963 + 13.064993 * d); // mean anomaly
		var F = RAD * (93.272 + 13.229350 * d);  // mean distance from ascending node

		var l = L + RAD * 6.289 * Math.sin(M);  // perturbed longitude
		var b = RAD * 5.128 * Math.sin(F);      // perturbed latitude
		var dist = 385001 - 20905 * Math.cos(M); // distance to the Moon, km

		return {
			ra: rightAscension(l, b),
			dec: declination(l, b),
			dist: dist
		};
	}

	function horizontalPosition(date, lat, lng, coords) {
		var lw = RAD * -lng;
		var phi = RAD * lat;
		var d = toDays(date);
		var H = siderealTime(d, lw) - coords.ra;

		var altitude = Math.asin(
			Math.sin(phi) * Math.sin(coords.dec) +
			Math.cos(phi) * Math.cos(coords.dec) * Math.cos(H)
		);
		var azimuth = Math.atan2(
			Math.sin(H),
			Math.cos(H) * Math.sin(phi) - Math.tan(coords.dec) * Math.cos(phi)
		);

		return { altitude: altitude, azimuth: azimuth };
	}

	function getMoonPosition(date, lat, lng) {
		var d = toDays(date);
		var c = moonCoords(d);
		var pos = horizontalPosition(date, lat, lng, c);
		var correctedAltitude = pos.altitude + astroRefraction(pos.altitude);

		return {
			altitude: correctedAltitude / RAD,   // degrees
			azimuth: pos.azimuth / RAD,           // degrees, 0 = south, measured toward west
			distance: c.dist                      // km
		};
	}

	function getSunAltitude(date, lat, lng) {
		var d = toDays(date);
		var c = sunCoords(d);
		var pos = horizontalPosition(date, lat, lng, c);
		return (pos.altitude + astroRefraction(pos.altitude)) / RAD;
	}

	function getMoonIllumination(date) {
		var d = toDays(date);
		var s = sunCoords(d);
		var m = moonCoords(d);
		var sunDist = 149598000; // km, mean Earth-Sun distance

		var phi = Math.acos(
			Math.sin(s.dec) * Math.sin(m.dec) +
			Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra)
		);
		var inc = Math.atan2(sunDist * Math.sin(phi), m.dist - sunDist * Math.cos(phi));
		var angle = Math.atan2(
			Math.cos(s.dec) * Math.sin(s.ra - m.ra),
			Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra)
		);

		return {
			fraction: (1 + Math.cos(inc)) / 2,               // 0 (new) .. 1 (full)
			phase: 0.5 + 0.5 * inc * (angle < 0 ? -1 : 1) / Math.PI, // 0=new,0.25=first Q,0.5=full,0.75=last Q
			angle: angle
		};
	}

	function getMoonTimes(date, lat, lng) {
		var start = new Date(date);
		start.setHours(0, 0, 0, 0);

		var stepMs = 10 * 60 * 1000; // 10 minute sampling
		var samples = 144; // 24h / 10min
		var rise = null;
		var set = null;
		var prevAlt = getMoonPosition(start, lat, lng).altitude;
		var prevT = start.getTime();

		for (var i = 1; i <= samples; i++) {
			var t = start.getTime() + i * stepMs;
			var alt = getMoonPosition(new Date(t), lat, lng).altitude;

			if (rise === null && prevAlt <= 0 && alt > 0) {
				var fracR = (0 - prevAlt) / (alt - prevAlt);
				rise = new Date(prevT + fracR * stepMs);
			}
			if (set === null && prevAlt > 0 && alt <= 0) {
				var fracS = (0 - prevAlt) / (alt - prevAlt);
				set = new Date(prevT + fracS * stepMs);
			}

			prevAlt = alt;
			prevT = t;
		}

		var alwaysUp = rise === null && set === null && prevAlt > 0;
		var alwaysDown = rise === null && set === null && prevAlt <= 0;

		return { rise: rise, set: set, alwaysUp: alwaysUp, alwaysDown: alwaysDown };
	}

	global.MoonMath = {
		getMoonPosition: getMoonPosition,
		getMoonIllumination: getMoonIllumination,
		getMoonTimes: getMoonTimes,
		getSunAltitude: getSunAltitude
	};
})(typeof window !== 'undefined' ? window : this);
