'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { repairStartupEntry } = require('../startup.js');

/** Electron 45 over a startup list: an entry is found by its program, which ends at the first space unless quoted. */
function fakeApp(exe, entries) {
	const written = [];
	return { written,
		getLoginItemSettings({ path = exe } = {}) {
			const launchItems = entries.map(({ name, command, enabled = true, scope = 'user' }) => {
				const [program, ...args] = command.startsWith('"') ? [command.slice(1, -1)] : command.split(' ');
				return { name, path: program, args, scope, enabled };
			}).filter((item) => item.path.toLowerCase() === path.toLowerCase());
			return { openAtLogin: entries.some(({ command }) => command === `"${exe}"`), launchItems };
		},
		setLoginItemSettings: (settings) => written.push(settings) };
}
const name = 'electron.app.twitchclanhub-desktop';

test('an unquoted entry of an older version is rewritten, with or without a space in the path', () => {
	for (const exe of ['C:\\Users\\ivan\\app\\twitchclanhub.exe', 'C:\\Users\\Іван Коваль\\app\\twitchclanhub.exe']) {
		const app = fakeApp(exe, [{ name, command: exe }]);
		assert.equal(repairStartupEntry({ app, exe }), true);
		assert.deepEqual(app.written, [{ openAtLogin: true, path: exe, name, enabled: true }]);
	}
});

test('an entry switched off in Windows stays off', () => {
	const exe = 'C:\\app\\twitchclanhub.exe';
	const app = fakeApp(exe, [{ name, command: exe, enabled: false }]);
	repairStartupEntry({ app, exe });
	assert.equal(app.written[0].enabled, false);
});

test('nothing is written when the entry is fine, missing, or another program\'s', () => {
	const exe = 'C:\\Users\\Іван Коваль\\app\\twitchclanhub.exe';
	for (const entries of [[{ name, command: `"${exe}"` }], [], [{ name: 'other', command: 'C:\\Users\\Іван Коваль\\other.exe' }], [{ name, command: exe, scope: 'machine' }]]) {
		const app = fakeApp(exe, entries);
		assert.equal(repairStartupEntry({ app, exe }), false);
		assert.deepEqual(app.written, []);
	}
});
