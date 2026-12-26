'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { withStoreName, withStoreVersion } = require('../scripts/store-manifest.js');
const { packagedPath, storeVersion } = require('../store.js');

const root = path.join(__dirname, '..');
const { build, version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

test('a Store version never starts with 0, ends in 0 and keeps the order of releases', () => {
	const versions = ['0.6.4', '0.7.0', '0.12.1', '1.0.0', '1.0.1'].map(storeVersion);
	assert.deepEqual(versions, ['1.6.4.0', '1.7.0.0', '1.12.1.0', '2.0.0.0', '2.0.1.0']);
	assert.throws(() => storeVersion('0.7.0-beta.1'));
	assert.doesNotThrow(() => storeVersion(version));
});

test('only the Identity version changes in the manifest', () => {
	const manifest = '<?xml version="1.0"?>\n<Identity Name="a"\n    Publisher=\'CN=b\'\n    Version="0.6.4.0" />\n<TargetDeviceFamily MinVersion="10.0.17763.0" />';
	assert.equal(withStoreVersion(manifest, '0.6.4'), manifest.replace('0.6.4.0', '1.6.4.0'));
	assert.throws(() => withStoreVersion('<Package />', '0.6.4'));
});

test('the startup entry carries the Store name from the manifest', () => {
	const startup = fs.readFileSync(path.join(root, build.appx.customExtensionsPath), 'utf8');
	const manifest = withStoreName(`<DisplayName>Clan &amp; Hub</DisplayName>${startup}`);
	assert.ok(manifest.includes('DisplayName="Clan &amp; Hub"'));
	assert.ok(!manifest.includes('STORE_NAME'));
	assert.throws(() => withStoreName(startup));
});

test('the log folder is found where Windows really keeps it', () => {
	const appData = 'C:\\Users\\me\\AppData\\Roaming';
	const localAppData = 'C:\\Users\\me\\AppData\\Local';
	const dir = `${appData}\\twitchclanhub-desktop\\logs`;
	const execPath = 'C:\\Program Files\\WindowsApps\\12345Me.twitchclanhub_1.6.4.0_x64__abc123def456g\\app\\twitchclanhub.exe';
	assert.equal(packagedPath({ dir, execPath, appData, localAppData }), `${localAppData}\\Packages\\12345Me.twitchclanhub_abc123def456g\\LocalCache\\Roaming\\twitchclanhub-desktop\\logs`);
	assert.equal(packagedPath({ dir, execPath: 'C:\\Users\\me\\AppData\\Local\\Programs\\twitchclanhub\\twitchclanhub.exe', appData, localAppData }), null);
	assert.equal(packagedPath({ dir: 'D:\\logs', execPath, appData, localAppData }), null);
});

test('the Store package starts the app that is built, off until the streamer turns it on', () => {
	const startup = fs.readFileSync(path.join(root, build.appx.customExtensionsPath), 'utf8');
	assert.ok(startup.includes(`Executable="app\\${build.productName}.exe"`));
	assert.ok(startup.includes('Enabled="false"'));
	for (const [name, width, height] of [['StoreLogo', 50, 50], ['Square44x44Logo', 44, 44], ['Square150x150Logo', 150, 150], ['Wide310x150Logo', 310, 150]]) {
		const png = fs.readFileSync(path.join(root, 'build', 'appx', `${name}.png`));
		assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [width, height], name);
	}
});
