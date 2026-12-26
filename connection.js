// Whether the loaded page can still get alerts. The page keeps a socket to the server and reconnects by
// itself, but says nothing to the app, so the app watches that socket's handshakes from outside: one that
// fails means no alerts, one that succeeds means they flow again. A failed handshake does not say why,
// so the server is asked once; the same question every minute (main.js) finds a device ended in the
// dashboard, and a network that died without closing the socket. Only the minute check signs out: right
// after a drop the server may be restarting, and a proxy in front of it may say 404 for a moment. Pure: events and the request are injected.
'use strict';

/**
 * `ask()` resolves with the HTTP status of the page, or rejects without an answer. `onChange(kind)` fires
 * when the state changes: null (fine), 'offline' or 'server_error'. `onSignedOut()`: the minute check got a 404.
 */
function createConnection({ ask, onChange, onSignedOut, log = () => {} }) {
	let watching = false; // only a loaded page has a socket to speak of
	let socketDown = false;
	let problem = null; // what the last question found
	let shown = null;
	let round = 0; // an answer to a question from before the last reset or reconnect is stale

	function publish() {
		const next = problem ?? (socketDown ? 'offline' : null);
		if (!watching || next === shown) return;
		shown = next;
		log(next ? `connection lost: ${next}` : 'connection restored');
		onChange(next);
	}

	async function question(maySignOut) {
		const asked = round;
		let status = null;
		try { status = await ask(); } catch { /* no answer */ }
		if (asked !== round) return;
		if (status === 404 && maySignOut) { onSignedOut(); return; }
		problem = status === null ? 'offline' : status >= 500 ? 'server_error' : null;
		publish();
	}

	return {
		/** The minute check. */
		check: () => question(true),
		/** A page has just loaded (true), or there is none to watch (false). */
		reset(loaded) { round += 1; watching = loaded; socketDown = false; problem = null; shown = null; },
		socketOpened() { round += 1; socketDown = false; problem = null; publish(); },
		socketFailed() {
			if (!watching || socketDown) return;
			socketDown = true;
			publish();
			void question(false);
		},
	};
}

module.exports = { createConnection };
