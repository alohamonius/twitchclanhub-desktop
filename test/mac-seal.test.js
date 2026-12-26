'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { afterPack } = require('../scripts/mac-seal.js');

const { build } = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
const context = (over = {}) => ({ electronPlatformName: 'darwin', appOutDir: '/dist/mac-universal', packager: { appInfo: { productFilename: 'app' }, platformSpecificBuildOptions: { identity: null } }, ...over });
function calls(over) { const seen = []; afterPack(context(over), (args) => seen.push(args)); return seen; }

test('the finished Mac app is signed whole, then checked', () => {
	const bundle = path.join('/dist/mac-universal', 'app.app');
	const [sign, verify, ...rest] = calls();
	assert.deepEqual(sign, ['--force', '--deep', '--sign', '-', bundle]);
	assert.ok(verify.includes('--verify') && verify.includes('--strict') && verify.at(-1) === bundle);
	assert.equal(rest.length, 0);
	assert.throws(() => afterPack(context(), () => { throw new Error('codesign failed'); }), /codesign failed/);
});

test('it leaves alone Windows, the halves of a universal app, and a build with a real certificate', () => {
	assert.deepEqual(calls({ electronPlatformName: 'win32' }), []);
	assert.deepEqual(calls({ appOutDir: '/dist/mac-universal-arm64-temp' }), []);
	for (const options of [{}, { identity: 'Some Name (TEAMID1234)' }]) assert.deepEqual(calls({ packager: { appInfo: { productFilename: 'app' }, platformSpecificBuildOptions: options } }), []);
});

test('the build calls it, and never ships a Mac app with neither signature', () => {
	assert.equal(path.join(__dirname, '..', build.afterPack), path.join(__dirname, '..', 'scripts', 'mac-seal.js'));
	assert.ok(build.mac.identity === null || build.forceCodeSigning === true, 'a Developer ID build must fail without its certificate');
});
