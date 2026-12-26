# twitchclanhub desktop

[English](#english)

Міні-програма в треї для Windows і macOS: показує алерти й ефекти вашого каналу поверх гри, на вашому екрані.
Працює разом з OBS (він показує ефекти глядачам), а не замість нього.

- Завантажити: [Releases](../../releases/latest): `twitchclanhub-setup.exe` (Windows) або `twitchclanhub-mac.dmg` (macOS, Apple Silicon і Intel).
- Це окремі програми-інсталятори, без магазинів. Збірки поки без сертифіката, якому довіряють Windows і macOS (оновлення для Windows підписані нашим власним ключем, див. «Оновлення»), тому перший запуск треба дозволити вручну:
    - Windows покаже «невідомий видавець»: Докладніше → Все одно запустити. Якщо у Windows 11 увімкнено Smart App Control, він може заблокувати інсталятор повністю.
    - macOS заблокує завантажену програму. Спробуйте її відкрити, потім протягом години зайдіть у «Системні параметри» → «Приватність і безпека». Якщо там є кнопка «Все одно відкрити», натисніть її та введіть пароль від Mac. Якщо кнопки немає або програма все одно не відкривається, напишіть нам на hello@twitchclanhub.com, що саме показує macOS.
- Підключення: у треї «Підключити до каналу», програма покаже код. Введіть його в панелі twitchclanhub у картці «Програма». Ключа OBS програма не бачить: вона отримує власний токен, який видно в панелі й який можна вимкнути там же («Вийти»).
- Перші кроки: після першого підключення вікно з кодом показує коротку підказку: де програма, вибір монітора, тестовий алерт, режим гри й OBS. Відкрити її знову: у треї «Підтримка» → «Перші кроки».
- Перевірка: у треї «Показати тестовий алерт» показує зразок зі звуком на обраному моніторі. Його малює сама програма, тож він перевіряє вікно поверх гри, а не доставку алертів із сервера.
- Оновлення: на Windows програма сама перевіряє нову версію (при старті й кожні 6 годин) і докачує її, але ставить лише тоді, коли ви оберете в треї «Перезапустити й оновити». Перед цим вона перевіряє наш підпис на завантаженому файлі: версію без підпису або з чужим підписом програма не встановить, навіть якщо хтось підмінить її на GitHub. На macOS поки вручну (автооновлення потребує підпису Apple): пункт у треї веде на сторінку релізів.
- Мова: українська або англійська, за мовами системи. Змінити вручну: у треї «Мова (Language)».
- Підтримка (меню в треї → «Підтримка»): «Перші кроки», «Написати нам…» (лист на hello@twitchclanhub.com із версією програми й системи, який надсилаєте ви), «Очистити кеш» (підключення до каналу лишається), «Скопіювати логи» (версія, система, стан і останні рядки журналу в буфер, без токена й ключів), «Відкрити папку з логами», «Правила щодо контенту» (умови на сайті) і «Поскаржитися на контент…» (лист на hello@twitchclanhub.com, який надсилаєте ви).
- Гра має бути у віконному режимі без рамки (borderless). У повноекранному (exclusive) Windows ховає будь-який оверлей. На macOS вікно лежить поверх повноекранних програм.
- Потрібна Windows 10 або новіша чи macOS 13 (Ventura) або новіша.

Це оболонка: вікно відкриває сторінку `/screen` вашого каналу. Логіки ефектів тут немає (лише зразок для перевірки, `test-alert.js`). Токен зберігається в сховищі ОС (DPAPI на Windows) і передається лише заголовком Authorization, ніколи в адресі.

```
npm install && npm start      # запуск
npm test                      # тести
npm run dist:win              # інсталятор Windows (на Windows)
npm run dist:store            # пакет для Microsoft Store (на Windows)
npm run dist:mac              # універсальний DMG (на macOS)
npm run icons                 # іконки в assets/ з assets/icon.svg (логотип сайту)
```

## Випуск версії

Ключ підпису живе лише в Keychain засновника на Mac, не на GitHub і не в CI. Його публічна половина вшита в `signature.js`.

1. Підняти `version` у `package.json`, написати для стримерів `release-notes/vX.Y.Z.md` (українською й англійською), змерджити в `main`, запушити тег `vX.Y.Z`.
2. CI (`release.yml`) збирає інсталятори в **чернетку** релізу. Її не бачать ні програми, ні посилання на сайті.
3. На Mac, у Terminal: `git pull` на `main`, потім `npm run sign-release -- vX.Y.Z`. Скрипт перевіряє, що тег стоїть на коміті з `main`, файли завантажив CI, а хеш збігається з `latest.yml`. Потім підписує інсталятор (macOS попросить пароль: «Allow», не «Always Allow»), додає `twitchclanhub-setup.exe.sig`, публікує реліз із текстом із `release-notes` і перевіряє підпис за публічним посиланням, як це зробить програма. `--dry-run` лише підписує в тимчасову папку.

Ключ створено один раз командою `npm run release-key`. Його копія має лежати в менеджері паролів (Keychain Access, «twitchclanhub-desktop release key», Show password). Без ключа встановлені програми більше не оновляться самі, лише перевстановленням із сайту. Заміна ключа: новий ключ і старий разом у `RELEASE_KEYS`, один реліз підписаний старим, далі лише новий.

### Microsoft Store

Та сама програма, окремий пакет. Його підписує Microsoft, тому Windows не показує попередження, а оновлення ставить Store.

1. Один раз: у Partner Center відкрити «View app identity details» і перенести значення в `build.appx` у `package.json`: `identityName` (Package/Identity/Name), `publisher` (Package/Identity/Publisher), `publisherDisplayName` (PublisherDisplayName), а також `displayName` (назва, зарезервована в Store). Зараз там заглушки, і Store такий пакет не прийме.
2. На кожен тег `store.yml` збирає пакет, пробує його встановити й запустити та лишає файл `twitchclanhub-store.appx` в артефактах запуску (`microsoft-store`).
3. Завантажити цей файл у Partner Center як нову подачу. На GitHub-реліз він не йде, і `sign-release` його не стосується.

Store не приймає версій, що починаються з 0, тому перше число там на одиницю більше: 0.6.4 у Store це 1.6.4.

## English

A small tray app for Windows and macOS that shows your channel's alerts and effects over your game, on your own screen.
It works alongside OBS (which shows the effects to your viewers), not instead of it.

- Download: [Releases](../../releases/latest): `twitchclanhub-setup.exe` (Windows) or `twitchclanhub-mac.dmg` (macOS, Apple Silicon and Intel).
- These are standalone installers, not from a store. The builds don't have a certificate that Windows and macOS trust yet (updates for Windows are signed with our own key, see “Updates”), so you have to allow the first launch by hand:
    - Windows will warn about an unknown publisher: More info → Run anyway. If Smart App Control is on in Windows 11, it may block the installer completely.
    - macOS will block the downloaded app. Try to open it, then within an hour go to System Settings → Privacy & Security. If there is an “Open Anyway” button, click it and enter your Mac password. If there is no button, or the app still doesn't open, write to us at hello@twitchclanhub.com and tell us what macOS shows.
- Connecting: choose “Connect to channel” in the tray and the app shows a code. Enter it in your twitchclanhub dashboard, in the desktop app card. The app never sees your OBS key: it gets a token of its own, which you can see and turn off in the dashboard.
- First steps: after the first connection the window with the code turns into a short guide: where the app is, choosing the monitor, a test alert, the game's mode and OBS. To open it again, choose “Support” → “Getting started” in the tray.
- Checking: “Show test alert” in the tray shows a sample with sound on the chosen monitor. The app draws it itself, so it checks the window over the game, not whether alerts arrive from the server.
- Language: English or Ukrainian, following your system's languages. To change it by hand, use “Language (Мова)” in the tray.
- Updates: on Windows the app checks for a new version by itself (at start and every 6 hours) and downloads it, but installs it only when you choose “Restart and update” in the tray. Before that it checks our signature on the downloaded file: a version with no signature, or with someone else's, is not installed, even if somebody replaces it on GitHub. On macOS updating is manual for now (automatic updates need an Apple signature): the tray item opens the releases page.
- Support (tray menu → “Support”): “Getting started”, “Send feedback…” (an email to hello@twitchclanhub.com with your app version and system, which you send yourself), “Clear cache” (you stay connected to the channel), “Copy logs” (version, system, state and the latest log lines to the clipboard, with no token or keys), “Open log folder”, “Content rules” (the terms on the site) and “Report content…” (an email to hello@twitchclanhub.com that you send yourself).
- Run the game in borderless windowed mode. In exclusive fullscreen Windows hides every overlay. On macOS the window stays above fullscreen apps.
- Needs Windows 10 or later, or macOS 13 (Ventura) or later.

This is a shell: its window opens your channel's `/screen` page, and there is no effect logic here (only the sample for checking, `test-alert.js`). The token is kept in the OS's secret store (DPAPI on Windows) and is sent only in the Authorization header, never in an address.

```
npm install && npm start      # run
npm test                      # tests
npm run dist:win              # Windows installer (on Windows)
npm run dist:store            # Microsoft Store package (on Windows)
npm run dist:mac              # universal DMG (on macOS)
npm run icons                 # icons in assets/ from assets/icon.svg
```

Texts live in `i18n.js`, each in both languages; a test fails if one is missing.

MIT
