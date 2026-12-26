// The one overlay window. It is created once per sign-in and then changed in place: new bounds when
// the monitor or its resolution changes (a game switching to fullscreen often changes it), a new URL
// when the streamer hides a kind, the same URL again after the cache is cleared or a load failed.
// It is never destroyed and recreated while signed in: a topmost window appearing over a game is
// what can knock an exclusive-fullscreen game out of its mode (a black flicker) and start a z-order
// fight, and neither can be verified on this machine (no Windows), so the window simply stays.
// Its topmost status is re-asserted on a timer and on every display change: Windows can demote a
// topmost window when a game toggles fullscreen or another topmost window appears, and nothing else
// ever brings it back. Pure: the window comes from an injected factory, so this runs under a fake.
'use strict';

const REASSERT_MS = 5_000;
const RETRY_FIRST_MS = 2_000;
const RETRY_MAX_MS = 30_000;

/** 2, 4, 8, 16, then 30 s, each up to a quarter shorter or longer so that all apps do not return at once after an outage. */
function retryDelay(failures, random = Math.random) {
	return Math.round(Math.min(RETRY_FIRST_MS * 2 ** (failures - 1), RETRY_MAX_MS) * (0.75 + random() / 2));
}

function sameBounds(a, b) {
	return Boolean(a && b) && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

/**
 * `createWindow(bounds)` returns a BrowserWindow (or a fake with the same methods): setBounds,
 * loadURL (a promise), isDestroyed, isVisible, destroy, setAlwaysOnTop, moveTop, and
 * webContents.setAudioMuted. The factory installs the window's own listeners; this never does.
 */
function createOverlay({ createWindow, log = () => {}, setTimer = setInterval, clearTimer = clearInterval, setRetry = setTimeout, clearRetry = clearTimeout, random = Math.random }) {
	let window = null;
	let url = null;
	let bounds = null;
	let timer = null;
	let retry = null;
	let failures = 0; // in a row, since the page last loaded
	const alive = () => window !== null && !window.isDestroyed();

	function cancelRetry() { if (retry) clearRetry(retry); retry = null; }
	/** Every load goes through here, so a retry never runs beside a load that already started. */
	function load() {
		cancelRetry();
		window.loadURL(url).catch(() => undefined);
	}

	/** Topmost again, without taking focus. A hidden window (not ready yet) is left alone. */
	function reassert() {
		if (!alive() || !window.isVisible()) return false;
		try { window.setAlwaysOnTop(true, 'screen-saver'); window.moveTop(); } catch (error) { log(`topmost failed: ${error?.message ?? error}`); }
		return true;
	}

	return {
		/** The live window, or null. */
		get window() { return alive() ? window : null; },

		/**
		 * Makes the window match: created on the first call (or after it was destroyed), moved when
		 * the bounds differ, loading the URL only when it changed. Returns what it did, for the log:
		 * any of 'created', 'moved', 'loaded'; an empty list means nothing changed.
		 */
		show({ url: nextUrl, bounds: nextBounds, muted }) {
			const did = [];
			if (!alive()) {
				window = createWindow(nextBounds);
				bounds = nextBounds;
				url = null;
				did.push('created');
				if (!timer) { timer = setTimer(reassert, REASSERT_MS); timer?.unref?.(); }
			} else if (!sameBounds(bounds, nextBounds)) {
				window.setBounds(nextBounds);
				bounds = nextBounds;
				did.push('moved');
			}
			if (url !== nextUrl) {
				url = nextUrl;
				load();
				did.push('loaded');
			}
			if (muted !== undefined) window.webContents.setAudioMuted(muted);
			reassert();
			return did;
		},

		/** The same page again, now: after the cache was cleared. */
		reload() {
			if (alive() && url !== null) load();
		},

		/** The page loaded: the next failure starts from the shortest delay again. */
		loaded() { cancelRetry(); failures = 0; },

		/** A load failed: the same page again after a growing delay, until it loads. Returns the delay in ms. */
		failed() {
			if (!alive() || url === null) return null;
			cancelRetry();
			failures += 1;
			const delay = retryDelay(failures, random);
			retry = setRetry(() => { retry = null; if (alive()) load(); }, delay);
			return delay;
		},

		setMuted(muted) {
			if (alive()) window.webContents.setAudioMuted(muted);
		},

		reassert,

		/** Signed out, or quitting: the window goes and the timers stop. The next show() makes a new one. */
		close() {
			if (timer) { clearTimer(timer); timer = null; }
			cancelRetry();
			failures = 0;
			if (alive()) window.destroy();
			window = null;
			url = null;
			bounds = null;
		},
	};
}

module.exports = { createOverlay, sameBounds, retryDelay, REASSERT_MS };
