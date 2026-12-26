// Tries dist/twitchclanhub-setup.exe the way a streamer meets it, on a disposable Windows machine
// (npm run try:win, which builds it as 99.0.0, above any release): the released version is installed,
// connected and set up, updates itself to this build, and must keep the connection and the settings,
// start with Windows, and draw over a full-screen window. Then this build is installed on its own.
// The server is a fake one in this process.
//
// The apps under test are not changed. The tray cannot be clicked from outside, so they run with
// --inspect and their real menu items are called. For the update, the running old app is told, in its
// memory only, to look for releases on the fake server and to accept a key made for this run as well;
// before that it must refuse the same update. The release key is never needed here.
//
// Not covered: SmartScreen, an exclusive-fullscreen game, several monitors, a real sign-in to Windows.
'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawn } = require('node:child_process');
const { TEXTS } = require('../i18n.js');
const { checkSignature, rawPublicKey, sha512File, signRelease } = require('../signature.js');
const { parseLatest } = require('./sign-release.js');

const INSTALLER = 'twitchclanhub-setup.exe';
const RELEASED = 'https://github.com/alohamonius/twitchclanhub-desktop/releases/latest/download';
const DIST = path.join(__dirname, '..', 'dist');
const SHOTS = path.join(DIST, 'try-installer');
const EXE = 'twitchclanhub.exe';
const PORT = 8787;
const BASE = `http://127.0.0.1:${PORT}`;
const INSPECT = 9555;
const TOKEN = 'try-installer-token';
const RUN_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const USER_DATA = path.join(process.env.APPDATA ?? '', 'twitchclanhub-desktop');
const LOG = path.join(USER_DATA, 'logs', 'app.log');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const step = (text) => console.log(`\n== ${text}`);
const ok = (text) => console.log(`   ok: ${text}`);
async function until(what, probe, seconds = 60) {
	let last;
	for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(500)) {
		try { const found = await probe(); if (found) return found; } catch (error) { last = error; }
	}
	throw new Error(`waited ${seconds} s for ${what}${last ? ` (${last.message})` : ''}`);
}

// ---- the fake server: pairing, the overlay page, and the release files

const server = { approved: false, screens: [], sig: '' };
function serve() {
	const json = (res, body) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(body)); };
	return new Promise((resolve) => http.createServer((req, res) => {
		const url = new URL(req.url, BASE);
		if (url.pathname === '/desktop/pair/start') return json(res, { deviceCode: 'device', userCode: 'TEST-CODE', verifyUrl: `${BASE}/dashboard`, expiresIn: 600, interval: 1 });
		if (url.pathname === '/desktop/pair/poll') return json(res, server.approved ? { status: 'approved', token: TOKEN } : { status: 'pending' });
		if (url.pathname === '/screen') {
			if (req.headers.authorization !== `Bearer ${TOKEN}`) { res.statusCode = 404; return res.end(); }
			server.screens.push(url.search);
			res.setHeader('content-type', 'text/html');
			return res.end('<!doctype html><body style="margin:0"><div style="position:fixed;right:0;bottom:0;width:200px;height:200px;background:#f0f"></div>');
		}
		if (url.pathname === `/${INSTALLER}.sig`) return res.end(server.sig);
		if (['/latest.yml', `/${INSTALLER}`].includes(url.pathname)) return fs.createReadStream(path.join(DIST, url.pathname)).pipe(res);
		res.statusCode = 404; res.end();
	}).listen(PORT, '127.0.0.1', resolve));
}

// ---- the installed app

const powershell = (...args) => execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', ...args], { encoding: 'utf8' }).trim();
const running = () => powershell('-Command', `(Get-Process twitchclanhub -ErrorAction SilentlyContinue | Select-Object -First 1).Path`);
const logText = () => { try { return fs.readFileSync(LOG, 'utf8'); } catch { return ''; } };
/** The first line after `from` characters of the log that has `text`. */
const logged = (text, from, seconds) => until(`"${text}" in the log`, () => logText().slice(from).split('\n').find((line) => line.includes(text)), seconds);
async function stop() {
	try { execFileSync('taskkill', ['/F', '/T', '/IM', EXE], { stdio: 'ignore' }); } catch { /* none running */ }
	await until('the app to end', () => !running());
}

/** Runs the installer as a double click does, waits for the app it starts, returns the app's path. */
async function install(file, version) {
	await stop();
	const from = logText().length;
	const installer = spawn(file, [], { detached: true, stdio: 'ignore' });
	installer.on('error', (error) => console.log(`   the installer did not run: ${error.message}`));
	installer.on('exit', (code) => console.log(`   the installer ended with ${code}`));
	try { console.log(`   ${await logged(`started ${version} `, from, 90)}`); } catch (error) {
		console.log(powershell('-Command', `Get-Process | Where-Object { $_.MainWindowTitle -or $_.Name -match 'twitchclanhub|explorer|Un_|WerFault' } | Format-Table Id, Name, StartTime, MainWindowTitle -AutoSize | Out-String -Width 200; Get-ChildItem $env:LOCALAPPDATA\\Programs\\twitchclanhub-desktop -ErrorAction SilentlyContinue | Format-Table Name, Length | Out-String; Get-WinEvent -FilterHashtable @{ LogName = 'Application'; Level = 2; StartTime = (Get-Date).AddMinutes(-5) } -ErrorAction SilentlyContinue | Select-Object -First 5 | Format-List TimeCreated, Message | Out-String`));
		throw error;
	}
	await sleep(3000);
	const exe = running();
	assert.ok(exe, 'the app is still running');
	ok(`${version} installed and started by itself, ${exe}`);
	return exe;
}

/** Starts the installed app with Node's inspector open and connects to it. */
async function start(exe) {
	await stop();
	spawn(exe, [`--inspect=${INSPECT}`], { detached: true, stdio: 'ignore', env: { ...process.env, TCH_BASE: BASE } }).unref();
	const target = await until('the inspector', async () => (await (await fetch(`http://127.0.0.1:${INSPECT}/json/list`)).json())[0]);
	const socket = new WebSocket(target.webSocketDebuggerUrl);
	await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(new Error('the inspector refused')); });
	const waiting = new Map();
	let id = 0;
	socket.onmessage = ({ data }) => { const message = JSON.parse(data); waiting.get(message.id)?.(message); waiting.delete(message.id); };
	/** Runs `fn(electron, load, ...args)` in the app's main process; `load` is main.js's require. */
	const run = async (fn, ...args) => {
		const expression = `(${fn})(process.mainModule.require('electron'), (name) => process.mainModule.require(name), ...${JSON.stringify(args)})`;
		const { result, error } = await new Promise((resolve) => { waiting.set(++id, resolve); socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })); });
		if (error || result.exceptionDetails) throw new Error(error?.message ?? result.exceptionDetails.exception?.description ?? 'evaluation failed');
		return result.result.value;
	};
	await until('the app to be ready', () => run((electron) => electron.app.isReady() && Boolean(process.mainModule.loaded)));
	// Keep the menu main.js gives the tray, and have it give one now: it does after any display change.
	await run(({ Tray, screen }) => {
		const real = Tray.prototype.setContextMenu;
		Tray.prototype.setContextMenu = function (menu) { globalThis.trayMenu = menu; return real.call(this, menu); };
		screen.emit('display-added');
	});
	/** A tray item by its key in i18n.js, in either language: { label, checked, enabled }, clicked first when asked. */
	const item = (key, { click = false } = {}) => run((_electron, _load, starts, press) => {
		const all = (menu) => menu.items.flatMap((entry) => [entry, ...(entry.submenu ? all(entry.submenu) : [])]);
		const find = () => all(globalThis.trayMenu).find((entry) => starts.some((text) => entry.label.startsWith(text)));
		const found = find();
		if (!found) return null;
		if (press) { if (!found.enabled) throw new Error(`${found.label} is disabled`); found.click(); }
		return { label: found.label, checked: found.checked, enabled: found.enabled };
	}, Object.values(TEXTS).map((texts) => texts[key].split('{')[0]), click);
	const click = (key) => item(key, { click: true });
	const connected = () => until('the tray to say connected', async () => {
		const status = await run(() => globalThis.trayMenu.items[0].label);
		return Object.values(TEXTS).some((texts) => texts['status.connected'] === status);
	});
	return { run, item, click, connected };
}

/** What Windows starts at sign-in for this app: the command, or null. */
function startupCommand() {
	const list = execFileSync('reg', ['query', RUN_KEY], { encoding: 'utf8' });
	return list.split(/\r?\n/).find((line) => line.toLowerCase().includes(EXE))?.split(/\s+REG_SZ\s+/)[1]?.trim() ?? null;
}

// ---- the checks

/** Chromium writes the key that protects the sign-in to disk about 10 s after making it; an app that ends sooner asks to connect again. */
const signInOnDisk = () => until('the key of the sign-in on disk', () => JSON.parse(fs.readFileSync(path.join(USER_DATA, 'Local State'), 'utf8')).os_crypt?.encrypted_key);

const PROBE = async ({ BrowserWindow, screen }) => {
	const b = screen.getPrimaryDisplay().bounds; const out = {};
	for (const resizable of [false, true]) for (const setFirst of [false, true]) {
		const w = new BrowserWindow({ ...b, transparent: true, frame: false, resizable, movable: false, focusable: false, skipTaskbar: true, hasShadow: false, show: false, backgroundColor: '#00000000' });
		const seen = [w.getBounds().height];
		if (setFirst) { w.setBounds(b); seen.push(w.getBounds().height); }
		w.setAlwaysOnTop(true, 'screen-saver'); seen.push(w.getBounds().height);
		w.setBounds(b); seen.push(w.getBounds().height);
		w.showInactive(); await new Promise((r) => setTimeout(r, 500)); seen.push(w.getBounds().height);
		w.setBounds(b); seen.push(w.getBounds().height);
		out[`resizable ${resizable}, setBounds first ${setFirst}`] = seen.join(' ');
		w.destroy();
	}
	return JSON.stringify({ display: b.height, overlay: BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('/screen'))?.getBounds().height, ...out }, null, 1);
};

async function updateFrom(old, version) {
	step(`${old.version}, the released version: installed, connected, set up`);
	const exe = await install(old.file, old.version);
	const app = await start(exe);
	server.approved = true;
	await app.connected();
	await signInOnDisk();
	console.log('PROBE', await app.run(PROBE));
	await app.click('menu.mute');
	await app.click('topic.follow');
	await app.click('menu.openAtLogin.windows');
	await until('the hidden topic to reach the server', () => server.screens.includes('?skip=follow'));
	await app.connected();
	assert.ok(startupCommand(), 'it is on Windows\' startup list');
	ok(`connected, muted, one topic hidden, starts with Windows: ${startupCommand()}`);

	step(`${old.version} updates itself to ${version}`);
	const { privateKey } = crypto.generateKeyPairSync('ed25519');
	server.sig = JSON.stringify(signRelease({ version, file: INSTALLER, sha512: await sha512File(path.join(DIST, INSTALLER)), privateKey }));
	await app.run(({ net }, load, base, sigUrl) => {
		load('electron-updater').autoUpdater.setFeedURL({ provider: 'generic', url: base });
		const real = net.fetch;
		net.fetch = (url, init) => real.call(net, String(url).endsWith('.exe.sig') ? sigUrl : url, init);
	}, BASE, `${BASE}/${INSTALLER}.sig`);
	const settled = async () => {
		const from = logText().length;
		// Its own first check, 20 s after the start, may be running.
		await until('the update check to be free', async () => (await app.item('update.idle'))?.enabled !== false);
		await app.run(() => { const all = globalThis.trayMenu.items; all.find((entry) => /^(Version|Версія) /.test(entry.label)).click(); });
		return until('the update to be judged', () => logText().slice(from).split('\n').find((line) => /update: \S+ (refused|signed)/.test(line)), 120);
	};
	assert.match(await settled(), /refused: not signed by the release key/);
	ok('refused while its signature is not by the release key');
	await app.run((_electron, load, key) => { load('./signature.js').RELEASE_KEYS.push(key); }, rawPublicKey(privateKey));
	assert.match(await settled(), /signed by the release key, ready/);
	const from = logText().length;
	await app.click('update.ready');
	const line = await logged(`started ${version} `, from, 180);
	console.log(`   ${line}`);
	assert.match(line, /, signed in/, 'the connection to the channel survived');
	await sleep(3000);
	assert.equal(running(), exe, 'the new version runs from where the old one was');
	ok('installed over the old one and started again, still signed in');
	return exe;
}

async function afterUpdate(exe) {
	step('What the streamer had set is kept');
	server.screens = [];
	const app = await start(exe);
	await app.connected();
	assert.equal(server.screens.at(-1), '?skip=follow', 'the hidden topic');
	assert.equal((await app.item('topic.follow')).checked, false);
	assert.equal((await app.item('topic.raid')).checked, true);
	assert.equal((await app.item('menu.mute')).checked, true, 'muted');
	assert.equal((await app.item('menu.openAtLogin.windows')).checked, true, 'starts with Windows');
	ok('connection, sound off, hidden topic, start with Windows');
	console.log('PROBE', await app.run(PROBE));
	await overlay(app, 'after-update');

	step('Starting with Windows');
	const command = startupCommand();
	assert.ok(command, 'still on the startup list');
	await stop();
	const from = logText().length;
	powershell('-Command', `Start-Process cmd -ArgumentList '/c start "" ${command.startsWith('"') ? command : `"${command}"`}' -WindowStyle Hidden`);
	await logged('started ', from);
	assert.equal(running(), exe);
	ok(`the startup command starts the app: ${command}`);
	const again = await start(exe);
	await again.click('menu.openAtLogin.windows');
	assert.equal(startupCommand(), null, 'switched off');
	await again.click('menu.openAtLogin.windows');
	assert.ok(startupCommand(), 'switched on by the new version');
	ok('the tray switch turns it off and on');
	// An older version's entry for a Windows user with a space and Cyrillic in the name.
	const theirs = 'C:\\Users\\Іван Коваль\\twitchclanhub-desktop\\twitchclanhub.exe';
	const repaired = await again.run(({ app }, load, exePath) => {
		const name = 'try-installer';
		const { execFileSync: exec } = load('node:child_process');
		const key = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
		const seen = () => app.getLoginItemSettings({ path: exePath }).launchItems.some((entry) => entry.name === name);
		exec('reg', ['add', key, '/v', name, '/d', exePath, '/f']);
		const before = seen();
		const own = { getLoginItemSettings: (options) => ({ ...app.getLoginItemSettings(options), openAtLogin: false }), setLoginItemSettings: (settings) => app.setLoginItemSettings(settings) };
		const did = load('./startup.js').repairStartupEntry({ app: own, exe: exePath });
		const after = seen();
		exec('reg', ['delete', key, '/v', name, '/f']);
		return [before, did, after];
	}, theirs);
	assert.deepEqual(repaired, [false, true, true]);
	ok('an old entry with a space in the path is repaired too');
}

async function overlay(app, name) {
	step(`The overlay and the test alert over a full-screen window (${name})`);
	const game = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'try-installer.ps1'), 'game'], { stdio: ['ignore', 'pipe', 'inherit'] });
	try {
		const handle = Number(await new Promise((resolve, reject) => {
			game.stdout.on('data', (data) => { const found = /handle (\d+)/.exec(data); if (found) resolve(found[1]); });
			game.on('exit', () => reject(new Error('the full-screen window did not open')));
		}));
		const window = await until('the overlay window', () => app.run(({ BrowserWindow, screen }) => {
			const found = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('/screen'));
			return found?.isVisible() && { handle: Number(found.getNativeWindowHandle().readBigUInt64LE()), bounds: found.getBounds(), display: screen.getPrimaryDisplay().bounds, muted: found.webContents.isAudioMuted() };
		}));
		assert.deepEqual(window.bounds, window.display, 'it covers the display');
		await sleep(6000); // one round of its claim to be on top, every 5 s
		const look = (shot) => JSON.parse(powershell('-File', path.join(__dirname, 'try-installer.ps1'), 'look', '-Out', path.join(SHOTS, `${name}-${shot}.png`), '-Overlay', String(window.handle)));
		const before = look('before');
		console.log(`   ${JSON.stringify(before)}`);
		const pixels = before.width * before.height;
		assert.ok(before.topmost && before.clickThrough && before.noActivate, 'above other windows, clicks pass through, takes no focus');
		assert.ok(before.page > 35_000, 'the page is drawn over the full-screen window');
		assert.ok(before.game > (pixels - 40_000) * 0.9, 'the rest of the overlay is transparent');
		assert.equal(before.cardEdge, 0);
		await app.click('menu.testAlert');
		await sleep(1500);
		const during = look('alert');
		console.log(`   ${JSON.stringify(during)}`);
		assert.ok(during.card > 5_000 && during.cardEdge > 500, 'the test alert is on the screen');
		assert.equal(during.underCard, handle, 'a click on the alert reaches the window below');
		assert.equal(during.foreground, before.foreground, 'the alert takes no focus');
		await sleep(7000);
		assert.equal(look('after').cardEdge, 0, 'the alert goes away');
		ok('drawn on top, see-through, click-through, no focus taken; the test alert came and went');
		return window;
	} finally { game.kill(); }
}

async function fresh(version) {
	step(`${version} on a computer that never had the app`);
	await stop();
	const uninstall = powershell('-Command', `(Get-ItemProperty HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\* | Where-Object DisplayName -like 'twitchclanhub*').QuietUninstallString`);
	const [, uninstaller] = /^"([^"]+)"/.exec(uninstall);
	execFileSync(uninstaller, ['/currentuser', '/S']);
	await until('the uninstall', () => !fs.existsSync(uninstaller));
	fs.rmSync(USER_DATA, { recursive: true, force: true });
	server.approved = false;
	const exe = await install(path.join(DIST, INSTALLER), version);
	const app = await start(exe);
	await until('the window with the connection code', () => app.run(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.isVisible() && decodeURIComponent(w.webContents.getURL()).includes('TEST-CODE'))));
	server.approved = true;
	await app.connected();
	await until('the guide', () => app.run(({ BrowserWindow }) => {
		const others = BrowserWindow.getAllWindows().filter((w) => !w.webContents.getURL().includes('/screen'));
		if (!others.length || decodeURIComponent(others[0].webContents.getURL()).includes('TEST-CODE')) return false;
		for (const window of others) window.close();
		return true;
	}));
	ok('shows a code, connects once it is approved, then shows the guide');
	assert.equal((await overlay(app, 'fresh')).muted, false, 'sound is on');
}

async function released() {
	const get = async (name) => {
		const response = await fetch(`${RELEASED}/${name}`);
		if (!response.ok) throw new Error(`${name} of the latest release: HTTP ${response.status}`);
		return Buffer.from(await response.arrayBuffer());
	};
	const { version } = parseLatest((await get('latest.yml')).toString(), INSTALLER);
	const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tch-try-')), INSTALLER);
	fs.writeFileSync(file, await get(INSTALLER));
	const problem = checkSignature({ text: (await get(`${INSTALLER}.sig`)).toString(), version, file: INSTALLER, sha512: await sha512File(file) });
	if (problem) throw new Error(`the released installer: ${problem}`);
	return { version, file };
}

async function main() {
	if (process.platform !== 'win32' || !process.env.CI) throw new Error('this installs, uninstalls and changes system settings: only for a disposable Windows machine (CI)');
	const { version } = parseLatest(fs.readFileSync(path.join(DIST, 'latest.yml'), 'utf8'), INSTALLER);
	fs.mkdirSync(SHOTS, { recursive: true });
	// The installer starts the app through Explorer, which takes the environment from the registry, not from
	// here. Should that not reach it, the real site must not answer either.
	fs.appendFileSync(path.join(process.env.SystemRoot, 'System32', 'drivers', 'etc', 'hosts'), '\r\n127.0.0.1 twitchclanhub.com\r\n');
	powershell('-Command', `[Environment]::SetEnvironmentVariable('TCH_BASE', '${BASE}', 'User')`);
	await serve();
	const exe = await updateFrom(await released(), version);
	await afterUpdate(exe);
	await fresh(version);
	await stop();
	console.log('\nAll checks passed.');
}

main().then(() => process.exit(0), (error) => {
	console.error(`\nFAILED: ${error?.stack ?? error}\n\n-- app.log --\n${logText().split('\n').slice(-60).join('\n')}`);
	process.exit(1);
});
