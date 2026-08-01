'use strict';

var CACHE_NAME = 'moon-analysis-v2';
var APP_SHELL = [
	'./',
	'./index.html',
	'./style.css',
	'./app.js',
	'./moon-math.js',
	'./manifest.json',
	'./vendor/leaflet/leaflet.css',
	'./vendor/leaflet/leaflet.js',
	'./vendor/leaflet/images/marker-icon.png',
	'./vendor/leaflet/images/marker-icon-2x.png',
	'./vendor/leaflet/images/marker-shadow.png',
	'./icons/icon-192.png',
	'./icons/icon-512.png',
	'./icons/apple-touch-icon.png'
];

self.addEventListener('install', function (event) {
	event.waitUntil(
		caches.open(CACHE_NAME)
			.then(function (cache) { return cache.addAll(APP_SHELL); })
			.then(function () { return self.skipWaiting(); })
	);
});

self.addEventListener('activate', function (event) {
	event.waitUntil(
		caches.keys()
			.then(function (keys) {
				return Promise.all(keys.filter(function (k) { return k !== CACHE_NAME; }).map(function (k) { return caches.delete(k); }));
			})
			.then(function () { return self.clients.claim(); })
	);
});

self.addEventListener('fetch', function (event) {
	var url = new URL(event.request.url);
	if (url.origin !== self.location.origin) {
		return; // map tiles and other cross-origin requests go straight to the network
	}

	event.respondWith(
		caches.match(event.request).then(function (cached) {
			return cached || fetch(event.request).then(function (response) {
				var responseClone = response.clone();
				caches.open(CACHE_NAME).then(function (cache) { cache.put(event.request, responseClone); });
				return response;
			});
		})
	);
});
