'use strict';
// Up to v0.6.4 any answer but 404 counted as connected: a 502 page stayed over the game until a restart.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createPageLoad } = require('../page-load.js');

function harness() {
	const got = [];
	const page = createPageLoad({
		onLoaded: () => got.push('loaded'), onSignedOut: () => got.push('signed out'),
		onFailed: (kind) => got.push(kind), hide: () => got.push('hidden'),
	});
	/** The events Electron 33 sends for an answer with this status: a refused one ends in did-fail-load -20. */
	const answer = (statusCode) => {
		let cancel;
		page.onHeaders({ resourceType: 'mainFrame', statusCode }, (reply) => { cancel = reply.cancel; });
		if (cancel) page.onFail(-20, 'ERR_BLOCKED_BY_CLIENT', true); else page.onNavigate(statusCode);
		return cancel;
	};
	return { page, got, answer };
}

test('an error page is refused before it is drawn and reported as a server error', () => {
	for (const status of [400, 403, 429, 500, 502, 503, 504]) {
		const { got, answer } = harness();
		assert.equal(answer(status), true, `HTTP ${status} is refused`);
		assert.deepEqual(got, ['server_error']);
	}
});

test('a good page passes, also after an error; 404 means signed out', () => {
	const { got, answer } = harness();
	answer(502);
	assert.equal(answer(200), false);
	assert.equal(answer(404), true);
	assert.deepEqual(got, ['server_error', 'loaded', 'signed out']);
});

test('no answer is offline, even right after a server error; a cut-short load and a subframe are nothing', () => {
	const { page, got, answer } = harness();
	answer(502);
	page.onFail(-106, 'ERR_INTERNET_DISCONNECTED', true);
	page.onFail(-3, 'ERR_ABORTED', true);
	page.onFail(-105, 'ERR_NAME_NOT_RESOLVED', false);
	assert.deepEqual(got, ['server_error', 'offline']);
});

test('only the page itself is refused: a missing image or sound of an effect is left alone', () => {
	const { page } = harness();
	for (const resourceType of ['image', 'media', 'xhr', 'subFrame']) page.onHeaders({ resourceType, statusCode: 502 }, (reply) => assert.equal(reply.cancel, false, resourceType));
});

test('an error page that got past the headers is hidden and retried', () => {
	const { page, got } = harness();
	page.onNavigate(502);
	assert.deepEqual(got, ['hidden', 'server_error']);
});
