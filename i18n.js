// Every text the streamer sees, in Ukrainian and English, and which of the two to use. Pure (no
// Electron), so it is tested on its own. The log and the support text stay in English in both: they
// are for us. Texts inside the overlay come from the server's page, not from here.
'use strict';

const LANGUAGES = [['uk', 'Українська'], ['en', 'English']]; // each named in itself, so it can be found from the other

const TEXTS = {
	uk: {
		'status.unpaired': 'Не підключено до каналу',
		'status.connecting': 'Підключення…',
		'status.connected': 'Підключено',
		'status.offline': 'Немає зв’язку, пробую ще',
		'status.server_error': 'Сервер відповідає з помилкою, пробую ще',
		'status.pairing': 'Чекаю на підтвердження в панелі…',
		'tooltip.pairing': 'підключення',

		'menu.disconnect': 'Відключити від каналу',
		'menu.connect': 'Підключити до каналу',
		'menu.cancelPairing': 'Скасувати підключення',
		'menu.testAlert': 'Показати тестовий алерт',
		'menu.mute': 'Вимкнути звук',
		'menu.topics': 'Що показувати на моєму екрані',
		'menu.monitor': 'Монітор',
		'menu.display': 'Екран {number} ({width}×{height})',
		'menu.openAtLogin.mac': 'Запускати при вході в систему',
		'menu.openAtLogin.windows': 'Запускати з Windows',
		'menu.openAtLogin.store': 'Запускати з Windows…',
		'menu.language': 'Мова (Language)',
		'menu.language.auto': 'Як у системі',
		'menu.support': 'Підтримка',
		'menu.guide': 'Перші кроки',
		'menu.clearCache': 'Очистити кеш',
		'menu.copyLogs': 'Скопіювати логи',
		'menu.openLogs': 'Відкрити папку з логами',
		'menu.feedback': 'Написати нам…',
		'menu.contentRules': 'Правила щодо контенту',
		'menu.reportContent': 'Поскаржитися на контент…',
		'menu.dashboard': 'Відкрити панель',
		'menu.quit': 'Вийти',

		'topic.donation': 'Донати',
		'topic.follow': 'Фоловери й підписки',
		'topic.raid': 'Рейди',
		'topic.shoutout': 'Шатаути',
		'topic.alerts': 'Меми й звуки від глядачів',

		'update.unsupported': 'Версія {current} · завантажити нову',
		'update.store': 'Версія {current} · оновлює Microsoft Store',
		'update.checking': 'Версія {current} · перевіряю оновлення…',
		'update.downloading': 'Версія {current} · завантажую {version} {percent}%',
		'update.verifying': 'Версія {current} · перевіряю підпис {version}…',
		'update.ready': 'Перезапустити й оновити до {version}',
		'update.refused': 'Версія {current} · {version} не пройшла перевірку підпису, ще раз',
		'update.error': 'Версія {current} · оновлення не вдалось, ще раз',
		'update.idle': 'Версія {current} · перевірити оновлення',

		'pairing.title': 'Підключення до каналу',
		'pairing.heading': 'Ваш код підключення',
		'pairing.hint': 'Введіть його в панелі twitchclanhub у картці «Програма». Код діє 10 хвилин.',
		'pairing.open': 'Відкрити панель',
		'pairing.expired': 'Код застарів. Спробуйте підключитися ще раз.',
		'pairing.unreachable': 'Немає зв’язку з twitchclanhub.',
		'pairing.bad_response': 'Сервер відповів несподівано. Спробуйте пізніше.',
		'pairing.failed': 'Не вдалося підключитися.',

		'guide.title': 'Перші кроки',
		'guide.tray': 'Програма живе в треї',
		'guide.tray.windows': 'Її значок біля годинника, інколи під стрілкою ^. Усі налаштування там: клацніть правою кнопкою.',
		'guide.tray.mac': 'Її значок у рядку меню вгорі екрана. Усі налаштування там: клацніть на нього.',
		'guide.monitor': 'Оберіть монітор, на якому граєте',
		'guide.test': 'Перевірте, що алерт видно й чути',
		'guide.test.text': 'Зразок з’явиться на моніторі, де ви граєте. Глядачі його не побачать.',
		'guide.game': 'Грайте у вікні без рамки',
		'guide.game.windows': 'У налаштуваннях гри оберіть режим borderless. У звичайному повноекранному режимі Windows може сховати алерти.',
		'guide.game.mac': 'Або на повний екран: на Mac алерти видно і так, і так.',
		'guide.obs': 'Глядачам алерти показує OBS',
		'guide.obs.text': 'Ця програма показує їх лише вам. OBS налаштовується окремо.',
		'guide.again': 'Відкрити знову: у треї «Підтримка» → «Перші кроки».',
		'guide.close': 'Зрозуміло',

		'notify.connected': 'Підключено. Ефекти з’являться поверх гри. Перевірити можна в треї: «Показати тестовий алерт».',
		'notify.connectedGuide': 'Підключено. Що далі, показує вікно «Перші кроки».',
		'notify.signedOut': 'Програму відключено від каналу. Підключіть її знову в треї.',
		'notify.updateReady': 'Нова версія {version} завантажена й перевірена. Щоб оновити, оберіть у треї «Перезапустити й оновити».',
		'notify.cacheCleared': 'Кеш очищено. Підключення до каналу збережено.',
		'notify.cacheFailed': 'Не вдалося очистити кеш.',
		'notify.testAlertFailed': 'Не вдалося показати тестовий алерт. Спробуйте ще раз за кілька секунд.',
		'notify.logsCopied': 'Логи скопійовано. Вставте їх у повідомлення в підтримку.',
		'notify.reportFailed': 'Не вдалося відкрити пошту. Напишіть на {address}.',

		'report.subject': 'Скарга на контент',
		'report.body': 'Канал:\nЩо показали (мем, звук, текст):\nКоли:\nХто надіслав, якщо відомо:\nЩо не так:\n',

		'feedback.subject': 'Відгук про програму',
		'feedback.body': '\n\n\nВерсія програми: {version}\nСистема: {system}\n',

		'testAlert.title': 'Тестовий алерт',
		'testAlert.body': 'Програма показує алерти на цьому екрані. Вигляд справжніх алертів задає ваш канал.',
	},
	en: {
		'status.unpaired': 'Not connected to a channel',
		'status.connecting': 'Connecting…',
		'status.connected': 'Connected',
		'status.offline': 'No connection, retrying',
		'status.server_error': 'The server is answering with an error, retrying',
		'status.pairing': 'Waiting for approval in the dashboard…',
		'tooltip.pairing': 'connecting',

		'menu.disconnect': 'Disconnect from channel',
		'menu.connect': 'Connect to channel',
		'menu.cancelPairing': 'Cancel connecting',
		'menu.testAlert': 'Show test alert',
		'menu.mute': 'Mute sound',
		'menu.topics': 'What to show on my screen',
		'menu.monitor': 'Monitor',
		'menu.display': 'Display {number} ({width}×{height})',
		'menu.openAtLogin.mac': 'Open at login',
		'menu.openAtLogin.windows': 'Start with Windows',
		'menu.openAtLogin.store': 'Start with Windows…',
		'menu.language': 'Language (Мова)',
		'menu.language.auto': 'Same as system',
		'menu.support': 'Support',
		'menu.guide': 'Getting started',
		'menu.clearCache': 'Clear cache',
		'menu.copyLogs': 'Copy logs',
		'menu.openLogs': 'Open log folder',
		'menu.feedback': 'Send feedback…',
		'menu.contentRules': 'Content rules',
		'menu.reportContent': 'Report content…',
		'menu.dashboard': 'Open dashboard',
		'menu.quit': 'Quit',

		'topic.donation': 'Donations',
		'topic.follow': 'Followers and subscriptions',
		'topic.raid': 'Raids',
		'topic.shoutout': 'Shoutouts',
		'topic.alerts': 'Memes and sounds from viewers',

		'update.unsupported': 'Version {current} · download the latest',
		'update.store': 'Version {current} · updated by Microsoft Store',
		'update.checking': 'Version {current} · checking for updates…',
		'update.downloading': 'Version {current} · downloading {version} {percent}%',
		'update.verifying': 'Version {current} · checking the signature of {version}…',
		'update.ready': 'Restart and update to {version}',
		'update.refused': 'Version {current} · {version} failed the signature check, try again',
		'update.error': 'Version {current} · update failed, try again',
		'update.idle': 'Version {current} · check for updates',

		'pairing.title': 'Connect to channel',
		'pairing.heading': 'Your connection code',
		'pairing.hint': 'Enter it in your twitchclanhub dashboard, in the desktop app card. The code is valid for 10 minutes.',
		'pairing.open': 'Open dashboard',
		'pairing.expired': 'The code has expired. Try connecting again.',
		'pairing.unreachable': 'Can’t reach twitchclanhub.',
		'pairing.bad_response': 'The server gave an unexpected answer. Try again later.',
		'pairing.failed': 'Couldn’t connect.',

		'guide.title': 'Getting started',
		'guide.tray': 'The app lives in the tray',
		'guide.tray.windows': 'Its icon is near the clock, sometimes behind the ^ arrow. All the settings are there: right-click it.',
		'guide.tray.mac': 'Its icon is in the menu bar at the top of the screen. All the settings are there: click it.',
		'guide.monitor': 'Choose the monitor you play on',
		'guide.test': 'Check that you can see and hear an alert',
		'guide.test.text': 'A sample appears on the monitor you play on. Your viewers won’t see it.',
		'guide.game': 'Play in borderless mode',
		'guide.game.windows': 'Choose borderless windowed in the game’s settings. In regular fullscreen, Windows can hide the alerts.',
		'guide.game.mac': 'Or in fullscreen: on a Mac you see the alerts either way.',
		'guide.obs': 'Your viewers see alerts through OBS',
		'guide.obs.text': 'This app shows them only to you. OBS is set up separately.',
		'guide.again': 'To open this again: “Support” → “Getting started” in the tray.',
		'guide.close': 'Got it',

		'notify.connected': 'Connected. Effects will appear over your game. To check, choose “Show test alert” in the tray.',
		'notify.connectedGuide': 'Connected. The “Getting started” window shows what to do next.',
		'notify.signedOut': 'The app was disconnected from the channel. Connect it again from the tray.',
		'notify.updateReady': 'Version {version} is downloaded and verified. To update, choose “Restart and update” in the tray.',
		'notify.cacheCleared': 'Cache cleared. You are still connected to the channel.',
		'notify.cacheFailed': 'Couldn’t clear the cache.',
		'notify.testAlertFailed': 'Couldn’t show the test alert. Try again in a few seconds.',
		'notify.logsCopied': 'Logs copied. Paste them into your message to support.',
		'notify.reportFailed': 'Couldn’t open your email app. Write to {address}.',

		'report.subject': 'Content report',
		'report.body': 'Channel:\nWhat was shown (meme, sound, text):\nWhen:\nWho sent it, if you know:\nWhat is wrong:\n',

		'feedback.subject': 'App feedback',
		'feedback.body': '\n\n\nApp version: {version}\nSystem: {system}\n',

		'testAlert.title': 'Test alert',
		'testAlert.body': 'The app shows alerts on this screen. Your channel sets how the real ones look.',
	},
};

/**
 * The language to show. `chosen` is the one picked in the menu ('uk', 'en'), anything else means "same as
 * system". The system counts as Ukrainian when Ukrainian is anywhere among its preferred languages, not
 * only first: many streamers here run an English Windows with Ukrainian added.
 */
function pickLanguage(chosen, systemLanguages = []) {
	if (LANGUAGES.some(([code]) => code === chosen)) return chosen;
	return systemLanguages.some((tag) => /^uk([-_]|$)/i.test(tag)) ? 'uk' : 'en';
}

/** The text for `key`, with each {name} filled from `values`. */
function translate(language, key, values = {}) {
	const text = TEXTS[language][key];
	if (text === undefined) throw new Error(`no ${language} text for ${key}`);
	return text.replace(/\{(\w+)\}/g, (_match, name) => String(values[name] ?? ''));
}

module.exports = { LANGUAGES, TEXTS, pickLanguage, translate };
