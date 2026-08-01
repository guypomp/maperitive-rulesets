(function () {
	'use strict';

	var map = L.map('map').setView([31.5, 35.0], 8);
	L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
		attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> contributors',
		maxZoom: 19
	}).addTo(map);

	var marker = null;
	var selected = null; // {lat, lng}

	var datetimeInput = document.getElementById('datetime');
	var nowBtn = document.getElementById('nowBtn');
	var noPointEl = document.getElementById('noPoint');
	var resultsEl = document.getElementById('results');
	var coordsEl = document.getElementById('coords');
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

	function toLocalInputValue(date) {
		var tzOffsetMs = date.getTimezoneOffset() * 60000;
		var local = new Date(date.getTime() - tzOffsetMs);
		return local.toISOString().slice(0, 16);
	}

	function parseInputValue(value) {
		return value ? new Date(value) : new Date();
	}

	function setNow() {
		datetimeInput.value = toLocalInputValue(new Date());
	}

	function phaseInfo(phase) {
		for (var i = 0; i < PHASES.length; i++) {
			if (phase <= PHASES[i].max) return PHASES[i];
		}
		return PHASES[0];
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

	function update() {
		if (!selected) {
			noPointEl.classList.remove('hide');
			resultsEl.classList.add('hide');
			return;
		}

		noPointEl.classList.add('hide');
		resultsEl.classList.remove('hide');

		var date = parseInputValue(datetimeInput.value);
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
		var bearing = ((pos.azimuth + 180) % 360 + 360) % 360;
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
	datetimeInput.addEventListener('change', update);
	nowBtn.addEventListener('click', function () {
		setNow();
		update();
	});

	setNow();

	if ('serviceWorker' in navigator) {
		window.addEventListener('load', function () {
			navigator.serviceWorker.register('service-worker.js').catch(function () {
				// installable/offline support is a nice-to-have; ignore registration failures
			});
		});
	}
})();
