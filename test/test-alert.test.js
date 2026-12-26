'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { test } = require('node:test');
const { showTestAlert, TEST_ALERT_MS, TEST_ALERT_WORLD } = require('../test-alert.js');

const TEXT = { title: 'Test alert', body: 'It works.' };

/** Just enough of a page: elements with ids, a shadow root, and timers fired by hand. */
function fakePage() {
	const attached = [];
	const timers = [];
	const element = () => ({
		style: {}, children: [],
		append(...nodes) { this.children.push(...nodes); },
		attachShadow() { return this; },
		animate() {},
		remove() { attached.splice(attached.indexOf(this), 1); },
	});
	const document = { createElement: element, getElementById: (id) => attached.find((e) => e.id === id) ?? null, documentElement: { append: (e) => attached.push(e) } };
	const context = vm.createContext({ document, setTimeout: (fn, ms) => timers.push({ fn, ms }) }); // no AudioContext: as on a PC with no sound
	const window = { webContents: { executeJavaScriptInIsolatedWorld: async (world, [{ code }]) => { assert.equal(world, TEST_ALERT_WORLD); return vm.runInContext(code, context); } } };
	return { attached, timers, window };
}

test('the sample alert is drawn by code that stands alone in the page, and goes away by itself', async () => {
	const { attached, timers, window } = fakePage();
	assert.equal(await showTestAlert(window, TEXT), true);
	assert.equal(attached.length, 1);
	const [heading, body] = attached[0].children[0].children;
	assert.equal(heading.textContent, TEXT.title);
	assert.equal(body.textContent, TEXT.body);
	const end = timers.find((t) => t.ms === TEST_ALERT_MS);
	end.fn();
	assert.equal(attached.length, 0);
});

test('a second click replaces the card, it does not stack another', async () => {
	const { attached, window } = fakePage();
	await showTestAlert(window, TEXT);
	const first = attached[0];
	await showTestAlert(window, TEXT);
	assert.equal(attached.length, 1);
	assert.notEqual(attached[0], first);
});

test('no window, or a page that refuses the code: false and a log line, never a throw', async () => {
	assert.equal(await showTestAlert(null, TEXT), false);
	const lines = [];
	const window = { webContents: { executeJavaScriptInIsolatedWorld: async () => { throw new Error('gone'); } } };
	assert.equal(await showTestAlert(window, { ...TEXT, log: (line) => lines.push(line) }), false);
	assert.deepEqual(lines, ['test alert failed: gone']);
});
