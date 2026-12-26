// «Запускати з Windows» after an update from 0.6.4 or older. Electron up to 33 wrote the app's path to
// the Windows startup list without quotes; the newer one writes it quoted and takes only its own form
// for "on". The app still started with Windows, but the tray said it did not, and could not turn it off.
'use strict';

/**
 * Rewrites this app's unquoted startup entry in the form `app` (Electron's) recognises, keeping it off if the
 * streamer switched it off in Windows' own list. Returns whether it did.
 *
 * Windows' parsing ends an unquoted path at its first space (C:\Users\Іван Коваль\…), so Electron
 * lists such an entry under that beginning, with the rest as arguments.
 */
function repairStartupEntry({ app, exe }) {
	const { openAtLogin, launchItems = [] } = app.getLoginItemSettings();
	if (openAtLogin) return false;
	const items = exe.includes(' ') ? app.getLoginItemSettings({ path: exe.split(' ')[0] }).launchItems ?? [] : launchItems;
	const old = items.find((item) => item.scope === 'user' && [item.path, ...item.args].join(' ').toLowerCase() === exe.toLowerCase());
	if (!old) return false;
	app.setLoginItemSettings({ openAtLogin: true, path: exe, name: old.name, enabled: old.enabled });
	return true;
}

module.exports = { repairStartupEntry };
