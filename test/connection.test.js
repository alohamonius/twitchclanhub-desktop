'use strict';
// Up to v0.6.4 the tray kept saying connected when the server went down after the page had loaded.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createConnection } = require('../connection.js');

function harness() {
	const got = [];
	const asked = [];
	const connection = createConnection({
		ask: () => new Promise((resolve, reject) => asked.push({ resolve, reject })),
		onChange: (kind) => got.push(kind), onSignedOut: () => got.push('signed out'),
	});
	return { connection, got, asked };
}
const settle = () => new Promise((resolve) => setImmediate(resolve));

test('a socket that cannot reconnect shows at once, the server is asked why once, and a reconnect clears it', async () => {
	const { connection, got, asked } = harness();
	connection.reset(true);
	connection.socketOpened();
	assert.deepEqual(got, [], 'nothing changed yet');
	connection.socketFailed(); connection.socketFailed();
	assert.deepEqual(got, ['offline']);
	assert.equal(asked.length, 1, 'one question, not one per retry');
	asked[0].resolve(502); await settle();
	connection.socketOpened();
	assert.deepEqual(got, ['offline', 'server_error', null]);
});

test('the page answers but its socket does not: still no alerts, so still not connected', async () => {
	const { connection, got, asked } = harness();
	connection.reset(true);
	connection.socketFailed();
	asked[0].resolve(200); await settle();
	assert.deepEqual(got, ['offline']);
});

test('the minute check finds a dead network the socket did not notice, and its return', async () => {
	const { connection, got, asked } = harness();
	connection.reset(true);
	void connection.check(); asked[0].reject(new Error('timeout')); await settle();
	void connection.check(); asked[1].resolve(200); await settle();
	assert.deepEqual(got, ['offline', null]);
});

test('404 signs out; a refusal like 403 or 429 to the check alone changes nothing', async () => {
	const { connection, got, asked } = harness();
	connection.reset(true);
	for (const status of [403, 429, 404]) { void connection.check(); asked.at(-1).resolve(status); await settle(); }
	assert.deepEqual(got, ['signed out']);
});

test('a 404 right after the socket dropped, as from a proxy during a restart, does not sign out', async () => {
	const { connection, got, asked } = harness();
	connection.reset(true);
	connection.socketFailed();
	asked[0].resolve(404); await settle();
	connection.socketOpened();
	assert.deepEqual(got, ['offline', null]);
});

test('stale answers and events without a loaded page change nothing', async () => {
	const { connection, got, asked } = harness();
	connection.socketFailed();
	connection.reset(true);
	connection.socketFailed();
	connection.socketOpened();
	asked[0].resolve(502); await settle();
	assert.deepEqual(got, ['offline', null], 'the answer came after the reconnect');
	void connection.check();
	connection.reset(false);
	asked[1].resolve(404); await settle();
	assert.deepEqual(got, ['offline', null], 'the answer was about an ended sign-in');
});
