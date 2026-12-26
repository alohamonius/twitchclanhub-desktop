// «Показати тестовий алерт»: a sample card the app itself draws in the overlay window, over the channel's
// page. It proves the window: the right monitor, above the game, sound on. It does not travel through
// twitchclanhub.com, so it says nothing about the server sending alerts, and it is not styled like them.
//
// It runs in an isolated world of the page (its own globals, the same DOM), inside a closed shadow
// root, so neither the page's scripts and styles nor the card can disturb each other. Styles are set
// through the CSSOM, which a Content-Security-Policy on the page does not block.
'use strict';

const TEST_ALERT_MS = 6_000;
const TEST_ALERT_WORLD = 1001; // any id but 0 (the page) and 999 (Electron's own contextIsolation world)
const TEXT = { title: 'Тестовий алерт', body: 'Програма показує алерти на цьому екрані. Вигляд справжніх алертів задає ваш канал.' };

/** Runs in the page, so it may use nothing from this file but its arguments. */
function drawTestAlert({ title, body, ms }) {
	const ID = 'tch-desktop-test-alert';
	document.getElementById(ID)?.remove(); // a second click starts over instead of stacking cards
	const host = document.createElement('div');
	host.id = ID;
	host.style.cssText = 'all:initial;position:fixed;top:12%;left:0;right:0;display:flex;justify-content:center;pointer-events:none;z-index:2147483647';
	const card = document.createElement('div');
	card.style.cssText = 'box-sizing:border-box;max-width:min(520px,90vw);padding:20px 28px;border-radius:14px;border:2px solid #ec5c32;background:#0e0e10;color:#efeff1;text-align:center;font:16px/1.45 system-ui,sans-serif';
	const heading = document.createElement('div');
	heading.style.cssText = 'font-size:26px;font-weight:700;color:#ec5c32;margin-bottom:6px';
	heading.textContent = title;
	const text = document.createElement('div');
	text.textContent = body;
	card.append(heading, text);
	host.attachShadow({ mode: 'closed' }).append(card);
	document.documentElement.append(host);
	card.animate([{ opacity: 0, transform: 'translateY(-24px)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'ease-out' });
	setTimeout(() => host.remove(), ms);
	// Two soft notes. The tray's «Вимкнути звук» mutes the whole window, this included.
	try {
		const audio = new AudioContext();
		[660, 880].forEach((frequency, i) => {
			const at = audio.currentTime + i * 0.18;
			const tone = audio.createOscillator();
			const volume = audio.createGain();
			tone.frequency.value = frequency;
			volume.gain.setValueAtTime(0.15, at);
			volume.gain.exponentialRampToValueAtTime(0.001, at + 0.5);
			tone.connect(volume).connect(audio.destination);
			tone.start(at);
			tone.stop(at + 0.5);
		});
		setTimeout(() => audio.close(), 1_500);
	} catch { /* no audio device: the card is still shown */ }
	return true;
}

/** Shows the card in this window (a BrowserWindow). Resolves true once it is drawn, false when it could not be. */
async function showTestAlert(window, { log = () => {} } = {}) {
	if (!window) return false;
	try {
		const code = `(${drawTestAlert})(${JSON.stringify({ ...TEXT, ms: TEST_ALERT_MS })})`;
		return (await window.webContents.executeJavaScriptInIsolatedWorld(TEST_ALERT_WORLD, [{ code }])) === true;
	} catch (error) {
		log(`test alert failed: ${error?.message ?? error}`);
		return false;
	}
}

module.exports = { showTestAlert, TEST_ALERT_MS, TEST_ALERT_WORLD };
