// The Microsoft Store build (npm run dist:store). Windows runs it with a package identity, and three
// things differ from the installer: the Store updates it, Windows' own Settings decide whether it
// starts at sign-in, and what it writes under %APPDATA% really lands in the package's own folder.
'use strict';
const path = require('node:path').win32;

/** Opens the Store on its updates page, and Windows' list of apps that start at sign-in. */
const STORE_UPDATES = 'ms-windows-store://downloadsandupdates';
const STARTUP_SETTINGS = 'ms-settings:startupapps';

/**
 * The Store takes no version that starts with 0 and keeps the fourth number for itself. The first is
 * raised by one for every version, not only for 0.x, so 1.0.0 (2.0.0.0) still comes after 0.9.0 (1.9.0.0).
 */
function storeVersion(version) {
	const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
	if (!match) throw new Error(`the Store takes only X.Y.Z versions, not ${version}`);
	return `${Number(match[1]) + 1}.${match[2]}.${match[3]}.0`;
}

/**
 * Where Explorer finds `dir`, a folder under %APPDATA% as the packaged app sees it. The package's
 * family name is its folder's name without the version and architecture:
 * C:\Program Files\WindowsApps\<name>_<version>_<arch>__<publisher id>\app\twitchclanhub.exe.
 * Null when the paths are not a package's.
 */
function packagedPath({ dir, execPath, appData, localAppData }) {
	const parts = execPath.split('\\').map((part) => /^([^_]+)_[\d.]+_[^_]*_[^_]*_([a-z0-9]+)$/i.exec(part)).find(Boolean);
	const relative = path.relative(appData, dir);
	if (!parts || !localAppData || relative.startsWith('..') || path.isAbsolute(relative)) return null;
	return path.join(localAppData, 'Packages', `${parts[1]}_${parts[2]}`, 'LocalCache', 'Roaming', relative);
}

module.exports = { STARTUP_SETTINGS, STORE_UPDATES, packagedPath, storeVersion };
