// The tray app. One transparent, click-through window over the game loads the channel's /screen
// page, the same page OBS draws, so an alert bought by a viewer shows on the stream (OBS) and on the
// streamer's own screen (here). overlay.js keeps it one window for the whole sign-in, moved and
// reloaded in place, never recreated over a running game, and topmost again every few seconds.
// It signs in by code (flow.js), holds a token of its own in the OS's
// secret store, and sends it as an Authorization header: no secret is ever in a URL or a file in
// the clear. No effect logic lives here.
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { app, BrowserWindow, Menu, Notification, Tray, clipboard, nativeImage, net, safeStorage, screen, session, shell } = require('electron');
const { createConnection } = require('./connection.js');
const { pairDevice, PairingError } = require('./flow.js');
const { createGuide, guidePage } = require('./guide.js');
const { LANGUAGES, pickLanguage, translate } = require('./i18n.js');
const { createLog } = require('./log.js');
const { createNotice } = require('./notice.js');
const { createOverlay } = require('./overlay.js');
const { createPageLoad } = require('./page-load.js');
const { SCREEN_TOPICS, keptSkips } = require('./screen-topics.js');
const { verifyDownload } = require('./signature.js');
const { repairStartupEntry } = require('./startup.js');
const { STARTUP_SETTINGS, STORE_UPDATES, packagedPath } = require('./store.js');
const { showTestAlert } = require('./test-alert.js');
const { createUpdater } = require('./updater.js');

const BASE = (process.env.TCH_BASE || 'https://twitchclanhub.com').replace(/\/$/, '');
// The effect kinds fx.html can draw (packages/shared/src/effects.ts), with the names the streamer sees.
const CONTACT = 'hello@twitchclanhub.com'; // the contact address in the site's terms
const PARTITION = 'persist:overlay';

const defaults = { muted: false, skip: [], display: null, language: null, guideShown: false }; // language null: same as system
let config = { ...defaults };
let token = null;
let tray = null;
let pairing = null; // { window, cancelled, render }
let status = 'unpaired';
let checkTimer = null;
let log = { write() {}, tail: () => '', dir: '' }; // a real log from whenReady on

const userFile = (name) => path.join(app.getPath('userData'), name);
function loadConfig() {
	try { config = { ...defaults, ...JSON.parse(fs.readFileSync(userFile('config.json'), 'utf8')) }; } catch { config = { ...defaults }; }
	config.skip = keptSkips(config.skip);
}
function saveConfig() { try { fs.mkdirSync(app.getPath('userData'), { recursive: true }); fs.writeFileSync(userFile('config.json'), JSON.stringify(config)); } catch { /* the next change saves again */ } }

// The token lives encrypted by the OS (DPAPI on Windows, Keychain on macOS). Without that, it is
// kept in memory only: the app asks to pair again after a restart rather than write a secret in the clear.
function loadToken() {
	try {
		if (!safeStorage.isEncryptionAvailable()) return null;
		return safeStorage.decryptString(fs.readFileSync(userFile('device.bin')));
	} catch { return null; }
}
function saveToken(value) {
	token = value;
	try {
		if (value === null) fs.rmSync(userFile('device.bin'), { force: true });
		else if (safeStorage.isEncryptionAvailable()) { fs.mkdirSync(app.getPath('userData'), { recursive: true }); fs.writeFileSync(userFile('device.bin'), safeStorage.encryptString(value)); }
	} catch { /* kept in memory for this run */ }
}

function note(message) { log.write(message); }

function language() { return pickLanguage(config.language, app.getPreferredSystemLanguages()); }
/** A text for the streamer (i18n.js), in the language of the moment. */
function t(key, values) { return translate(language(), key, values); }
function setLanguage(chosen) { config.language = chosen; saveConfig(); pairing?.render?.(); refresh(); }

// The overlay window, one per sign-in (overlay.js); makeOverlayWindow below builds it when asked.
const overlay = createOverlay({ createWindow: makeOverlayWindow, log: note });
const pageLoad = createPageLoad({
	log: note,
	onLoaded: () => { overlay.loaded(); connection.reset(true); status = 'connected'; refresh(); },
	onSignedOut: signedOut,
	onFailed: (kind) => {
		connection.reset(false);
		const delay = overlay.failed();
		if (delay !== null) note(`next try in ${Math.round(delay / 1000)} s`);
		status = kind; refresh();
	},
	hide: () => { overlay.window?.webContents.insertCSS('html{display:none !important}').catch(() => undefined); },
});
const connection = createConnection({
	log: note,
	ask: async () => (await fetch(`${BASE}/screen`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15_000) })).status,
	onChange: (kind) => { status = kind ?? 'connected'; refresh(); },
	onSignedOut: signedOut,
});

// Windows only: macOS updates need a signed app, so there it stays a manual download for now.
// An update installs only on the streamer's click and only with the release key's signature (signature.js).
const REPO = 'https://github.com/alohamonius/twitchclanhub-desktop';
const RELEASES = `${REPO}/releases/latest`;
// The Microsoft Store updates its own build, which must not replace itself.
const STORE = process.windowsStore === true;
const selfUpdating = process.platform === 'win32' && app.isPackaged && !STORE;
const updater = createUpdater({
	autoUpdater: selfUpdating ? require('electron-updater').autoUpdater : null,
	supported: selfUpdating,
	verify: (info) => verifyDownload(info, { repo: REPO, fetchImpl: (url, init) => net.fetch(url, init) }),
	log: (message) => note(message),
	onChange: (state) => {
		if (state.phase === 'ready') notify(t('notify.updateReady', { version: state.version }));
		refresh();
	},
});
// Where the system refuses a notification (macOS, for an app without an Apple certificate), the app shows the text itself.
const notice = createNotice({ createWindow: (options) => new BrowserWindow(options), workArea: () => targetDisplay().workArea });
let lastNotification = null; // kept, or it is garbage collected and its click is lost
function notify(body, onClick) {
	try {
		const notification = new Notification({ title: 'twitchclanhub', body });
		if (process.platform === 'darwin') notification.once('failed', (_event, error) => { note(`notification refused, shown by the app: ${error}`); notice.show(body); });
		if (onClick) notification.once('click', onClick);
		lastNotification = notification;
		lastNotification.show();
	} catch { /* no notification support */ }
}

function targetDisplay() {
	const all = screen.getAllDisplays();
	return all.find((d) => d.id === config.display) || screen.getPrimaryDisplay();
}

/** The monitors as the menu and the guide list them. */
function displayChoices() {
	const current = targetDisplay().id;
	return screen.getAllDisplays().map((d, i) => ({ id: d.id, label: t('menu.display', { number: i + 1, width: d.bounds.width, height: d.bounds.height }), current: d.id === current }));
}
function chooseDisplay(id) { config.display = id; saveConfig(); showOverlay(); refresh(); }

/** A window with one page of ours: the pairing code, then the guide. focusOnNavigation: a new page in it must not take focus from a game. */
function makePageWindow(options) {
	return new BrowserWindow({ resizable: false, minimizable: false, maximizable: false, autoHideMenuBar: true, backgroundColor: '#0e0e10', ...options, webPreferences: { sandbox: true, contextIsolation: true, focusOnNavigation: false } });
}
const guide = createGuide({
	createWindow: () => makePageWindow({ title: t('guide.title'), show: false }),
	workArea: (bounds) => screen.getDisplayMatching(bounds).workArea,
	page: () => guidePage({ t, language: language(), mac: process.platform === 'darwin', displays: displayChoices(), connected: token !== null && status === 'connected', status: t(`status.${status}`) }),
	onTest: () => void testAlert(),
	activate: () => { if (process.platform === 'darwin') app.focus({ steal: true }); }, // without a Dock icon the window may open behind other apps
	onMonitor: (id) => { const display = screen.getAllDisplays().find((d) => String(d.id) === id); if (display) chooseDisplay(display.id); },
});

function stopChecks() { if (checkTimer) clearInterval(checkTimer); checkTimer = null; connection.reset(false); }
/** A device ended in the dashboard: the page's socket is refused and keeps retrying quietly, so ask once a minute (connection.js). */
function startChecks() { checkTimer ??= setInterval(() => void connection.check(), 60_000); }

/** The token is wrong or ended in the dashboard: forget it, say so, and wait to be paired again. */
function signedOut() {
	note('signed out: the server no longer accepts this device');
	stopChecks(); overlay.close(); saveToken(null); status = 'unpaired'; refresh();
	notify(t('notify.signedOut'));
}

function overlayUrl() {
	const query = new URLSearchParams();
	if (config.skip.length) query.set('skip', config.skip.join(','));
	return `${BASE}/screen${query.size ? `?${query}` : ''}`;
}

/** The one place the token leaves this process: a header on requests to our own origin. Once, at start; it reads the token of the moment. */
function wireSession() {
	const wire = session.fromPartition(PARTITION);
	const origin = new URL(BASE);
	const sockets = `${origin.protocol === 'https:' ? 'wss' : 'ws'}://${origin.host}/*`;
	const patterns = [`${origin.protocol}//${origin.host}/*`, sockets];
	wire.webRequest.onBeforeSendHeaders({ urls: patterns }, (details, done) => { done({ requestHeaders: { ...details.requestHeaders, Authorization: `Bearer ${token}` } }); });
	// Any origin: a redirect to an error page elsewhere must not be drawn either.
	wire.webRequest.onHeadersReceived(pageLoad.onHeaders);
	// For a socket, completed means its handshake succeeded, not that it closed.
	wire.webRequest.onCompleted({ urls: [sockets] }, () => connection.socketOpened());
	wire.webRequest.onErrorOccurred({ urls: [sockets] }, () => connection.socketFailed());
}

/** Builds the overlay window at these bounds. overlay.js decides when: once per sign-in, then it is moved and reloaded in place. */
function makeOverlayWindow({ x, y, width, height }) {
	// enableLargerThanScreen (macOS only): without it macOS keeps the window off the menu bar and the
	// Dock, so on a MacBook with the Dock on the left it opened at 59,33 instead of 0,0 and its right
	// and bottom edges fell off the screen (Electron 33.2.1, 1512x982, 2026-11-04).
	const window = new BrowserWindow({
		x, y, width, height, transparent: true, frame: false, resizable: false, movable: false, focusable: false,
		skipTaskbar: true, hasShadow: false, show: false, backgroundColor: '#00000000', enableLargerThanScreen: true,
		webPreferences: { session: session.fromPartition(PARTITION), autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false, contextIsolation: true, sandbox: true },
	});
	window.setAlwaysOnTop(true, 'screen-saver');
	// Windows opens a window no taller than the space above the taskbar; once topmost it may have the whole display.
	window.setBounds({ x, y, width, height });
	window.setIgnoreMouseEvents(true);
	window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
	// The page shows "fx: reconnecting" while its socket is down; that text must never sit over a game.
	window.webContents.on('dom-ready', () => { window.webContents.insertCSS('#status{display:none !important}').catch(() => undefined); });
	window.webContents.on('did-navigate', (_event, _url, code) => pageLoad.onNavigate(code));
	window.webContents.on('did-fail-load', (_event, code, text, _url, isMainFrame) => pageLoad.onFail(code, text, isMainFrame));
	// Never navigate away from our own page, never open a window.
	window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
	window.webContents.on('will-navigate', (event) => event.preventDefault());
	window.once('ready-to-show', () => { window.showInactive(); overlay.reassert(); });
	return window;
}

/** The overlay as the settings want it now: created on the first call, afterwards moved or reloaded in place. */
function showOverlay() {
	if (!token) { status = 'unpaired'; refresh(); return; }
	const { x, y, width, height } = targetDisplay().bounds;
	const did = overlay.show({ url: overlayUrl(), bounds: { x, y, width, height }, muted: config.muted });
	if (did.includes('created')) note(`opening the overlay, ${width}x${height} at ${x},${y}`);
	if (did.includes('moved')) note(`overlay moved, ${width}x${height} at ${x},${y}`);
	if (did.includes('loaded')) { connection.reset(false); status = 'connecting'; refresh(); }
	startChecks();
}

const PAIR_ERRORS = ['expired', 'unreachable', 'bad_response'];

function pairingPage(code, verifyUrl) {
	const safe = (text) => String(text).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
	return `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html><html lang="${language()}"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<body style="margin:0;font:15px system-ui,sans-serif;background:#0e0e10;color:#efeff1;display:grid;place-items:center;height:100vh;text-align:center">
<main style="padding:24px"><p style="color:#adadb8;margin:0 0 6px">${safe(t('pairing.heading'))}</p>
<p style="font:700 40px ui-monospace,monospace;letter-spacing:.12em;margin:0 0 14px;color:#ec5c32">${safe(code)}</p>
<p style="color:#adadb8;max-width:360px;margin:0 auto 18px;line-height:1.5">${safe(t('pairing.hint'))}</p>
<a href="${safe(verifyUrl)}" style="display:inline-block;padding:11px 20px;border-radius:8px;background:#ec5c32;color:#fff;font-weight:700;text-decoration:none">${safe(t('pairing.open'))}</a></main>`)}`;
}

async function startPairing() {
	if (pairing) { pairing.window?.focus(); return; }
	const current = { window: null, cancelled: false, render: null };
	pairing = current;
	refresh();
	try {
		const result = await pairDevice({
			base: BASE, name: os.hostname(), isCancelled: () => current.cancelled,
			onCode: ({ userCode, verifyUrl }) => {
				const window = makePageWindow({ width: 440, height: 320, title: t('pairing.title') });
				current.window = window;
				window.on('closed', () => { current.cancelled = true; current.window = null; });
				// Only our own panel opens, in the browser; the window itself never leaves its page.
				window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
				window.webContents.on('will-navigate', (event, url) => { event.preventDefault(); if (url.startsWith(`${BASE}/`)) shell.openExternal(url); });
				// Again when the language changes while the code is on the screen.
				current.render = () => { if (!window.isDestroyed()) { window.setTitle(t('pairing.title')); window.loadURL(pairingPage(userCode, verifyUrl)).catch(() => undefined); } };
				current.render();
			},
		});
		note('paired: a device token was received');
		saveToken(result);
		showOverlay();
		if (!config.guideShown && current.window && guide.takeOver(current.window)) {
			current.window = null; // the guide's now, so it is not closed below
			config.guideShown = true; saveConfig();
			notify(t('notify.connectedGuide'), guide.focus); // the window may be behind the browser
		} else notify(t('notify.connected'));
	} catch (error) {
		note(`pairing ended: ${error?.reason ?? error?.message ?? 'unknown'}`);
		if (!(error instanceof PairingError && error.reason === 'cancelled')) notify(t(PAIR_ERRORS.includes(error?.reason) ? `pairing.${error.reason}` : 'pairing.failed'));
	} finally {
		if (current.window && !current.window.isDestroyed()) current.window.destroy();
		if (pairing === current) pairing = null;
		refresh();
	}
}

/** The browser cache and web storage of the overlay window; the sign-in (the token) is not touched. */
async function clearCache() {
	try {
		const wire = session.fromPartition(PARTITION);
		await wire.clearCache();
		await wire.clearStorageData({ storages: ['cachestorage', 'serviceworkers', 'localstorage', 'indexdb', 'filesystem', 'shadercache'] });
		note('cache cleared');
		overlay.reload();
		notify(t('notify.cacheCleared'));
	} catch (error) {
		note(`cache clear failed: ${error?.message ?? error}`);
		notify(t('notify.cacheFailed'));
	}
}

/** A sample alert on the chosen monitor, so a streamer sees the overlay work before the first real one. */
async function testAlert() {
	overlay.reassert();
	if (await showTestAlert(overlay.window, { title: t('testAlert.title'), body: t('testAlert.body'), log: note })) note('test alert shown');
	else notify(t('notify.testAlertFailed'));
}

/** What support needs first: version, system, state, then the newest log lines. No token, no key. */
function supportText() {
	const head = [`twitchclanhub desktop ${app.getVersion()}`, `${process.platform} ${os.release()} ${process.arch}`, `electron ${process.versions.electron}${STORE ? ', Microsoft Store' : ''}`, `server ${BASE}`, `state ${pairing ? 'pairing' : status}, ${token ? 'signed in' : 'not signed in'}, updates ${updater.state.phase}${updater.state.message ? ` (${updater.state.message})` : ''}`, `muted ${config.muted}, hidden effects: ${config.skip.join(',') || 'none'}`];
	return `${head.join('\n')}\n\n${log.tail(300)}`;
}
async function copyLogs() {
	try { await clipboard.writeText(supportText()); } catch (error) { note(`copying the logs failed: ${error?.message ?? error}`); return; }
	note('logs copied to the clipboard'); notify(t('notify.logsCopied'));
}
/** What viewers may send is ruled by the site's terms; a report is an email to its contact address, sent by the streamer. */
function openContentRules() { shell.openExternal(`${BASE}/terms`).catch(() => undefined); }
function reportContent() { writeEmail(t('report.subject'), t('report.body')); }
/** The version and system are in the draft, where the streamer sees them and can delete them. */
function sendFeedback() { writeEmail(t('feedback.subject'), t('feedback.body', { version: app.getVersion(), system: `${process.platform} ${os.release()}` })); }
function writeEmail(subject, body) {
	const query = `subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\n/g, '\r\n'))}`;
	shell.openExternal(`mailto:${CONTACT}?${query}`).catch(() => notify(t('notify.reportFailed', { address: CONTACT })));
}
function openLogFolder() {
	const packaged = STORE ? packagedPath({ dir: log.dir, execPath: process.execPath, appData: app.getPath('appData'), localAppData: process.env.LOCALAPPDATA }) : null;
	shell.openPath(packaged && fs.existsSync(packaged) ? packaged : log.dir).catch(() => undefined);
}

function menu() {
	const paired = token !== null;
	return Menu.buildFromTemplate([
		{ label: t(pairing ? 'status.pairing' : `status.${status}`), enabled: false },
		{ type: 'separator' },
		paired
			? { label: t('menu.disconnect'), click: () => { stopChecks(); overlay.close(); saveToken(null); status = 'unpaired'; refresh(); } }
			: { label: t(pairing ? 'menu.cancelPairing' : 'menu.connect'), click: () => { if (pairing) { pairing.cancelled = true; } else void startPairing(); } },
		{ label: t('menu.testAlert'), enabled: paired && status === 'connected', click: () => void testAlert() },
		{ label: t('menu.mute'), type: 'checkbox', checked: config.muted, click: (item) => { config.muted = item.checked; saveConfig(); overlay.setMuted(config.muted); } },
		{ label: t('menu.topics'), submenu: SCREEN_TOPICS.map((topic) => ({
			label: t(`topic.${topic}`), type: 'checkbox', checked: !config.skip.includes(topic),
			click: (item) => { config.skip = keptSkips(item.checked ? config.skip.filter((k) => k !== topic) : [...config.skip, topic]); saveConfig(); showOverlay(); },
		})) },
		{ label: t('menu.monitor'), submenu: displayChoices().map(({ id, label, current }) => ({ label, type: 'radio', checked: current, click: () => chooseDisplay(id) })) },
		STORE ? { label: t('menu.openAtLogin.store'), click: () => void shell.openExternal(STARTUP_SETTINGS) }
			: { label: t(process.platform === 'darwin' ? 'menu.openAtLogin.mac' : 'menu.openAtLogin.windows'), type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin, click: (item) => app.setLoginItemSettings({ openAtLogin: item.checked }) },
		{ label: t('menu.language'), submenu: [[null, t('menu.language.auto')], ...LANGUAGES].map(([code, label]) => ({
			label, type: 'radio', checked: code === (LANGUAGES.some(([known]) => known === config.language) ? config.language : null), click: () => setLanguage(code),
		})) },
		{ type: 'separator' },
		updateItem(),
		{ label: t('menu.support'), submenu: [
			{ label: t('menu.guide'), click: () => guide.open() },
			{ label: t('menu.feedback'), click: sendFeedback },
			{ type: 'separator' },
			{ label: t('menu.clearCache'), click: () => void clearCache() },
			{ label: t('menu.copyLogs'), click: () => void copyLogs() },
			{ label: t('menu.openLogs'), click: openLogFolder },
			{ type: 'separator' },
			{ label: t('menu.contentRules'), click: openContentRules },
			{ label: t('menu.reportContent'), click: reportContent },
		] },
		{ label: t('menu.dashboard'), click: () => shell.openExternal(`${BASE}/dashboard`) },
		{ label: t('menu.quit'), click: () => app.quit() },
	]);
}

/** The tray's update line: the state of the updater, or a link to the releases where it cannot update itself. */
function updateItem() {
	if (STORE) return { label: t('update.store', { current: app.getVersion() }), click: () => void shell.openExternal(STORE_UPDATES) };
	const { phase, version, percent } = updater.state;
	const label = t(`update.${phase}`, { current: app.getVersion(), version, percent: percent ?? 0 });
	if (phase === 'unsupported') return { label, click: () => shell.openExternal(RELEASES) };
	if (['checking', 'downloading', 'verifying'].includes(phase)) return { label, enabled: false };
	if (phase === 'ready') return { label, click: () => updater.installNow() };
	return { label, click: () => void updater.check() };
}

function refresh() { guide.refresh(); if (tray) { tray.setContextMenu(menu()); tray.setToolTip(`twitchclanhub · ${t(pairing ? 'tooltip.pairing' : `status.${status}`)}`); } }

if (!app.requestSingleInstanceLock()) app.quit();
else {
	app.on('second-instance', () => { /* the tray is the app: a second launch changes nothing */ });
	app.on('window-all-closed', () => { /* a tray app: closing a window must not quit it */ });
	app.whenReady().then(() => {
		app.dock?.hide(); // macOS: a tray app, no Dock icon, and its overlay may sit over full-screen apps
		log = createLog({ dir: path.join(app.getPath('userData'), 'logs') });
		process.on('uncaughtException', (error) => note(`uncaught: ${error?.stack ?? error}`));
		loadConfig(); token = loadToken();
		// Paired before the guide existed: they know the app, so it stays out of their way even if they pair again.
		if (!config.guideShown && fs.existsSync(userFile('device.bin'))) { config.guideShown = true; saveConfig(); }
		note(`started ${app.getVersion()} on ${process.platform} ${os.release()} ${process.arch}, electron ${process.versions.electron}${STORE ? ', Microsoft Store' : ''}, server ${BASE}, ${token ? 'signed in' : 'not signed in'}`);
		try { if (selfUpdating && repairStartupEntry({ app, exe: process.execPath })) note('startup entry of an older version rewritten'); } catch (error) { note(`startup entry: ${error?.message ?? error}`); }
		// macOS: a template image (black letters, @2x beside it) the menu bar tints itself; Windows: an .ico
		// with a size for every scaling. All three come from assets/icon.svg (npm run icons).
		const trayIcon = process.platform === 'darwin' ? 'trayTemplate.png' : process.platform === 'win32' ? 'tray.ico' : 'tray.png';
		tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'assets', trayIcon)));
		wireSession();
		// A monitor comes or goes, or changes resolution or scale (a game going fullscreen often does
		// both): the overlay follows the chosen display's new bounds and claims the top again. Nothing is recreated.
		screen.on('display-added', () => { showOverlay(); refresh(); });
		screen.on('display-removed', () => { showOverlay(); refresh(); });
		screen.on('display-metrics-changed', (_event, display, changed) => { note(`display ${display.id} changed: ${changed.join(', ')}`); showOverlay(); refresh(); });
		if (token) showOverlay(); else void startPairing();
		refresh();
		updater.start();
	});
}
