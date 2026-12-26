// A short message in the corner of the screen, drawn by the app itself. macOS shows notifications only
// for an app signed with an Apple certificate (Electron 42 and later), and ours has none yet, so there
// main.js shows this when the system refuses one. It takes no focus and no clicks, and closes by itself.
'use strict';

const NOTICE_MS = 6_000;
const WIDTH = 360;
const HEIGHT = 160; // room for the longest text; what the card does not fill stays transparent
const MARGIN = 12;

function noticePage(body) {
	const safe = String(body).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
	return `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<body style="margin:0;font:13px/1.45 system-ui,sans-serif;color:#efeff1;cursor:default">
<main style="box-sizing:border-box;padding:12px 16px;border-radius:12px;border:1px solid #3a3a40;background:#0e0e10"><b style="color:#ec5c32">twitchclanhub</b><br>${safe}</main>`)}`;
}

/** The top right corner of a display's work area, which leaves out the menu bar. */
function noticeBounds(workArea) {
	return { x: workArea.x + workArea.width - WIDTH - MARGIN, y: workArea.y + MARGIN, width: WIDTH, height: HEIGHT };
}

/** `createWindow(options)` returns a BrowserWindow, or a fake with the same methods. A new notice replaces the one on screen. */
function createNotice({ createWindow, workArea, setTimer = setTimeout, clearTimer = clearTimeout }) {
	let window = null;
	let timer = null;
	function close() {
		if (timer) clearTimer(timer);
		timer = null;
		if (window && !window.isDestroyed()) window.destroy();
		window = null;
	}
	return {
		show(body) {
			close();
			const shown = createWindow({
				...noticeBounds(workArea()), transparent: true, frame: false, resizable: false, movable: false, focusable: false,
				skipTaskbar: true, hasShadow: false, show: false, backgroundColor: '#00000000', webPreferences: { sandbox: true, contextIsolation: true },
			});
			window = shown;
			shown.setAlwaysOnTop(true, 'screen-saver');
			shown.setIgnoreMouseEvents(true);
			shown.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
			shown.once('ready-to-show', () => { if (!shown.isDestroyed()) shown.showInactive(); });
			shown.loadURL(noticePage(body)).catch(() => undefined);
			timer = setTimer(close, NOTICE_MS);
		},
		close,
	};
}

module.exports = { NOTICE_MS, createNotice, noticeBounds, noticePage };
