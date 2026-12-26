'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createGuide, guideBounds, guidePage } = require('../guide.js');
const { translate } = require('../i18n.js');

const WORK_AREA = { x: 0, y: 0, width: 1920, height: 1040 };
const ONE = [{ id: 1, label: 'Display 1', current: true }];
const TWO = [...ONE, { id: 2, label: '<Display 2>', current: false }];
const html = (over = {}) => decodeURIComponent(guidePage({ t: (key) => translate('en', key), language: 'en', mac: false, displays: ONE, connected: true, status: 'Connecting…', ...over }));

function fakeWindow() {
	const on = {};
	const window = {
		calls: [], destroyed: false, bounds: { x: 740, y: 360, width: 440, height: 320 },
		isDestroyed() { return this.destroyed; }, getBounds() { return this.bounds; }, setBounds(bounds) { this.bounds = bounds; },
		on(event, run) { on[event] = run; }, close() { this.destroyed = true; on.closed(); },
		loadURL(url) { this.calls.push(url); return Promise.resolve(); },
		webContents: { setWindowOpenHandler() {}, on(event, run) { on[event] = run; } },
		follow(url) { let prevented = false; on['will-navigate']({ preventDefault() { prevented = true; } }, url); return prevented; },
	};
	// Everything that could put it over a game.
	for (const name of ['show', 'focus', 'moveTop', 'showInactive', 'setAlwaysOnTop', 'flashFrame']) window[name] = () => window.calls.push(name);
	return window;
}
function fakes() {
	const windows = [];
	const did = [];
	const state = { page: 'one' };
	const guide = createGuide({
		createWindow: () => { windows.push(fakeWindow()); return windows.at(-1); }, workArea: () => WORK_AREA, page: () => state.page,
		onTest: () => did.push('test'), onMonitor: (id) => did.push(`monitor ${id}`),
	});
	return { guide, windows, did, state };
}

test('after pairing it takes over the open window, without raising or focusing it', () => {
	const { guide, windows, state } = fakes();
	const paired = fakeWindow();
	assert.equal(guide.takeOver(paired), true);
	state.page = 'two';
	guide.refresh();
	guide.refresh();
	assert.deepEqual(paired.calls, ['one', 'two'], 'only pages were loaded, each once');
	assert.equal(windows.length, 0);
	assert.equal(guide.takeOver(fakeWindow()), false, 'a guide is already open');
});

test('the tray opens it, or brings the open one to the front, and it can be closed and opened again', () => {
	const { guide, windows } = fakes();
	guide.open();
	guide.open();
	assert.equal(windows.length, 1);
	assert.deepEqual(windows[0].calls, ['one', 'show', 'focus', 'show', 'focus']);
	assert.equal(windows[0].follow('https://guide.invalid/close'), true);
	assert.equal(windows[0].destroyed, true);
	guide.refresh();
	guide.focus();
	guide.open();
	assert.equal(windows.length, 2);
});

test('its buttons act, and no link leaves the page', () => {
	const { guide, windows, did } = fakes();
	guide.open();
	for (const url of ['https://guide.invalid/test', 'https://guide.invalid/monitor/2', 'https://example.com/test']) assert.equal(windows[0].follow(url), true);
	assert.deepEqual(did, ['test', 'monitor 2']);
});

test('the page: a monitor to choose only when there are several, a test only when connected, texts for the system', () => {
	assert.ok(!html().includes('/monitor/'));
	const two = html({ displays: TWO });
	assert.ok(two.includes('/monitor/1') && two.includes('/monitor/2') && two.includes('&lt;Display 2&gt;'));
	assert.equal(two.match(/aria-current/g).length, 1);
	assert.ok(html().includes('guide.invalid/test'));
	const waiting = html({ connected: false });
	assert.ok(!waiting.includes('guide.invalid/test') && waiting.includes('Connecting…'));
	assert.ok(html().includes('near the clock') && html({ mac: true }).includes('menu bar'));
	assert.ok(!html().includes('<script'));
});

test('it grows around the middle of the window it takes, and stays on a small or second screen', () => {
	assert.deepEqual(guideBounds({ x: 740, y: 360, width: 440, height: 320 }, WORK_AREA), { x: 720, y: 220, width: 480, height: 600 });
	const small = { x: -1093, y: 0, width: 1093, height: 574 };
	assert.deepEqual(guideBounds({ x: -440, y: 254, width: 440, height: 320 }, small), { x: -480, y: 0, width: 480, height: 574 });
});
