'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createNotice, noticeBounds, noticePage } = require('../notice.js');

function fakes() {
	const windows = [];
	const timers = [];
	const notice = createNotice({
		workArea: () => ({ x: 0, y: 33, width: 1512, height: 949 }),
		createWindow: (options) => {
			const window = {
				options, destroyed: false, shown: false, ready: null, url: null, clicksPass: false,
				isDestroyed() { return this.destroyed; }, destroy() { this.destroyed = true; }, setAlwaysOnTop() {}, setVisibleOnAllWorkspaces() {},
				setIgnoreMouseEvents(on) { this.clicksPass = on; }, once(_event, run) { this.ready = run; }, showInactive() { this.shown = true; },
				loadURL(url) { this.url = url; return Promise.resolve(); },
			};
			windows.push(window);
			return window;
		},
		setTimer: (run) => { timers.push(run); return timers.length; }, clearTimer: () => {},
	});
	return { notice, windows, timers };
}

test('a notice shows below the menu bar without focus or clicks, then closes', () => {
	const { notice, windows, timers } = fakes();
	notice.show('Connected');
	const [window] = windows;
	assert.deepEqual([window.options.x + window.options.width, window.options.y], [1500, 45]);
	assert.equal(window.options.focusable, false);
	assert.equal(window.clicksPass, true);
	window.ready();
	assert.equal(window.shown, true);
	timers[0]();
	assert.equal(window.destroyed, true);
});

test('a new notice replaces the one on screen, and one closed before it was ready is not shown', () => {
	const { notice, windows } = fakes();
	notice.show('one');
	notice.show('two');
	assert.deepEqual(windows.map((window) => window.destroyed), [true, false]);
	windows[0].ready();
	assert.equal(windows[0].shown, false);
});

test('it sits on the display it is given, and the text is escaped', () => {
	assert.equal(noticeBounds({ x: -1920, y: 0, width: 1920, height: 1080 }).x, -372);
	const page = decodeURIComponent(noticePage('<img src=x> & "y"'));
	assert.ok(page.includes('&lt;img src=x&gt; &amp; &quot;y&quot;'));
	assert.ok(!page.includes('<img'));
});
