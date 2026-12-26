'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { LANGUAGES, TEXTS, pickLanguage, translate } = require('../i18n.js');

const main = ['main.js', 'guide.js'].map((name) => fs.readFileSync(path.join(__dirname, '..', name), 'utf8')).join('\n');
const blanks = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();

test('both languages have every text, with the same blanks to fill', () => {
	assert.deepEqual(LANGUAGES.map(([code]) => code).sort(), Object.keys(TEXTS).sort());
	assert.deepEqual(Object.keys(TEXTS.en), Object.keys(TEXTS.uk));
	for (const [key, uk] of Object.entries(TEXTS.uk)) {
		assert.ok(uk.trim() && TEXTS.en[key].trim(), key);
		assert.deepEqual(blanks(TEXTS.en[key]), blanks(uk), key);
		if (key !== 'menu.language') assert.doesNotMatch(TEXTS.en[key], /\p{Script=Cyrillic}/u, `${key} is left in Ukrainian`);
	}
});

test('no packaged module but i18n.js has Ukrainian text of its own, and every key main.js and guide.js name exists', () => {
	const root = path.join(__dirname, '..');
	const { files } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).build;
	for (const name of files.filter((file) => file.endsWith('.js') && file !== 'i18n.js')) {
		const code = fs.readFileSync(path.join(root, name), 'utf8').split('\n').filter((line) => !/^\s*(\/\/|\/?\*)/.test(line)).join('\n'); // comments may quote the menu
		assert.doesNotMatch(code, /\p{Script=Cyrillic}/u, `${name}: move the text to i18n.js, in both languages`);
	}
	const keys = [...main.matchAll(/'((?:status|tooltip|menu|topic|update|pairing|notify|report|feedback|guide|testAlert)\.[\w.]+)'/g)].map((match) => match[1]);
	assert.ok(keys.length > 25, 'found the keys');
	for (const key of keys) assert.ok(key in TEXTS.uk, key);
});

test('every state main.js builds a key from has a text', () => {
	const phases = ['idle', 'checking', 'downloading', 'verifying', 'ready', 'refused', 'error', 'unsupported'];
	const keys = [...phases.map((phase) => `update.${phase}`), ...['unpaired', 'connecting', 'connected', 'offline', 'server_error'].map((status) => `status.${status}`), ...['expired', 'unreachable', 'bad_response'].map((reason) => `pairing.${reason}`)];
	for (const key of keys) assert.ok(key in TEXTS.uk, key);
});

test('a choice in the menu wins; otherwise Ukrainian if the system has it among its languages, English if not', () => {
	assert.equal(pickLanguage('en', ['uk-UA']), 'en');
	assert.equal(pickLanguage('uk', ['en-US']), 'uk');
	assert.equal(pickLanguage(null, ['uk-UA', 'en-US']), 'uk');
	assert.equal(pickLanguage(null, ['en-US', 'uk']), 'uk');
	assert.equal(pickLanguage(null, ['en-US', 'de-DE']), 'en');
	assert.equal(pickLanguage(null, []), 'en');
	assert.equal(pickLanguage('fr', ['uk-UA']), 'uk', 'an unknown saved language is the same as none');
});

test('translate fills the blanks and refuses a key it does not have', () => {
	assert.equal(translate('en', 'menu.display', { number: 2, width: 1920, height: 1080 }), 'Display 2 (1920×1080)');
	assert.equal(translate('uk', 'menu.display', { number: 2, width: 1920, height: 1080 }), 'Екран 2 (1920×1080)');
	assert.throws(() => translate('en', 'menu.nope'));
});
