// The first steps, shown once after the first pairing and again from the tray whenever asked for. After
// pairing it takes over the window that held the code: that window is already on the screen, so nothing
// new opens over a game and nothing takes focus; under a game, it stays under it. It is an ordinary
// window, never topmost. The page runs no scripts: its buttons are links that never load, caught in
// will-navigate. Pure: windows, texts and actions are injected.
'use strict';

const WIDTH = 480;
const HEIGHT = 600;
const LINK = 'https://guide.invalid/'; // .invalid is reserved: no such site can exist

const escape = (text) => String(text).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);

/**
 * `t(key)` gives a text. `displays` is [{ id, label, current }]; with only one there is nothing to choose
 * and the step is left out. `connected`: a test alert can be shown; until then `status` says why not.
 */
function guidePage({ t, language, mac, displays, connected, status }) {
	const button = (to, label) => `<a class="button" href="${LINK}${to}">${escape(label)}</a>`;
	const steps = [
		[t('guide.tray'), escape(t(mac ? 'guide.tray.mac' : 'guide.tray.windows'))],
		displays.length > 1 && [t('guide.monitor'), displays.map((d) => `<a class="choice${d.current ? ' current" aria-current="true' : ''}" href="${LINK}monitor/${encodeURIComponent(d.id)}">${escape(d.label)}</a>`).join('')],
		[t('guide.test'), `${escape(t('guide.test.text'))}<br>${connected ? button('test', t('menu.testAlert')) : `<span class="button off">${escape(status)}</span>`}`],
		[t('guide.game'), escape(t(mac ? 'guide.game.mac' : 'guide.game.windows'))],
		[t('guide.obs'), escape(t('guide.obs.text'))],
	].filter(Boolean);
	return `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html><html lang="${language}"><meta charset="utf-8"><title>${escape(t('guide.title'))}</title><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<style>
body{margin:0;padding:20px 24px;font:14px/1.45 system-ui,sans-serif;background:#0e0e10;color:#adadb8;cursor:default}
h1{font-size:20px;margin:0 0 14px;color:#efeff1}
ol{margin:0;padding:0 0 0 22px}
li{margin:0 0 12px}
li::marker,b{color:#efeff1;font-weight:700}
a{text-decoration:none}
.button,.choice{display:inline-block;margin:6px 8px 0 0;padding:6px 14px;border-radius:8px;border:1px solid #3a3a40;color:#efeff1}
.current{border-color:#ec5c32}
.off{color:#adadb8}
footer{margin-top:18px;display:flex;align-items:center;justify-content:space-between;gap:16px;font-size:13px}
footer .button{flex:none;margin:0;background:#ec5c32;border-color:#ec5c32;color:#fff;font-weight:700}
</style>
<h1>${escape(t('guide.title'))}</h1>
<ol>${steps.map(([title, html]) => `<li><b>${escape(title)}</b><br>${html}</li>`).join('')}</ol>
<footer><span>${escape(t('guide.again'))}</span>${button('close', t('guide.close'))}</footer>`)}`;
}

/** The guide's size around the middle of `from`, kept inside the work area: a small laptop scrolls the page instead. */
function guideBounds(from, workArea) {
	const width = Math.min(WIDTH, workArea.width);
	const height = Math.min(HEIGHT, workArea.height);
	const within = (at, start, room) => Math.round(Math.min(Math.max(at, start), start + room));
	return {
		x: within(from.x + (from.width - width) / 2, workArea.x, workArea.width - width),
		y: within(from.y + (from.height - height) / 2, workArea.y, workArea.height - height),
		width, height,
	};
}

/**
 * `createWindow()` returns a new BrowserWindow (or a fake), `workArea(bounds)` the work area of the
 * display those bounds are on, `page()` the page as things are now. `onTest()` and `onMonitor(id)` are
 * the buttons. `activate()` brings the app itself forward, where a window alone cannot.
 */
function createGuide({ createWindow, workArea, page, onTest, onMonitor, activate = () => {} }) {
	let window = null;
	let shown = null; // the page in the window, so a refresh that changes nothing does not reload it
	const alive = () => window !== null && !window.isDestroyed();

	function render() {
		if (!alive()) return;
		const next = page();
		if (next === shown) return;
		shown = next;
		window.loadURL(next).catch(() => undefined);
	}

	function follow(url) {
		if (!url.startsWith(LINK)) return;
		const [action, id] = url.slice(LINK.length).split('/');
		if (action === 'close') window?.close();
		else if (action === 'test') onTest();
		else if (action === 'monitor') onMonitor(decodeURIComponent(id ?? ''));
	}

	function take(next) {
		window = next;
		shown = null;
		next.on('closed', () => { if (window === next) window = null; });
		next.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
		next.webContents.on('will-navigate', (event, url) => { event.preventDefault(); follow(url); });
		const bounds = next.getBounds();
		next.setBounds(guideBounds(bounds, workArea(bounds)));
		render();
	}

	/** Brings an open guide to the front. Only ever on the streamer's own click. */
	function focus() { if (alive()) { window.show(); window.focus(); activate(); } }

	return {
		/** After pairing: this window becomes the guide where it is, neither raised nor focused. False when a guide is already open. */
		takeOver(existing) {
			if (alive()) return false;
			take(existing);
			return true;
		},
		/** From the tray. */
		open() {
			if (!alive()) take(createWindow());
			focus();
		},
		focus,
		/** The language, the monitors or the connection may have changed. */
		refresh: render,
	};
}

module.exports = { createGuide, guideBounds, guidePage };
