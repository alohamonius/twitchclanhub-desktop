// What became of a load of the /screen page: loaded, signed out (404), or failed and to be retried.
// An error page (a 502 from the proxy while the server restarts) is opaque and would cover the game,
// so it is refused at its headers, before anything of it is drawn: Electron then shows an empty,
// transparent page. The window itself is never hidden, because a topmost window that reappears over
// a game can flicker it (see overlay.js). Pure: main.js wires the events, tests call them.
'use strict';

const ERR_ABORTED = -3; // a load cut short by the next one, not a failure
const ERR_BLOCKED_BY_CLIENT = -20; // what our own refusal in onHeaders comes back as

/**
 * `onLoaded()`, `onSignedOut()` and `onFailed(kind)` get the outcome, one call per load; `kind` is
 * 'server_error' (it answered, with an error) or 'offline' (it did not answer). `hide()` blanks a
 * page that got past onHeaders.
 */
function createPageLoad({ onLoaded, onSignedOut, onFailed, hide = () => {}, log = () => {} }) {
	let refused = null; // the HTTP status refused last

	function answered(status) {
		if (status === 404) onSignedOut();
		else onFailed('server_error');
	}

	return {
		/** session.webRequest.onHeadersReceived */
		onHeaders({ resourceType, statusCode }, done) {
			const main = resourceType === 'mainFrame';
			const refuse = main && statusCode >= 400;
			if (main) refused = refuse ? statusCode : null;
			done({ cancel: refuse });
		},

		/** did-navigate. An error status here did not pass onHeaders (a service worker answered). */
		onNavigate(status) {
			log(`page loaded: HTTP ${status}`);
			if (status < 400) { onLoaded(); return; }
			hide();
			answered(status);
		},

		/** did-fail-load */
		onFail(code, text, isMainFrame) {
			if (!isMainFrame || code === ERR_ABORTED) return;
			const status = code === ERR_BLOCKED_BY_CLIENT ? refused : null;
			refused = null;
			log(status ? `page refused: HTTP ${status}` : `page failed to load: ${text} (${code})`);
			if (status) answered(status); else onFailed('offline');
		},
	};
}

module.exports = { createPageLoad };
