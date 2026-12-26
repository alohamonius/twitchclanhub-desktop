// Gives the Mac app a complete ad-hoc signature (electron-builder's afterPack hook). Without one the
// bundle has only the partial signatures Electron's binaries come with, and macOS says it is "not signed
// at all". Ad-hoc names no developer, so macOS still blocks a downloaded app until the user allows it;
// only a Developer ID certificate and notarization end that.
//
// It runs only while build.mac.identity is null, which tells electron-builder not to sign. To move to a
// Developer ID, remove that line and set build.forceCodeSigning, so a missing certificate fails the build
// instead of shipping an unsigned app: this hook then steps aside and electron-builder signs.
'use strict';
const { execFileSync } = require('node:child_process');
const path = require('node:path');

const codesign = (args) => execFileSync('codesign', args, { stdio: 'inherit' });

/** Signs and checks the packed app; returns its path, or null when there is nothing for it to sign. */
function afterPack({ electronPlatformName, appOutDir, packager }, run = codesign) {
	if (electronPlatformName !== 'darwin' || packager.platformSpecificBuildOptions.identity !== null) return null;
	// The Intel and Apple Silicon halves of a universal app: they are merged first, then this runs on the result.
	if (appOutDir.endsWith('-temp')) return null;
	const bundle = path.join(appOutDir, `${packager.appInfo.productFilename}.app`);
	// No hardened runtime: with no team in the signature it would refuse to load Electron's own framework.
	run(['--force', '--deep', '--sign', '-', bundle]);
	run(['--verify', '--deep', '--strict', '--verbose=2', bundle]);
	return bundle;
}

module.exports = { afterPack };
