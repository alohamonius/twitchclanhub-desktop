// electron-builder calls this with the Store package's manifest before packing it (build.appxManifestCreated).
// It writes the app's version as X.Y.Z.0; the Store refuses one that starts with 0 (store.js).
'use strict';
const fs = require('node:fs');
const { version } = require('../package.json');
const { storeVersion } = require('../store.js');

/** The manifest with the Store's form of `appVersion` in its Identity. */
function withStoreVersion(manifest, appVersion) {
	const identity = /(<Identity\b[^>]*?\bVersion=")[^"]*(")/;
	if (!identity.test(manifest)) throw new Error('the manifest has no Identity version');
	return manifest.replace(identity, `$1${storeVersion(appVersion)}$2`);
}

function appxManifestCreated(file) { fs.writeFileSync(file, withStoreVersion(fs.readFileSync(file, 'utf8'), version)); }

module.exports = { appxManifestCreated, withStoreVersion };
