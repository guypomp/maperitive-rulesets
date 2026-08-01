(function () {
	'use strict';

	var map = L.map('map').setView([31.5, 35.0], 8);
	L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
		attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> contributors',
		maxZoom: 19
	}).addTo(map);

	var marker = null;
	var selected = null; // {lat, lng}

	var dateInput = document.getElementById('dateInput');
	var timeSlider = document.getElementById('timeSlider');
	var timeLabelEl = document.getElementById('timeLabel');
	var nowBtn = document.getElementById('nowBtn');
	var noPointEl = document.getElementById('noPoint');
	var resultsEl = document.getElementById('results');
	var coordsEl = document.getElementById('coords');
	var skyCanvas = document.getElementById('skyChart');
	var phaseEmojiEl = document.getElementById('phaseEmoji');
	var phaseNameEl = document.getElementById('phaseName');
	var illumPctEl = document.getElementById('illumPct');
	var altitudeEl = document.getElementById('altitude');
	var azimuthEl = document.getElementById('azimuth');
	var distanceEl = document.getElementById('distance');
	var moonriseEl = document.getElementById('moonrise');
	var moonsetEl = document.getElementById('moonset');
	var impactEl = document.getElementById('impact');

	var PHASES = [
		{ max: 0.0625, name: 'ירח חדש', emoji: '🌑' },
		{ max: 0.1875, name: 'סהר עולה', emoji: '🌒' },
		{ max: 0.3125, name: 'רבע ראשון', emoji: '🌓' },
		{ max: 0.4375, name: 'עולה גיבוס', emoji: '🌔' },
		{ max: 0.5625, name: 'ירח מלא', emoji: '🌕' },
		{ max: 0.6875, name: 'דועך גיבוס', emoji: '🌖' },
		{ max: 0.8125, name: 'רבע אחרון', emoji: '🌗' },
		{ max: 0.9375, name: 'סהר דועך', emoji: '🌘' },
		{ max: 1.01, name: 'ירח חדש', emoji: '🌑' }
	];

	var COMPASS = [
		{ max: 22.5, name: 'צפון' },
		{ max: 67.5, name: 'צפון-מזרח' },
		{ max: 112.5, name: 'מזרח' },
		{ max: 157.5, name: 'דרום-מזרח' },
		{ max: 202.5, name: 'דרום' },
		{ max: 247.5, name: 'דרום-מערב' },
		{ max: 292.5, name: 'מערב' },
		{ max: 337.5, name: 'צפון-מערב' },
		{ max: 360.01, name: 'צפון' }
	];

	function pad2(n) {
		return n < 10 ? '0' + n : '' + n;
	}

	function toLocalDateValue(date) {
		return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
	}

	function formatMinutes(minutes) {
		return pad2(Math.floor(minutes / 60)) + ':' + pad2(minutes % 60);
	}

	function buildDateTime(dateStr, minutes) {
		var start = new Date(dateStr + 'T00:00:00');
		return new Date(start.getTime() + minutes * 60000);
	}

	function setNow() {
		var now = new Date();
		dateInput.value = toLocalDateValue(now);
		timeSlider.value = now.getHours() * 60 + now.getMinutes();
	}

	function phaseInfo(phase) {
		for (var i = 0; i < PHASES.length; i++) {
			if (phase <= PHASES[i].max) return PHASES[i];
		}
		return PHASES[0];
	}

	function azimuthToBearing(azimuthDeg) {
		return ((azimuthDeg + 180) % 360 + 360) % 360;
	}

	function compassName(bearingDeg) {
		var b = ((bearingDeg % 360) + 360) % 360;
		for (var i = 0; i < COMPASS.length; i++) {
			if (b <= COMPASS[i].max) return COMPASS[i].name;
		}
		return COMPASS[0].name;
	}

	function formatTime(date) {
		if (!date) return '—';
		return date.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
	}

	function impactText(altitude, fraction) {
		if (altitude <= 0) {
			return 'הירח נמצא מתחת לאופק ברגע ובנקודה שנבחרו — אין כרגע תאורת ירח ישירה במקום זה.';
		}

		var strength;
		if (fraction >= 0.85) {
			strength = 'תאורת הירח חזקה מאוד — הנוף מואר היטב, קרוב לתנאי ירח מלא.';
		} else if (fraction >= 0.5) {
			strength = 'תאורת הירח בינונית עד חזקה — יש תאורה משמעותית בשטח.';
		} else if (fraction >= 0.2) {
			strength = 'תאורת הירח חלשה עד בינונית — התאורה מוגבלת.';
		} else {
			strength = 'תאורת הירח חלשה מאוד — כמעט ואין אור ירח משמעותי.';
		}

		var altitudeNote = '';
		if (altitude < 15) {
			altitudeNote = ' הירח נמוך יחסית מעל האופק, כך שהאור מפוזר יותר ופחות עז מאשר כשהוא גבוה בשמיים.';
		}

		return strength + altitudeNote;
	}

	var cachedPath = null;
	var cachedPathKey = null;

	function getDayPath(dateStr, lat, lng) {
		var key = dateStr + ',' + lat.toFixed(4) + ',' + lng.toFixed(4);
		if (cachedPathKey === key) return cachedPath;

		var points = [];
		for (var minutes = 0; minutes <= 1439; minutes += 10) {
			var pos = MoonMath.getMoonPosition(buildDateTime(dateStr, minutes), lat, lng);
			points.push({ altitude: pos.altitude, azimuth: pos.azimuth });
		}

		cachedPath = points;
		cachedPathKey = key;
		return points;
	}

	function polarPoint(cx, cy, radius, altitude, azimuthDeg) {
		var bearing = azimuthToBearing(azimuthDeg);
		var rad = bearing * Math.PI / 180;
		var r = radius * (90 - altitude) / 90;
		return { x: cx + r * Math.sin(rad), y: cy - r * Math.cos(rad) };
	}

	function drawSky(path, current) {
		var ctx = skyCanvas.getContext('2d');
		var w = skyCanvas.width;
		var h = skyCanvas.height;
		var cx = w / 2;
		var cy = h / 2;
		var R = Math.min(w, h) / 2 - 28;

		ctx.clearRect(0, 0, w, h);

		ctx.fillStyle = '#0a0f1a';
		ctx.fillRect(0, 0, w, h);

		var grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
		grad.addColorStop(0, '#22355c');
		grad.addColorStop(1, '#101a30');
		ctx.beginPath();
		ctx.arc(cx, cy, R, 0, Math.PI * 2);
		ctx.fillStyle = grad;
		ctx.fill();

		ctx.strokeStyle = 'rgba(255,255,255,0.14)';
		ctx.lineWidth = 1;
		ctx.setLineDash([3, 4]);
		[30, 60].forEach(function (alt) {
			var r = R * (90 - alt) / 90;
			ctx.beginPath();
			ctx.arc(cx, cy, r, 0, Math.PI * 2);
			ctx.stroke();
		});
		ctx.setLineDash([]);

		ctx.beginPath();
		ctx.arc(cx, cy, R, 0, Math.PI * 2);
		ctx.strokeStyle = 'rgba(255,255,255,0.4)';
		ctx.lineWidth = 1.5;
		ctx.stroke();

		ctx.fillStyle = '#9aa7bd';
		ctx.font = '11px Arial';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.fillText('צפון', cx, cy - R - 12);
		ctx.fillText('דרום', cx, cy + R + 12);
		ctx.fillText('מזרח', cx + R + 14, cy);
		ctx.fillText('מערב', cx - R - 14, cy);

		ctx.beginPath();
		var drawing = false;
		path.forEach(function (pt) {
			if (pt.altitude < 0) {
				drawing = false;
				return;
			}
			var xy = polarPoint(cx, cy, R, pt.altitude, pt.azimuth);
			if (!drawing) {
				ctx.moveTo(xy.x, xy.y);
				drawing = true;
			} else {
				ctx.lineTo(xy.x, xy.y);
			}
		});
		ctx.strokeStyle = 'rgba(232,224,190,0.6)';
		ctx.lineWidth = 2;
		ctx.stroke();

		var aboveHorizon = current.altitude >= 0;
		var markerXY;
		if (aboveHorizon) {
			markerXY = polarPoint(cx, cy, R, current.altitude, current.azimuth);
		} else {
			var bearing = azimuthToBearing(current.azimuth);
			var rad = bearing * Math.PI / 180;
			var r = R + 18;
			markerXY = { x: cx + r * Math.sin(rad), y: cy - r * Math.cos(rad) };
		}

		ctx.beginPath();
		ctx.arc(markerXY.x, markerXY.y, aboveHorizon ? 7 : 5, 0, Math.PI * 2);
		if (aboveHorizon) {
			ctx.shadowColor = '#f5edcf';
			ctx.shadowBlur = 12;
			ctx.fillStyle = '#f5edcf';
		} else {
			ctx.shadowBlur = 0;
			ctx.fillStyle = 'rgba(245,237,207,0.45)';
		}
		ctx.fill();
		ctx.shadowBlur = 0;
	}

	function update() {
		if (!selected) {
			noPointEl.classList.remove('hide');
			resultsEl.classList.add('hide');
			return;
		}

		noPointEl.classList.add('hide');
		resultsEl.classList.remove('hide');

		var dateStr = dateInput.value;
		var minutes = Number(timeSlider.value);
		timeLabelEl.textContent = formatMinutes(minutes);

		var date = buildDateTime(dateStr, minutes);
		var lat = selected.lat;
		var lng = selected.lng;

		coordsEl.textContent = lat.toFixed(5) + ', ' + lng.toFixed(5);

		var illum = MoonMath.getMoonIllumination(date);
		var pInfo = phaseInfo(illum.phase);
		phaseEmojiEl.textContent = pInfo.emoji;
		phaseNameEl.textContent = pInfo.name;
		illumPctEl.textContent = 'האור המואר: ' + Math.round(illum.fraction * 100) + '%';

		var pos = MoonMath.getMoonPosition(date, lat, lng);
		altitudeEl.textContent = pos.altitude.toFixed(1) + '° ' + (pos.altitude > 0 ? '(מעל האופק)' : '(מתחת לאופק)');
		var bearing = azimuthToBearing(pos.azimuth);
		azimuthEl.textContent = bearing.toFixed(0) + '° (' + compassName(bearing) + ')';
		distanceEl.textContent = Math.round(pos.distance).toLocaleString('he-IL') + ' ק"מ';

		var times = MoonMath.getMoonTimes(date, lat, lng);
		if (times.alwaysUp) {
			moonriseEl.textContent = 'הירח מעל האופק לאורך כל היממה';
			moonsetEl.textContent = '—';
		} else if (times.alwaysDown) {
			moonriseEl.textContent = '—';
			moonsetEl.textContent = 'הירח מתחת לאופק לאורך כל היממה';
		} else {
			moonriseEl.textContent = formatTime(times.rise);
			moonsetEl.textContent = formatTime(times.set);
		}

		impactEl.textContent = impactText(pos.altitude, illum.fraction);

		var path = getDayPath(dateStr, lat, lng);
		drawSky(path, pos);
	}

	function onMapClick(e) {
		selected = { lat: e.latlng.lat, lng: e.latlng.lng };
		if (marker) {
			marker.setLatLng(e.latlng);
		} else {
			marker = L.marker(e.latlng, { draggable: true }).addTo(map);
			marker.on('dragend', function () {
				var ll = marker.getLatLng();
				selected = { lat: ll.lat, lng: ll.lng };
				update();
			});
		}
		update();
	}

	map.on('click', onMapClick);
	dateInput.addEventListener('change', update);
	timeSlider.addEventListener('input', update);
	nowBtn.addEventListener('click', function () {
		setNow();
		update();
	});

	setNow();
	update();

	if ('serviceWorker' in navigator) {
		window.addEventListener('load', function () {
			navigator.serviceWorker.register('service-worker.js').catch(function () {
				// installable/offline support is a nice-to-have; ignore registration failures
			});
		});
	}
})();
