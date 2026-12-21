## [2.75.3](https://github.com/2002Bishwajeet/journal/compare/v2.75.2...v2.75.3) (2026-12-21)
## [2.75.2](https://github.com/2002Bishwajeet/journal/compare/v2.75.1...v2.75.2) (2026-12-21)
## [2.75.1](https://github.com/2002Bishwajeet/journal/compare/v2.75.0...v2.75.1) (2026-12-21)
# [2.75.0](https://github.com/2002Bishwajeet/journal/compare/v2.74.2...v2.75.0) (2026-12-09)
## [2.74.2](https://github.com/2002Bishwajeet/journal/compare/v2.74.1...v2.74.2) (2026-12-09)
## [2.74.1](https://github.com/2002Bishwajeet/journal/compare/v2.74.0...v2.74.1) (2026-12-08)
# [2.74.0](https://github.com/2002Bishwajeet/journal/compare/v2.73.32...v2.74.0) (2026-12-08)
## [2.73.32](https://github.com/2002Bishwajeet/journal/compare/v2.73.31...v2.73.32) (2026-11-26)
## [2.73.31](https://github.com/2002Bishwajeet/journal/compare/v2.73.30...v2.73.31) (2026-11-26)
## [2.73.30](https://github.com/2002Bishwajeet/journal/compare/v2.73.29...v2.73.30) (2026-11-25)
## [2.73.29](https://github.com/2002Bishwajeet/journal/compare/v2.73.28...v2.73.29) (2026-11-25)


### Bug Fixes

* **sharing:** keep a shared note's editor up when peer access loads after it opens ([#1503](https://github.com/2002Bishwajeet/journal/issues/1503)) ([b6e2040](https://github.com/2002Bishwajeet/journal/commit/b6e2040268798704626c9ab257e8cab93db10230)), closes [#1494](https://github.com/2002Bishwajeet/journal/issues/1494)
## [2.73.28](https://github.com/2002Bishwajeet/journal/compare/v2.73.27...v2.73.28) (2026-11-24)
## [2.73.27](https://github.com/2002Bishwajeet/journal/compare/v2.73.26...v2.73.27) (2026-11-24)
## [2.73.26](https://github.com/2002Bishwajeet/journal/compare/v2.73.25...v2.73.26) (2026-11-24)
## [2.73.25](https://github.com/2002Bishwajeet/journal/compare/v2.73.24...v2.73.25) (2026-11-24)
## [2.73.24](https://github.com/2002Bishwajeet/journal/compare/v2.73.23...v2.73.24) (2026-11-23)
## [2.73.23](https://github.com/2002Bishwajeet/journal/compare/v2.73.22...v2.73.23) (2026-11-23)
## [2.73.22](https://github.com/2002Bishwajeet/journal/compare/v2.73.21...v2.73.22) (2026-11-23)
## [2.73.21](https://github.com/2002Bishwajeet/journal/compare/v2.73.20...v2.73.21) (2026-11-23)
## [2.73.20](https://github.com/2002Bishwajeet/journal/compare/v2.73.19...v2.73.20) (2026-11-23)
## [2.73.19](https://github.com/2002Bishwajeet/journal/compare/v2.73.18...v2.73.19) (2026-11-23)


### Bug Fixes

* **site:** remove the Daily notes claim, the feature is flagged off ([#1440](https://github.com/2002Bishwajeet/journal/issues/1440)) ([8450b26](https://github.com/2002Bishwajeet/journal/commit/8450b268f5a2ad04f18fdf23a9f2f388d540d5b1))
## [2.73.18](https://github.com/2002Bishwajeet/journal/compare/v2.73.17...v2.73.18) (2026-11-20)


### Bug Fixes

* **deps:** override glob to 14 so workbox precache works with minimatch 11 ([1f7f29a](https://github.com/2002Bishwajeet/journal/commit/1f7f29a3d749d325d1eee91d5c5d53077197f546))


### Features

* **android:** database encryption as an experimental opt-in in Settings -> Security ([#1435](https://github.com/2002Bishwajeet/journal/issues/1435)) ([c08c40a](https://github.com/2002Bishwajeet/journal/commit/c08c40af56fc9950eb7fe2ddca1fc580fc58ccb2)), closes [#1362](https://github.com/2002Bishwajeet/journal/issues/1362)
* **android:** pause database encryption behind one switch, move installs back to the plain database ([#1435](https://github.com/2002Bishwajeet/journal/issues/1435)) ([56b4887](https://github.com/2002Bishwajeet/journal/commit/56b4887898f5be24ca395a2e1ce4cc570cf7e001)), closes [#1429](https://github.com/2002Bishwajeet/journal/issues/1429) [#1427](https://github.com/2002Bishwajeet/journal/issues/1427) [#1362](https://github.com/2002Bishwajeet/journal/issues/1362)
## [2.73.17](https://github.com/2002Bishwajeet/journal/compare/v2.73.16...v2.73.17) (2026-11-19)


### Features

* **native:** seal the query cache and keep the Homebase sign-in in the keychain ([#1429](https://github.com/2002Bishwajeet/journal/issues/1429)) ([38849ef](https://github.com/2002Bishwajeet/journal/commit/38849ef4b3c4f211e108df1864fc049db35ca518))
## [2.73.16](https://github.com/2002Bishwajeet/journal/compare/v2.73.15...v2.73.16) (2026-11-19)


### Bug Fixes

* **lock:** Unlock opens the note in a production build ([#1427](https://github.com/2002Bishwajeet/journal/issues/1427)) ([9adae2b](https://github.com/2002Bishwajeet/journal/commit/9adae2b0f48c63dbcd4a7e4f97b2a619db4a6def))
* **sync:** keep an unpushed folder lock over a pull ([#1427](https://github.com/2002Bishwajeet/journal/issues/1427)) ([0c604e7](https://github.com/2002Bishwajeet/journal/commit/0c604e72db504f02384e3df5f8f44acfd81f60be))
* **sync:** keep an unpushed note lock or Remove lock over a pull ([#1427](https://github.com/2002Bishwajeet/journal/issues/1427)) ([3bc609d](https://github.com/2002Bishwajeet/journal/commit/3bc609db1a2a539ab6be756acea5c126176cd7ec))


### Features

* **native:** lock a note or a folder behind Touch ID / Face ID ([#1427](https://github.com/2002Bishwajeet/journal/issues/1427)) ([a9c084d](https://github.com/2002Bishwajeet/journal/commit/a9c084d50d5cb8d83225bdca3e293f1c86771aa1))
## [2.73.15](https://github.com/2002Bishwajeet/journal/compare/v2.73.14...v2.73.15) (2026-11-19)


### Bug Fixes

* **boot:** clear the encrypted open progress when the open finishes ([#1365](https://github.com/2002Bishwajeet/journal/issues/1365)) ([e03f02b](https://github.com/2002Bishwajeet/journal/commit/e03f02b58f991f1a5ada00127391682608dd1178))


### Features

* **native:** Android splash shows progress while a slow encrypted database opens ([#1365](https://github.com/2002Bishwajeet/journal/issues/1365)) ([a233c7f](https://github.com/2002Bishwajeet/journal/commit/a233c7f5b1fbd481a0a6a6a600d786ba8cd84d1c))
## [2.73.14](https://github.com/2002Bishwajeet/journal/compare/v2.73.13...v2.73.14) (2026-11-19)


### Features

* **native:** iOS Keychain / Android Keystore key and a Face ID / fingerprint app lock ([#1364](https://github.com/2002Bishwajeet/journal/issues/1364)) ([b0b0c1e](https://github.com/2002Bishwajeet/journal/commit/b0b0c1ee5bf91c7d5bdab14d7dfa9e8a079828ab)), closes [#1362](https://github.com/2002Bishwajeet/journal/issues/1362)
## [2.73.13](https://github.com/2002Bishwajeet/journal/compare/v2.73.12...v2.73.13) (2026-11-19)


### Features

* **native:** Settings -> Security, desktop app lock and a Linux passphrase ([#1363](https://github.com/2002Bishwajeet/journal/issues/1363)) ([447f7e0](https://github.com/2002Bishwajeet/journal/commit/447f7e0742874702b82483deaf3f53eae58adcff))
* **share:** link preview shows the feed post once the note is on the feed ([#1416](https://github.com/2002Bishwajeet/journal/issues/1416)) ([d34b102](https://github.com/2002Bishwajeet/journal/commit/d34b1029718524b4e81ceaf1b7e21a5878fc788a))
## [2.73.12](https://github.com/2002Bishwajeet/journal/compare/v2.73.11...v2.73.12) (2026-11-19)


### Bug Fixes

* **native:** open the encrypted database only where Tauri exists ([#1361](https://github.com/2002Bishwajeet/journal/issues/1361)) ([5b1e90a](https://github.com/2002Bishwajeet/journal/commit/5b1e90a641134b440cc80e0a5a95566e95f722e0))


### Features

* **native:** encrypt the desktop database with a keychain key through pglite-cipher ([#1361](https://github.com/2002Bishwajeet/journal/issues/1361)) ([d33cce8](https://github.com/2002Bishwajeet/journal/commit/d33cce804faf86849054afca3caa37d7fc3b3503))
* **native:** reset-and-resync recovery and drop the leftover plain database ([#1362](https://github.com/2002Bishwajeet/journal/issues/1362)) ([790caad](https://github.com/2002Bishwajeet/journal/commit/790caad80323efc2f11f0478ba19adf2e29ca825))
## [2.73.11](https://github.com/2002Bishwajeet/journal/compare/v2.73.10...v2.73.11) (2026-11-19)


### Bug Fixes

* **editor:** Find in note scrolls to the match on typing, next and previous ([#1417](https://github.com/2002Bishwajeet/journal/issues/1417)) ([f543d74](https://github.com/2002Bishwajeet/journal/commit/f543d745c809eeec01fdaa9e5d595ccf1b1c2ab2))
* **editor:** open a closed toggle after the find transaction; updateSearch uses the command's tr ([#1417](https://github.com/2002Bishwajeet/journal/issues/1417)) ([b1ad495](https://github.com/2002Bishwajeet/journal/commit/b1ad4955a6609775c4df56ef901fb9854b511b91))
* **editor:** pin the Find bar in the visible note and centre matches ([#1419](https://github.com/2002Bishwajeet/journal/issues/1419)) ([dfd6ac6](https://github.com/2002Bishwajeet/journal/commit/dfd6ac67f4184dc9839109845200f45ffa94433e))
## [2.73.10](https://github.com/2002Bishwajeet/journal/compare/v2.73.9...v2.73.10) (2026-11-18)


### Bug Fixes

* **editor:** selection bubble no longer glides in from the top-left ([#1410](https://github.com/2002Bishwajeet/journal/issues/1410)) ([e802a4c](https://github.com/2002Bishwajeet/journal/commit/e802a4cf5280085d25072de9909c1c37820cf364))
* **feed:** keep the note's feedPostId so Update on feed never publishes a second post ([#1414](https://github.com/2002Bishwajeet/journal/issues/1414)) ([ed7ea4c](https://github.com/2002Bishwajeet/journal/commit/ed7ea4ce00e653029fb4e615b4b65c694c5f1275))
* **feed:** publish a note's link previews as linked paragraphs ([#1412](https://github.com/2002Bishwajeet/journal/issues/1412)) ([756ebe7](https://github.com/2002Bishwajeet/journal/commit/756ebe758dd3f77b59d5d82c3c816b2226968d80))
* **notes:** one sharing indicator per note list row ([#1413](https://github.com/2002Bishwajeet/journal/issues/1413)) ([e444caa](https://github.com/2002Bishwajeet/journal/commit/e444caa257f0981f5fb069a017979028d0f800ce))


### Features

* **notes:** show On your feed / Public link in the note list row ([#1413](https://github.com/2002Bishwajeet/journal/issues/1413)) ([9d739b3](https://github.com/2002Bishwajeet/journal/commit/9d739b388b569243025afaf8ab92e48f53e1284e))


### Reverts

* Revert "test(e2e): retry select-all in narrow-toolbar spec until the selection holds (#1404)" ([4b49113](https://github.com/2002Bishwajeet/journal/commit/4b4911330f5a6fe8f515d9de966e5f7ba34f36b1)), closes [#1404](https://github.com/2002Bishwajeet/journal/issues/1404)
## [2.73.9](https://github.com/2002Bishwajeet/journal/compare/v2.73.8...v2.73.9) (2026-11-18)


### Bug Fixes

* **images:** read the loaded size before the state update so OdinImage no longer crashes the editor ([#1406](https://github.com/2002Bishwajeet/journal/issues/1406)) ([eeca2d4](https://github.com/2002Bishwajeet/journal/commit/eeca2d4aa76e6e473febafcce303744e952280c4)), closes [#1387](https://github.com/2002Bishwajeet/journal/issues/1387) [#179](https://github.com/2002Bishwajeet/journal/issues/179)


### Features

* **tables:** keep the first column in view while a wide table scrolls sideways ([#1390](https://github.com/2002Bishwajeet/journal/issues/1390)) ([28ebd32](https://github.com/2002Bishwajeet/journal/commit/28ebd322d6b38947263a31ee440a22bf8205a3b5))
## [2.73.8](https://github.com/2002Bishwajeet/journal/compare/v2.73.7...v2.73.8) (2026-11-18)


### Bug Fixes

* **focus:** hide the Exit Focus pill until asked for, and let Esc exit from the editor ([#1391](https://github.com/2002Bishwajeet/journal/issues/1391)) ([8dc99aa](https://github.com/2002Bishwajeet/journal/commit/8dc99aaef0735e9803f2fc9eb3086556ddd577ac))
* **tables:** give every auto-layout cell a 10rem minimum so many-column tables scroll instead of squeezing prose ([#1389](https://github.com/2002Bishwajeet/journal/issues/1389)) ([0009da3](https://github.com/2002Bishwajeet/journal/commit/0009da32b13f128fe3cbf2fc5c220a2b0ce33d39))


### Features

* **tables:** cap auto column width and fade the edge of a table that scrolls ([#1389](https://github.com/2002Bishwajeet/journal/issues/1389)) ([be9de49](https://github.com/2002Bishwajeet/journal/commit/be9de491168b8bdee1f5411cfe797de3a61fbaa4))


### Reverts

* Revert "TEMP: diagnostics for narrow-toolbar focus bold" ([72a3347](https://github.com/2002Bishwajeet/journal/commit/72a33476cadccd6df80205976bf6f3784a44a719))
* Revert "TEMP: more diagnostics" ([53dc2a9](https://github.com/2002Bishwajeet/journal/commit/53dc2a99eb21865b5196eba3883c056b484d8abd))
## [2.73.7](https://github.com/2002Bishwajeet/journal/compare/v2.73.6...v2.73.7) (2026-11-18)


### Bug Fixes

* **editor:** hide the top toolbar in focus mode on the narrow layouts ([#1392](https://github.com/2002Bishwajeet/journal/issues/1392)) ([90857b6](https://github.com/2002Bishwajeet/journal/commit/90857b68785cce5e9b4664cc3026faaf8619cb92))
* **editor:** keep the selection bubble inside the window ([#1398](https://github.com/2002Bishwajeet/journal/issues/1398)) ([395e0c7](https://github.com/2002Bishwajeet/journal/commit/395e0c73987ee6a3269b320614187f0984c3b437))
* **editor:** measure bubble toolbar with offset size so entry scale does not skew clamping ([#1398](https://github.com/2002Bishwajeet/journal/issues/1398)) ([250ec1a](https://github.com/2002Bishwajeet/journal/commit/250ec1a07869b8d7c52b7dcd73e706dc823020be))
* **editor:** pick the toolbar by input device, not window width ([#1392](https://github.com/2002Bishwajeet/journal/issues/1392)) ([1aeaac8](https://github.com/2002Bishwajeet/journal/commit/1aeaac8c16d73c9a0b081dc64f3e12b6a2fb92b3))
* **tables:** keep a readable minimum width on link cells so phones scroll instead of stacking URLs ([#1384](https://github.com/2002Bishwajeet/journal/issues/1384)) ([405d569](https://github.com/2002Bishwajeet/journal/commit/405d569a6a588988d702ab425acb21f3eaecf22b))
* **tables:** let links in table cells break so long URLs fit the note column ([#1384](https://github.com/2002Bishwajeet/journal/issues/1384)) ([d39fa65](https://github.com/2002Bishwajeet/journal/commit/d39fa65ef2fca3f78642eae2aaa188e63335c616))


### Features

* **images:** reserve each note image's size and show its tiny thumbnail at once ([#1387](https://github.com/2002Bishwajeet/journal/issues/1387)) ([7a822f6](https://github.com/2002Bishwajeet/journal/commit/7a822f660b9fc0a936f5f1413701e4c66e20d850))
* **native:** open the extend-permissions page outside the app and return by deep link ([#1386](https://github.com/2002Bishwajeet/journal/issues/1386)) ([8d86f75](https://github.com/2002Bishwajeet/journal/commit/8d86f75705cc7063d8d33cd97b08a3a325fed637))
## [2.73.6](https://github.com/2002Bishwajeet/journal/compare/v2.73.5...v2.73.6) (2026-11-17)


### Features

* **gallery:** let the author set images per row, stored on the gallery ([#1367](https://github.com/2002Bishwajeet/journal/issues/1367)) ([c1d3658](https://github.com/2002Bishwajeet/journal/commit/c1d36584eb0967b047e8b0b4c88943d3f01863a2))
## [2.73.5](https://github.com/2002Bishwajeet/journal/compare/v2.73.4...v2.73.5) (2026-11-17)


### Bug Fixes

* **desktop:** recover a killed web view on macOS like iOS, and log every reload ([#1368](https://github.com/2002Bishwajeet/journal/issues/1368)) ([0010e15](https://github.com/2002Bishwajeet/journal/commit/0010e1550b37cbde6b8b5427ae142e3c623d1419))


### Features

* **feed:** author-written Summary for Publish to feed, kept on the note ([#1360](https://github.com/2002Bishwajeet/journal/issues/1360)) ([ffdb2e6](https://github.com/2002Bishwajeet/journal/commit/ffdb2e6b54423b59850f2a9d1377e6f5d722f6f7)), closes [#1355](https://github.com/2002Bishwajeet/journal/issues/1355)
* **lightbox:** previous/next through a gallery's images on the share page and in the editor ([#1369](https://github.com/2002Bishwajeet/journal/issues/1369)) ([ca52239](https://github.com/2002Bishwajeet/journal/commit/ca52239735a41635868deb6ba2ff13690818ee58))
* **share:** follow the OS light/dark switch live on the share page ([#1370](https://github.com/2002Bishwajeet/journal/issues/1370)) ([e70c1fb](https://github.com/2002Bishwajeet/journal/commit/e70c1fbc11fb5e44dc563151a96751d875de211c))
## [2.73.4](https://github.com/2002Bishwajeet/journal/compare/v2.73.3...v2.73.4) (2026-11-17)


### Bug Fixes

* **share:** a linked image is not a lightbox button ([#1357](https://github.com/2002Bishwajeet/journal/issues/1357)) ([559a96b](https://github.com/2002Bishwajeet/journal/commit/559a96b2983e1769e515547272a5260b732ca36b))


### Features

* **feed:** send readingTimeStats and only an author summary as abstract ([#1355](https://github.com/2002Bishwajeet/journal/issues/1355)) ([ff58e27](https://github.com/2002Bishwajeet/journal/commit/ff58e27acb55cd1197cc4769640fffd8d6432f89))
* **share:** open images full size in a lightbox, show grid tiles whole ([#1357](https://github.com/2002Bishwajeet/journal/issues/1357)) ([3c29b0b](https://github.com/2002Bishwajeet/journal/commit/3c29b0b7f987baea52a563187a957204365042fc))
## [2.73.3](https://github.com/2002Bishwajeet/journal/compare/v2.73.2...v2.73.3) (2026-11-17)


### Bug Fixes

* **share:** hide Open in Journal below sm so the 390px share layout is unchanged ([#1341](https://github.com/2002Bishwajeet/journal/issues/1341)) ([900bd45](https://github.com/2002Bishwajeet/journal/commit/900bd45040c7930d0d46cd0c07016005cce84701))
* **share:** move Stay in browser below header, pin footer on short notes ([#1341](https://github.com/2002Bishwajeet/journal/issues/1341)) ([bedc285](https://github.com/2002Bishwajeet/journal/commit/bedc285447cd83a645698636662c27bb4b134464))
* **share:** stop outline highlight oscillating and images remounting at the bottom ([#1356](https://github.com/2002Bishwajeet/journal/issues/1356)) ([d09ae4f](https://github.com/2002Bishwajeet/journal/commit/d09ae4f0874f63012d90ec0de18223d14541e61c))


### Features

* **desktop:** check for updates every 4 hours and on wake; Later installs on quit ([#1349](https://github.com/2002Bishwajeet/journal/issues/1349)) ([386b189](https://github.com/2002Bishwajeet/journal/commit/386b189f3660d1eb279c2abf6c690cbed87884d3))
* **desktop:** manual Check for Updates… in the tray and macOS app menu ([#1353](https://github.com/2002Bishwajeet/journal/issues/1353)) ([613875b](https://github.com/2002Bishwajeet/journal/commit/613875b5473136788e1e00ccb2a6cee13d70556a))
* **share:** Open in Journal button hands share links to the desktop app ([#1341](https://github.com/2002Bishwajeet/journal/issues/1341)) ([f5454b0](https://github.com/2002Bishwajeet/journal/commit/f5454b0dacece75522f4d8087d2d79a6e8d39d24))
* **share:** remember app opens and relabel to Open in app ([#1341](https://github.com/2002Bishwajeet/journal/issues/1341)) ([5bfeb01](https://github.com/2002Bishwajeet/journal/commit/5bfeb017677f04350cbf7b036857f5daced9d25b))
## [2.73.2](https://github.com/2002Bishwajeet/journal/compare/v2.73.1...v2.73.2) (2026-11-17)


### Bug Fixes

* **desktop:** relaunch the updated macOS app through LaunchServices after exit ([#1350](https://github.com/2002Bishwajeet/journal/issues/1350)) ([edfcd00](https://github.com/2002Bishwajeet/journal/commit/edfcd00d104ebc359aa2b9e0ee22c1e70e8f465b))


### Features

* **desktop:** Universal Links for journal.cloudx.run share links on macOS ([#1342](https://github.com/2002Bishwajeet/journal/issues/1342)) ([a298472](https://github.com/2002Bishwajeet/journal/commit/a298472f45c423b09e64ab00e1e508d51993595a)), closes [#1147](https://github.com/2002Bishwajeet/journal/issues/1147)
## [2.73.1](https://github.com/2002Bishwajeet/journal/compare/v2.73.0...v2.73.1) (2026-11-17)


### Bug Fixes

* **#1340:** drop duplicate JOURNAL_RELEASE_BUILD key in store workflows ([7b97081](https://github.com/2002Bishwajeet/journal/commit/7b970819661a4f71bc246de737c445d792a35b93)), closes [#1340](https://github.com/2002Bishwajeet/journal/issues/1340)
* **desktop:** menu bar icon is the brand quill from brand/logo/mark-dark.svg ([#1331](https://github.com/2002Bishwajeet/journal/issues/1331)) ([e016c3b](https://github.com/2002Bishwajeet/journal/commit/e016c3b696f88aa0bf4df67eda985c80b52c1f07))
* **native:** make the time crate a general dependency, license.rs builds on every platform ([#1338](https://github.com/2002Bishwajeet/journal/issues/1338)) ([5a81813](https://github.com/2002Bishwajeet/journal/commit/5a818137b958bd75ba0dae4f66afd6b87a8b4110))


### Features

* **desktop:** backgroundless template quill for the macOS menu bar ([#1331](https://github.com/2002Bishwajeet/journal/issues/1331)) ([95f2c95](https://github.com/2002Bishwajeet/journal/commit/95f2c95517d928c301c121306325f0efedf24b9a))
* **native:** local and debug builds are named Journal Dev ([#1340](https://github.com/2002Bishwajeet/journal/issues/1340)) ([9c09957](https://github.com/2002Bishwajeet/journal/commit/9c099573383a8227bbf42155e068d882ce79acea))
# [2.73.0](https://github.com/2002Bishwajeet/journal/compare/v2.72.0...v2.73.0) (2026-11-16)


### Bug Fixes

* **desktop:** pass the release date to premium::updates_until, which asks the Worker before skipping ([#1316](https://github.com/2002Bishwajeet/journal/issues/1316)) ([733e8e3](https://github.com/2002Bishwajeet/journal/commit/733e8e304f8e253919be9293819f40f7d064bb0d))


### Features

* **desktop:** a security release installs even after the key's updates end ([#1316](https://github.com/2002Bishwajeet/journal/issues/1316)) ([a02dfee](https://github.com/2002Bishwajeet/journal/commit/a02dfee96e12198ea34811b0ca1455770d11bf7b))
* **desktop:** the updater installs only the releases the license's updatesUntil covers ([#1316](https://github.com/2002Bishwajeet/journal/issues/1316)) ([fbc6335](https://github.com/2002Bishwajeet/journal/commit/fbc6335b24a02e9a0f76182532f37a8ec65da7b2))
# [2.72.0](https://github.com/2002Bishwajeet/journal/compare/v2.71.1...v2.72.0) (2026-11-16)


### Bug Fixes

* **ios:** keep Associated Domains in the app entitlements ([#1326](https://github.com/2002Bishwajeet/journal/issues/1326)) ([5e74686](https://github.com/2002Bishwajeet/journal/commit/5e746860eac78a7de15941865982d955c8ea08a1))
* **ios:** keep the top bar in place when the keyboard opens ([#1300](https://github.com/2002Bishwajeet/journal/issues/1300)) ([7382bd8](https://github.com/2002Bishwajeet/journal/commit/7382bd8674fea3185f61068dbbe10cc1cbba6a75))
* **ios:** scroll the caret above the keyboard when it arrives at the held height ([#1300](https://github.com/2002Bishwajeet/journal/issues/1300)) ([060d001](https://github.com/2002Bishwajeet/journal/commit/060d0015805e3ace78e0dc1cda29991c451a3561))
* **ios:** stop the keyboard scroll in the native shell before it is drawn ([#1300](https://github.com/2002Bishwajeet/journal/issues/1300)) ([51a3b1c](https://github.com/2002Bishwajeet/journal/commit/51a3b1c961bc5c22ebd1211fd9db735498023ad0))
* **mobile:** small-tablet layout from 640 px, touch search sheet, prose-only snippets ([#1289](https://github.com/2002Bishwajeet/journal/issues/1289)) ([fdff35c](https://github.com/2002Bishwajeet/journal/commit/fdff35cbe4d2b69e4699b42b4b435749bb0a7314))
* **native:** don't show PWA offline/update toasts in native apps ([#1315](https://github.com/2002Bishwajeet/journal/issues/1315)) ([1ee143c](https://github.com/2002Bishwajeet/journal/commit/1ee143c91cdb2d96f8c99667a9e033f30199ffe3))
* **native:** second launch focuses the running window instead of the port error ([#1313](https://github.com/2002Bishwajeet/journal/issues/1313)) ([c04d335](https://github.com/2002Bishwajeet/journal/commit/c04d335b1c40ccc94fa96a44e5ec0cb559b92e6e))
* **native:** separate fixed ports for release and development builds ([#1308](https://github.com/2002Bishwajeet/journal/issues/1308)) ([50a989e](https://github.com/2002Bishwajeet/journal/commit/50a989eace056279fe819b80c7906bb490749ee6))
* **overlays:** an overlay opened as another closes waits for its Back ([d20e438](https://github.com/2002Bishwajeet/journal/commit/d20e4384ecb1ce487f92b0ae56b43e681c106b5e))
* **search:** keep the palette for a mouse from 640 px; test the 640 px tablet boundary ([#1289](https://github.com/2002Bishwajeet/journal/issues/1289)) ([47c3976](https://github.com/2002Bishwajeet/journal/commit/47c39768d6d954f6ba834aa0f7efa165bdc3a702))
* **sign-in:** restore the pre-[#1282](https://github.com/2002Bishwajeet/journal/issues/1282) design, keep the welcome step ([#1303](https://github.com/2002Bishwajeet/journal/issues/1303)) ([b9ce423](https://github.com/2002Bishwajeet/journal/commit/b9ce4234516acc118cc0756cba2f4d1a32d59582))
* **site:** buy page drops provider name and coupon, hides renew form ([#1302](https://github.com/2002Bishwajeet/journal/issues/1302)) ([3bc25d1](https://github.com/2002Bishwajeet/journal/commit/3bc25d15e5367f380c3f4398afd2444735daac23))
* **site:** rework the launch refresh: macOS window, shorter home page ([#1294](https://github.com/2002Bishwajeet/journal/issues/1294)) ([ddeb1e8](https://github.com/2002Bishwajeet/journal/commit/ddeb1e8bc174103e3e711c118171b936d8ebf6e2))
* **site:** say Journal, not Journal+, drop unused media, plain hero video in screenshots ([#1294](https://github.com/2002Bishwajeet/journal/issues/1294)) ([e0d75aa](https://github.com/2002Bishwajeet/journal/commit/e0d75aac608f0416f9dd6369f56fee6893e3720e)), closes [#1302](https://github.com/2002Bishwajeet/journal/issues/1302)
* **welcome:** say notes are encrypted, not just in transit ([f1613e1](https://github.com/2002Bishwajeet/journal/commit/f1613e1fa619b69e4b9fc100c9beebe45b26bbc1))


### Features

* **harness:** never merge a draft or held PR, never mark one ready ([#1314](https://github.com/2002Bishwajeet/journal/issues/1314)) ([fb84703](https://github.com/2002Bishwajeet/journal/commit/fb847032a9bdc57731be1d2be815a92050de9af2))
* **native:** Journal+ only as the iOS/Android app name ([#1311](https://github.com/2002Bishwajeet/journal/issues/1311)) ([b99433a](https://github.com/2002Bishwajeet/journal/commit/b99433a0f39ba3c75ee3c65e58f590b431c02347))
* **site:** Apple iPhone and MacBook bezels for the site's screenshots ([#1294](https://github.com/2002Bishwajeet/journal/issues/1294)) ([3dba8eb](https://github.com/2002Bishwajeet/journal/commit/3dba8eb77d995e88d59ae3c6c479440669f669de))
* **site:** privacy-first launch copy, shared phone frame, getting-started steps, flagged store badges ([#1294](https://github.com/2002Bishwajeet/journal/issues/1294)) ([c4a08e5](https://github.com/2002Bishwajeet/journal/commit/c4a08e51b00879dae8239879c9a4c9c23f6cf7aa))
## [2.71.1](https://github.com/2002Bishwajeet/journal/compare/v2.71.0...v2.71.1) (2026-11-16)
# [2.71.0](https://github.com/2002Bishwajeet/journal/compare/v2.70.0...v2.71.0) (2026-11-16)


### Bug Fixes

* **editor:** phone bar holds through keyboard rise, Aa panel fits, long-press selects a word ([#1272](https://github.com/2002Bishwajeet/journal/issues/1272)) ([8aeb6f5](https://github.com/2002Bishwajeet/journal/commit/8aeb6f538bb0690336eec39c7f5496155ea0be7e))
* **routing:** mount /today at desktop width ([#1213](https://github.com/2002Bishwajeet/journal/issues/1213)) ([0573472](https://github.com/2002Bishwajeet/journal/commit/0573472b9126a533e952eacd1ce7bc5a048da99f))


### Features

* **ai:** make Qwen3.5 0.8B the editor model default, thinking off ([#1265](https://github.com/2002Bishwajeet/journal/issues/1265)) ([be577fb](https://github.com/2002Bishwajeet/journal/commit/be577fb3952e58d8ab0284acfe5665ffe5f62e96))
* **ai:** remove Qwen 2.5 0.5B and 1.5B editor models ([#1265](https://github.com/2002Bishwajeet/journal/issues/1265)) ([bde6e57](https://github.com/2002Bishwajeet/journal/commit/bde6e57183e5501d26c6b9e41e27e378eacd58ce))
* **ai:** use Apple's on-device model for writing help on iOS ([#1266](https://github.com/2002Bishwajeet/journal/issues/1266)) ([94e2863](https://github.com/2002Bishwajeet/journal/commit/94e2863391e02d3c25a1fef2a9e8eb737ae5a9c8))
* **editor:** context-aware phone bar: insert, format and Aa style panel ([#1272](https://github.com/2002Bishwajeet/journal/issues/1272)) ([fb6922c](https://github.com/2002Bishwajeet/journal/commit/fb6922c6acda8dfa665a3878930daa65e8a985f3)), closes [#1258](https://github.com/2002Bishwajeet/journal/issues/1258)
* **editor:** undo/redo in the Aa panel, /emoji slash entry, Android insert bar e2e ([#1272](https://github.com/2002Bishwajeet/journal/issues/1272)) ([61605c9](https://github.com/2002Bishwajeet/journal/commit/61605c973213d8a6f03a20265c175baf95bd7226))
* **mcp:** search_notes matches every word, returns snippets, ranks title hits first, filters and caches bodies ([#1232](https://github.com/2002Bishwajeet/journal/issues/1232)) ([0187acc](https://github.com/2002Bishwajeet/journal/commit/0187acc96d627b0ffdde06df77de7d492c89760c))
* **native:** native apps call themselves Journal+ in app copy ([#1284](https://github.com/2002Bishwajeet/journal/issues/1284)) ([7c4693f](https://github.com/2002Bishwajeet/journal/commit/7c4693f12b6ab5cc47626b0e8ac859cea3e2c5ed))
* **onboarding:** first-run welcome step with Homebase sign-up and the trial ([#1282](https://github.com/2002Bishwajeet/journal/issues/1282)) ([484daf8](https://github.com/2002Bishwajeet/journal/commit/484daf8df4147e32b0236ff1a3b79c24e813c867))
* **onboarding:** seed one Welcome to Journal+ note on first sign-in ([#1283](https://github.com/2002Bishwajeet/journal/issues/1283)) ([0d30f9a](https://github.com/2002Bishwajeet/journal/commit/0d30f9a8c56dddfdc6a8e26dbd48713e08cbe52f))
* **search:** bounded empty state, no blink while typing, folder/date/tags and title highlight in rows ([#1226](https://github.com/2002Bishwajeet/journal/issues/1226)) ([ce83a7b](https://github.com/2002Bishwajeet/journal/commit/ce83a7b47aa6b0a45329b5d249e51b3bdb9d432a))
* **search:** ignore accents and match tag names ([#1229](https://github.com/2002Bishwajeet/journal/issues/1229)) ([37712ff](https://github.com/2002Bishwajeet/journal/commit/37712ffc576726373fb51f14e3f310cfc6e8ed59))
* **voice:** /voice capture screen and voice-note review wiring ([#1250](https://github.com/2002Bishwajeet/journal/issues/1250)) ([9069309](https://github.com/2002Bishwajeet/journal/commit/90693092a2631b6b4158b0ec37bb6ed0db29e1e5))
* **voice:** voiceNotes stub and formatter in native ([#1249](https://github.com/2002Bishwajeet/journal/issues/1249)) ([c791df3](https://github.com/2002Bishwajeet/journal/commit/c791df37a3954a68d6570328644cc84358c38288))


### Performance Improvements

* **search:** call unaccent directly outside index expressions ([#1229](https://github.com/2002Bishwajeet/journal/issues/1229)) ([b2fa42c](https://github.com/2002Bishwajeet/journal/commit/b2fa42cb31e892fc7778d52a581b1ecf3f46e34c))
* **search:** rank with ts_rank_cd on a bounded candidate set ([#1225](https://github.com/2002Bishwajeet/journal/issues/1225)) ([d7b8be7](https://github.com/2002Bishwajeet/journal/commit/d7b8be7f47a032b14895e390411ef58a48815a7c))
* **search:** staged, index-backed advancedSearch with prefix, phrase and -word ([#1225](https://github.com/2002Bishwajeet/journal/issues/1225)) ([53beaa9](https://github.com/2002Bishwajeet/journal/commit/53beaa9b2a630bcb0b5b3eb7617983a97869ee18))


### Reverts

* Revert "TEMP: cold npm cache in tests.yml" ([aad90dd](https://github.com/2002Bishwajeet/journal/commit/aad90dd0b9eab6a1a9a0405778f9c19de405232e))
# [2.70.0](https://github.com/2002Bishwajeet/journal/compare/v2.69.0...v2.70.0) (2026-11-13)
# [2.69.0](https://github.com/2002Bishwajeet/journal/compare/v2.68.0...v2.69.0) (2026-11-13)


### Bug Fixes

* **ios:** a reload is not a crash; e2e for the iOS AI gate ([#1143](https://github.com/2002Bishwajeet/journal/issues/1143)) ([b00e474](https://github.com/2002Bishwajeet/journal/commit/b00e474537b00cacaf40cf3e7f867d063b8b758f))
* **mcp:** parse titled and GitHub-style callouts from agent markdown ([cc60b1e](https://github.com/2002Bishwajeet/journal/commit/cc60b1e0c8150f98284d4a6fb959ba4749661690))
* **search:** hide Trash and Archive notes from search results ([#1224](https://github.com/2002Bishwajeet/journal/issues/1224)) ([684eb04](https://github.com/2002Bishwajeet/journal/commit/684eb04c1fd01c83282fbda6371f51136f62558f))
* **search:** one preview-text extractor for editor and sync paths, keep text on payload-less pull ([#1228](https://github.com/2002Bishwajeet/journal/issues/1228)) ([bcc00d3](https://github.com/2002Bishwajeet/journal/commit/bcc00d38bdf97f70f40ea3560a1d32c1d71b90c8))


### Features

* **ios:** local AI on capable devices, with a device gate and crash marker ([#1143](https://github.com/2002Bishwajeet/journal/issues/1143)) ([6355713](https://github.com/2002Bishwajeet/journal/commit/63557134320ff85f39d25b3c19351c33b77e0895))
* **macos:** Dock menu with New note, Today and recent notes ([#1117](https://github.com/2002Bishwajeet/journal/issues/1117)) ([798ec43](https://github.com/2002Bishwajeet/journal/commit/798ec4306ddb44c098dbf91b099b5ddfd72e66bd))
* **macos:** menu bar quick capture and Show in menu bar only ([#1116](https://github.com/2002Bishwajeet/journal/issues/1116)) ([c6110de](https://github.com/2002Bishwajeet/journal/commit/c6110de5dacb373f0cd7ddd2e7ee427093b7f081))
* **macos:** Services menu entries for a new note and adding to today ([#1118](https://github.com/2002Bishwajeet/journal/issues/1118)) ([a60e1c3](https://github.com/2002Bishwajeet/journal/commit/a60e1c3886a4ea8008eed31e71595f95f0e08fae))
# [2.68.0](https://github.com/2002Bishwajeet/journal/compare/v2.67.0...v2.68.0) (2026-11-12)


### Bug Fixes

* **license:** a failed [@premium](https://github.com/premium) load answers canEdit=true so waiters don't hang ([#1176](https://github.com/2002Bishwajeet/journal/issues/1176)) ([e1f04a7](https://github.com/2002Bishwajeet/journal/commit/e1f04a7ce33eea0b4b6a2edc1298609a36f24462))
* **native:** license security audit fixes ([#301](https://github.com/2002Bishwajeet/journal/issues/301)) ([635db4a](https://github.com/2002Bishwajeet/journal/commit/635db4a1e103d8a2ea2f8380ba8807cfab514867))
* **native:** read-only audit fixes ([#1176](https://github.com/2002Bishwajeet/journal/issues/1176)) ([473450b](https://github.com/2002Bishwajeet/journal/commit/473450b5ed4a9a76cb648bb40d9e2c54f32dead6))


### Features

* **desktop:** journal:// hand-off to the running window, glue tests ([#1144](https://github.com/2002Bishwajeet/journal/issues/1144)) ([16a2e2c](https://github.com/2002Bishwajeet/journal/commit/16a2e2c120c601be2f5126ef053ff5bf8987fe2e))
* **macos:** advertise the open note for Handoff, open continued activities ([#1147](https://github.com/2002Bishwajeet/journal/issues/1147)) ([fdbe29a](https://github.com/2002Bishwajeet/journal/commit/fdbe29aef02112fb55e51156aea31d4fb2d70420))
* **native:** journal:// deep links, strict parser and useNativeDeepLink hook ([#1093](https://github.com/2002Bishwajeet/journal/issues/1093)) ([5dcc47e](https://github.com/2002Bishwajeet/journal/commit/5dcc47ec2bf66b1519b040a5ef402b4040d56a31))
* **native:** license key, 3-day trial and paywall seam ([#301](https://github.com/2002Bishwajeet/journal/issues/301)) ([6ac9172](https://github.com/2002Bishwajeet/journal/commit/6ac9172dec1235066968d8ae6942f07f0741bb58))
* **native:** macOS notification actions and the daily reminder ([#1123](https://github.com/2002Bishwajeet/journal/issues/1123)) ([0c8ee87](https://github.com/2002Bishwajeet/journal/commit/0c8ee87071fb0a5b2274ad241549a8ffa38a6fa3))
* **native:** read-only mode after the trial ([#1176](https://github.com/2002Bishwajeet/journal/issues/1176)) ([8b33761](https://github.com/2002Bishwajeet/journal/commit/8b33761c05a64ea29afdac657b3b1e03b4d94f3a))
* **native:** route haptic() to the journal-haptics plugin in the native app ([#1111](https://github.com/2002Bishwajeet/journal/issues/1111)) ([e3702ce](https://github.com/2002Bishwajeet/journal/commit/e3702ceedd0cf057836c68666fa487f638ac7162))
* **native:** shared bridge schema, snapshot builder, action importer and notesVisibleOutsideApp() seam ([#1138](https://github.com/2002Bishwajeet/journal/issues/1138)) ([534bca6](https://github.com/2002Bishwajeet/journal/commit/534bca6b34019bf2765124cfcfc7f501e305d928))
* **native:** trial screen, paywall and Settings → Purchase ([#1177](https://github.com/2002Bishwajeet/journal/issues/1177)) ([1eeca5f](https://github.com/2002Bishwajeet/journal/commit/1eeca5f4aef812378ac395f325fb57b369c0d3c2)), closes [#1208](https://github.com/2002Bishwajeet/journal/issues/1208) [#1175](https://github.com/2002Bishwajeet/journal/issues/1175)
* **native:** trial screen, paywall and Settings → Purchase ([#1177](https://github.com/2002Bishwajeet/journal/issues/1177)) ([e3c0438](https://github.com/2002Bishwajeet/journal/commit/e3c043812d893c3e18c9e941c7b9b3c695076bb7))
* **native:** useEntitlement seam in the premium stub ([#1173](https://github.com/2002Bishwajeet/journal/issues/1173)) ([0cfc990](https://github.com/2002Bishwajeet/journal/commit/0cfc9900d34e9cc107a4019dc5e16cb9ebe041db))
* **settings:** finish per-platform Settings ([#1182](https://github.com/2002Bishwajeet/journal/issues/1182)) ([db0df4e](https://github.com/2002Bishwajeet/journal/commit/db0df4e452b51545dbbc11aeef420cffc7ece2e8))
* **settings:** platform-aware Settings, phone groups, native copy ([#1182](https://github.com/2002Bishwajeet/journal/issues/1182)) ([bf65281](https://github.com/2002Bishwajeet/journal/commit/bf652810e32be237a10109044296940a9184d2d6))
# [2.67.0](https://github.com/2002Bishwajeet/journal/compare/v2.66.10...v2.67.0) (2026-11-12)


### Bug Fixes

* **ai:** feed the open long note's outline on questions too ([#1077](https://github.com/2002Bishwajeet/journal/issues/1077)) ([2b6fb27](https://github.com/2002Bishwajeet/journal/commit/2b6fb276d20faef30d1967fdcd26b630dad24d2d))
* **desktop:** single-instance first with deep-link, tray panic guard, Ctrl+Q quit, tests ([#1013](https://github.com/2002Bishwajeet/journal/issues/1013)) ([0e3892a](https://github.com/2002Bishwajeet/journal/commit/0e3892a3ef132193b44c573a92e75f245bf46b77))
* **desktop:** tray New note wiring test, lint fixes in [#1013](https://github.com/2002Bishwajeet/journal/issues/1013) tests ([6d71184](https://github.com/2002Bishwajeet/journal/commit/6d71184b5f0a30219ea5a20f0ee40a426a92a503))
* **ios:** bring the page back after iOS takes it away in the background ([#1187](https://github.com/2002Bishwajeet/journal/issues/1187)) ([5bd6def](https://github.com/2002Bishwajeet/journal/commit/5bd6def3f36b632494a1b3c41d11ae54c92f1c63))


### Features

* **desktop:** quick capture with a global hotkey and a capture window ([#1014](https://github.com/2002Bishwajeet/journal/issues/1014)) ([2e080f1](https://github.com/2002Bishwajeet/journal/commit/2e080f1792b00e2cacf7ad3a06de79fb52c70354)), closes [journal-native-features#5](https://github.com/journal-native-features/issues/5)
* **desktop:** tray hooks, launch-at-login setting, native submodule bump ([#1013](https://github.com/2002Bishwajeet/journal/issues/1013)) ([f38d128](https://github.com/2002Bishwajeet/journal/commit/f38d1285f81b109e970a45fffa0e477d30c6b765))
* **native:** generated desktop icons, Android system bars follow the app theme ([#1080](https://github.com/2002Bishwajeet/journal/issues/1080)) ([30799a9](https://github.com/2002Bishwajeet/journal/commit/30799a9b3c96d04858b4b67e3abe04c685b51a2d))
* **native:** iOS status bar follows the in-app theme, Android applies the last theme at launch ([#1080](https://github.com/2002Bishwajeet/journal/issues/1080)) ([81b379d](https://github.com/2002Bishwajeet/journal/commit/81b379d32ec7bbf7a97c0b9d1b9c89f97549ed57))
* **native:** mirror every note as a .md file into a picked folder, one way ([#1015](https://github.com/2002Bishwajeet/journal/issues/1015)) ([9e30c83](https://github.com/2002Bishwajeet/journal/commit/9e30c838fe575708c3e1fcbaa2a619f461c914e7))
* **native:** OS notifications for share invites, Desktop notifications setting ([#1016](https://github.com/2002Bishwajeet/journal/issues/1016)) ([7f4e63f](https://github.com/2002Bishwajeet/journal/commit/7f4e63f6aaa82819229439a7d12178a88c263daf))
* **native:** sign in and open external links outside the app's web view ([#1188](https://github.com/2002Bishwajeet/journal/issues/1188)) ([405279b](https://github.com/2002Bishwajeet/journal/commit/405279b4962a2706389f17340e1183253a4d033b))
* **native:** wire the optional premium submodule into Rust, web, iOS and Android ([#1137](https://github.com/2002Bishwajeet/journal/issues/1137)) ([dafb042](https://github.com/2002Bishwajeet/journal/commit/dafb042be23aa95d479f6ab05c099d2c70b471e8))
* **reminders:** daily reminder setting, schedule builder and useDailyReminder behind a scheduler interface ([#1139](https://github.com/2002Bishwajeet/journal/issues/1139)) ([e124cf8](https://github.com/2002Bishwajeet/journal/commit/e124cf89787ed5c278b146459050b081a72f3676))
## [2.66.10](https://github.com/2002Bishwajeet/journal/compare/v2.66.9...v2.66.10) (2026-11-12)


### Bug Fixes

* **native:** one plugins block in tauri.conf.json (updater + deep-link) ([f840e40](https://github.com/2002Bishwajeet/journal/commit/f840e409b3f2b2f38c9ecb00466eeadbd4ba197a)), closes [#1167](https://github.com/2002Bishwajeet/journal/issues/1167) [#1169](https://github.com/2002Bishwajeet/journal/issues/1169)
* **native:** public links use journal.cloudx.run; journal.cloudx.run links open the app ([7eaaedb](https://github.com/2002Bishwajeet/journal/commit/7eaaedb15e061ef048ec75bf75bba871afb64aa2)), closes [#1168](https://github.com/2002Bishwajeet/journal/issues/1168)
* **native:** swipe back on iOS and the Mac trackpad ([#1183](https://github.com/2002Bishwajeet/journal/issues/1183)) ([15ec69c](https://github.com/2002Bishwajeet/journal/commit/15ec69cb8671e42e8433172705b28bc1be2ebd23))
* **settings:** hide browser storage protection in the native app ([2c33319](https://github.com/2002Bishwajeet/journal/commit/2c33319415937890333a84f17abbbf654a0bb1c8)), closes [#1180](https://github.com/2002Bishwajeet/journal/issues/1180)
* **sync:** show a failed sync as a sync error ([#1170](https://github.com/2002Bishwajeet/journal/issues/1170)) ([0ad1ec5](https://github.com/2002Bishwajeet/journal/commit/0ad1ec51de9b8ed08244d68e4ab81570a9da024a))


### Features

* **desktop:** release workflow, auto-update and download page ([0f3144c](https://github.com/2002Bishwajeet/journal/commit/0f3144ca5630c9ec349727a225878ac38f5f8ad4)), closes [#305](https://github.com/2002Bishwajeet/journal/issues/305) [#1141](https://github.com/2002Bishwajeet/journal/issues/1141) [#1142](https://github.com/2002Bishwajeet/journal/issues/1142)
* **native:** mount the private native-features submodule at native/ ([c62458d](https://github.com/2002Bishwajeet/journal/commit/c62458d2ed42b7ba8188944836ac3c3d178decb0))
## [2.66.9](https://github.com/2002Bishwajeet/journal/compare/v2.66.8...v2.66.9) (2026-11-12)


### Bug Fixes

* **ios:** home-screen name Journal+ (ITMS-90129) ([db91570](https://github.com/2002Bishwajeet/journal/commit/db91570848bbf691775594cf639b51c599c21717))
* **ios:** show the owner photo without a service worker ([#1161](https://github.com/2002Bishwajeet/journal/issues/1161)) ([82dc401](https://github.com/2002Bishwajeet/journal/commit/82dc4016504f321b5a34669c78682861fae01680))
* **native:** bundle id com.biswa.journal to match App Store Connect ([4a3724e](https://github.com/2002Bishwajeet/journal/commit/4a3724eb0d6e664bfaab7128a2d17d21465be7b6))
* **notes:** Back after Archive on the open note skips the archived note ([#1084](https://github.com/2002Bishwajeet/journal/issues/1084)) ([85d26ac](https://github.com/2002Bishwajeet/journal/commit/85d26aca3a1ad906c3516bb58192b84f008d6620))


### Features

* **android:** icons, splash and signed AAB for Play internal testing ([fc0b753](https://github.com/2002Bishwajeet/journal/commit/fc0b7533474aad2dad447074deb2367a89805b7d))
* **android:** label the app Journal+ to match the App Store name ([edd3fdc](https://github.com/2002Bishwajeet/journal/commit/edd3fdc69647b1b308b5568b425b4c273d2a2f15))
* **mobile:** move the sync pill above the large title ([acf6e4d](https://github.com/2002Bishwajeet/journal/commit/acf6e4d6306ca31bd78b4e86243788f34f679c52)), closes [#1162](https://github.com/2002Bishwajeet/journal/issues/1162)
* **mobile:** show sync state in a pill above the tab bar ([2e5368e](https://github.com/2002Bishwajeet/journal/commit/2e5368e94c83f57c7f2e115016dc774106d523ae)), closes [#1162](https://github.com/2002Bishwajeet/journal/issues/1162)
* **site:** mention web push notifications in the privacy policy ([89926e6](https://github.com/2002Bishwajeet/journal/commit/89926e6e9106f0ea45aca3da37d25f8965ad1f88))
* **site:** privacy policy page and support anchor for the store listings ([ecc0e26](https://github.com/2002Bishwajeet/journal/commit/ecc0e267513df6eaaab03fa0d8c4adf5a0e226a0))
## [2.66.8](https://github.com/2002Bishwajeet/journal/compare/v2.66.7...v2.66.8) (2026-11-11)


### Bug Fixes

* **ai:** keep model removal reachable where AI is gated ([#101](https://github.com/2002Bishwajeet/journal/issues/101)) ([4c9174b](https://github.com/2002Bishwajeet/journal/commit/4c9174b402fde72f0807527602c2daa3b9ab3522))
* **feed:** review fixes for publish to feed ([3a34817](https://github.com/2002Bishwajeet/journal/commit/3a34817126553398c2603e955b2e0bfe361c5ad7))
* **landing:** stop iOS mangling the typed Homebase ID ([f21d910](https://github.com/2002Bishwajeet/journal/commit/f21d9108b6a34293c18c14093ba6d85a1a004472))
* **mcp:** keep an unlisted public note unlisted when an agent edits it ([4b6e35d](https://github.com/2002Bishwajeet/journal/commit/4b6e35dea5f409f8a17304457c50dde74c64e18e))
* **mobile:** keep the caret above the keyboard toolbar; float the toolbar, add Hide keyboard and drag-down to close ([9257caa](https://github.com/2002Bishwajeet/journal/commit/9257caa5babd7aa1fd32f186ea7ee003080755ff))
* **native:** abort when localhost:47821 can't bind on IPv4 or IPv6 ([#1012](https://github.com/2002Bishwajeet/journal/issues/1012)) ([fc48f2f](https://github.com/2002Bishwajeet/journal/commit/fc48f2fb04828da1b0e6ae73b567c1bf6b739641))
* **native:** serve public/_headers from the asset server ([225248c](https://github.com/2002Bishwajeet/journal/commit/225248c5bbffe990134753d973e0fb7c9902f49c)), closes [#945](https://github.com/2002Bishwajeet/journal/issues/945) [#671](https://github.com/2002Bishwajeet/journal/issues/671)


### Features

* **android:** Android target, with cleartext scoped to loopback ([5352d10](https://github.com/2002Bishwajeet/journal/commit/5352d10f94699b486b5bf6980ee2cf2333829702)), closes [#97](https://github.com/2002Bishwajeet/journal/issues/97) [#102](https://github.com/2002Bishwajeet/journal/issues/102)
* **ios:** bundle id id.biswa.journal, icons, launch screen and TestFlight release ([89b3011](https://github.com/2002Bishwajeet/journal/commit/89b3011083ae575a020eb00866709b5007172c71)), closes [#102](https://github.com/2002Bishwajeet/journal/issues/102) [#1080](https://github.com/2002Bishwajeet/journal/issues/1080)
* **ios:** hide WKWebView's form accessory bar so the editor toolbar sits on the keyboard ([#97](https://github.com/2002Bishwajeet/journal/issues/97)) ([f2ba7e0](https://github.com/2002Bishwajeet/journal/commit/f2ba7e087b7df17e8a3e41dd6ff555653769975f))
* **live-blocks:** extract the live-block runtime into @journal/live-blocks ([#1075](https://github.com/2002Bishwajeet/journal/issues/1075)) ([21908bc](https://github.com/2002Bishwajeet/journal/commit/21908bc5427d33943555390b68df558f9de8fb4d))
* **mcp:** publish_to_feed tool ([#1074](https://github.com/2002Bishwajeet/journal/issues/1074)) ([6abb850](https://github.com/2002Bishwajeet/journal/commit/6abb8501865d3008af2c060c0ff57536a452bbf3))
* **mobile:** springy toolbar scroll: rubber band and stretch past the ends, rest on a button group ([b8e378c](https://github.com/2002Bishwajeet/journal/commit/b8e378c197af780601dad6d5d751bde25cc203a0))
* **native:** isNativeApp() and the platform, set by the shell ([#101](https://github.com/2002Bishwajeet/journal/issues/101)) ([ed4c639](https://github.com/2002Bishwajeet/journal/commit/ed4c63960c920fafcf605f1af70a699960b2ce4b))
* publish a note to the feed ([#1074](https://github.com/2002Bishwajeet/journal/issues/1074)) ([50ea99c](https://github.com/2002Bishwajeet/journal/commit/50ea99c078d28390b722a8d5c911b6907438420c)), closes [odin-js#1033](https://github.com/odin-js/issues/1033)
* publish a note to the feed ([#1074](https://github.com/2002Bishwajeet/journal/issues/1074)) ([ba122ce](https://github.com/2002Bishwajeet/journal/commit/ba122ce4555e9eb7afc3a9e3aa3e7da79bc7fbda)), closes [odin-js#1033](https://github.com/odin-js/issues/1033)
* **shell:** native desktop + iOS app via Tauri v2 ([cb08eb3](https://github.com/2002Bishwajeet/journal/commit/cb08eb36ac20ec22cfc74812b7262ed721de7e24)), closes [wry#389](https://github.com/wry/issues/389) [#97](https://github.com/2002Bishwajeet/journal/issues/97) [#101](https://github.com/2002Bishwajeet/journal/issues/101) [#99](https://github.com/2002Bishwajeet/journal/issues/99) [#100](https://github.com/2002Bishwajeet/journal/issues/100)
## [2.66.7](https://github.com/2002Bishwajeet/journal/compare/v2.66.6...v2.66.7) (2026-11-11)


### Bug Fixes

* **mobile:** keep the keyboard toolbar, sheets and dialogs above the keyboard in the iOS app ([2716821](https://github.com/2002Bishwajeet/journal/commit/271682137184d07bd20c7422879c9779f618380e))
* **notes:** Back after Move to Trash no longer opens an endless spinner ([9968016](https://github.com/2002Bishwajeet/journal/commit/996801635f29a37cbadd09fa16157c64d7c33a25))
* **pwa:** no update prompt when the app already runs the waiting build ([50bacff](https://github.com/2002Bishwajeet/journal/commit/50bacff4134d517212d85363c94771dd429478af)), closes [#913](https://github.com/2002Bishwajeet/journal/issues/913)
* **sw:** let /landing/* page loads reach the landing site ([080e543](https://github.com/2002Bishwajeet/journal/commit/080e54326d579a45386e5ce2f5308cfe021f868f))
## [2.66.6](https://github.com/2002Bishwajeet/journal/compare/v2.66.5...v2.66.6) (2026-11-11)


### Bug Fixes

* **ai:** get_note takes section only after the note's outline was shown ([#1025](https://github.com/2002Bishwajeet/journal/issues/1025)) ([c251082](https://github.com/2002Bishwajeet/journal/commit/c2510823258cc47652a0029f33807d645344c19c))
* **ai:** offer get_note's section only after an outline was shown ([#1025](https://github.com/2002Bishwajeet/journal/issues/1025)) ([1cb28b6](https://github.com/2002Bishwajeet/journal/commit/1cb28b6f9bf86db319b4e52ccf7def302c87b9a6))


### Features

* **ai:** long notes as outline + section reads, per-model context window ([#1025](https://github.com/2002Bishwajeet/journal/issues/1025)) ([1ca1d0b](https://github.com/2002Bishwajeet/journal/commit/1ca1d0b03c16c3866aa6067a44fe5aed8d822a6d))
## [2.66.5](https://github.com/2002Bishwajeet/journal/compare/v2.66.4...v2.66.5) (2026-11-11)


### Bug Fixes

* **history:** drop a trashed note's version history; checkpoint hourly ([#1070](https://github.com/2002Bishwajeet/journal/issues/1070)) ([47b8624](https://github.com/2002Bishwajeet/journal/commit/47b8624bcee70f35e12e186c4c18fe53a9a600c1))
* **history:** drop snapshots only after the server confirms the trash ([#1070](https://github.com/2002Bishwajeet/journal/issues/1070)) ([2faf905](https://github.com/2002Bishwajeet/journal/commit/2faf9058ded0a0be535b02c0b342af3eb6fc84f8))
## [2.66.4](https://github.com/2002Bishwajeet/journal/compare/v2.66.3...v2.66.4) (2026-11-10)


### Bug Fixes

* **auth:** flush the sign-out wipe to IndexedDB before the reload ([#1060](https://github.com/2002Bishwajeet/journal/issues/1060)) ([6ba0f47](https://github.com/2002Bishwajeet/journal/commit/6ba0f47d6a94227f458c987c76382c0a3f37d7c8))
* **ci:** keep playwright-deps ldd scan non-fatal under pipefail ([#1063](https://github.com/2002Bishwajeet/journal/issues/1063)) ([928c7b2](https://github.com/2002Bishwajeet/journal/commit/928c7b2c1d9b02e426bfdbf4153f6cd9701e0d6d))


### Performance Improvements

* **db:** shrink the local database: WAL recycling off, snapshot byte budget, daily prune, VACUUM ([#1054](https://github.com/2002Bishwajeet/journal/issues/1054)) ([df262fe](https://github.com/2002Bishwajeet/journal/commit/df262fe9186039bd9f19debb993d64937a94b05c)), closes [#1053](https://github.com/2002Bishwajeet/journal/issues/1053)
## [2.66.3](https://github.com/2002Bishwajeet/journal/compare/v2.66.2...v2.66.3) (2026-11-10)


### Bug Fixes

* **editor:** undo and redo update the note list preview; harden load-sensitive e2e specs ([#1057](https://github.com/2002Bishwajeet/journal/issues/1057)) ([876af5b](https://github.com/2002Bishwajeet/journal/commit/876af5b338abc91570ad1ec1ebd25df0ca66b9e2))
## [2.66.2](https://github.com/2002Bishwajeet/journal/compare/v2.66.1...v2.66.2) (2026-11-10)


### Bug Fixes

* **ui:** paint the scrollbar above sticky group headers ([#1051](https://github.com/2002Bishwajeet/journal/issues/1051)) ([73eaba8](https://github.com/2002Bishwajeet/journal/commit/73eaba8b4ecde6f361626ec944e5fc138f308dc2))


### Features

* **diagnostics:** show local database size per table and add a large-account benchmark ([#1053](https://github.com/2002Bishwajeet/journal/issues/1053)) ([29e849d](https://github.com/2002Bishwajeet/journal/commit/29e849d3c4c14f85a384fcdad6f92b1d2b48dcac))
## [2.66.1](https://github.com/2002Bishwajeet/journal/compare/v2.66.0...v2.66.1) (2026-11-10)


### Bug Fixes

* **live-blocks:** keep a block's frame from taking the note's scroll on iPhone ([#1045](https://github.com/2002Bishwajeet/journal/issues/1045)) ([cbe3463](https://github.com/2002Bishwajeet/journal/commit/cbe3463c32ae44adb2cc8835041cd45a4aac3854))
* **live-blocks:** remount the frame for each document so Back leaves the note ([#1044](https://github.com/2002Bishwajeet/journal/issues/1044)) ([b2865f6](https://github.com/2002Bishwajeet/journal/commit/b2865f653c2024266ebe8f744d83d489c8520c06))
* **routing:** wait for and pull a linked note not synced yet ([#1047](https://github.com/2002Bishwajeet/journal/issues/1047)) ([af7d571](https://github.com/2002Bishwajeet/journal/commit/af7d571fadfd9d83eb1d95c9efce0869b46581ee))
# [2.66.0](https://github.com/2002Bishwajeet/journal/compare/v2.65.0...v2.66.0) (2026-11-09)


### Bug Fixes

* **mcp:** publish the tgz by ./ path so npm doesn't read it as GitHub shorthand ([#1035](https://github.com/2002Bishwajeet/journal/issues/1035)) ([ad1459f](https://github.com/2002Bishwajeet/journal/commit/ad1459f80ae73723372d85c040e8786fd8f34353))


### Features

* **ai:** remove Qwen3 4B, Qwen 2.5 3B and Hermes 3 3B from the catalogue ([6402e0c](https://github.com/2002Bishwajeet/journal/commit/6402e0c82fdf5de401f758add00cba28ed6bff4c)), closes [#1040](https://github.com/2002Bishwajeet/journal/issues/1040)
* **ai:** retire Qwen3 4B, Qwen 2.5 3B and Hermes 3 3B from the assistant picker ([ea91331](https://github.com/2002Bishwajeet/journal/commit/ea9133119e4532d3198d0ce4fa3337443d5acc79)), closes [#1023](https://github.com/2002Bishwajeet/journal/issues/1023)
* **mcp:** run journal-mcp@latest in the plugin and site guide ([#1035](https://github.com/2002Bishwajeet/journal/issues/1035)) ([546f525](https://github.com/2002Bishwajeet/journal/commit/546f525979e2e9dad29e5c637292b41bf01dcb59))
# [2.65.0](https://github.com/2002Bishwajeet/journal/compare/v2.64.0...v2.65.0) (2026-11-09)


### Features

* **ai:** Qwen3.5 2B is the assistant default, Qwen3.5 4B the higher-quality choice ([#1023](https://github.com/2002Bishwajeet/journal/issues/1023)) ([2b7eeba](https://github.com/2002Bishwajeet/journal/commit/2b7eeba2b73465ee9a31e9ded8d14779acc898ed)), closes [hi#performance](https://github.com/hi/issues/performance)
* **mcp:** npm README, banner and package metadata for journal-mcp ([#1035](https://github.com/2002Bishwajeet/journal/issues/1035)) ([52bf6ac](https://github.com/2002Bishwajeet/journal/commit/52bf6acbed7332b6c1b659c76d297536843f84fa))
* **mcp:** publish journal-mcp to npm and tell agents when it's out of date ([#1035](https://github.com/2002Bishwajeet/journal/issues/1035)) ([b736591](https://github.com/2002Bishwajeet/journal/commit/b736591e6cd12d12eadf4e1d7b16e4136e9de7d5))
# [2.64.0](https://github.com/2002Bishwajeet/journal/compare/v2.63.0...v2.64.0) (2026-11-09)


### Features

* **ai-eval:** GPU choice, speed per turn, long-note tasks ([#1022](https://github.com/2002Bishwajeet/journal/issues/1022)) ([32ae398](https://github.com/2002Bishwajeet/journal/commit/32ae398fe25e97cf8947c286a989c153b62de168))
* **export:** export a note as PDF through the print dialog ([#520](https://github.com/2002Bishwajeet/journal/issues/520)) ([18844a7](https://github.com/2002Bishwajeet/journal/commit/18844a73b72d907a6279edd0dbd24b41365b5bd7))
# [2.63.0](https://github.com/2002Bishwajeet/journal/compare/v2.62.1...v2.63.0) (2026-11-09)


### Features

* **mcp:** run_script runs agent JS in a QuickJS sandbox against the notes API ([#1005](https://github.com/2002Bishwajeet/journal/issues/1005)) ([7d04f83](https://github.com/2002Bishwajeet/journal/commit/7d04f83788e09258d582e9fb7ce13b611981a8ff))
* **mcp:** serve the authoring guide in on-demand sections ([#1004](https://github.com/2002Bishwajeet/journal/issues/1004)) ([57c30bc](https://github.com/2002Bishwajeet/journal/commit/57c30bc26520e9c6c61e2858a496f5926df43b62))
* **mcp:** share_note and get_sharing, one tool for every kind of sharing ([#325](https://github.com/2002Bishwajeet/journal/issues/325)) ([26daa92](https://github.com/2002Bishwajeet/journal/commit/26daa928a33c3afd338a023fdbacfdf05ef82862))
## [2.62.1](https://github.com/2002Bishwajeet/journal/compare/v2.62.0...v2.62.1) (2026-11-08)


### Bug Fixes

* **mobile:** keep the tab bar's hairline as a shadow so the bar stays 49 px ([#833](https://github.com/2002Bishwajeet/journal/issues/833)) ([c7d0adb](https://github.com/2002Bishwajeet/journal/commit/c7d0adb54ec10f8aa4cbcac23b7e2b4cda816750))


### Features

* **mcp:** leaner reads, outline and section reads, compact JSON, and folder moves ([#1003](https://github.com/2002Bishwajeet/journal/issues/1003)) ([90163ea](https://github.com/2002Bishwajeet/journal/commit/90163ea0d52c0c7307ab90af7eb4c58a2d265a32))
* **mobile:** translucent note header and tab bar, visible Link sheet fields ([#833](https://github.com/2002Bishwajeet/journal/issues/833)) ([5c256e6](https://github.com/2002Bishwajeet/journal/commit/5c256e68db8938d8feb6c23d94f2b329a6cbae9a))
# [2.62.0](https://github.com/2002Bishwajeet/journal/compare/v2.61.4...v2.62.0) (2026-11-08)


### Bug Fixes

* **share:** /open-shared waits for the first sync on a miss; live specs sign out for real ([79155d3](https://github.com/2002Bishwajeet/journal/commit/79155d3a0ee791b378e580a0aa64b4ec77da7b0c))


### Features

* **share:** Copy link for restricted notes; share route shows no access or not found by status ([#1002](https://github.com/2002Bishwajeet/journal/issues/1002)) ([6efcc64](https://github.com/2002Bishwajeet/journal/commit/6efcc64f04c003b40f12fe8efa8b9f1bda349156))
## [2.61.4](https://github.com/2002Bishwajeet/journal/compare/v2.61.3...v2.61.4) (2026-11-08)


### Bug Fixes

* **db:** free the PGlite lock when Chrome freezes a background page ([63897d3](https://github.com/2002Bishwajeet/journal/commit/63897d3821262b6da16bb6a83f8baeac919253e6)), closes [#1006](https://github.com/2002Bishwajeet/journal/issues/1006)
## [2.61.3](https://github.com/2002Bishwajeet/journal/compare/v2.61.2...v2.61.3) (2026-11-05)


### Bug Fixes

* **share:** a slow first upstream fetch no longer gives a link the generic card ([acd518c](https://github.com/2002Bishwajeet/journal/commit/acd518c838040fba186b4222f7434690e65ecfd0))
## [2.61.2](https://github.com/2002Bishwajeet/journal/compare/v2.61.1...v2.61.2) (2026-11-05)


### Performance Improvements

* **images:** hide the viewer's bar while zoomed without a :has() rule ([#833](https://github.com/2002Bishwajeet/journal/issues/833)) ([f58bda2](https://github.com/2002Bishwajeet/journal/commit/f58bda229dc29ecdeb931964b7a0ea850eb1ca6c))
## [2.61.1](https://github.com/2002Bishwajeet/journal/compare/v2.61.0...v2.61.1) (2026-11-05)


### Bug Fixes

* **editor:** keep the rest of a list item whose first line is a link preview ([#995](https://github.com/2002Bishwajeet/journal/issues/995)) ([afd9ddd](https://github.com/2002Bishwajeet/journal/commit/afd9ddd121626dafbd40b86a789edd6c0ed8c239))
# [2.61.0](https://github.com/2002Bishwajeet/journal/compare/v2.60.1...v2.61.0) (2026-11-04)


### Bug Fixes

* **editor:** keep a list item's leading link preview a link with tiptap 3.32.2 ([781f7cc](https://github.com/2002Bishwajeet/journal/commit/781f7cc538caf8c71e92458fca2d055cbe27cb5e))
* **images:** keep the lightbox close X in its corner; restore the zoom spec ([#787](https://github.com/2002Bishwajeet/journal/issues/787)) ([3f2ef99](https://github.com/2002Bishwajeet/journal/commit/3f2ef9995f057f259e2ed7dd198366de27a0d0a1))
* **images:** keep the lightbox Download level with the moved close X ([#787](https://github.com/2002Bishwajeet/journal/issues/787)) ([b1f9d5b](https://github.com/2002Bishwajeet/journal/commit/b1f9d5b63408bf83b35402651b831c17c1333332))
* **mobile:** sidebar collapse ends at speed; touch-only tablet margins; chips on the selected row ([#781](https://github.com/2002Bishwajeet/journal/issues/781)) ([f372831](https://github.com/2002Bishwajeet/journal/commit/f3728311b9f88455bc142c075a11d2af88a52567))
## [2.60.1](https://github.com/2002Bishwajeet/journal/compare/v2.60.0...v2.60.1) (2026-11-03)


### Bug Fixes

* **sharing:** a viewer circle slug the server accepts ([#677](https://github.com/2002Bishwajeet/journal/issues/677)) ([739ddc6](https://github.com/2002Bishwajeet/journal/commit/739ddc6beed1009a33c8599ebe808467cca8d474))
# [2.60.0](https://github.com/2002Bishwajeet/journal/compare/v2.59.0...v2.60.0) (2026-11-03)


### Bug Fixes

* **share:** keep the Link preview region in the phone sheet; skip person-share on pre-[#1993](https://github.com/2002Bishwajeet/journal/issues/1993) servers ([#979](https://github.com/2002Bishwajeet/journal/issues/979)) ([0776bd8](https://github.com/2002Bishwajeet/journal/commit/0776bd807460b0be6dfdcd292e04aac8854c58e1)), closes [#962](https://github.com/2002Bishwajeet/journal/issues/962) [#677](https://github.com/2002Bishwajeet/journal/issues/677)


### Features

* **deploy:** app stays at /, landing page at / only when signed out ([#913](https://github.com/2002Bishwajeet/journal/issues/913)) ([9d9f74b](https://github.com/2002Bishwajeet/journal/commit/9d9f74b6ebf825bfc12efed122b68e5e91bb9421))
* **deploy:** landing page at /, the app under /app/ ([#913](https://github.com/2002Bishwajeet/journal/issues/913)) ([a06c4d3](https://github.com/2002Bishwajeet/journal/commit/a06c4d3c202becc9d6bcc4839dec0d243e995c70))
* **sw:** fall back to the app shell for / after 3 s without an answer ([#913](https://github.com/2002Bishwajeet/journal/issues/913)) ([af63645](https://github.com/2002Bishwajeet/journal/commit/af636457a6c63da7b55eae3711a041c8279088d1))
* **trash:** confirm Delete forever on phone and desktop ([ff6171e](https://github.com/2002Bishwajeet/journal/commit/ff6171eb9a5748e394f82cbe36b6a1b04898b3d5))
# [2.59.0](https://github.com/2002Bishwajeet/journal/compare/v2.58.0...v2.59.0) (2026-11-03)


### Bug Fixes

* **live-blocks:** settle verifier failures for [#975](https://github.com/2002Bishwajeet/journal/issues/975) ([9578376](https://github.com/2002Bishwajeet/journal/commit/95783760b7597df1e984f5bd6230789329554bc1))
* **mobile:** polish the phone Trash rows ([#977](https://github.com/2002Bishwajeet/journal/issues/977)) ([1d56376](https://github.com/2002Bishwajeet/journal/commit/1d56376e2ab6eb7944e35062b7475d0ba9cd48c4))
* **mobile:** Safari's edge swipe-back works in Settings and other dialogs ([79ef85b](https://github.com/2002Bishwajeet/journal/commit/79ef85b6411a2228473b11c8985bd6a1fe825856))
* **session:** restore the last note only on a new launch, never on a reload or Back ([ffbc6cc](https://github.com/2002Bishwajeet/journal/commit/ffbc6cc243b26c56225a9aa96f8d3d7abfc7e681))
* **share:** push a note's last edits before making it public ([c744325](https://github.com/2002Bishwajeet/journal/commit/c744325d2874062aa2e006538f04ef7f5e90cda8))


### Features

* **live-blocks:** run without a click again; confirm links from blocks you didn't write ([#975](https://github.com/2002Bishwajeet/journal/issues/975)) ([ec5610f](https://github.com/2002Bishwajeet/journal/commit/ec5610f6b71367b78c6f7bf3169c7e8ab1f75d5b))
# [2.58.0](https://github.com/2002Bishwajeet/journal/compare/v2.57.0...v2.58.0) (2026-11-03)


### Bug Fixes

* **editor:** keep the phone image toolbar to one row below the image ([#937](https://github.com/2002Bishwajeet/journal/issues/937)) ([82023f0](https://github.com/2002Bishwajeet/journal/commit/82023f01c4af2f2464b59686eda2878d549d2fb4))
* **live-blocks:** own block ids, read-only state in memory, note-wide state cap ([#950](https://github.com/2002Bishwajeet/journal/issues/950)) ([da63852](https://github.com/2002Bishwajeet/journal/commit/da638526dcea774147a8250816c25a640b50a475))
* **mobile:** dialog overlay fades on the standard curve ([#857](https://github.com/2002Bishwajeet/journal/issues/857)) ([e92abb1](https://github.com/2002Bishwajeet/journal/commit/e92abb1aa609d836914e3d4e3493612193aef1cd))
* **mobile:** no grey status bar band above Settings and full sheets ([8fed6c4](https://github.com/2002Bishwajeet/journal/commit/8fed6c45d4fe042846edec2f1b9427903ae7c2fc))


### Features

* **mobile:** one set of motion tokens for push/pop, sheets, dialogs, tab bar and FAB ([#857](https://github.com/2002Bishwajeet/journal/issues/857)) ([a74ee65](https://github.com/2002Bishwajeet/journal/commit/a74ee6584c49d22610e87647865e33beb7e9aa1d))
# [2.57.0](https://github.com/2002Bishwajeet/journal/compare/v2.56.0...v2.57.0) (2026-11-03)


### Bug Fixes

* **ios-check:** 30 s atom cap, so a cold Safari's first script still passes ([00a2a99](https://github.com/2002Bishwajeet/journal/commit/00a2a99c17b26715eeef725712d8ab9a123155b2))
* **ios-check:** time reloads by the page's own boot mark, not a stalled poll ([e44021d](https://github.com/2002Bishwajeet/journal/commit/e44021d132eb98fc67af82cda213da14bfdd3dfc)), closes [#862](https://github.com/2002Bishwajeet/journal/issues/862) [#901](https://github.com/2002Bishwajeet/journal/issues/901)
* **live-blocks:** keep a block waiting for Run after the owner edits the note ([#947](https://github.com/2002Bishwajeet/journal/issues/947)) ([0c3406a](https://github.com/2002Bishwajeet/journal/commit/0c3406a4591d184d20ef611d8a06a59f72e7cacf))
* **menu:** run touch row actions after the action sheet closes ([8a99102](https://github.com/2002Bishwajeet/journal/commit/8a99102f5122f9ee1fde0925b2fdb19b960ebd08))
* **mobile:** note-row long press opens an action sheet on touch ([#784](https://github.com/2002Bishwajeet/journal/issues/784)) ([749a3a7](https://github.com/2002Bishwajeet/journal/commit/749a3a71ac9a343daa6f91795eadfb8743da1426))


### Features

* **live-blocks:** click-to-run for html and react blocks you didn't write ([#947](https://github.com/2002Bishwajeet/journal/issues/947)) ([ddff716](https://github.com/2002Bishwajeet/journal/commit/ddff716a3aa15f46dbb3cbdb7765796084125e69))
# [2.56.0](https://github.com/2002Bishwajeet/journal/compare/v2.55.0...v2.56.0) (2026-11-03)


### Features

* **mobile:** keep a back stack for each tab of the phone tab bar ([#859](https://github.com/2002Bishwajeet/journal/issues/859)) ([89d2edf](https://github.com/2002Bishwajeet/journal/commit/89d2edfc1e7177c2e8bbfdf09fbf308fb0a0b961))
# [2.55.0](https://github.com/2002Bishwajeet/journal/compare/v2.54.1...v2.55.0) (2026-11-03)


### Bug Fixes

* **sidebar:** load the owner photo through the service worker proxy ([#944](https://github.com/2002Bishwajeet/journal/issues/944)) ([3b6d47a](https://github.com/2002Bishwajeet/journal/commit/3b6d47a7df070799c413b7eb22c85a034a603b9f))
* **sidebar:** show the owner's public photo and own initials ([#944](https://github.com/2002Bishwajeet/journal/issues/944)) ([9964264](https://github.com/2002Bishwajeet/journal/commit/99642643ac423cb75fa9eae02437b23a65e19ec7))
* **sync:** open Settings after the status sheet's history pop ([02376ed](https://github.com/2002Bishwajeet/journal/commit/02376ed0cfe5e309fbfea58cc8634576ab8d1733))


### Features

* **mobile:** Share folder is a full sheet below the status bar ([#824](https://github.com/2002Bishwajeet/journal/issues/824)) ([4be1afe](https://github.com/2002Bishwajeet/journal/commit/4be1afeadcf44b2743873471bb05813272ff6d9d))
* **mobile:** sync status and collaborators open as bottom sheets with 44 px controls ([#828](https://github.com/2002Bishwajeet/journal/issues/828)) ([acf8a99](https://github.com/2002Bishwajeet/journal/commit/acf8a99a56cc14f8b2997034342dc28f68cd8b6b))
## [2.54.1](https://github.com/2002Bishwajeet/journal/compare/v2.54.0...v2.54.1) (2026-11-03)


### Bug Fixes

* **live-blocks:** redraw a Mermaid diagram for a new theme without reloading its frame ([#946](https://github.com/2002Bishwajeet/journal/issues/946)) ([425a248](https://github.com/2002Bishwajeet/journal/commit/425a248b1da884560737a15d17c6e633571e2acc))
* **live-blocks:** render Mermaid in the sandboxed frame, not the app DOM ([#946](https://github.com/2002Bishwajeet/journal/issues/946)) ([4adc5a4](https://github.com/2002Bishwajeet/journal/commit/4adc5a4728c6fcdcff0d970e92cdf33fffea3939))
# [2.54.0](https://github.com/2002Bishwajeet/journal/compare/v2.53.0...v2.54.0) (2026-11-03)


### Bug Fixes

* **settings:** finish the phone section list ([#831](https://github.com/2002Bishwajeet/journal/issues/831)) ([1efe348](https://github.com/2002Bishwajeet/journal/commit/1efe348906d6dfbbf2a5699e6d52a3a309b80b53))


### Features

* **settings:** grouped section list that drills into pages on phones ([#831](https://github.com/2002Bishwajeet/journal/issues/831)) ([d56e380](https://github.com/2002Bishwajeet/journal/commit/d56e380c938684ffe8bdec1f7592f7fc5349e25a))
# [2.53.0](https://github.com/2002Bishwajeet/journal/compare/v2.52.5...v2.53.0) (2026-11-02)


### Bug Fixes

* **live-blocks:** enforce frame-src and move the frame bridge to a MessageChannel ([#945](https://github.com/2002Bishwajeet/journal/issues/945)) ([ecebdbc](https://github.com/2002Bishwajeet/journal/commit/ecebdbc1d4314c07fc35e247ac4874ed58569771))
* **mcp:** apply the leak guards to link previews and mermaid URLs ([#948](https://github.com/2002Bishwajeet/journal/issues/948)) ([c11f178](https://github.com/2002Bishwajeet/journal/commit/c11f178d096a94e4c118e61e2c7c7d5820f50f34))
* **mcp:** cap external image URL length and count per write ([#948](https://github.com/2002Bishwajeet/journal/issues/948)) ([2d24793](https://github.com/2002Bishwajeet/journal/commit/2d24793e8752dac436a935a60fa85a04dcd2ce08))
* **mcp:** refuse data-bearing image URLs and report public writes ([#948](https://github.com/2002Bishwajeet/journal/issues/948)) ([980c601](https://github.com/2002Bishwajeet/journal/commit/980c601f920257177093b84f35c64d91bc85603f))


### Features

* **agent:** harden agents against untrusted note content ([#949](https://github.com/2002Bishwajeet/journal/issues/949)) ([eb50769](https://github.com/2002Bishwajeet/journal/commit/eb50769243d4c535218d11d000601f222a346408))
## [2.52.5](https://github.com/2002Bishwajeet/journal/compare/v2.52.4...v2.52.5) (2026-10-28)


### Bug Fixes

* **editor:** keep the formatting toolbar on one row and scroll it sideways ([9b99b96](https://github.com/2002Bishwajeet/journal/commit/9b99b9629201a8c69c8c6c6b8389e2ab8bede987)), closes [#840](https://github.com/2002Bishwajeet/journal/issues/840)
## [2.52.4](https://github.com/2002Bishwajeet/journal/compare/v2.52.3...v2.52.4) (2026-10-28)


### Bug Fixes

* **share:** load your own photo in People with access straight away ([08c10b7](https://github.com/2002Bishwajeet/journal/commit/08c10b7dad5de4ac2b25d70fe037e48c20f7b2e1))
* **share:** no contact lookup for our own name, and read remote profile attributes in parallel ([8d469c9](https://github.com/2002Bishwajeet/journal/commit/8d469c90c761fbc1f66eb22fab27510d226d9b48))
## [2.52.3](https://github.com/2002Bishwajeet/journal/compare/v2.52.2...v2.52.3) (2026-10-28)


### Bug Fixes

* **mobile:** status bar colour follows the in-app theme and the screen's top surface ([#893](https://github.com/2002Bishwajeet/journal/issues/893)) ([a000795](https://github.com/2002Bishwajeet/journal/commit/a0007957e2a54643ba5d5cec56efe472465d61cf))
## [2.52.2](https://github.com/2002Bishwajeet/journal/compare/v2.52.1...v2.52.2) (2026-10-28)


### Bug Fixes

* **site:** own media per page, readable code on phones, bolder notes-live moment ([5729801](https://github.com/2002Bishwajeet/journal/commit/57298012388b0e72af10fd969cba84b21f54e983))
* **site:** use a private-use placeholder instead of NUL in llms.txt text extraction ([2000713](https://github.com/2002Bishwajeet/journal/commit/2000713a24e6c42d9fb41a4f735da669c6ee5b1d))


### Features

* **ai:** label the on-device assistant Experimental and point to MCP agents ([#936](https://github.com/2002Bishwajeet/journal/issues/936)) ([8a6f061](https://github.com/2002Bishwajeet/journal/commit/8a6f061ff5e41dcca9fc25143c54f7b257531444))
* **site:** agents and pricing pages, dark demo, real product media ([f9f758a](https://github.com/2002Bishwajeet/journal/commit/f9f758aa8b8ec6781c73ccd019d72740678195d7))
* **site:** agents page setup guide and full MCP tool reference ([3fc9ad2](https://github.com/2002Bishwajeet/journal/commit/3fc9ad2e3138cdcf341dd2e8b438913a771ea0b6))
* **site:** calmer hero, tighter type, own media per placement ([94ee161](https://github.com/2002Bishwajeet/journal/commit/94ee161eb24bed6cea74387782a6992705d15ac5))
* **site:** home leads with "Your notes stay home", real app window in the hero ([2cb2571](https://github.com/2002Bishwajeet/journal/commit/2cb2571244c2db412b28e41309319d15f27b2d12))
* **site:** landing at the journal.cloudx.run root, app links to /app/ ([24adb94](https://github.com/2002Bishwajeet/journal/commit/24adb94b47848af960a3149cfbf79a70420069c6)), closes [#913](https://github.com/2002Bishwajeet/journal/issues/913)
* **site:** landing page for Journal ([1874c29](https://github.com/2002Bishwajeet/journal/commit/1874c29c19100dc426c4782abc1605317c0ed06c))
* **site:** LLM-friendly site, FAQ accordions, grouped editor features, install tabs ([efaa7c2](https://github.com/2002Bishwajeet/journal/commit/efaa7c245298d20b8d6bed3b11ad37e85de8d675))
* **site:** serif display voice, legible hero loop, tidier crops ([cb84d18](https://github.com/2002Bishwajeet/journal/commit/cb84d183432c5d966bf634ff4313cdc8cc0c8e39)), closes [#674](https://github.com/2002Bishwajeet/journal/issues/674)
## [2.52.1](https://github.com/2002Bishwajeet/journal/compare/v2.52.0...v2.52.1) (2026-10-28)


### Bug Fixes

* **mobile:** gate hand-written :hover styles and give the gallery carousel 44px controls ([#892](https://github.com/2002Bishwajeet/journal/issues/892)) ([e1086c6](https://github.com/2002Bishwajeet/journal/commit/e1086c6b3f47ff9764640d4f8300616581d1b396))
# [2.52.0](https://github.com/2002Bishwajeet/journal/compare/v2.51.0...v2.52.0) (2026-10-28)


### Features

* **notes:** a new note made in a tag list gets that tag ([#933](https://github.com/2002Bishwajeet/journal/issues/933)) ([3d5980f](https://github.com/2002Bishwajeet/journal/commit/3d5980fb27f7e957dee346d33568cf474b876a54))
# [2.51.0](https://github.com/2002Bishwajeet/journal/compare/v2.50.1...v2.51.0) (2026-10-28)


### Features

* **mobile:** large titles, real empty states, Log out in Settings and Empty Trash in a sheet ([#830](https://github.com/2002Bishwajeet/journal/issues/830)) ([a3f6a5e](https://github.com/2002Bishwajeet/journal/commit/a3f6a5ec36c208cf5abaa291d9fd5faefa0163b7))
## [2.50.1](https://github.com/2002Bishwajeet/journal/compare/v2.50.0...v2.50.1) (2026-10-28)


### Bug Fixes

* **sharing:** Escape in a filled search clears it instead of closing the dialog ([#683](https://github.com/2002Bishwajeet/journal/issues/683)) ([125d526](https://github.com/2002Bishwajeet/journal/commit/125d5261387d68d833319cd5dd308b9c4db52986))
# [2.50.0](https://github.com/2002Bishwajeet/journal/compare/v2.49.1...v2.50.0) (2026-10-28)


### Bug Fixes

* **mobile:** drop tag-on-create and FAB tests from the tab bar change ([#853](https://github.com/2002Bishwajeet/journal/issues/853)) ([f68a9ed](https://github.com/2002Bishwajeet/journal/commit/f68a9ed9ab917213d2fd8cb48a505f622e141f72))
* **mobile:** tag notes created from a tag list, keep Refresh shared notes on phones, trim long-list spec ([#853](https://github.com/2002Bishwajeet/journal/issues/853)) ([fbf02b7](https://github.com/2002Bishwajeet/journal/commit/fbf02b73640c70b08dfd58184fc75bc1328e7646))


### Features

* **mobile:** bottom tab bar (Notes, Shared, Search, Settings) on phones ([#853](https://github.com/2002Bishwajeet/journal/issues/853)) ([dd782f0](https://github.com/2002Bishwajeet/journal/commit/dd782f04782d277d01794c1bac35dca425be7a4b))
## [2.49.1](https://github.com/2002Bishwajeet/journal/compare/v2.49.0...v2.49.1) (2026-10-28)


### Bug Fixes

* **mobile:** use min-h-svh on share, sign-in and share-target pages ([#894](https://github.com/2002Bishwajeet/journal/issues/894)) ([9b3cee7](https://github.com/2002Bishwajeet/journal/commit/9b3cee74725ae8f8a2397974669439e34bc2157b))
# [2.49.0](https://github.com/2002Bishwajeet/journal/compare/v2.48.1...v2.49.0) (2026-10-28)


### Bug Fixes

* **editor:** keep the find bar in the scroll container on desktop ([#825](https://github.com/2002Bishwajeet/journal/issues/825)) ([8e6bdda](https://github.com/2002Bishwajeet/journal/commit/8e6bdda3aae3b6a52350d74075d932432d68cfa4))
* **mobile:** find bar keeps its field wide on phones; New marks are used once ([#825](https://github.com/2002Bishwajeet/journal/issues/825)) ([587f795](https://github.com/2002Bishwajeet/journal/commit/587f795fdb64c26462df26521ca8194b178c56e1)), closes [#930](https://github.com/2002Bishwajeet/journal/issues/930)


### Features

* **mobile:** every note action in a sheet from More, Find and Contents on phones, iOS-style note header ([#825](https://github.com/2002Bishwajeet/journal/issues/825)) ([2a9931f](https://github.com/2002Bishwajeet/journal/commit/2a9931f474c197385f7e0dac7dbf2197c9cac797))
## [2.48.1](https://github.com/2002Bishwajeet/journal/compare/v2.48.0...v2.48.1) (2026-10-28)


### Bug Fixes

* **routing:** Back closes a sheet that has not rendered its history entry yet ([8f53d18](https://github.com/2002Bishwajeet/journal/commit/8f53d18d7040224c40fe80aad265fd5546c5b201))
# [2.48.0](https://github.com/2002Bishwajeet/journal/compare/v2.47.2...v2.48.0) (2026-10-28)


### Bug Fixes

* **ai:** count 'instead of' as a change request; agent-edit e2e no longer scripts the read the harness now gives ([#914](https://github.com/2002Bishwajeet/journal/issues/914)) ([f8ddab9](https://github.com/2002Bishwajeet/journal/commit/f8ddab9e735b9aad967b96242e6773f3e0d55187))
* **ai:** count strikethrough, case, tick, fill, bullet, number, log and remember-to as change requests ([#914](https://github.com/2002Bishwajeet/journal/issues/914)) ([a32f418](https://github.com/2002Bishwajeet/journal/commit/a32f4189631329df60885cf27286820e8b8a1748))
* **ai:** give the open note's blocks up front instead of refusing an edit before a read ([#914](https://github.com/2002Bishwajeet/journal/issues/914)) ([fa1c19d](https://github.com/2002Bishwajeet/journal/commit/fa1c19d3b8c3ee3a85d14b7e0a364ad131d42c7a))


### Features

* **ai:** small-model tool and harness fixes: read before edit, no repeat writes, no writes for questions ([#914](https://github.com/2002Bishwajeet/journal/issues/914)) ([d0f8e36](https://github.com/2002Bishwajeet/journal/commit/d0f8e361f0d5afaff8e9c92f45bb80f4269e3c8d))
## [2.47.2](https://github.com/2002Bishwajeet/journal/compare/v2.47.1...v2.47.2) (2026-10-28)


### Bug Fixes

* **images:** on touch, show the resize handles only on the selected image ([#927](https://github.com/2002Bishwajeet/journal/issues/927)) ([28a8cf0](https://github.com/2002Bishwajeet/journal/commit/28a8cf0e5d2176c8dd3ae1a7346c6b35f90eb1df))
## [2.47.1](https://github.com/2002Bishwajeet/journal/compare/v2.47.0...v2.47.1) (2026-10-28)


### Bug Fixes

* **images:** keep the touch image toolbar inside full-width images ([#917](https://github.com/2002Bishwajeet/journal/issues/917)) ([7303da2](https://github.com/2002Bishwajeet/journal/commit/7303da2f9bac301881109148da5653659130bd26))
* **images:** on touch, show the image toolbar only while the image is selected ([#917](https://github.com/2002Bishwajeet/journal/issues/917)) ([28645bd](https://github.com/2002Bishwajeet/journal/commit/28645bd9e4eb3f7191680470501c23f8079a2984))
# [2.47.0](https://github.com/2002Bishwajeet/journal/compare/v2.46.0...v2.47.0) (2026-10-27)


### Bug Fixes

* **editor:** Done in the link sheet focuses the note inside the tap, for the iOS keyboard ([#827](https://github.com/2002Bishwajeet/journal/issues/827)) ([7a854ea](https://github.com/2002Bishwajeet/journal/commit/7a854eac855476baa650510e7d7908c10061cdc6))
* **editor:** emoji sheet search field keeps the sheet's 16 px gutter ([#827](https://github.com/2002Bishwajeet/journal/issues/827)) ([9ba7f40](https://github.com/2002Bishwajeet/journal/commit/9ba7f4059ac4e854beefc78f77bd4f0490703d7e))
* **editor:** focus through a chain, not editor.commands, under the React Compiler ([#827](https://github.com/2002Bishwajeet/journal/issues/827)) ([d2dda95](https://github.com/2002Bishwajeet/journal/commit/d2dda954ee1285c025428e3d5f4ed15c62e949a3))
* **editor:** the link sheet accepts a bare host such as example.com ([#827](https://github.com/2002Bishwajeet/journal/issues/827)) ([e4a11a8](https://github.com/2002Bishwajeet/journal/commit/e4a11a8e5e7fd1b394ba926ff5d58994768b60f1))


### Features

* **editor:** link, emoji, table, align and callout pickers as sheets on touch; slash menu docked above the keyboard toolbar ([#827](https://github.com/2002Bishwajeet/journal/issues/827)) ([4351770](https://github.com/2002Bishwajeet/journal/commit/4351770b69b6b0bd027ca388b46f732592a02c9b))
# [2.46.0](https://github.com/2002Bishwajeet/journal/compare/v2.45.0...v2.46.0) (2026-10-27)


### Bug Fixes

* **sharing:** a collaborator's edit no longer moves the owner's shared note out of its folder ([#682](https://github.com/2002Bishwajeet/journal/issues/682)) ([59a4555](https://github.com/2002Bishwajeet/journal/commit/59a4555529dd578b3793eb347b7701a1ef10baa2))
* **sharing:** keep a note removed from my list out until its sharing changes ([#682](https://github.com/2002Bishwajeet/journal/issues/682)) ([6c36f84](https://github.com/2002Bishwajeet/journal/commit/6c36f84f3a67f584e0564d881dfd6f6edd834ba8))


### Features

* **sharing:** one Share dialog for people, circles and the public link ([#682](https://github.com/2002Bishwajeet/journal/issues/682)) ([99a87e4](https://github.com/2002Bishwajeet/journal/commit/99a87e49df3d1b6d6e0a8686e3fa03ee98e7a758)), closes [#736](https://github.com/2002Bishwajeet/journal/issues/736)
# [2.45.0](https://github.com/2002Bishwajeet/journal/compare/v2.44.1...v2.45.0) (2026-10-27)


### Bug Fixes

* **images:** open the viewer on the touchend of a tap on the selected image; iOS Safari fires no click there ([#829](https://github.com/2002Bishwajeet/journal/issues/829)) ([470fd24](https://github.com/2002Bishwajeet/journal/commit/470fd24b8f4c017514dc958b04e1ff8a04680ac6))
* **images:** the crop ratios fill the editor's row on a phone, so 16:9 stays inside the gutter at 375 px ([#829](https://github.com/2002Bishwajeet/journal/issues/829)) ([f4e554c](https://github.com/2002Bishwajeet/journal/commit/f4e554cc1c5050e4193ddb89d6189e42b4057e10))


### Features

* **ai:** eval set for agent tool-call success per model ([#706](https://github.com/2002Bishwajeet/journal/issues/706)) ([97bd122](https://github.com/2002Bishwajeet/journal/commit/97bd1221ac7b63144c04ad08406c68f1d15f6e8a))
* **images:** a tap on the selected image opens the viewer on a phone; iOS check swipes it closed ([#829](https://github.com/2002Bishwajeet/journal/issues/829)) ([e66b64f](https://github.com/2002Bishwajeet/journal/commit/e66b64f4b38bf2b10ab11c5ea34b0d937717519e))
* **images:** full-screen image viewer with swipe down to close, and a full-screen image editor on phones ([#829](https://github.com/2002Bishwajeet/journal/issues/829)) ([63a3ace](https://github.com/2002Bishwajeet/journal/commit/63a3ace24208d20a7149747a9ca9e47f4e454aac))
## [2.44.1](https://github.com/2002Bishwajeet/journal/compare/v2.44.0...v2.44.1) (2026-10-27)


### Bug Fixes

* **boot:** a navigation made during startup wins over the session restore ([#905](https://github.com/2002Bishwajeet/journal/issues/905)) ([396e029](https://github.com/2002Bishwajeet/journal/commit/396e0298aa56d19c78c88a44d6a351c41af2176a))
# [2.44.0](https://github.com/2002Bishwajeet/journal/compare/v2.43.0...v2.44.0) (2026-10-27)


### Bug Fixes

* **errors:** put the error stack in the console text, so the iOS check records it ([#862](https://github.com/2002Bishwajeet/journal/issues/862)) ([eac15f6](https://github.com/2002Bishwajeet/journal/commit/eac15f66bd88944ca9019ce873268fd7a8e2de9a))
* **folders:** keep the move sheet's description for screen readers and show the current folder at full contrast ([6423196](https://github.com/2002Bishwajeet/journal/commit/642319673a781f96d54d20380a463d5c1febf2be))
* **move-sheet:** reset search on close, gate search and New folder to the sheet, 390px screenshots ([71c98ae](https://github.com/2002Bishwajeet/journal/commit/71c98aeb870748e2b793a7525b6cea803d30a3b6))


### Features

* **mobile:** move to folder as a bottom sheet with the current folder and New folder ([#826](https://github.com/2002Bishwajeet/journal/issues/826)) ([06f92c1](https://github.com/2002Bishwajeet/journal/commit/06f92c1fe9b5620b744a95520d3a452781611fc4))
# [2.43.0](https://github.com/2002Bishwajeet/journal/compare/v2.42.0...v2.43.0) (2026-10-27)


### Features

* **mobile:** a light haptic when a long press opens a row menu ([#856](https://github.com/2002Bishwajeet/journal/issues/856)) ([21f2bfd](https://github.com/2002Bishwajeet/journal/commit/21f2bfdae959a4bfebf887e975fbd9e655a6b274))
* **mobile:** native-feel e2e checks, warning haptic, reduced-motion settle, selectable sync errors ([#856](https://github.com/2002Bishwajeet/journal/issues/856)) ([ba0d90f](https://github.com/2002Bishwajeet/journal/commit/ba0d90fbe49fac27a813ad0640fd062667cdfbde))
* **mobile:** native-feel pass on the app shell ([#856](https://github.com/2002Bishwajeet/journal/issues/856)) ([6f92bb4](https://github.com/2002Bishwajeet/journal/commit/6f92bb4615a396460003189847fd9ca84c4ab613))
# [2.42.0](https://github.com/2002Bishwajeet/journal/compare/v2.41.1...v2.42.0) (2026-10-27)


### Features

* **sharing:** share a note read-only with named people ([#897](https://github.com/2002Bishwajeet/journal/issues/897)) ([fb646b7](https://github.com/2002Bishwajeet/journal/commit/fb646b70c2198a3d0312b3b30460962f1ddbf5cd)), closes [odin-core#2002](https://github.com/odin-core/issues/2002)
## [2.41.1](https://github.com/2002Bishwajeet/journal/compare/v2.41.0...v2.41.1) (2026-10-27)


### Bug Fixes

* **editor:** stop adding images past Homebase's 25-payload limit ([#876](https://github.com/2002Bishwajeet/journal/issues/876)) ([b004821](https://github.com/2002Bishwajeet/journal/commit/b0048212af1e8ca0d7185dce1aa16849edd009b9))
# [2.41.0](https://github.com/2002Bishwajeet/journal/compare/v2.40.1...v2.41.0) (2026-10-27)


### Bug Fixes

* **editor:** keep edits typed just before an iOS Safari unload ([#873](https://github.com/2002Bishwajeet/journal/issues/873)) ([a50f12a](https://github.com/2002Bishwajeet/journal/commit/a50f12a89a98d5fd63ff77b6647c61d66ad4eef1)), closes [#806](https://github.com/2002Bishwajeet/journal/issues/806)
* **editor:** keep the caret and last lines clear of the mobile toolbar and keyboard ([#790](https://github.com/2002Bishwajeet/journal/issues/790)) ([707909f](https://github.com/2002Bishwajeet/journal/commit/707909f3f364aa2a4a020afe2b65678f9440f854))
* **editor:** prune unload copies of notes never reopened ([#873](https://github.com/2002Bishwajeet/journal/issues/873)) ([18cf5de](https://github.com/2002Bishwajeet/journal/commit/18cf5de5f5c64bce50635b536d007eff96f45084))
* **sheet:** fit above the iOS keyboard when Safari shrinks innerHeight too ([#823](https://github.com/2002Bishwajeet/journal/issues/823)) ([bb3f3bd](https://github.com/2002Bishwajeet/journal/commit/bb3f3bd72ae7e2582ce0d08c45d2e9ca0179e8dd))
* **sheet:** focus the sheet, not its first control, on open; iOS drawer easing ([#823](https://github.com/2002Bishwajeet/journal/issues/823)) ([71f1fcf](https://github.com/2002Bishwajeet/journal/commit/71f1fcfbb5b396a792aed2aee50eb9377c98f2e9))
* **sheet:** follow the iOS keyboard at once instead of transitioning bottom and max-height ([#823](https://github.com/2002Bishwajeet/journal/issues/823)) ([6abac7e](https://github.com/2002Bishwajeet/journal/commit/6abac7e84d568fa90dcb58cfe43bbcd8bb14dfc3))


### Features

* **mobile:** bottom and full-screen sheet primitive with drag to dismiss and keyboard avoidance ([#823](https://github.com/2002Bishwajeet/journal/issues/823)) ([cb8c747](https://github.com/2002Bishwajeet/journal/commit/cb8c747a98fd2a14c2e73f671f09374152ecabc3))
## [2.40.1](https://github.com/2002Bishwajeet/journal/compare/v2.40.0...v2.40.1) (2026-10-27)


### Bug Fixes

* **ai:** docked panel step count, toolbar wrap and toast offset ([#840](https://github.com/2002Bishwajeet/journal/issues/840)) ([5dede82](https://github.com/2002Bishwajeet/journal/commit/5dede823779b368c8931594065bbfda5c83aa19d))
* **editor:** one toolbar on an iPad in landscape ([b6065c3](https://github.com/2002Bishwajeet/journal/commit/b6065c3629d18450261cfb578eb418af3fccc5a5))
# [2.40.0](https://github.com/2002Bishwajeet/journal/compare/v2.39.3...v2.40.0) (2026-10-27)


### Features

* **tablet:** list and note side by side on iPad portrait ([#832](https://github.com/2002Bishwajeet/journal/issues/832)) ([860d0d5](https://github.com/2002Bishwajeet/journal/commit/860d0d5f5f9605455ffc81657b2657577f79aabf))


### Reverts

* Revert "refactor: drop a state setter from the Today callback deps (#832)" ([0c7eaa0](https://github.com/2002Bishwajeet/journal/commit/0c7eaa005cab9ca085f6c87fbe6a88493c5eda81)), closes [#832](https://github.com/2002Bishwajeet/journal/issues/832)
## [2.39.3](https://github.com/2002Bishwajeet/journal/compare/v2.39.2...v2.39.3) (2026-10-26)


### Bug Fixes

* **desktop:** show the Start Writing page when no note tab is open ([9ec0c07](https://github.com/2002Bishwajeet/journal/commit/9ec0c07e1fbe7100120262cec891e2736646eedc))
## [2.39.2](https://github.com/2002Bishwajeet/journal/compare/v2.39.1...v2.39.2) (2026-10-26)


### Bug Fixes

* **routing:** skip navigate to the current path from Today and the active tab ([#858](https://github.com/2002Bishwajeet/journal/issues/858)) ([2c42457](https://github.com/2002Bishwajeet/journal/commit/2c42457c21d09dc17ab1ff306039171af71a3d24))
## [2.39.1](https://github.com/2002Bishwajeet/journal/compare/v2.39.0...v2.39.1) (2026-10-26)


### Bug Fixes

* **diagnostics:** one approval also gives Journal its drive when no app owns it ([9315b48](https://github.com/2002Bishwajeet/journal/commit/9315b48f5947b41772bd7c55ab99cd9867bbd7f8)), closes [odin-js#1003](https://github.com/odin-js/issues/1003)
# [2.39.0](https://github.com/2002Bishwajeet/journal/compare/v2.38.3...v2.39.0) (2026-10-26)


### Features

* **mobile:** New note floating action button on phones ([#878](https://github.com/2002Bishwajeet/journal/issues/878)) ([dfe1b44](https://github.com/2002Bishwajeet/journal/commit/dfe1b44e70ba24092d12e1b3ba1cd7fed1c4309f)), closes [#853](https://github.com/2002Bishwajeet/journal/issues/853)
## [2.38.3](https://github.com/2002Bishwajeet/journal/compare/v2.38.2...v2.38.3) (2026-10-26)


### Bug Fixes

* owner console drive links use the apps/{app}/drives route ([0bfa091](https://github.com/2002Bishwajeet/journal/commit/0bfa091c408d8fbb0cf9cb558fddc8816e111828))
## [2.38.2](https://github.com/2002Bishwajeet/journal/compare/v2.38.1...v2.38.2) (2026-10-26)
## [2.38.1](https://github.com/2002Bishwajeet/journal/compare/v2.38.0...v2.38.1) (2026-10-26)


### Bug Fixes

* **pwa:** maskable icon keeps the app icon's colours ([abdeb6f](https://github.com/2002Bishwajeet/journal/commit/abdeb6ffe522e6aed3beb43c29383e1b86cebc1c))
# [2.38.0](https://github.com/2002Bishwajeet/journal/compare/v2.37.0...v2.38.0) (2026-10-26)


### Bug Fixes

* **sync:** show the server's reason for a failed upload, stop retrying a 4xx, and let the user discard stuck images ([#874](https://github.com/2002Bishwajeet/journal/issues/874)) ([a14ed0d](https://github.com/2002Bishwajeet/journal/commit/a14ed0d2ce341f2a4eb795ace3115e6bf5a6d218))
# [2.37.0](https://github.com/2002Bishwajeet/journal/compare/v2.36.1...v2.37.0) (2026-10-26)


### Bug Fixes

* **diagnostics:** re-read the journal drive after the owner console fix; note older consoles ([#870](https://github.com/2002Bishwajeet/journal/issues/870)) ([cb3f3a7](https://github.com/2002Bishwajeet/journal/commit/cb3f3a7921db4be66ff8c40dd9e7fc6717afa1ee)), closes [odin-js#993](https://github.com/odin-js/issues/993)


### Features

* **diagnostics:** fix the journal drive through the extend-permissions page ([#870](https://github.com/2002Bishwajeet/journal/issues/870)) ([7a36d9d](https://github.com/2002Bishwajeet/journal/commit/7a36d9d47d8e7aac4221cb9460622592369348bb))
## [2.36.1](https://github.com/2002Bishwajeet/journal/compare/v2.36.0...v2.36.1) (2026-10-26)


### Bug Fixes

* **mobile:** keep the New button compact; 44 px tap area via ::after ([34cf125](https://github.com/2002Bishwajeet/journal/commit/34cf125cd35f343ad75c169f8092aba88e150a44))
# [2.36.0](https://github.com/2002Bishwajeet/journal/compare/v2.35.1...v2.36.0) (2026-10-26)


### Bug Fixes

* **mobile-list:** keep the sticky group header opaque on hover ([#779](https://github.com/2002Bishwajeet/journal/issues/779)) ([e166070](https://github.com/2002Bishwajeet/journal/commit/e1660704d00f48083ebaa7274b487e4448299e9c))
* **mobile-list:** settle dark screenshot, scope clip to NoteList, gate editor back on phones, robust nav flag timer ([d374038](https://github.com/2002Bishwajeet/journal/commit/d37403829220624c81db939a5a9f2094f7428ba6))
* **mobile:** in-app Back pops only when history.state.idx > 0, so a restored session still replaces ([#822](https://github.com/2002Bishwajeet/journal/issues/822)) ([2971267](https://github.com/2002Bishwajeet/journal/commit/29712675ae2e767d53bffb3f047a39c6f0f91aa5))
* **mobile:** lint-clean overlay hook; phone-safe note creation and a fresh page in the Back spec ([#822](https://github.com/2002Bishwajeet/journal/issues/822)) ([996b75b](https://github.com/2002Bishwajeet/journal/commit/996b75b54e0bad79a1b470d9d39ff09eb0a8aa1c))
* **mobile:** make the push and pop slides play, and none on popstate ([#779](https://github.com/2002Bishwajeet/journal/issues/779)) ([bae1d2d](https://github.com/2002Bishwajeet/journal/commit/bae1d2da85e0d7b0b16350ae3a571e2edcfea207))
* **mobile:** picking a Search result replaces the sheet's history entry ([#822](https://github.com/2002Bishwajeet/journal/issues/822)) ([c9b8b9e](https://github.com/2002Bishwajeet/journal/commit/c9b8b9e1e070755dce17a4fe3dd629fbb4d5d2d1))


### Features

* **mobile:** Back closes dialogs and in-app Back pops history ([#822](https://github.com/2002Bishwajeet/journal/issues/822)) ([da3b27c](https://github.com/2002Bishwajeet/journal/commit/da3b27c6fd631d603e3e1c694e8a788dd601b473))
* **mobile:** one list header, sticky group headers, 44px controls, push/pop slide ([#779](https://github.com/2002Bishwajeet/journal/issues/779)) ([a724f9e](https://github.com/2002Bishwajeet/journal/commit/a724f9ee6b4fcabe92b62930aabcf6d2f265b04c))
## [2.35.1](https://github.com/2002Bishwajeet/journal/compare/v2.35.0...v2.35.1) (2026-10-26)


### Bug Fixes

* **boot:** replace a splash stuck past 20 s with a Reload screen; iOS Safari reload check ([#806](https://github.com/2002Bishwajeet/journal/issues/806)) ([d63c8f7](https://github.com/2002Bishwajeet/journal/commit/d63c8f7b3e7ce73cad01dc1be2bd67e44ccc2371))
* **boot:** stop the database worker when Safari caches the page, so the next page can open the database ([#806](https://github.com/2002Bishwajeet/journal/issues/806)) ([ce98609](https://github.com/2002Bishwajeet/journal/commit/ce986095d700cc8f05440dde2bfbc1b48d2b879e))
* **ios:** zoom step fails when visualViewport.scale can't be read ([33cfb90](https://github.com/2002Bishwajeet/journal/commit/33cfb900823bb88948079b91502a3a0862c30f2e))
* **mobile:** sign-in error box uses the theme tokens; iOS step checks focus zoom ([#785](https://github.com/2002Bishwajeet/journal/issues/785)) ([ba5abca](https://github.com/2002Bishwajeet/journal/commit/ba5abca8ac9192dfe354ad597d5576bfe75aac97))
# [2.35.0](https://github.com/2002Bishwajeet/journal/compare/v2.34.0...v2.35.0) (2026-10-26)


### Bug Fixes

* **pwa:** keep the splash logo in place from the launch image to the JS splash ([#854](https://github.com/2002Bishwajeet/journal/issues/854)) ([599d255](https://github.com/2002Bishwajeet/journal/commit/599d255fef0b687fafcd9f1b35a8f8dac207a6a7))


### Features

* **pwa:** iOS launch images matching the splash, light and dark ([#854](https://github.com/2002Bishwajeet/journal/issues/854)) ([dbd99a8](https://github.com/2002Bishwajeet/journal/commit/dbd99a821ea82e9bc4ba103fba80c37111c3a6c6))
# [2.34.0](https://github.com/2002Bishwajeet/journal/compare/v2.33.0...v2.34.0) (2026-10-26)


### Bug Fixes

* **search:** 44px Remove/Clear targets on touch; keep focus in the search input ([#820](https://github.com/2002Bishwajeet/journal/issues/820)) ([e7d9f1f](https://github.com/2002Bishwajeet/journal/commit/e7d9f1f6d480de675c0650c1177fb7ee4c3ce018))


### Features

* **search:** show recent notes and searches, boost recent notes in ranking ([#820](https://github.com/2002Bishwajeet/journal/issues/820)) ([9167bdc](https://github.com/2002Bishwajeet/journal/commit/9167bdc9d8849abb812dbc579290e5749aa95421))
# [2.33.0](https://github.com/2002Bishwajeet/journal/compare/v2.32.1...v2.33.0) (2026-10-26)


### Bug Fixes

* **ai:** do not re-propose an edit the user rejected ([#838](https://github.com/2002Bishwajeet/journal/issues/838)) ([1512f60](https://github.com/2002Bishwajeet/journal/commit/1512f60ad0c4353078d4339bd919181616f83d6a))
* **ai:** treat a failed edit like a rejected one in the agent loop ([#838](https://github.com/2002Bishwajeet/journal/issues/838)) ([6fd2a1e](https://github.com/2002Bishwajeet/journal/commit/6fd2a1e8cc210dc4ebfcf3ef9bb009d9696c176c))
* **sharing:** list subscriptions as a maybe when the missing attribute explains a refused push ([#848](https://github.com/2002Bishwajeet/journal/issues/848)) ([0bd382e](https://github.com/2002Bishwajeet/journal/commit/0bd382e08a828e26547109e3e89cc5014bfc8715))


### Features

* **pwa:** manifest id, install screenshots, categories, one description, maskable icon ([#855](https://github.com/2002Bishwajeet/journal/issues/855)) ([f898ba1](https://github.com/2002Bishwajeet/journal/commit/f898ba1b41e02b5e15cb3d95029261adc85a066d))
* **sharing:** guide the owner through all three journal drive fixes for share pushes ([#848](https://github.com/2002Bishwajeet/journal/issues/848)) ([a086539](https://github.com/2002Bishwajeet/journal/commit/a08653906a05747ba8b1c83077b19d963ae9b766))
## [2.32.1](https://github.com/2002Bishwajeet/journal/compare/v2.32.0...v2.32.1) (2026-10-26)


### Bug Fixes

* **editor:** Tab in a paragraph moves focus instead of indenting ([#841](https://github.com/2002Bishwajeet/journal/issues/841)) ([c1a4058](https://github.com/2002Bishwajeet/journal/commit/c1a4058dd707466066ed4523ecab0a241cd1cb2c))
* **mobile:** 16 px text fields on touch, drop the viewport zoom lock, fit sign-in on phones ([#785](https://github.com/2002Bishwajeet/journal/issues/785)) ([8c4dfc4](https://github.com/2002Bishwajeet/journal/commit/8c4dfc4240413c4e95c98f494dca7aa9a2e05da6))
* **mobile:** readable sign-in error in both themes, with a contrast check ([#785](https://github.com/2002Bishwajeet/journal/issues/785)) ([274f423](https://github.com/2002Bishwajeet/journal/commit/274f423e4932f9719f926734cc7de03f74ca3a46))
# [2.32.0](https://github.com/2002Bishwajeet/journal/compare/v2.31.0...v2.32.0) (2026-10-26)


### Bug Fixes

* **mobile:** direction-locked swipe-to-delete and non-passive pull-to-refresh in the note list ([#778](https://github.com/2002Bishwajeet/journal/issues/778)) ([4ac1e44](https://github.com/2002Bishwajeet/journal/commit/4ac1e44feea9f6c0283421f7843de77abbbdd321))
# [2.31.0](https://github.com/2002Bishwajeet/journal/compare/v2.30.1...v2.31.0) (2026-10-26)


### Bug Fixes

* **search:** keep the phone sheet above the iOS keyboard with followKeyboard, check it in the iOS Safari job ([#780](https://github.com/2002Bishwajeet/journal/issues/780)) ([e2da63e](https://github.com/2002Bishwajeet/journal/commit/e2da63e6160f926dff3802962d2f1763c0ccd806))


### Features

* **mobile:** search is a full-screen sheet with Cancel, above the keyboard ([#780](https://github.com/2002Bishwajeet/journal/issues/780)) ([bb92313](https://github.com/2002Bishwajeet/journal/commit/bb92313e77deef3e037ddeebe5c6c240f2fc0a3c))
## [2.30.1](https://github.com/2002Bishwajeet/journal/compare/v2.30.0...v2.30.1) (2026-10-26)


### Bug Fixes

* **sidebar:** no collapse rail on phones, full width on tablets, 44px tap targets ([#776](https://github.com/2002Bishwajeet/journal/issues/776)) ([1c0f20a](https://github.com/2002Bishwajeet/journal/commit/1c0f20a2996d2f64700e5c87da518f760923d6b3))
# [2.30.0](https://github.com/2002Bishwajeet/journal/compare/v2.29.1...v2.30.0) (2026-10-26)


### Bug Fixes

* **sharing:** detect share notifications off on drives without allowSubscriptions ([#817](https://github.com/2002Bishwajeet/journal/issues/817)) ([5fdf9c9](https://github.com/2002Bishwajeet/journal/commit/5fdf9c9d8ca95150204c9f620d93e8bf05e49401)), closes [#763](https://github.com/2002Bishwajeet/journal/issues/763) [homebase-id/odin-core#1999](https://github.com/homebase-id/odin-core/issues/1999)


### Features

* **sharing:** stop sending the invite file (615) when sharing a note ([#747](https://github.com/2002Bishwajeet/journal/issues/747)) ([28cc61d](https://github.com/2002Bishwajeet/journal/commit/28cc61d22c60ca1087d9962b741abb4b7e89696a))
## [2.29.1](https://github.com/2002Bishwajeet/journal/compare/v2.29.0...v2.29.1) (2026-10-26)


### Bug Fixes

* **dialogs:** 44px close and footer buttons, left header, dvh cap, dark outlines ([#783](https://github.com/2002Bishwajeet/journal/issues/783)) ([141d092](https://github.com/2002Bishwajeet/journal/commit/141d0923c5cb578700d23227152d5eec3eda8a67))
* **dialogs:** keep footer buttons above the iOS keyboard; fix screenshot theme labels ([#783](https://github.com/2002Bishwajeet/journal/issues/783)) ([deb443b](https://github.com/2002Bishwajeet/journal/commit/deb443b7ec1794e6c174e5c3590ecf46d421099c))
* **dialogs:** version history sheet opts out of the dvh cap on phones ([#783](https://github.com/2002Bishwajeet/journal/issues/783)) ([ab4de8e](https://github.com/2002Bishwajeet/journal/commit/ab4de8e64ed4be93d659df036561213567cef008))
# [2.29.0](https://github.com/2002Bishwajeet/journal/compare/v2.28.0...v2.29.0) (2026-10-26)


### Bug Fixes

* **ai:** dedupe repeated agent tool calls and force an answer ([#814](https://github.com/2002Bishwajeet/journal/issues/814)) ([e2e3502](https://github.com/2002Bishwajeet/journal/commit/e2e350263a557f423979daa715e3a1115e0605c8))
* **ai:** keep the note 480px wide beside the docked assistant, and keep focus in the panel ([#704](https://github.com/2002Bishwajeet/journal/issues/704)) ([2e79b39](https://github.com/2002Bishwajeet/journal/commit/2e79b397b8fcee6f0c3c33ab2a70a351af36b71d))
* **editor:** keep the mobile formatting toolbar on the keyboard and keep focus on tap ([#789](https://github.com/2002Bishwajeet/journal/issues/789)) ([caca4a4](https://github.com/2002Bishwajeet/journal/commit/caca4a42d100b44fad8d5ea6c2b6c9754deff7e1))
* **menus:** keep a long-press menu on screen in the middle of a row ([#777](https://github.com/2002Bishwajeet/journal/issues/777)) ([2d7997d](https://github.com/2002Bishwajeet/journal/commit/2d7997df5e9697ee92bc3bd64fb9480f5affc9ff))
* **sidebar:** keep the folder options button on screen on phones ([#777](https://github.com/2002Bishwajeet/journal/issues/777)) ([8d4b8ae](https://github.com/2002Bishwajeet/journal/commit/8d4b8aeb756eb421cf9d6c63985b5ac277d60850))
* **theme:** raise the dark destructive token to WCAG AA ([#777](https://github.com/2002Bishwajeet/journal/issues/777)) ([0b2f15f](https://github.com/2002Bishwajeet/journal/commit/0b2f15fb985c3b7ab6360981aa13a78613cfae11)), closes [#7f1d1d](https://github.com/2002Bishwajeet/journal/issues/7f1d1d) [#f87171](https://github.com/2002Bishwajeet/journal/issues/f87171) [#1C1B1A](https://github.com/2002Bishwajeet/journal/issues/1C1B1A)


### Features

* **ai:** dock the assistant beside the note and polish its states ([#704](https://github.com/2002Bishwajeet/journal/issues/704)) ([588bb1b](https://github.com/2002Bishwajeet/journal/commit/588bb1becfcec5a1a5f29b6e5ebc67a282e281b7))
* **mobile:** visible options button for folder and note rows, touch-sized menus ([#777](https://github.com/2002Bishwajeet/journal/issues/777)) ([b717c4a](https://github.com/2002Bishwajeet/journal/commit/b717c4aa44cd59198593dba7c194a47744f2d9ef))
# [2.28.0](https://github.com/2002Bishwajeet/journal/compare/v2.27.0...v2.28.0) (2026-10-25)


### Features

* **sharing:** send a share push and pull the owner when it arrives ([#745](https://github.com/2002Bishwajeet/journal/issues/745)) ([3b17e47](https://github.com/2002Bishwajeet/journal/commit/3b17e476df4094d5fa3c60c8ed9491d8124eaefb))
# [2.27.0](https://github.com/2002Bishwajeet/journal/compare/v2.26.1...v2.27.0) (2026-10-25)


### Bug Fixes

* **editor:** open version history on a phone from a More menu ([#792](https://github.com/2002Bishwajeet/journal/issues/792)) ([073c389](https://github.com/2002Bishwajeet/journal/commit/073c389de0fd76c8f40b88eb6e447fe369169d19))
## [2.26.1](https://github.com/2002Bishwajeet/journal/compare/v2.26.0...v2.26.1) (2026-10-25)


### Bug Fixes

* **ai:** drop web-llm's empty think block and stop after two non-JSON replies ([#796](https://github.com/2002Bishwajeet/journal/issues/796)) ([47052c1](https://github.com/2002Bishwajeet/journal/commit/47052c1dde8b7258f775d862136bcd996aaab016))
# [2.26.0](https://github.com/2002Bishwajeet/journal/compare/v2.25.0...v2.26.0) (2026-10-25)


### Bug Fixes

* **editor:** make table, image, find-bar and edit-preview controls tappable on phones ([#791](https://github.com/2002Bishwajeet/journal/issues/791)) ([0b747c0](https://github.com/2002Bishwajeet/journal/commit/0b747c08517fd47e60041f0a083dc4c7d1cccf72))
* **push:** keep tracked connections tracked when re-subscribe fails ([f3ed907](https://github.com/2002Bishwajeet/journal/commit/f3ed907ca2221c06e14183e2188443e6a486a01d))
* **settings:** full-screen sheet at 640-767px; scroll active tab only on section change ([#782](https://github.com/2002Bishwajeet/journal/issues/782)) ([dc04683](https://github.com/2002Bishwajeet/journal/commit/dc046831cd9e67f3f64f4f77672727dfd37ef820))
* **settings:** keep a manually scrolled tab strip across re-renders ([#782](https://github.com/2002Bishwajeet/journal/issues/782)) ([8c95593](https://github.com/2002Bishwajeet/journal/commit/8c95593992fe5dbddd43a7421aa2b40b9b096a89))
* **settings:** pin the phone sheet to the corner so 393px leaves no seam ([#782](https://github.com/2002Bishwajeet/journal/issues/782)) ([12207c4](https://github.com/2002Bishwajeet/journal/commit/12207c47607da13d4692d16032a7d0fe8bb77291))
* **sharing:** unsubscribe a removed connection's Journal peer push ([#757](https://github.com/2002Bishwajeet/journal/issues/757)) ([fceb8ca](https://github.com/2002Bishwajeet/journal/commit/fceb8cadb0fe9f570d1a5dd7b37099cf0824c49e))


### Features

* **settings:** full-screen sheet and scroll-aware tab strip on phones ([#782](https://github.com/2002Bishwajeet/journal/issues/782)) ([60cf035](https://github.com/2002Bishwajeet/journal/commit/60cf035a508c82be63d305b14743f57b88cdbe91))


### Reverts

* Revert "TEMP: known-bad page to prove the iOS checks fail (revert)" ([e8d4bb9](https://github.com/2002Bishwajeet/journal/commit/e8d4bb95151706e22945f31533ab761728455ff7))
* Revert "TEMP: h-dvh shell to prove the iOS job can go green (revert; real fix is #775)" ([aebe061](https://github.com/2002Bishwajeet/journal/commit/aebe061014622b9f0e49fccfab3351f902fa282b)), closes [#775](https://github.com/2002Bishwajeet/journal/issues/775)
# [2.25.0](https://github.com/2002Bishwajeet/journal/compare/v2.24.0...v2.25.0) (2026-10-25)


### Bug Fixes

* **mobile:** fit the real screen with dvh, one viewport meta and side safe areas ([#775](https://github.com/2002Bishwajeet/journal/issues/775)) ([97faf84](https://github.com/2002Bishwajeet/journal/commit/97faf8468079b87063fcb8c53d2100a445484173))
* **mobile:** sidebar background runs under the home indicator; focus exit pill sits below the note header ([#775](https://github.com/2002Bishwajeet/journal/issues/775)) ([dc8d631](https://github.com/2002Bishwajeet/journal/commit/dc8d63123834afd55c7a449240f22d3a015a649c))
* **ui:** keep dialogs open when a toast is tapped, add toast safe-area offset and 44px buttons ([#786](https://github.com/2002Bishwajeet/journal/issues/786)) ([88ea12e](https://github.com/2002Bishwajeet/journal/commit/88ea12e6bf52c835ffc39cc82ed05b31dd696be8))
# [2.24.0](https://github.com/2002Bishwajeet/journal/compare/v2.23.1...v2.24.0) (2026-10-25)


### Bug Fixes

* **diagnostics:** close redaction gaps, align tappable item rows ([35a3320](https://github.com/2002Bishwajeet/journal/commit/35a3320cb660e7410dda4a41c51223ddce21e099))
* **diagnostics:** keep logged objects out of the report and retry log load ([#800](https://github.com/2002Bishwajeet/journal/issues/800)) ([3a31f9f](https://github.com/2002Bishwajeet/journal/commit/3a31f9fd4adff24e62e8537a271887506a6c69ec))


### Features

* **settings:** add Diagnostics for pending sync items, errors, retry and a redacted report ([#800](https://github.com/2002Bishwajeet/journal/issues/800)) ([33c65d8](https://github.com/2002Bishwajeet/journal/commit/33c65d81b26de97e9dc77d3f029eb0f65f5f9678))
## [2.23.1](https://github.com/2002Bishwajeet/journal/compare/v2.23.0...v2.23.1) (2026-10-24)


### Bug Fixes

* **editor:** hide AI slash commands on phones ([#793](https://github.com/2002Bishwajeet/journal/issues/793)) ([a6613e5](https://github.com/2002Bishwajeet/journal/commit/a6613e56d356978d4dd296dc994bb2103d2dae51))
# [2.23.0](https://github.com/2002Bishwajeet/journal/compare/v2.22.1...v2.23.0) (2026-10-24)


### Bug Fixes

* **share:** rebuild a note's publish re-upload once on a version conflict ([#760](https://github.com/2002Bishwajeet/journal/issues/760)) ([7aaf80f](https://github.com/2002Bishwajeet/journal/commit/7aaf80f512c1026e8f84709e9f84747c35cf114f)), closes [#689](https://github.com/2002Bishwajeet/journal/issues/689)
* **sharing:** remove a revoked shared note and keep a leftover invite from restoring it ([#748](https://github.com/2002Bishwajeet/journal/issues/748)) ([2e1bedf](https://github.com/2002Bishwajeet/journal/commit/2e1bedf7b69bd9505af7a3ff381b40c7fd99a8f6))
* **sync:** serialize note pushes so publishing an unsynced note cannot race the sync push ([#760](https://github.com/2002Bishwajeet/journal/issues/760)) ([34e3ac6](https://github.com/2002Bishwajeet/journal/commit/34e3ac6270521b6a667d784da1aed702b51d12e7))


### Features

* **sync:** push the note owner when a collaborator edits ([#746](https://github.com/2002Bishwajeet/journal/issues/746)) ([2f1b3d9](https://github.com/2002Bishwajeet/journal/commit/2f1b3d951bcec410865816b65862cdf88441f4f8))
## [2.22.1](https://github.com/2002Bishwajeet/journal/compare/v2.22.0...v2.22.1) (2026-10-24)


### Bug Fixes

* **sw:** show other Homebase apps' pushes as one quiet notification ([638ff4c](https://github.com/2002Bishwajeet/journal/commit/638ff4c592a169336f44a911c92ca976c413c210)), closes [homebase-id/odin-core#2006](https://github.com/homebase-id/odin-core/issues/2006)
# [2.22.0](https://github.com/2002Bishwajeet/journal/compare/v2.21.0...v2.22.0) (2026-10-24)


### Features

* **ai:** agent appends to other notes and creates notes through approval ([#702](https://github.com/2002Bishwajeet/journal/issues/702)) ([9555458](https://github.com/2002Bishwajeet/journal/commit/95554584654c29bb8deec18b7735fcb37f11c55e))
# [2.21.0](https://github.com/2002Bishwajeet/journal/compare/v2.20.0...v2.21.0) (2026-10-24)


### Features

* **settings:** send a test notification from Settings > Notifications ([f3d25f8](https://github.com/2002Bishwajeet/journal/commit/f3d25f81ad5a7790aaa2b4be8bbc609b5be51130))
# [2.20.0](https://github.com/2002Bishwajeet/journal/compare/v2.19.0...v2.20.0) (2026-10-24)


### Features

* **ai:** register Journal's tools with WebMCP where the browser supports it ([#705](https://github.com/2002Bishwajeet/journal/issues/705)) ([181a002](https://github.com/2002Bishwajeet/journal/commit/181a002a5b5056f10f7d11613a5f192478e4236e))
# [2.19.0](https://github.com/2002Bishwajeet/journal/compare/v2.18.0...v2.19.0) (2026-10-24)


### Features

* **ai:** editor rewrite uses the agent's edit preview, remove AISuggestionOverlay ([#703](https://github.com/2002Bishwajeet/journal/issues/703)) ([4fb3c11](https://github.com/2002Bishwajeet/journal/commit/4fb3c11a448b2b96c0b09a91a5416e1e2e525a89))
# [2.18.0](https://github.com/2002Bishwajeet/journal/compare/v2.17.3...v2.18.0) (2026-10-24)


### Bug Fixes

* clearer notification status copy ([56fbc22](https://github.com/2002Bishwajeet/journal/commit/56fbc22c403324228496a57660622cbe69ce1d40))
* **editor:** call the parent table markdown parser through this.parent ([3195dbe](https://github.com/2002Bishwajeet/journal/commit/3195dbe7a3547db498a55c27140f74522a452e23))
* **editor:** keep the gallery drop indicator through Chrome's spurious dragleave ([c3c6389](https://github.com/2002Bishwajeet/journal/commit/c3c6389eaa982b9505e87c56ed21e9094075a506))
* **editor:** keep the Yjs UndoManager alive when plugin views are recreated ([e4cd6b7](https://github.com/2002Bishwajeet/journal/commit/e4cd6b7bc00b8ee89aa92433aed66345c06a5d43))
* **editor:** no blank line above an image alone on its line ([631a5a9](https://github.com/2002Bishwajeet/journal/commit/631a5a97024ced411b9495de5660ee20e5bb4e36))
* **pwa:** show a notification for every push, so Chrome never shows its background notice ([#744](https://github.com/2002Bishwajeet/journal/issues/744)) ([bcf3a3f](https://github.com/2002Bishwajeet/journal/commit/bcf3a3f21d1cdde59a98091c4901aef271c20f46))
* **sharing:** restore pullOwnerNow for [#745](https://github.com/2002Bishwajeet/journal/issues/745) ([#732](https://github.com/2002Bishwajeet/journal/issues/732)) ([8fbf317](https://github.com/2002Bishwajeet/journal/commit/8fbf317283b0bb1e46300b6ce39de88626562aa1))
* **sidebar:** 44px tap target and tooltip for the shared-notes refresh button ([01d34b4](https://github.com/2002Bishwajeet/journal/commit/01d34b4d71018693e93843f3b15281d0f60dd89c))


### Features

* **pwa:** show Journal web pushes and add a Notifications opt-in ([#744](https://github.com/2002Bishwajeet/journal/issues/744)) ([a7b2098](https://github.com/2002Bishwajeet/journal/commit/a7b2098ddaac56aca3d0f431c6bd6ee986ed199f))
* **sharing:** find shared notes by pulling from connections ([#732](https://github.com/2002Bishwajeet/journal/issues/732)) ([369e736](https://github.com/2002Bishwajeet/journal/commit/369e736254f9f6e17d9ee4a351430fc3ac990913)), closes [#745](https://github.com/2002Bishwajeet/journal/issues/745)
## [2.17.3](https://github.com/2002Bishwajeet/journal/compare/v2.17.2...v2.17.3) (2026-10-24)


### Bug Fixes

* neutral permission prompt copy; a backdrop tap no longer dismisses it ([74a4fdc](https://github.com/2002Bishwajeet/journal/commit/74a4fdc2b07f7a7a3ab2d026de097453748d0c59))
* say which permissions are missing and why, and allow Not now ([2eac676](https://github.com/2002Bishwajeet/journal/commit/2eac67692a52f8ccc4ae6d2c950744ab3d98b538))
## [2.17.2](https://github.com/2002Bishwajeet/journal/compare/v2.17.1...v2.17.2) (2026-10-24)


### Bug Fixes

* **deps:** bump zod to 4.6.7 (security alert [#146](https://github.com/2002Bishwajeet/journal/issues/146)) ([a8392f7](https://github.com/2002Bishwajeet/journal/commit/a8392f7ea57c7acdcb5d5e9afb4b1f1ffd8daecf))
## [2.17.1](https://github.com/2002Bishwajeet/journal/compare/v2.17.0...v2.17.1) (2026-10-24)


### Bug Fixes

* **whats-new:** let the What's new list scroll on phones ([61e95ee](https://github.com/2002Bishwajeet/journal/commit/61e95eec03004f7062940454d7299e94a21ef906))
# [2.17.0](https://github.com/2002Bishwajeet/journal/compare/v2.16.0...v2.17.0) (2026-10-24)


### Bug Fixes

* **sharing:** subscribe peer push when the server refuses the list; share the app socket ([#743](https://github.com/2002Bishwajeet/journal/issues/743)) ([e0c2d68](https://github.com/2002Bishwajeet/journal/commit/e0c2d68c18a4da0c88e1ce9071d989473ed8a55a))


### Features

* **sharing:** enroll recipients of existing shares in the app circle once ([#734](https://github.com/2002Bishwajeet/journal/issues/734)) ([f71b369](https://github.com/2002Bishwajeet/journal/commit/f71b3696d795075c919ed0ca7d858ec0a7d5d715))
* **sharing:** subscribe to each connection's peer push and ask for SendPushNotifications at sign-in ([#743](https://github.com/2002Bishwajeet/journal/issues/743)) ([09cf8b3](https://github.com/2002Bishwajeet/journal/commit/09cf8b3a3a6c65b8ed8e64ade11ae2f7d6b9d677))
# [2.16.0](https://github.com/2002Bishwajeet/journal/compare/v2.15.3...v2.16.0) (2026-10-24)


### Bug Fixes

* **ai:** keep the Accept/Reject bar left of the assistant panel ([#701](https://github.com/2002Bishwajeet/journal/issues/701)) ([5264da5](https://github.com/2002Bishwajeet/journal/commit/5264da55345e1b7608d8197a0545051ab60262b2))
* **ai:** polish the edit preview after visual review ([#701](https://github.com/2002Bishwajeet/journal/issues/701)) ([93e39b8](https://github.com/2002Bishwajeet/journal/commit/93e39b8fa45459a3ab176d7e1fc3c0c468dd6be8))


### Features

* **ai:** preview agent edits in the note with Accept / Reject and one-step undo ([#701](https://github.com/2002Bishwajeet/journal/issues/701)) ([90f1782](https://github.com/2002Bishwajeet/journal/commit/90f1782b4cc55dbd974b41bd3186e4bd6416a20c))
## [2.15.3](https://github.com/2002Bishwajeet/journal/compare/v2.15.2...v2.15.3) (2026-10-24)


### Bug Fixes

* **export:** add journal-export.json marker so a one-folder export imports into its folder ([#750](https://github.com/2002Bishwajeet/journal/issues/750)) ([1511434](https://github.com/2002Bishwajeet/journal/commit/1511434e9f6a3004432dcfae6cd8e783cbb63c41))
## [2.15.2](https://github.com/2002Bishwajeet/journal/compare/v2.15.1...v2.15.2) (2026-10-23)


### Bug Fixes

* **sidebar:** collapsed rail shows every folder tile in full; agent access selects line up ([c4ca97f](https://github.com/2002Bishwajeet/journal/commit/c4ca97fd3fa8424eb15f10a5d5d2d389aa36f7f6))
* **sidebar:** stronger light-mode rail tiles and a clearer shared badge ([1fd4fd0](https://github.com/2002Bishwajeet/journal/commit/1fd4fd0b52f5e64fa121d4400ac2974462701afd))
## [2.15.1](https://github.com/2002Bishwajeet/journal/compare/v2.15.0...v2.15.1) (2026-10-23)
# [2.15.0](https://github.com/2002Bishwajeet/journal/compare/v2.14.0...v2.15.0) (2026-10-23)


### Features

* **sharing:** app-owned Journal shares circle gives recipients drive access ([#730](https://github.com/2002Bishwajeet/journal/issues/730)) ([157b8f0](https://github.com/2002Bishwajeet/journal/commit/157b8f0c7ecf6a5956e751d2f71018111729f3e2))
* **sharing:** show the Read-only message once in the share dialog ([#730](https://github.com/2002Bishwajeet/journal/issues/730)) ([c1d109f](https://github.com/2002Bishwajeet/journal/commit/c1d109fa6fa2466f963be97eace0f1e7c6d2096d))
# [2.14.0](https://github.com/2002Bishwajeet/journal/compare/v2.13.1...v2.14.0) (2026-10-23)


### Features

* **ai:** the chat panel becomes the local agent with tool steps and Stop, web search removed ([#699](https://github.com/2002Bishwajeet/journal/issues/699)) ([32d5ac6](https://github.com/2002Bishwajeet/journal/commit/32d5ac653e7b02fa210f24b4cf7c082517d56885))
## [2.13.1](https://github.com/2002Bishwajeet/journal/compare/v2.13.0...v2.13.1) (2026-10-23)


### Bug Fixes

* **sharing:** take invite author from the sender, not invite content ([#733](https://github.com/2002Bishwajeet/journal/issues/733)) ([8cff47e](https://github.com/2002Bishwajeet/journal/commit/8cff47ee3e654a9e45909c9333407519b80a154b))
# [2.13.0](https://github.com/2002Bishwajeet/journal/compare/v2.12.0...v2.13.0) (2026-10-23)


### Bug Fixes

* **import:** escape backslashes in Notion table cells and link labels ([#595](https://github.com/2002Bishwajeet/journal/issues/595)) ([5713ec9](https://github.com/2002Bishwajeet/journal/commit/5713ec91a00467378fe0193184ebb272c51b2e7a))


### Features

* **agent:** local ReadDeps over PGlite with FTS search snippets ([#697](https://github.com/2002Bishwajeet/journal/issues/697)) ([c385d1d](https://github.com/2002Bishwajeet/journal/commit/c385d1de9d1030c10b895b2938e1222a43758df1))
* **ai:** editor-operation tools for the open note ([#700](https://github.com/2002Bishwajeet/journal/issues/700)) ([88e05ab](https://github.com/2002Bishwajeet/journal/commit/88e05ab3f56f4d6a9753db3dbd25c89363cdb20e))
* **ai:** local agent loop with schema-forced tool calls, step cap and trimming ([#698](https://github.com/2002Bishwajeet/journal/issues/698)) ([a5b2fc1](https://github.com/2002Bishwajeet/journal/commit/a5b2fc11a7974b4f12bab8d123312d290f79eaca))
* **import:** import Notion Markdown & CSV exports ([#595](https://github.com/2002Bishwajeet/journal/issues/595)) ([0580fb6](https://github.com/2002Bishwajeet/journal/commit/0580fb69bf8f709687efac1c5a06d012b9605c1b))
# [2.12.0](https://github.com/2002Bishwajeet/journal/compare/v2.11.8...v2.12.0) (2026-10-23)


### Bug Fixes

* **e2e:** live teardown unshares and deletes e2e folders older than 1h ([#638](https://github.com/2002Bishwajeet/journal/issues/638)) ([09d828c](https://github.com/2002Bishwajeet/journal/commit/09d828cfed8072c668e98430ddfca0e4026ce45c))
* **editor:** the content save no longer writes a stale title back ([#686](https://github.com/2002Bishwajeet/journal/issues/686)) ([30cf8bd](https://github.com/2002Bishwajeet/journal/commit/30cf8bde019598d304b567134692fcd82c43380a)), closes [#441](https://github.com/2002Bishwajeet/journal/issues/441)
* **export:** de-duplicate note and asset names in the export zip ([#592](https://github.com/2002Bishwajeet/journal/issues/592)) ([0899015](https://github.com/2002Bishwajeet/journal/commit/0899015e3d23b582f37874d5dbda31fedd292af6))
* **sharing:** invites reach all circle members, revoke reaches recipients, ignore own invite ([#680](https://github.com/2002Bishwajeet/journal/issues/680)) ([1b8fed9](https://github.com/2002Bishwajeet/journal/commit/1b8fed966b4ed493c4014918451a373dc59e0e5e))
* **sharing:** keep a revoke that lands right after a peer edit ([#689](https://github.com/2002Bishwajeet/journal/issues/689)) ([a5bd2fa](https://github.com/2002Bishwajeet/journal/commit/a5bd2fa9a2d6a0414eecf589d3329977fdb1d5fa))
* **sync:** show folders and notes made during a bulk first pull ([#637](https://github.com/2002Bishwajeet/journal/issues/637)) ([26984f8](https://github.com/2002Bishwajeet/journal/commit/26984f87126ea305153870bab85955a946e7ac72)), closes [#153](https://github.com/2002Bishwajeet/journal/issues/153)


### Features

* **ai:** a model per job and a requirements check before any download ([#695](https://github.com/2002Bishwajeet/journal/issues/695)) ([46aa7f7](https://github.com/2002Bishwajeet/journal/commit/46aa7f7cd0f733d8d8225349c64a52f9858b06ed))
* **harness:** inline evidence images and cheaper runs for small issues ([#667](https://github.com/2002Bishwajeet/journal/issues/667)) ([161de48](https://github.com/2002Bishwajeet/journal/commit/161de4814b93a553cb93130ae7cd4f46505d13de))
* **import:** resolve Obsidian vault wiki links, embeds, tags and callouts ([#593](https://github.com/2002Bishwajeet/journal/issues/593)) ([467726f](https://github.com/2002Bishwajeet/journal/commit/467726fcb4b23c7fb3814f5a3713bcfe235432da))
* **security:** ship a Report-Only Content-Security-Policy for the app and share pages ([#671](https://github.com/2002Bishwajeet/journal/issues/671)) ([247cee8](https://github.com/2002Bishwajeet/journal/commit/247cee8c3b769e8783ce29b4a1da68e752009e45))


### Performance Improvements

* **editor:** load KaTeX and code grammars only when a note has math or code ([#673](https://github.com/2002Bishwajeet/journal/issues/673)) ([2c29229](https://github.com/2002Bishwajeet/journal/commit/2c29229ad3d0ae00095352b80cb9d8da644214fb))
## [2.11.8](https://github.com/2002Bishwajeet/journal/compare/v2.11.7...v2.11.8) (2026-10-14)


### Bug Fixes

* **share:** drop a stale card image when an MCP cover change can't redraw it ([#658](https://github.com/2002Bishwajeet/journal/issues/658)) ([6a389fd](https://github.com/2002Bishwajeet/journal/commit/6a389fdc320c61686d8c4e65a35a38380206ae60))
* **share:** keep literal dollar signs as text, not inline math ([#656](https://github.com/2002Bishwajeet/journal/issues/656)) ([4cbef15](https://github.com/2002Bishwajeet/journal/commit/4cbef15ac9d32fa35f56378b5af02b901a82588d))


### Features

* **mcp:** advise cropping and resizing cover images ([#657](https://github.com/2002Bishwajeet/journal/issues/657)) ([26a4e48](https://github.com/2002Bishwajeet/journal/commit/26a4e48807cff269c938e88d0cbe8ad37f8e94d6))
## [2.11.7](https://github.com/2002Bishwajeet/journal/compare/v2.11.6...v2.11.7) (2026-10-14)


### Bug Fixes

* **share:** highlight short last sections in the outline at the end of the page ([#655](https://github.com/2002Bishwajeet/journal/issues/655)) ([9e042b4](https://github.com/2002Bishwajeet/journal/commit/9e042b48f457cf27a52d779839e59fc76c93642a))
## [2.11.6](https://github.com/2002Bishwajeet/journal/compare/v2.11.5...v2.11.6) (2026-10-14)


### Bug Fixes

* **share:** keep wide blocks clear of the On this page panel ([#654](https://github.com/2002Bishwajeet/journal/issues/654)) ([1166d9a](https://github.com/2002Bishwajeet/journal/commit/1166d9a603d0eb6d96dda872b1a48b1323cd2e2a)), closes [#643](https://github.com/2002Bishwajeet/journal/issues/643) [#557](https://github.com/2002Bishwajeet/journal/issues/557)
## [2.11.5](https://github.com/2002Bishwajeet/journal/compare/v2.11.4...v2.11.5) (2026-10-14)


### Bug Fixes

* **notes:** trash and restore public notes ([ce5e8c4](https://github.com/2002Bishwajeet/journal/commit/ce5e8c46759440882b7bc4783044fa35305e6146))
* **share:** show each folder on the author page as its own card ([92542a4](https://github.com/2002Bishwajeet/journal/commit/92542a4db5286a5575ea3c625cdec2a06ca66da2))


### Features

* **cover:** drop an image file to set or replace a note's cover ([1b03009](https://github.com/2002Bishwajeet/journal/commit/1b0300918e932e5742ae1afaa03a5b1c87c69996))
## [2.11.4](https://github.com/2002Bishwajeet/journal/compare/v2.11.3...v2.11.4) (2026-10-13)


### Bug Fixes

* **share:** keep a shared folder's card payload when unsharing re-uploads it ([#644](https://github.com/2002Bishwajeet/journal/issues/644)) ([5330280](https://github.com/2002Bishwajeet/journal/commit/5330280215dcfd15cf202a892730657adad6340b))
* **share:** outline ignores prose list/link styles, visible toggle in dark, 1280px check ([#643](https://github.com/2002Bishwajeet/journal/issues/643)) ([bcc9171](https://github.com/2002Bishwajeet/journal/commit/bcc9171369275cb16af21a0211a558cf37398218))
* **sw:** let shared folder pages reach the share Function ([273851e](https://github.com/2002Bishwajeet/journal/commit/273851e05490026d034f30540c59bee8655f8296))


### Features

* **share:** a link card of its own for each shared folder ([#644](https://github.com/2002Bishwajeet/journal/issues/644)) ([0b847cc](https://github.com/2002Bishwajeet/journal/commit/0b847cc46c59c2cdec2b7c625a9f6cfa720e9800))
* **share:** add a hideable On this page outline to the share page ([#643](https://github.com/2002Bishwajeet/journal/issues/643)) ([d61f6d8](https://github.com/2002Bishwajeet/journal/commit/d61f6d81b8cec7048010932d485e8dec89dd8f26))
## [2.11.3](https://github.com/2002Bishwajeet/journal/compare/v2.11.2...v2.11.3) (2026-10-13)


### Bug Fixes

* **sidebar:** expand without overshooting; folder letters on the collapsed rail ([8fa389b](https://github.com/2002Bishwajeet/journal/commit/8fa389bd60cf8fce745cf2ffee89ec0a2cd79ec1))
## [2.11.2](https://github.com/2002Bishwajeet/journal/compare/v2.11.1...v2.11.2) (2026-10-13)


### Bug Fixes

* **live-blocks:** open clicked links in html and react blocks in a new tab ([9063904](https://github.com/2002Bishwajeet/journal/commit/90639043db6e307e398763418f3407a3db1b2948))
* **mcp:** say Node 20+ is needed instead of failing with 'crypto is not defined' ([7bcf799](https://github.com/2002Bishwajeet/journal/commit/7bcf7993e79671f5d5742c55bd7d3d22df6b80a0))
## [2.11.1](https://github.com/2002Bishwajeet/journal/compare/v2.11.0...v2.11.1) (2026-10-13)


### Bug Fixes

* **e2e:** wait for the note to load after reload; open table menus on first hover ([#630](https://github.com/2002Bishwajeet/journal/issues/630)) ([0a72f42](https://github.com/2002Bishwajeet/journal/commit/0a72f422b38e6f111e94167f03a27e01bcb9273c))
* **folders:** recount the share dialog after sharing or stopping ([#631](https://github.com/2002Bishwajeet/journal/issues/631)) ([950612e](https://github.com/2002Bishwajeet/journal/commit/950612e29b80ea0a54c87e02a982ecd899a8bdd8))
* **folders:** show note count in the share folder dialog's private state ([#631](https://github.com/2002Bishwajeet/journal/issues/631)) ([4bba0df](https://github.com/2002Bishwajeet/journal/commit/4bba0dfe68afe60bd394eeb8ffd03f6b848a3c68))
* **share:** keep folder notes in the author sitemap ([733b5b6](https://github.com/2002Bishwajeet/journal/commit/733b5b64e3dee109e6d71685acc77b48a548eed9))


### Features

* **folders:** Share folder dialog with link and preview; share notes in parallel ([#631](https://github.com/2002Bishwajeet/journal/issues/631)) ([a3a8b1b](https://github.com/2002Bishwajeet/journal/commit/a3a8b1bb3546edaf306747b31e56504315fcbd98))
* **share:** author page lists shared folders with their notes, then notes shared one by one ([#632](https://github.com/2002Bishwajeet/journal/issues/632)) ([fdd0cd4](https://github.com/2002Bishwajeet/journal/commit/fdd0cd4e77b18e63f527dfc85f573cfb9316250e))
* **share:** unlisted notes, public by link but off the author and folder pages ([#639](https://github.com/2002Bishwajeet/journal/issues/639)) ([420e890](https://github.com/2002Bishwajeet/journal/commit/420e890d2fa9b5901e114c8e0840bc7fb362ad72))
# [2.11.0](https://github.com/2002Bishwajeet/journal/compare/v2.10.0...v2.11.0) (2026-10-13)


### Bug Fixes

* **e2e:** wait for the text before measuring a table; drop a provider from the unsaved set even when teardown throws ([#612](https://github.com/2002Bishwajeet/journal/issues/612)) ([86de3a4](https://github.com/2002Bishwajeet/journal/commit/86de3a4bbbb5c3e120493dc82f3a4e74358b5bc6))
* **folders:** push a rename right away, and a live spec for it ([#620](https://github.com/2002Bishwajeet/journal/issues/620)) ([0f5e153](https://github.com/2002Bishwajeet/journal/commit/0f5e1537aa18fa6c26c0ded491bffedadd91ac81))
* **sidebar:** long folder names truncate instead of clipping at the sidebar edge ([e8c8167](https://github.com/2002Bishwajeet/journal/commit/e8c816741beaa597738fe7e1ef39e0224abc46fc))
* **sync:** push an already-synced folder as an update, not a create ([#618](https://github.com/2002Bishwajeet/journal/issues/618)) ([287ed12](https://github.com/2002Bishwajeet/journal/commit/287ed12a084c48920a5491c8a4a532a007852f3b))


### Features

* **folders:** move a note to another folder ([#622](https://github.com/2002Bishwajeet/journal/issues/622)) ([79f79bd](https://github.com/2002Bishwajeet/journal/commit/79f79bd510bdeb1da5b129a0672c931f2083b8fd))
* **folders:** rename a folder from its sidebar menu ([#620](https://github.com/2002Bishwajeet/journal/issues/620)) ([7b0be2a](https://github.com/2002Bishwajeet/journal/commit/7b0be2a6f65d1128625c4bca694f4755fc48b516))
* **folders:** share a folder, every note in it public and new notes start public ([#618](https://github.com/2002Bishwajeet/journal/issues/618)) ([c879814](https://github.com/2002Bishwajeet/journal/commit/c87981479256ac5c9abf31055fcd97f602d58600))
* **share:** note links on a share page open the linked note's share page ([#616](https://github.com/2002Bishwajeet/journal/issues/616)) ([75904ca](https://github.com/2002Bishwajeet/journal/commit/75904caa1b87568966d0a5c1d28ad4dfdf31fb5d))
* **share:** offer to share the private notes a note links to ([#617](https://github.com/2002Bishwajeet/journal/issues/617)) ([fb6de76](https://github.com/2002Bishwajeet/journal/commit/fb6de76c5a550712b6baccdfc2df576dd190a352))
* **share:** public folder page /share/:identity/f/:folderId ([#619](https://github.com/2002Bishwajeet/journal/issues/619)) ([afe899d](https://github.com/2002Bishwajeet/journal/commit/afe899dbdb4491ffb2bd471a7cb2b8a7cb7fe5d5))
# [2.10.0](https://github.com/2002Bishwajeet/journal/compare/v2.9.1...v2.10.0) (2026-10-12)


### Bug Fixes

* hidden image caption stays hidden after popover closes ([5697406](https://github.com/2002Bishwajeet/journal/commit/5697406ac1a4eac8d7568e9dd7e2b6cd82616dc0))
* **images:** a cropped or rotated image keeps its gallery row height ([#607](https://github.com/2002Bishwajeet/journal/issues/607)) ([050edcb](https://github.com/2002Bishwajeet/journal/commit/050edcbccb06ae861f217eb782871600bf91b8e8))
* **images:** an odd last gallery image fills its row on a phone ([#601](https://github.com/2002Bishwajeet/journal/issues/601)) ([ccd43da](https://github.com/2002Bishwajeet/journal/commit/ccd43da86c9b122cb3bad02a7896d3792e6b791a))
* **images:** carousel slides share one height so the nav sits under the image; screenshots show the controls ([#602](https://github.com/2002Bishwajeet/journal/issues/602)) ([14ce637](https://github.com/2002Bishwajeet/journal/commit/14ce637fe2bc235411e3c0ccf69df09fd0f7d368))
* **images:** edited gallery items align with unedited ones ([#607](https://github.com/2002Bishwajeet/journal/issues/607)) ([e9bd073](https://github.com/2002Bishwajeet/journal/commit/e9bd07306ad1d47a07fd58064720636e8f5c5634))
* **images:** keep the pending-upload pill inside a narrow gallery image ([#601](https://github.com/2002Bishwajeet/journal/issues/601)) ([1edb669](https://github.com/2002Bishwajeet/journal/commit/1edb669637392bb77b70c17c07d21ff01a3dbb2e))
* **images:** settled e2e screenshots; rotate clears a locked crop ratio ([#584](https://github.com/2002Bishwajeet/journal/issues/584)) ([4af48d3](https://github.com/2002Bishwajeet/journal/commit/4af48d3914dd50064063cdbf17f95cd9710667d1))
* **share:** hide caption from screen readers when it repeats the alt text ([fe7c943](https://github.com/2002Bishwajeet/journal/commit/fe7c943d97711192791a401eb5861e42d3829259))


### Features

* **images:** build galleries by /gallery, drag-merge and reorder ([#603](https://github.com/2002Bishwajeet/journal/issues/603)) ([cfdd244](https://github.com/2002Bishwajeet/journal/commit/cfdd24433451954f88144e28e9594a1543fee069))
* **images:** captions under images, alt text by default, in markdown/MCP and share page ([#583](https://github.com/2002Bishwajeet/journal/issues/583)) ([e8786fc](https://github.com/2002Bishwajeet/journal/commit/e8786fc825897b4cfdd90b2df56d1ac215ee8b01))
* **images:** gallery block with row layout ([#601](https://github.com/2002Bishwajeet/journal/issues/601)) ([34b2f86](https://github.com/2002Bishwajeet/journal/commit/34b2f863580529d9a12a5657c892740e6574a6ad))
* **images:** gallery grid, masonry and carousel layouts ([#602](https://github.com/2002Bishwajeet/journal/issues/602)) ([4918b29](https://github.com/2002Bishwajeet/journal/commit/4918b29826ed527421c0cd6623c535bdf1156da1))
* **images:** non-destructive crop, rotate and flip ([#584](https://github.com/2002Bishwajeet/journal/issues/584)) ([2fe0511](https://github.com/2002Bishwajeet/journal/commit/2fe05111b46efaf2fca8653b549a26da22302372))
## [2.9.1](https://github.com/2002Bishwajeet/journal/compare/v2.9.0...v2.9.1) (2026-10-12)


### Features

* **editor:** ranked emoji and slash search with spaces and aliases ([#580](https://github.com/2002Bishwajeet/journal/issues/580)) ([adfd1d8](https://github.com/2002Bishwajeet/journal/commit/adfd1d8d8d3a64368556b08f9962a9eb59310afa))
# [2.9.0](https://github.com/2002Bishwajeet/journal/compare/v2.8.0...v2.9.0) (2026-10-12)


### Bug Fixes

* Zen exit button + Esc, lightbox image shows again, alt text as image caption ([615503e](https://github.com/2002Bishwajeet/journal/commit/615503e7d93961daf8c1965caf645f84a601b571)), closes [#582](https://github.com/2002Bishwajeet/journal/issues/582) [#583](https://github.com/2002Bishwajeet/journal/issues/583)
# [2.8.0](https://github.com/2002Bishwajeet/journal/compare/v2.7.1...v2.8.0) (2026-10-12)


### Bug Fixes

* **editor:** distinct h5/h6 scale, H4-H6 on mobile toolbar, real share-page e2e ([#577](https://github.com/2002Bishwajeet/journal/issues/577)) ([2141d3b](https://github.com/2002Bishwajeet/journal/commit/2141d3b3124bfffde249750587579583a92a0145))
* **editor:** scroll highlighted item into view in slash, emoji and note-link menus ([#579](https://github.com/2002Bishwajeet/journal/issues/579)) ([7d2932c](https://github.com/2002Bishwajeet/journal/commit/7d2932c585a6df2bc77725616faa223b7b8a0fcb))
* **editor:** style h4-h6 distinctly from body text ([#577](https://github.com/2002Bishwajeet/journal/issues/577)) ([bc5049e](https://github.com/2002Bishwajeet/journal/commit/bc5049e893cbde713a810a4d27aab224013a4d9e))
* **images:** escape > in img attributes so alt/title round-trip ([ad969c7](https://github.com/2002Bishwajeet/journal/commit/ad969c7f26c22ef49a35511dcd3f86116704446e))
* **images:** sized/aligned <img> images survive export, import, share copy and mobile share ([#581](https://github.com/2002Bishwajeet/journal/issues/581)) ([92ed52f](https://github.com/2002Bishwajeet/journal/commit/92ed52fa8d8453456224e017d3754e2a3b93b3f4))
* **mcp:** layout warning only flags 100vh, not other vh values ([267e615](https://github.com/2002Bishwajeet/journal/commit/267e6154c88e6ad1037fd364e8d36937613c646c))
* **zen:** exit bar no longer blocks the toolbar; width setting applies ([#578](https://github.com/2002Bishwajeet/journal/issues/578)) ([969ce8d](https://github.com/2002Bishwajeet/journal/commit/969ce8d43a37af84c75549fd9cab3c6d3bda472b))


### Features

* **images:** replace and download actions, zoom and pan in the lightbox ([#582](https://github.com/2002Bishwajeet/journal/issues/582)) ([2edba9c](https://github.com/2002Bishwajeet/journal/commit/2edba9c9a2f814ca794a8331a46bf3a1ca5d9e4b))
* **images:** width and alignment survive markdown, MCP and the share page ([#581](https://github.com/2002Bishwajeet/journal/issues/581)) ([ed9b946](https://github.com/2002Bishwajeet/journal/commit/ed9b946136cea9f2936daa8e9281741d2199ca03))
* **mcp:** tell agents to design live blocks for 390px and warn on fixed widths ([#591](https://github.com/2002Bishwajeet/journal/issues/591)) ([6fd05ca](https://github.com/2002Bishwajeet/journal/commit/6fd05ca7f9dbb90e110c9f0a1ef11bac1d2baa85))
## [2.7.1](https://github.com/2002Bishwajeet/journal/compare/v2.7.0...v2.7.1) (2026-10-09)


### Bug Fixes

* **live-blocks:** let outlines and shadows at a block's edge show ([baa6d9d](https://github.com/2002Bishwajeet/journal/commit/baa6d9dab1502cfe74ca4b66b8163ea4b0877cff))
* **share:** author page lists every public note; search hiding only affects the sitemap ([d9d24ee](https://github.com/2002Bishwajeet/journal/commit/d9d24eee800800b5453371ae4233d9267349e658))


### Features

* **editor:** select all inside a code block selects only its code ([d9bd731](https://github.com/2002Bishwajeet/journal/commit/d9bd7319baeefcff1c223c1aa07df99e3619e1f8))
# [2.7.0](https://github.com/2002Bishwajeet/journal/compare/v2.6.0...v2.7.0) (2026-10-09)


### Bug Fixes

* **brand:** use the original app-icon quill and its colours ([f8d6765](https://github.com/2002Bishwajeet/journal/commit/f8d6765bbd11a29f064300e4fdaab39d1b946eeb)), closes [#67665E](https://github.com/2002Bishwajeet/journal/issues/67665E) [#F6F1E5](https://github.com/2002Bishwajeet/journal/issues/F6F1E5)
* **editor:** keep image spacing unchanged; move margin only onto OdinImage's clip box ([#552](https://github.com/2002Bishwajeet/journal/issues/552)) ([aa20504](https://github.com/2002Bishwajeet/journal/commit/aa205049608c35acc701c012f907c69ebdd57425))
* **editor:** move body image margin onto the image box so it isn't clipped ([#552](https://github.com/2002Bishwajeet/journal/issues/552)) ([91465a1](https://github.com/2002Bishwajeet/journal/commit/91465a1827fe0c0f80e337d94425f891ec08425f))
* **editor:** stop ProseMirror separator picking up prose img spacing ([#536](https://github.com/2002Bishwajeet/journal/issues/536)) ([a7c2130](https://github.com/2002Bishwajeet/journal/commit/a7c2130cb4331c600e0bb9b028d17ba79c04a52a))
* **editor:** sync title field when title changes elsewhere ([#534](https://github.com/2002Bishwajeet/journal/issues/534)) ([ba67720](https://github.com/2002Bishwajeet/journal/commit/ba67720d3c9e678e89942718b83f107b8af9957f))
* **import:** list preview from the built note, and sync right after import ([#533](https://github.com/2002Bishwajeet/journal/issues/533)) ([2974139](https://github.com/2002Bishwajeet/journal/commit/29741390b5f93be02661203741ec22df4331b3bf))
* **live-blocks:** clearer Close button, plain Expand focus ring, no resize grip ([8747ed7](https://github.com/2002Bishwajeet/journal/commit/8747ed72869c9b7162fa65e55052afc4a1b8a3c2)), closes [#412](https://github.com/2002Bishwajeet/journal/issues/412)
* **mcp:** dry-run image edits before uploading so a rejected edit leaves no orphan payloads ([#415](https://github.com/2002Bishwajeet/journal/issues/415)) ([b3c7d20](https://github.com/2002Bishwajeet/journal/commit/b3c7d2019e9cdd9eb5410b24edcaea4fca887926))
* **notes:** reword Move to Trash dialog as restorable ([#535](https://github.com/2002Bishwajeet/journal/issues/535)) ([e062bdd](https://github.com/2002Bishwajeet/journal/commit/e062bdd6cd9021be5496278a7d75a49fbd68c72d))
* **share:** cache-bust share page payload reads on the file's updated time ([#543](https://github.com/2002Bishwajeet/journal/issues/543)) ([4ca1319](https://github.com/2002Bishwajeet/journal/commit/4ca1319eb3dae4193dc508c0f63acb0d461bde39))


### Features

* **brand:** v3.0.0 brand kit, positioning draft and HyperFrames video scaffold ([851f90c](https://github.com/2002Bishwajeet/journal/commit/851f90c10c5335a75e7be631eb175b6d84c72e97))
* **import:** import a zip's relative images as note images ([#533](https://github.com/2002Bishwajeet/journal/issues/533)) ([93693ce](https://github.com/2002Bishwajeet/journal/commit/93693ce7e862192b16bc32b284812fdda63c26ae))
* **import:** parse imported markdown into real blocks ([#533](https://github.com/2002Bishwajeet/journal/issues/533)) ([c89d775](https://github.com/2002Bishwajeet/journal/commit/c89d7753dae1a57faf391e35cd3547c40a8d65fb))
* **live-blocks:** centre and cap wide blocks; layout guidance for agents ([d53f2ea](https://github.com/2002Bishwajeet/journal/commit/d53f2eacedac858dd5f0a9aa956866ca78ad9a4b))
* **live-blocks:** react blocks get real shadows, arbitrary values, md:/lg: and opt-in raw palette ([#559](https://github.com/2002Bishwajeet/journal/issues/559)) ([1315e1c](https://github.com/2002Bishwajeet/journal/commit/1315e1c64909c5b957891142b7dcf535b8ffaa8b))
* **live-blocks:** react blocks import d3, three, lodash, mathjs, papaparse and journal-ui ([#558](https://github.com/2002Bishwajeet/journal/issues/558)) ([3669518](https://github.com/2002Bishwajeet/journal/commit/3669518a5e87f5d229436a734f37f4f3ccfbf1fb))
* **live-blocks:** wide blocks and fullscreen ([#557](https://github.com/2002Bishwajeet/journal/issues/557)) ([b314855](https://github.com/2002Bishwajeet/journal/commit/b31485543d06a440fc4fc04e8420a3fd2fd9046d))
* **mcp:** block-level editing with get_note blocks and edit_block ([#560](https://github.com/2002Bishwajeet/journal/issues/560)) ([92caf6f](https://github.com/2002Bishwajeet/journal/commit/92caf6ff1eb03e3eec5f4ce0445593f48f14d72a))
* **mcp:** note-to-note links and link-preview cards round-trip in markdown ([#561](https://github.com/2002Bishwajeet/journal/issues/561)) ([11f5f44](https://github.com/2002Bishwajeet/journal/commit/11f5f4483476671b9cac9eef244ca08ab9fbf2e3))
* **mcp:** server instructions, get_authoring_guide and round-trip tests ([#519](https://github.com/2002Bishwajeet/journal/issues/519)) ([9e9d07d](https://github.com/2002Bishwajeet/journal/commit/9e9d07df099d6db9dc401226e8b200f3d9c878f1))
* **mcp:** upload local and data: URI images in note markdown ([#415](https://github.com/2002Bishwajeet/journal/issues/415)) ([77ab12b](https://github.com/2002Bishwajeet/journal/commit/77ab12ba8a53d033e3bbd4e3205c83b77629945b))
# [2.6.0](https://github.com/2002Bishwajeet/journal/compare/v2.5.2...v2.6.0) (2026-10-09)


### Bug Fixes

* **cover:** drop duplicate dark reposition item in dark mode ([#512](https://github.com/2002Bishwajeet/journal/issues/512)) ([0ec584a](https://github.com/2002Bishwajeet/journal/commit/0ec584adf6972cfbbf665c49974a529b25e34ff7))
* **cover:** Reposition moves the cover the current theme shows ([#512](https://github.com/2002Bishwajeet/journal/issues/512)) ([4e61628](https://github.com/2002Bishwajeet/journal/commit/4e616280d7c2409df504f20168e3b2a2520cf9e3))
* **editor:** long note titles wrap up to three lines instead of being cut off ([ddc23e6](https://github.com/2002Bishwajeet/journal/commit/ddc23e6ec140664713d25da48f819d7e81ae02e7))
* load contact avatars via direct /pub/image fetch, not js-lib GetProfileImage ([#360](https://github.com/2002Bishwajeet/journal/issues/360)) ([6621c5a](https://github.com/2002Bishwajeet/journal/commit/6621c5acda8a34e672a1465ffe4efc3857fdfcfa))
* **notes:** note list preview shows prose, not live-block code ([#521](https://github.com/2002Bishwajeet/journal/issues/521)) ([d8272b3](https://github.com/2002Bishwajeet/journal/commit/d8272b379ca54a239a61eca8aafacfe65ae21fb9))
* **settings:** account status says changes are waiting to sync instead of Up to date ([#379](https://github.com/2002Bishwajeet/journal/issues/379)) ([e4f9d6a](https://github.com/2002Bishwajeet/journal/commit/e4f9d6a66a936a350344954caa1cc1d79fc4dc6f))
* **settings:** keep mobile close button clear of the tab strip ([#351](https://github.com/2002Bishwajeet/journal/issues/351)) ([f66b43d](https://github.com/2002Bishwajeet/journal/commit/f66b43dccf4ab14d19cb8f44ca5b7f811e70df7d))
* **share:** author index empty state says listed, not yet ([#515](https://github.com/2002Bishwajeet/journal/issues/515)) ([b084993](https://github.com/2002Bishwajeet/journal/commit/b084993953b0b6f00c197c8b542ee342aad0281e))
* **share:** card ellipsis ends on a whole word; cover cards ignore excerpt edits ([#434](https://github.com/2002Bishwajeet/journal/issues/434)) ([e308228](https://github.com/2002Bishwajeet/journal/commit/e308228dc10fe0b0621b3805f81a89ce3992d351))
* **share:** keep the card image where it can't be redrawn (MCP), so cached link previews never 404 ([#516](https://github.com/2002Bishwajeet/journal/issues/516)) ([efab319](https://github.com/2002Bishwajeet/journal/commit/efab31978b17fa043beefda2fcfd777bc11602fd))
* **share:** twitter name= tags, cache-busting og:image, X-Robots-Tag ([#513](https://github.com/2002Bishwajeet/journal/issues/513)) ([dbd487c](https://github.com/2002Bishwajeet/journal/commit/dbd487cb14a06e6601c08ebe713a7d9718c1259d))
* **sw:** let author index and sitemap navigations reach the share function ([#515](https://github.com/2002Bishwajeet/journal/issues/515)) ([184b44a](https://github.com/2002Bishwajeet/journal/commit/184b44aaae1a602d222d9b484bf23aed077f80d1))


### Features

* **covers:** optional dark-mode cover and size hint ([#512](https://github.com/2002Bishwajeet/journal/issues/512)) ([7f207d1](https://github.com/2002Bishwajeet/journal/commit/7f207d15f7147d1c209e7b62fb95e35a728518a8))
* **editor:** footnotes with [^n] markdown round-trip and share page back links ([#518](https://github.com/2002Bishwajeet/journal/issues/518)) ([a4c82ff](https://github.com/2002Bishwajeet/journal/commit/a4c82ff0954e8159e056382d39e0ac520674f427))
* **mcp:** add update_note and delete_note (to Trash) tools ([#511](https://github.com/2002Bishwajeet/journal/issues/511)) ([9658c1d](https://github.com/2002Bishwajeet/journal/commit/9658c1dbdcdcaf9beddd3e86c3016435d4bcac23))
* **mcp:** set_note_cover / clear_note_cover tools ([#516](https://github.com/2002Bishwajeet/journal/issues/516)) ([2210c2e](https://github.com/2002Bishwajeet/journal/commit/2210c2ec921cdd56235dfc85ef3c226abd06ee1a))
* **seo:** public notes indexable by default with per-note opt-out, restrict robots.txt ([#514](https://github.com/2002Bishwajeet/journal/issues/514)) ([171721d](https://github.com/2002Bishwajeet/journal/commit/171721deb2525cc7655a4a44f1429525ba2715b9))
* **share:** card design polish: centred paper text, larger short titles, logo border, lighter scrim, author on cover cards ([#434](https://github.com/2002Bishwajeet/journal/issues/434)) ([c6f0698](https://github.com/2002Bishwajeet/journal/commit/c6f0698be627d543d6ea78c0bba6d31cca6fec54))
* **share:** designed 1200x630 preview card for every shared note ([#434](https://github.com/2002Bishwajeet/journal/issues/434)) ([d749b16](https://github.com/2002Bishwajeet/journal/commit/d749b165e88bc83ce6cf6e425839388280b5424b))
* **share:** per-author public index page and sitemap.xml ([#515](https://github.com/2002Bishwajeet/journal/issues/515)) ([95f4ac5](https://github.com/2002Bishwajeet/journal/commit/95f4ac5f51a2fb5ba12b6d6680d0f99b5d596405))
* **share:** readers can tick task checkboxes and open toggles, local state only ([#517](https://github.com/2002Bishwajeet/journal/issues/517)) ([69de39c](https://github.com/2002Bishwajeet/journal/commit/69de39cd2aeedffc5c141faf77766588a840f144))
## [2.5.2](https://github.com/2002Bishwajeet/journal/compare/v2.5.1...v2.5.2) (2026-10-07)


### Features

* **mcp:** fall back to a 0600 credentials file when the OS keyring is unavailable ([#499](https://github.com/2002Bishwajeet/journal/issues/499)) ([bf0a0d1](https://github.com/2002Bishwajeet/journal/commit/bf0a0d186405bd8f8849799671e37d80d5ba7e1e))
* **mcp:** login --no-browser paste-a-code flow for SSH and headless machines ([#500](https://github.com/2002Bishwajeet/journal/issues/500)) ([d8b703a](https://github.com/2002Bishwajeet/journal/commit/d8b703a6ece890c26402b95bb534b6ca3791a569))
* **mcp:** public /mcp/code page showing a paste-able login code ([#498](https://github.com/2002Bishwajeet/journal/issues/498)) ([abffc54](https://github.com/2002Bishwajeet/journal/commit/abffc54490ec5be955bd9b944a797787b750b2d9))
## [2.5.1](https://github.com/2002Bishwajeet/journal/compare/v2.5.0...v2.5.1) (2026-10-06)


### Bug Fixes

* **share:** hide View source on html and react blocks of a public note ([cdd8f31](https://github.com/2002Bishwajeet/journal/commit/cdd8f3124bf0ae7899f4915f0c5b3e9343bd48ec))
# [2.5.0](https://github.com/2002Bishwajeet/journal/compare/v2.4.0...v2.5.0) (2026-10-06)


### Bug Fixes

* **deps:** bump @modelcontextprotocol/sdk to 1.32.1 and dedupe katex ([7f260c8](https://github.com/2002Bishwajeet/journal/commit/7f260c8459c52aee0ac379a903af1cefc77a7b39)), closes [#129](https://github.com/2002Bishwajeet/journal/issues/129) [#128](https://github.com/2002Bishwajeet/journal/issues/128)
* **deps:** override lodash-es to ^4.18.0 for security advisories ([5a03880](https://github.com/2002Bishwajeet/journal/commit/5a03880b4fff8b8a0c455eaee7176b5f55bddcb4))
* **images:** retry image upload once on VersionTagMismatch ([c64a914](https://github.com/2002Bishwajeet/journal/commit/c64a91468d0e80a193770f6554d8453e60f2fffd))
* **live-blocks:** chart series start at --chart-2, and cartesian charts leave room for the last x-axis label ([#427](https://github.com/2002Bishwajeet/journal/issues/427)) ([ce74af5](https://github.com/2002Bishwajeet/journal/commit/ce74af5ee2e0c47c200cc1cb22915e2358b47b51))
* **live-blocks:** draw no Tailwind hue in --chart-1, which is nearly the text colour ([#427](https://github.com/2002Bishwajeet/journal/issues/427)) ([03b2320](https://github.com/2002Bishwajeet/journal/commit/03b2320a54e113eed721b2a2d7d2c89da61722e0))
* **sync:** never reuse image payload keys; retry failed image uploads on backoff ([faf798a](https://github.com/2002Bishwajeet/journal/commit/faf798a0d069cd16fbf991fafe32c27c71c4d216))
* **sync:** re-file a note pulled before its folder; push promoted images in the same sync ([3cea54c](https://github.com/2002Bishwajeet/journal/commit/3cea54cd3a06e4cd92236256e48887cd1a0a35f4))


### Features

* **live-blocks:** Recharts in Journal's theme in react blocks ([#427](https://github.com/2002Bishwajeet/journal/issues/427)) ([b0657d1](https://github.com/2002Bishwajeet/journal/commit/b0657d12e86ce8ce1f69e695e11d03f3451eea73))
* **live-blocks:** saved state for html and react blocks, stored in the note ([#410](https://github.com/2002Bishwajeet/journal/issues/410)) ([3673b60](https://github.com/2002Bishwajeet/journal/commit/3673b60456ba32d1ea2a1b710ae56b19723df424)), closes [#412](https://github.com/2002Bishwajeet/journal/issues/412)
* **live-blocks:** Tailwind in Journal's theme and lucide-react icons in react blocks ([#427](https://github.com/2002Bishwajeet/journal/issues/427)) ([5fd6492](https://github.com/2002Bishwajeet/journal/commit/5fd6492f55e4764f1a3d1a1127552d801c6cffe7))


### Performance Improvements

* **db:** make the up-to-date schema check read-only on boot ([6532303](https://github.com/2002Bishwajeet/journal/commit/65323031cb864425521efea98dea0a817ce98914))
* **share:** decode the note's Yjs blob once per load ([#489](https://github.com/2002Bishwajeet/journal/issues/489)) ([c34d6e3](https://github.com/2002Bishwajeet/journal/commit/c34d6e3b814fbe1de7876ab962a5a4ea31e35e33))
# [2.4.0](https://github.com/2002Bishwajeet/journal/compare/v2.3.1...v2.4.0) (2026-10-06)


### Features

* **pwa:** show a What's new dialog once after an update and from Settings About ([#459](https://github.com/2002Bishwajeet/journal/issues/459)) ([8a1b9af](https://github.com/2002Bishwajeet/journal/commit/8a1b9af52f548cac322247a645fb30f92bbdf549))
* **release:** hand-written release notes in Simplified Technical English (ASD-STE100) ([4ac86be](https://github.com/2002Bishwajeet/journal/commit/4ac86be72b205b689d4a239bd03e37ee54f47935))
## [2.3.1](https://github.com/2002Bishwajeet/journal/compare/v2.3.0...v2.3.1) (2026-10-06)


### Bug Fixes

* **agent:** refuse replace_in_note inside toggle/callout; include toggle title in getText ([#159](https://github.com/2002Bishwajeet/journal/issues/159)) ([8bf691b](https://github.com/2002Bishwajeet/journal/commit/8bf691bc864e11de1d79e07316419afb4bdbc728))
* **build:** keep the mermaid chunk off the boot path ([1d6d09c](https://github.com/2002Bishwajeet/journal/commit/1d6d09c3f4b95d8e164b645c5ab4ce3cd93f8ba6))
* **covers:** re-encode every non-GIF cover type and add hermetic EXIF e2e ([#448](https://github.com/2002Bishwajeet/journal/issues/448)) ([eb3e2ef](https://github.com/2002Bishwajeet/journal/commit/eb3e2ef55e282c7959f71d4e4df06741302b4a81))
* **deploy:** a missing /assets/ file is a 404, not the cached SPA shell ([cbb97fb](https://github.com/2002Bishwajeet/journal/commit/cbb97fb9a3a9e3bafe9d6e3637e4ac1d7998af44))
* **editor:** hide version history on peer notes, document snapshots ([#158](https://github.com/2002Bishwajeet/journal/issues/158)) ([c928b05](https://github.com/2002Bishwajeet/journal/commit/c928b05b779e8d88963186a9eb90c2cf464b9823))
* **editor:** paste markup or a fenced block as a live block; readable blockquotes ([3a3ba26](https://github.com/2002Bishwajeet/journal/commit/3a3ba26c21ee4b287955f42b61945192a525bae6))
* **editor:** title-less link previews render instead of loading forever ([#173](https://github.com/2002Bishwajeet/journal/issues/173)) ([5e433ac](https://github.com/2002Bishwajeet/journal/commit/5e433ac001bdc1bd60e460d0099076eca85fd7ae))
* **harness:** expand epics recursively so /implement 163 covers the whole backlog ([1a1fa4f](https://github.com/2002Bishwajeet/journal/commit/1a1fa4f6bd996a2a1a1a2881c9a2db7e67be93f8))
* **harness:** make agents capture and check the screenshots an issue asks for ([3a90852](https://github.com/2002Bishwajeet/journal/commit/3a9085234a6a5187ed35a5becd5e372547d2bccf))
* **harness:** never clean up worktrees mid-wave or with unpushed work ([cb99248](https://github.com/2002Bishwajeet/journal/commit/cb99248914a1b0b2b55077ceaf96395fa939127b))
* **harness:** no attribution line in harness PR bodies ([e09c2f9](https://github.com/2002Bishwajeet/journal/commit/e09c2f9f4a7c91a99d7e68dfb90252390c90db1a))
* **harness:** remove finished agent worktrees at the start of each /implement run ([3398b2d](https://github.com/2002Bishwajeet/journal/commit/3398b2dda6a2cd3f51ec6a04ca751d04d61c7c94))
* **harness:** reuse the agent-evidence draft release instead of creating one per publish ([9f49490](https://github.com/2002Bishwajeet/journal/commit/9f494907f23b304434d2e9a58c6561f23fe9e194))
* **harness:** run heavy commands in the foreground; e2e-live may skip in CI ([df73c10](https://github.com/2002Bishwajeet/journal/commit/df73c10678b519be151b7bd12022f78e82e4ea84))
* **image:** request thumbs at devicePixelRatio so covers are sharp on retina ([#444](https://github.com/2002Bishwajeet/journal/issues/444)) ([883f218](https://github.com/2002Bishwajeet/journal/commit/883f2186e7eb386ec835afd10b8e1523ec493b2b))
* **images:** strip EXIF from note cover uploads ([#448](https://github.com/2002Bishwajeet/journal/issues/448)) ([60427b0](https://github.com/2002Bishwajeet/journal/commit/60427b02e0b96c82b7fde155842b601d93a3a1de))
* **import:** snapshot selected files before resetting the input ([#339](https://github.com/2002Bishwajeet/journal/issues/339)) ([5c33cd7](https://github.com/2002Bishwajeet/journal/commit/5c33cd718f725cd0a1173d10e88645779dc3322d))
* **live-blocks:** mermaid labels are no longer clipped in their node ([#432](https://github.com/2002Bishwajeet/journal/issues/432)) ([9d6c20c](https://github.com/2002Bishwajeet/journal/commit/9d6c20c81083ab998176c414806ba206b1b2fe51))
* **mcp:** a retried edit that was already saved succeeds instead of failing or duplicating ([3c8ba0c](https://github.com/2002Bishwajeet/journal/commit/3c8ba0c21190d75a8eebbb1c8c661ce8594808cb)), closes [#439](https://github.com/2002Bishwajeet/journal/issues/439)
* **settings:** 44px Copy target on mobile, clipboard error toast, about/shortcuts e2e ([#215](https://github.com/2002Bishwajeet/journal/issues/215)) ([108b0b3](https://github.com/2002Bishwajeet/journal/commit/108b0b3533e6c3f3647b812083c8d163e2738678))
* **settings:** accessible controls on theme tokens and stale system-theme listener ([#211](https://github.com/2002Bishwajeet/journal/issues/211)) ([26bc340](https://github.com/2002Bishwajeet/journal/commit/26bc34042b8b119deb2b8302ddbb208556c4b1d7))
* **settings:** distinct focus outline on radio cards; add settings a11y e2e ([#211](https://github.com/2002Bishwajeet/journal/issues/211)) ([2cb192a](https://github.com/2002Bishwajeet/journal/commit/2cb192ab66d3e6d05cf3c4af97491196890b37b7))
* **settings:** Retry loads the selected model; add AI settings e2e ([#212](https://github.com/2002Bishwajeet/journal/issues/212)) ([cc48e8e](https://github.com/2002Bishwajeet/journal/commit/cc48e8e274be6245228e0f087f9781311ee068c0))
* **settings:** stop mobile nav strip widening the dialog content ([#211](https://github.com/2002Bishwajeet/journal/issues/211)) ([1de0126](https://github.com/2002Bishwajeet/journal/commit/1de012637ed19517ab0c961808ca690e40b22ca0))
* **share:** keep avatar inside its circle and let wide tables scroll at desktop width ([#221](https://github.com/2002Bishwajeet/journal/issues/221)) ([e2819e7](https://github.com/2002Bishwajeet/journal/commit/e2819e7cbbdcff1b4b7490df8de569e8962e3663))
* **share:** keep every block in the reading column ([bca245a](https://github.com/2002Bishwajeet/journal/commit/bca245a28261933707edaae3e3578f4f3db7dde7))
* **share:** load author avatar without Buffer, AA contrast for dark th/comments ([#221](https://github.com/2002Bishwajeet/journal/issues/221)) ([5857d59](https://github.com/2002Bishwajeet/journal/commit/5857d59776afec7deb66c38f5349803334da9e45))
* **share:** push a not-yet-uploaded note before making it public ([55e4976](https://github.com/2002Bishwajeet/journal/commit/55e4976e38354235d3b413eed8f494d8b4f0cb27))
* **share:** push the note directly after a link-card edit so it isn't dropped by a concurrent sync ([#222](https://github.com/2002Bishwajeet/journal/issues/222)) ([38b02da](https://github.com/2002Bishwajeet/journal/commit/38b02daf04e02a8fc629f7fef2db3aa6ac9cf620))
* **share:** read payloads with lastModified when making a note public or private ([#451](https://github.com/2002Bishwajeet/journal/issues/451)) ([4b79c4e](https://github.com/2002Bishwajeet/journal/commit/4b79c4e736e09de9512d582a4759104207cc6c39))
* **share:** record the make-public/private re-upload's version tag so its websocket echo can't overwrite a link-card edit ([#222](https://github.com/2002Bishwajeet/journal/issues/222)) ([bdb1ba6](https://github.com/2002Bishwajeet/journal/commit/bdb1ba60e470e57d3a1802e452f15b6dce0c1af2))
* **share:** restore exported fallbackShareDescription ([#216](https://github.com/2002Bishwajeet/journal/issues/216)) ([be17f6c](https://github.com/2002Bishwajeet/journal/commit/be17f6c320e2ffb9e726493a7bb0a4506d6728bc))
* **sidebar:** keep the footer on screen when folders and tags overflow ([02aa408](https://github.com/2002Bishwajeet/journal/commit/02aa40807e550be1003c3019e3880cc58ab04b8e))
* **sync:** a pull keeps a note pending while it has unpushed local edits ([#442](https://github.com/2002Bishwajeet/journal/issues/442)) ([a356443](https://github.com/2002Bishwajeet/journal/commit/a356443de94113fa8bd18d91e427d7317b6a5c5d))
* **sync:** hold a note's payload deletions until its pending images upload ([#219](https://github.com/2002Bishwajeet/journal/issues/219)) ([04c85b5](https://github.com/2002Bishwajeet/journal/commit/04c85b5eb9be80a4ede86045916948cc6a172cc5))
* **sync:** offline edits update the pending count so sign-out warns ([#213](https://github.com/2002Bishwajeet/journal/issues/213)) ([00a9d11](https://github.com/2002Bishwajeet/journal/commit/00a9d114eb4f84ee2deca959acad206f390bf344))
* **sync:** retry notes whose pull failed instead of losing them ([#147](https://github.com/2002Bishwajeet/journal/issues/147)) ([409e0ce](https://github.com/2002Bishwajeet/journal/commit/409e0ce3076f04884db8f9cc927e445c4fb7477d))
* **tables:** keep image-only share headers; test picker and /table insert no header ([#446](https://github.com/2002Bishwajeet/journal/issues/446)) ([8c4b0de](https://github.com/2002Bishwajeet/journal/commit/8c4b0de2894b9698347473ff4e4d6b53a59e5431))
* **tags:** restore getAllTags over TAGS_SQL ([#160](https://github.com/2002Bishwajeet/journal/issues/160)) ([44e4931](https://github.com/2002Bishwajeet/journal/commit/44e4931d79a48c02eaca13ee6a70e6a6b7f088f8))


### Features

* **agent:** parse callout and toggle from markdown ([#392](https://github.com/2002Bishwajeet/journal/issues/392)) ([9836429](https://github.com/2002Bishwajeet/journal/commit/98364299ceab2f41e65ff3d4a66ae090ae909362))
* **editor:** cover image data model in the Yjs doc and upload pipeline ([#218](https://github.com/2002Bishwajeet/journal/issues/218)) ([9fd5d68](https://github.com/2002Bishwajeet/journal/commit/9fd5d68fb004dda0f9593bd503f947f7461b1162))
* **editor:** cover image UI to add, change, reposition and remove ([#219](https://github.com/2002Bishwajeet/journal/issues/219)) ([d2dca5a](https://github.com/2002Bishwajeet/journal/commit/d2dca5ade889edfe99c6d4409970f6111dcc479c))
* **editor:** link preview cards on URL paste ([#173](https://github.com/2002Bishwajeet/journal/issues/173)) ([0171256](https://github.com/2002Bishwajeet/journal/commit/0171256c15e3b48e3ef466c29237ebfb70e8e565))
* **editor:** live Mermaid and SVG preview for code blocks ([#388](https://github.com/2002Bishwajeet/journal/issues/388)) ([5d295a4](https://github.com/2002Bishwajeet/journal/commit/5d295a41001a0e06feacc0e9ba1c23c742c6491a))
* **editor:** run html code blocks in a sandboxed frame ([#389](https://github.com/2002Bishwajeet/journal/issues/389)) ([0c5fbff](https://github.com/2002Bishwajeet/journal/commit/0c5fbff090f5d96947efc4588bce3ac345a7abc9))
* **editor:** table header-row toggle and delete table ([#449](https://github.com/2002Bishwajeet/journal/issues/449)) ([313a948](https://github.com/2002Bishwajeet/journal/commit/313a94893eea39fd93551078c109f7b679befeca))
* **editor:** toggle (collapsible) and callout blocks ([#159](https://github.com/2002Bishwajeet/journal/issues/159)) ([0ed83d2](https://github.com/2002Bishwajeet/journal/commit/0ed83d2ae8d35bad0b1ff64a29d57aefcf348b10))
* **editor:** version history snapshots before compaction, with restore ([#158](https://github.com/2002Bishwajeet/journal/issues/158)) ([840f9e3](https://github.com/2002Bishwajeet/journal/commit/840f9e380f0aab227805f84c0dc0a89e519af5b5)), closes [#146](https://github.com/2002Bishwajeet/journal/issues/146)
* **harness:** /implement — select, implement, verify and PR agent-ready issues ([e0f19ad](https://github.com/2002Bishwajeet/journal/commit/e0f19ad37399ca5df07be36965e7998faa46aef6)), closes [#172](https://github.com/2002Bishwajeet/journal/issues/172)
* **harness:** route implementer model and effort from issue Metadata ([700d185](https://github.com/2002Bishwajeet/journal/commit/700d185b0308642806a00f67b675aed7e7d53efc))
* **harness:** simplify stage before verify, auto-merge green agent-harness PRs ([b972ff5](https://github.com/2002Bishwajeet/journal/commit/b972ff52114fa647cdfe4e92e55ced47770d43a7))
* **live-blocks:** allow scripts, styles and fonts from an allowlisted CDN in html blocks ([#409](https://github.com/2002Bishwajeet/journal/issues/409)) ([63e9474](https://github.com/2002Bishwajeet/journal/commit/63e9474e28e68f8dd13d8989defe83f1afa41e78))
* **live-blocks:** auto-height and full screen for html blocks ([#412](https://github.com/2002Bishwajeet/journal/issues/412)) ([c84c699](https://github.com/2002Bishwajeet/journal/commit/c84c69994f1af8bd9cc2e16d61b50b1e70fdb4ee))
* **live-blocks:** blend live blocks into the note ([#420](https://github.com/2002Bishwajeet/journal/issues/420)) ([b52378c](https://github.com/2002Bishwajeet/journal/commit/b52378c46f8c1975cd3107dad59a2cae3d69c79e))
* **live-blocks:** design polish pass for the editor and share page ([#393](https://github.com/2002Bishwajeet/journal/issues/393)) ([2498477](https://github.com/2002Bishwajeet/journal/commit/2498477da208317be1c8d7659eb5a0f382ea649c))
* **live-blocks:** Journal-styled form controls, chart palette for pies, no fullscreen ([#424](https://github.com/2002Bishwajeet/journal/issues/424)) ([45b9792](https://github.com/2002Bishwajeet/journal/commit/45b9792d659a98e58a4d30db126a3957c0371a38))
* **live-blocks:** label the block and keep its toggles in view while editing ([7230b78](https://github.com/2002Bishwajeet/journal/commit/7230b785adce3619523d817f651174b3b8e82fe6))
* **live-blocks:** React component block on the app's own React ([#426](https://github.com/2002Bishwajeet/journal/issues/426)) ([7139f52](https://github.com/2002Bishwajeet/journal/commit/7139f52e77ca90257afda7e77a1ee0713c8c6f79))
* **mcp:** tell agents about live blocks in write tool descriptions ([#391](https://github.com/2002Bishwajeet/journal/issues/391)) ([50b32ad](https://github.com/2002Bishwajeet/journal/commit/50b32ad55753b2b9c21c697a9f4c79019334151e))
* **settings:** Account section with identity, sync status and honest sign-out ([#213](https://github.com/2002Bishwajeet/journal/issues/213)) ([5e83ac8](https://github.com/2002Bishwajeet/journal/commit/5e83ac8001c0e02185710e1511e56927e356aa52))
* **settings:** editor font and width options in Appearance ([#394](https://github.com/2002Bishwajeet/journal/issues/394)) ([0b99c6d](https://github.com/2002Bishwajeet/journal/commit/0b99c6d911186300ab6c870fa48778a9e99ce361))
* **settings:** keyboard shortcuts section + factual About ([#215](https://github.com/2002Bishwajeet/journal/issues/215)) ([e65ccbb](https://github.com/2002Bishwajeet/journal/commit/e65ccbbf9a446d00bef12aa03f074c1fb5dad07c))
* **settings:** real storage info and accurate import/export copy in Data & storage ([#214](https://github.com/2002Bishwajeet/journal/issues/214)) ([19f2374](https://github.com/2002Bishwajeet/journal/commit/19f237475f24b79466e8b8199305ef043cb17eb5))
* **settings:** truthful AI status, visible errors + retry, mobile notice, confirm model removal ([#212](https://github.com/2002Bishwajeet/journal/issues/212)) ([97157a6](https://github.com/2002Bishwajeet/journal/commit/97157a6567f0a8b0727ab7ef6e024ad971ed4534))
* **settings:** typographic polish pass with preview cards ([#395](https://github.com/2002Bishwajeet/journal/issues/395)) ([8ebdadd](https://github.com/2002Bishwajeet/journal/commit/8ebdadd59257c47ca8781df11e02b0c43f7a78c9))
* **share:** 1200x630 link-card image so previews and og:image show the whole cover ([#441](https://github.com/2002Bishwajeet/journal/issues/441)) ([a412880](https://github.com/2002Bishwajeet/journal/commit/a412880c568b0b641b01fcd545e01aed8bf7f815))
* **share:** cover image on the share page and as og:image ([#220](https://github.com/2002Bishwajeet/journal/issues/220)) ([4de2317](https://github.com/2002Bishwajeet/journal/commit/4de23176ffcdaea64cbecce745437891933aea08))
* **share:** header and footer with the logo ([#425](https://github.com/2002Bishwajeet/journal/issues/425)) ([010c356](https://github.com/2002Bishwajeet/journal/commit/010c356dc8f6a69dd6c473806e3752e6126e629f))
* **share:** link-card preview, custom description and search-indexing toggle in the share dialog ([#222](https://github.com/2002Bishwajeet/journal/issues/222)) ([21481a7](https://github.com/2002Bishwajeet/journal/commit/21481a71d423ccd97000c50b499c7fcbe83aba2e))
* **share:** publish a link-card description and indexable flag in the public note header ([#217](https://github.com/2002Bishwajeet/journal/issues/217)) ([14d0f3f](https://github.com/2002Bishwajeet/journal/commit/14d0f3faaf27e14b9f62372632ea88eabf4e534b))
* **share:** readable article byline, dates, reading time and code highlighting ([#221](https://github.com/2002Bishwajeet/journal/issues/221)) ([4cb50e2](https://github.com/2002Bishwajeet/journal/commit/4cb50e24f114fcc4ade93a8bb1b21fc62b68a8ea))
* **share:** render mermaid, svg and html blocks as previews on the share page ([#390](https://github.com/2002Bishwajeet/journal/issues/390)) ([fae0b5b](https://github.com/2002Bishwajeet/journal/commit/fae0b5b14a82ef353ede7d93e4061e363cba2553))
* **share:** rich link previews for /share/* via a Pages Function ([#216](https://github.com/2002Bishwajeet/journal/issues/216)) ([3b1bf0d](https://github.com/2002Bishwajeet/journal/commit/3b1bf0dff3e320757b3fc9cde04a733b7e37c76d))
* **share:** roomy two-column dialog on desktop, full-screen sheet on mobile ([#443](https://github.com/2002Bishwajeet/journal/issues/443)) ([f9addb0](https://github.com/2002Bishwajeet/journal/commit/f9addb0dbe74d6d3011c75ba5484b5e416a3c349))
* **share:** save a copy of a shared note, and an unverified-content notice ([#411](https://github.com/2002Bishwajeet/journal/issues/411)) ([78f67cf](https://github.com/2002Bishwajeet/journal/commit/78f67cf4fdb4448c160989dccb5b4eeeb96b76f2))
* **share:** wide blocks grow past the reading column, code gets a Copy button ([#408](https://github.com/2002Bishwajeet/journal/issues/408)) ([791f983](https://github.com/2002Bishwajeet/journal/commit/791f98336fa2934137239302961639019cbf85d9))
* **share:** widen the share page to max-w-4xl ([4033a92](https://github.com/2002Bishwajeet/journal/commit/4033a927d7cc323544380109ff7ff5ebda667b84))
* **sidebar:** collapsible Tags and Folders sections remembered across reloads ([#457](https://github.com/2002Bishwajeet/journal/issues/457)) ([712ccc6](https://github.com/2002Bishwajeet/journal/commit/712ccc62d560dcb580cb41c9572f9a82143d5dd6))
* **tables:** no header row by default; empty GFM header means headerless; round-trip ([#446](https://github.com/2002Bishwajeet/journal/issues/446)) ([28817d8](https://github.com/2002Bishwajeet/journal/commit/28817d8fe1b0274a13abe03dfcc179f42989298a))
* **tags:** delete a tag from all notes via the sidebar ([#458](https://github.com/2002Bishwajeet/journal/issues/458)) ([8cc79de](https://github.com/2002Bishwajeet/journal/commit/8cc79de9032a4824f799ac01429f0aaff1f090f3))
* **tags:** make useTags a live query over TAGS_SQL ([#160](https://github.com/2002Bishwajeet/journal/issues/160)) ([a1d3fab](https://github.com/2002Bishwajeet/journal/commit/a1d3fabc8202728e3c2ef992f743b23ce14f4128))
* **theme:** a muted chart palette for light and dark ([#430](https://github.com/2002Bishwajeet/journal/issues/430)) ([b9f32fb](https://github.com/2002Bishwajeet/journal/commit/b9f32fbd6797fe1820d6b27d849aa036a86473b4))


### Performance Improvements

* **editor:** batch per-keystroke Yjs updates into one row per 300 ms window ([#152](https://github.com/2002Bishwajeet/journal/issues/152)) ([0102d5f](https://github.com/2002Bishwajeet/journal/commit/0102d5ffcb5983ef222990a6eed8ffe0d631d57b))
* **note-list:** render rows incrementally with a sentinel ([#154](https://github.com/2002Bishwajeet/journal/issues/154)) ([5e206c6](https://github.com/2002Bishwajeet/journal/commit/5e206c64149c2f325500f8c0fbafcf24805e4bfd))
* **sync:** check versionTag before decrypting remote notes ([#144](https://github.com/2002Bishwajeet/journal/issues/144)) ([128f55d](https://github.com/2002Bishwajeet/journal/commit/128f55d97cdff2f108f22b585277725dcd2b8c87))
* **sync:** process remote notes 5-wide on pull ([#145](https://github.com/2002Bishwajeet/journal/issues/145)) ([1e386e8](https://github.com/2002Bishwajeet/journal/commit/1e386e8793dc9ac8a75a142f43ce337ea27b30b2))
* **sync:** suspend live queries during bulk pulls ([#153](https://github.com/2002Bishwajeet/journal/issues/153)) ([cffa628](https://github.com/2002Bishwajeet/journal/commit/cffa62804e1d8c4211339a7dd1a6bf2e4bc5b9ec))
# [2.3.0](https://github.com/2002Bishwajeet/journal/compare/v2.2.0...v2.3.0) (2026-09-28)


### Bug Fixes

* **images:** full-viewport lightbox with the alt text as a caption ([27c4b76](https://github.com/2002Bishwajeet/journal/commit/27c4b76329d50a1bfb2f2e607e2d321084bd82f8))
* **settings:** restore the previous dialog design and make content scroll ([e12c957](https://github.com/2002Bishwajeet/journal/commit/e12c957ceccb9e780962ca24d27782cc6ed4f504))


### Features

* **mcp:** create_folder tool that grants the agent write on the new folder ([f7745a2](https://github.com/2002Bishwajeet/journal/commit/f7745a247267635a3e2399a8252d9c09367728e9))



# [2.2.0](https://github.com/2002Bishwajeet/journal/compare/v2.1.2...v2.2.0) (2026-09-28)


### Bug Fixes

* **#161:** clear the public flag locally when a public note becomes collaborative ([dfaec2f](https://github.com/2002Bishwajeet/journal/commit/dfaec2fe37e04387a947d3c5e8997033101894db)), closes [#161](https://github.com/2002Bishwajeet/journal/issues/161)
* **#161:** keep a note's archival status through sharing transitions ([0c13307](https://github.com/2002Bishwajeet/journal/commit/0c13307f5c567a84609d27038d55802484dd1a3c)), closes [#161](https://github.com/2002Bishwajeet/journal/issues/161)
* **#89:** push the promoted image src and keep edits made during an upload ([2033c42](https://github.com/2002Bishwajeet/journal/commit/2033c42b6b73f9cbfe21426829624e969c219779)), closes [#89](https://github.com/2002Bishwajeet/journal/issues/89)
* **agent-access:** keep MCP stdout clean and exit on stdin close ([#169](https://github.com/2002Bishwajeet/journal/issues/169)) ([ecd63e3](https://github.com/2002Bishwajeet/journal/commit/ecd63e3a0d630ce1ac7c5206f5a6f241cc46849f))
* **agent-access:** roll back to a removed query, not a no-op setQueryData(undefined) ([#168](https://github.com/2002Bishwajeet/journal/issues/168)) ([afc9e8b](https://github.com/2002Bishwajeet/journal/commit/afc9e8b0e20010b4cd3028622547cb13ef8507ed))
* **agent-access:** show grant controls only once the grants file has loaded ([a3411a5](https://github.com/2002Bishwajeet/journal/commit/a3411a515433afcb063bd6f207811797d53c3ca0))
* **auth:** preserve the requested URL through sign-in and stop Back-button finalize loops ([#186](https://github.com/2002Bishwajeet/journal/issues/186)) ([fa6be26](https://github.com/2002Bishwajeet/journal/commit/fa6be264c0b31c30497128187ba973b8bc8875e3))
* **auth:** register with an empty permission set, not a null one ([#246](https://github.com/2002Bishwajeet/journal/issues/246)) ([b156bba](https://github.com/2002Bishwajeet/journal/commit/b156bba6c094a947c32948e83ee6084e6dcb765a))
* **auth:** reject return URLs that normalise to a protocol-relative path ([#186](https://github.com/2002Bishwajeet/journal/issues/186)) ([b6a892f](https://github.com/2002Bishwajeet/journal/commit/b6a892f05b233132e743a4acc6edc70cd2d9a991))
* **build:** restore PGlite 0.4's process guard that Vite's define folds away ([ae07072](https://github.com/2002Bishwajeet/journal/commit/ae07072ba2f99513dd19538bb6901816b79c62ef))
* **db:** migrate PGlite 0.4 (PG17) data to 0.5 (PG18) via pg_dump ([490c159](https://github.com/2002Bishwajeet/journal/commit/490c1595007c6423c8472d65d254e181d1ce48be)), closes [#130](https://github.com/2002Bishwajeet/journal/issues/130)
* **db:** pass host identity to getCollaborativeNotesForList ([#151](https://github.com/2002Bishwajeet/journal/issues/151)) ([fbf2c52](https://github.com/2002Bishwajeet/journal/commit/fbf2c52aff041484a489f737a4f8655730a82522))
* **db:** release a PGlite lock granted to a tab that already closed ([b9a2ed5](https://github.com/2002Bishwajeet/journal/commit/b9a2ed56ee05fb939763bbf36ca384623d38a6e2))
* **db:** serialize the legacy PGlite migration across tabs with a Web Lock ([#156](https://github.com/2002Bishwajeet/journal/issues/156)) ([4366267](https://github.com/2002Bishwajeet/journal/commit/43662677fa12b5eb5b9f4373e74fd93058f91dae))
* **db:** trigger legacy recovery on data, not schema; harden keep/opt-out ([5957e01](https://github.com/2002Bishwajeet/journal/commit/5957e01ecb1725630c4c1313698aaa1770bdd5e1))
* **e2e:** drop the reload verifytoken network assertion in session-restore.live ([93ca5e7](https://github.com/2002Bishwajeet/journal/commit/93ca5e76c5a04cb9a92cc767e10e331b83323bd0)), closes [#203](https://github.com/2002Bishwajeet/journal/issues/203)
* **e2e:** give the live image spec room past the default 30s test timeout ([dc67265](https://github.com/2002Bishwajeet/journal/commit/dc672653ec3762e9c4322ea28f0d20bd1f3c1ebe))
* **e2e:** live tier fixes from the first CI attempts, drop the temporary push trigger ([ba93128](https://github.com/2002Bishwajeet/journal/commit/ba93128f2f115528699ca9cc710d8e909a86f8f7)), closes [#203](https://github.com/2002Bishwajeet/journal/issues/203)
* **e2e:** read db-ready progress from bootProgress, reject on boot error ([9122f24](https://github.com/2002Bishwajeet/journal/commit/9122f24d207063d07007515c09359c93b63fd572))
* **e2e:** scope note title/editor locators to the active tab ([7324563](https://github.com/2002Bishwajeet/journal/commit/73245630b33be14e82469bf27c10ef1ef43dae64))
* **e2e:** use a 16x16 fixture PNG and detect a failed upload eagerly ([21d3506](https://github.com/2002Bishwajeet/journal/commit/21d3506f5530547fc78ddd22167367c554f7c2fd))
* **e2e:** use a realistic image fixture and retry the flaky share click ([8e53720](https://github.com/2002Bishwajeet/journal/commit/8e53720b698d56f028126516be600d88b6c6d7cb))
* **editor:** announce local edits so other tabs on the note reload ([3b10f91](https://github.com/2002Bishwajeet/journal/commit/3b10f9101f32f3ddcd929060a6f11df94c27d006)), closes [#256](https://github.com/2002Bishwajeet/journal/issues/256)
* **editor:** compose find/replace inside TipTap's own tr/dispatch ([312206f](https://github.com/2002Bishwajeet/journal/commit/312206f088070facc8649a3ed5db15f08a039a4b))
* **editor:** create the TipTap editor after mount, not during render ([3e2f5fe](https://github.com/2002Bishwajeet/journal/commit/3e2f5feee505b367e0107ff84ea95cf642be8668))
* **editor:** don't read editor.commands during render in AISuggestionOverlay ([#247](https://github.com/2002Bishwajeet/journal/issues/247)) ([e995c0a](https://github.com/2002Bishwajeet/journal/commit/e995c0abf510dba5122dcf5f2ec031f707b1a1c4))
* **editor:** don't read editor.commands during render in FindReplaceBar ([#247](https://github.com/2002Bishwajeet/journal/issues/247)) ([1d7c125](https://github.com/2002Bishwajeet/journal/commit/1d7c1253a89d14888b88d1a138437882408e367f)), closes [#520](https://github.com/2002Bishwajeet/journal/issues/520)
* **editor:** give attachment images a definite width so they render ([084f0a8](https://github.com/2002Bishwajeet/journal/commit/084f0a8b83e0606bcd966d08b7b35b18765ce29f)), closes [#85](https://github.com/2002Bishwajeet/journal/issues/85) [#85](https://github.com/2002Bishwajeet/journal/issues/85) [pre-#85](https://github.com/pre-/issues/85) [#93](https://github.com/2002Bishwajeet/journal/issues/93)
* **editor:** render a promoted attachment even with a stale pending id ([ff4f35a](https://github.com/2002Bishwajeet/journal/commit/ff4f35a6c419861b1a3944713d83f54c241c67c3)), closes [#87](https://github.com/2002Bishwajeet/journal/issues/87)
* **editor:** route toolbar image insert through the upload queue ([#90](https://github.com/2002Bishwajeet/journal/issues/90)) ([6f7dfc3](https://github.com/2002Bishwajeet/journal/commit/6f7dfc37e770ea4e5c84a077d4030101e4749ed3))
* **error-boundary:** remove duplicated JSX that rendered as literal text ([638b8a2](https://github.com/2002Bishwajeet/journal/commit/638b8a260762e425c45b01eb556b80c2ac77e083))
* **fonts:** drop Dancing Script, keep the fonts the app actually renders ([d2b2cb1](https://github.com/2002Bishwajeet/journal/commit/d2b2cb1a72361d2d01b1b9320fc617c2d121211d))
* **fonts:** self-host Inter, Playfair Display and Dancing Script ([645d4a6](https://github.com/2002Bishwajeet/journal/commit/645d4a60895a46420dc1574e163e67e3dd7a4b27)), closes [#104](https://github.com/2002Bishwajeet/journal/issues/104)
* **images:** keep pending images visible after reload and show upload state ([#177](https://github.com/2002Bishwajeet/journal/issues/177)) ([1ca9f78](https://github.com/2002Bishwajeet/journal/commit/1ca9f7836973763d8ed899c743e1a8789dc0dce1))
* **images:** keep the retry row when image promotion fails ([#89](https://github.com/2002Bishwajeet/journal/issues/89)) ([deee419](https://github.com/2002Bishwajeet/journal/commit/deee41921b7fc1ad2cd5371d31df24953c4ccd20))
* **images:** only delete this note's own image payloads, never still-referenced ones ([#174](https://github.com/2002Bishwajeet/journal/issues/174)) ([957173d](https://github.com/2002Bishwajeet/journal/commit/957173d9869d7302468dadcfc7778f942c88a2f6))
* **images:** poll only the pending status and queue before inserting ([880c513](https://github.com/2002Bishwajeet/journal/commit/880c5137f2d11a688fd8d020dd6adbb8103145e1))
* **images:** render images in notes shared with you, stop endless peer uploads ([#178](https://github.com/2002Bishwajeet/journal/issues/178)) ([f0406ef](https://github.com/2002Bishwajeet/journal/commit/f0406efb3bc5e3f50d2a138542fef2977cfeafaf))
* keep title, tags, date and public flag on collaboration header rewrites ([#161](https://github.com/2002Bishwajeet/journal/issues/161)) ([4dbc641](https://github.com/2002Bishwajeet/journal/commit/4dbc641f48ec53fd484407b603ac1f06af06f564))
* **markdown:** escape backslashes before pipes in table cells ([#166](https://github.com/2002Bishwajeet/journal/issues/166)) ([8cb1eee](https://github.com/2002Bishwajeet/journal/commit/8cb1eee284c9a16403ab6de845f89a55d659c619))
* **mcp:** give the SDK's finalizeAuthentication a window.crypto in Node ([#167](https://github.com/2002Bishwajeet/journal/issues/167)) ([a3ab6fb](https://github.com/2002Bishwajeet/journal/commit/a3ab6fb67256e1c1f1b73c67e261e55479fada35))
* **mcp:** send drive uploads with their multipart boundary under Node ([929e72d](https://github.com/2002Bishwajeet/journal/commit/929e72de91c69f6072ec96a483b093dfd736e3a1))
* **mcp:** stop drive paging at the first empty page ([594f33a](https://github.com/2002Bishwajeet/journal/commit/594f33ad084787e77057096659d8583fc00055e9))
* **notes:** dedupe thumbnails by dimensions to fix [#292](https://github.com/2002Bishwajeet/journal/issues/292) ([7edd4aa](https://github.com/2002Bishwajeet/journal/commit/7edd4aae22861ec7fe1228f706cf83489f10ff9a))
* **pwa:** dedupe update toast with a stable id ([#288](https://github.com/2002Bishwajeet/journal/issues/288)) ([39894dc](https://github.com/2002Bishwajeet/journal/commit/39894dc3df6a61f6487a320030d113c692d5e68b))
* **pwa:** surface the update prompt when the tab regains focus ([2920683](https://github.com/2002Bishwajeet/journal/commit/29206836c20a3028a48a55775e6b7b1e0657380c))
* **routing:** close tabs for archived or missing notes and skip them on restore ([#188](https://github.com/2002Bishwajeet/journal/issues/188)) ([5c14615](https://github.com/2002Bishwajeet/journal/commit/5c14615627e0455cf45ccfe4af2abfb6177b6db1))
* **routing:** fix PWA "New Note" shortcut on cold and warm start ([#187](https://github.com/2002Bishwajeet/journal/issues/187)) ([a5a5ee1](https://github.com/2002Bishwajeet/journal/commit/a5a5ee15cf14250267893ecda26fd87c8be2ffc9))
* **routing:** reload once on stale/missing lazy chunk instead of crashing ([#189](https://github.com/2002Bishwajeet/journal/issues/189)) ([b2483ed](https://github.com/2002Bishwajeet/journal/commit/b2483ed40adea086ffe468fbddeecf6d2e9bab57))
* **routing:** remove unreachable /:folderId/:noteId/chat route ([#193](https://github.com/2002Bishwajeet/journal/issues/193)) ([11b87f4](https://github.com/2002Bishwajeet/journal/commit/11b87f465bcb7cfebf7b2a4232444e9de70cf656))
* **routing:** resolve real folder for new notes and redirect unknown folder routes ([#185](https://github.com/2002Bishwajeet/journal/issues/185)) ([3156db5](https://github.com/2002Bishwajeet/journal/commit/3156db5a75b210275141eafac218881f842ba74d))
* **routing:** set document.title per screen ([#194](https://github.com/2002Bishwajeet/journal/issues/194)) ([5ca8e15](https://github.com/2002Bishwajeet/journal/commit/5ca8e15739784703c59752109d58dd63f96c13c3))
* **routing:** show the tag's note list on mobile when a tag is tapped ([#190](https://github.com/2002Bishwajeet/journal/issues/190)) ([e1d20d0](https://github.com/2002Bishwajeet/journal/commit/e1d20d0710ecaddcd59474dd35e06bd80d957f1e))
* **share:** read the note header by fileId so sharing works right after create ([#293](https://github.com/2002Bishwajeet/journal/issues/293)) ([2d8115d](https://github.com/2002Bishwajeet/journal/commit/2d8115d303666079819ee0cdd42de5642733c877)), closes [#rewriteNoteHeader](https://github.com/2002Bishwajeet/journal/issues/rewriteNoteHeader)
* **share:** render attachment:// images on the public share page ([2a73fd6](https://github.com/2002Bishwajeet/journal/commit/2a73fd66190bd8241933840f01e4552d8799fde0))
* **share:** version the public-note query key for the new fileId field ([197e9aa](https://github.com/2002Bishwajeet/journal/commit/197e9aa24e3ee693c3cfd3b654db89b246a70678))
* **sidebar:** list only notes shared by others under "Shared with me" ([#151](https://github.com/2002Bishwajeet/journal/issues/151)) ([368d490](https://github.com/2002Bishwajeet/journal/commit/368d4905aeffd07eb972acddd481e1bc02196864))
* **sw-safety:** don't reload for React errors it already recovered from ([#247](https://github.com/2002Bishwajeet/journal/issues/247)) ([320e6af](https://github.com/2002Bishwajeet/journal/commit/320e6af991a7839d0ba68525ef1d49eabf374174))
* **sw-safety:** match the Safari/Firefox hook crash and ignore empty rejections ([fad3745](https://github.com/2002Bishwajeet/journal/commit/fad37451298a1f6e4d9a1a5793cab87fb6888034))
* **sw-safety:** only wipe SW/caches for stale-bundle React errors ([#247](https://github.com/2002Bishwajeet/journal/issues/247)) ([405e9fb](https://github.com/2002Bishwajeet/journal/commit/405e9fbf8f045d6dcac8a7558646366a765e631d)), closes [#185](https://github.com/2002Bishwajeet/journal/issues/185) [#418](https://github.com/2002Bishwajeet/journal/issues/418) [#423](https://github.com/2002Bishwajeet/journal/issues/423) [#321](https://github.com/2002Bishwajeet/journal/issues/321) [#520](https://github.com/2002Bishwajeet/journal/issues/520)
* **sync:** apply remote folder renames locally ([b3abc8f](https://github.com/2002Bishwajeet/journal/commit/b3abc8f4af7d409ca24c8d13ed8ba341e94b49c5)), closes [#150](https://github.com/2002Bishwajeet/journal/issues/150)
* **sync:** apply the same orphaned-folder check to pushNote's conflict retry ([#259](https://github.com/2002Bishwajeet/journal/issues/259)) ([5a56613](https://github.com/2002Bishwajeet/journal/commit/5a56613962f225cba4a87b24e2c8c1f888b6fcb7))
* **sync:** cap sync_errors backoff exponent so repeated failures can't overflow ([e90021d](https://github.com/2002Bishwajeet/journal/commit/e90021d8baba124f19f217e97714692c2b1c694a))
* **sync:** clear only the image deletions a push actually sent ([#242](https://github.com/2002Bishwajeet/journal/issues/242)) ([36f8f14](https://github.com/2002Bishwajeet/journal/commit/36f8f14356bfe44df6a953abc1ed4d703835edf3))
* **sync:** delete folder notes by the folder uniqueId and sweep trashed/archived notes ([5b254f7](https://github.com/2002Bishwajeet/journal/commit/5b254f7fea224c4bf81667bff5a73689b27ae940)), closes [#149](https://github.com/2002Bishwajeet/journal/issues/149)
* **sync:** do not mis-file a note to Main when its folder failed to pull ([#259](https://github.com/2002Bishwajeet/journal/issues/259)) ([d53be60](https://github.com/2002Bishwajeet/journal/commit/d53be6077faf94d1118a8c2ce08e4da80fad3252))
* **sync:** fall back orphaned note folderId to Main on pull ([#259](https://github.com/2002Bishwajeet/journal/issues/259)) ([97fbbb6](https://github.com/2002Bishwajeet/journal/commit/97fbbb6824826fa5a07f9cd372934568d47584c8)), closes [pre-#254](https://github.com/pre-/issues/254)
* **sync:** group-delete folder notes even when the folder file was never uploaded ([36c2d7e](https://github.com/2002Bishwajeet/journal/commit/36c2d7e86ffb4fa86cd7f19e2bc168c3712dd99f))
* **sync:** keep a concurrent local folder change and drop the signed-out folder record ([66e8d1f](https://github.com/2002Bishwajeet/journal/commit/66e8d1f8d855b1bed2d37e4f4b476ee93e209952))
* **sync:** keep pending deletes through in-flight pushes and startup ([#265](https://github.com/2002Bishwajeet/journal/issues/265)) ([741bb73](https://github.com/2002Bishwajeet/journal/commit/741bb731bdbafb0209a613b7328ad4cac8e44e67))
* **sync:** keep the server folder on a note push version conflict ([e9c27bb](https://github.com/2002Bishwajeet/journal/commit/e9c27bb56daa06775850cd739f579a4b9302eb07)), closes [#257](https://github.com/2002Bishwajeet/journal/issues/257)
* **sync:** push the note's real created timestamp as userDate ([d827a71](https://github.com/2002Bishwajeet/journal/commit/d827a710dca4cb4db756026a7ff42d683a2beffe))
* **sync:** resolve push backoff when an immediate save pushes successfully ([4863018](https://github.com/2002Bishwajeet/journal/commit/4863018123a1384a4e02e54566a8336d5b8cf418))
* **sync:** retry a failed remote folder delete instead of dropping it ([b6bd307](https://github.com/2002Bishwajeet/journal/commit/b6bd30782fd1e3ae0939fb0dfc92de66088dcea6)), closes [#258](https://github.com/2002Bishwajeet/journal/issues/258)
* **sync:** retry a failed remote note delete instead of dropping it ([#265](https://github.com/2002Bishwajeet/journal/issues/265)) ([7ef564e](https://github.com/2002Bishwajeet/journal/commit/7ef564ee226a9b2b8ad40c86204e84844734caad))
* **sync:** retry notes skipped for backoff once the backoff ends ([#263](https://github.com/2002Bishwajeet/journal/issues/263)) ([f760949](https://github.com/2002Bishwajeet/journal/commit/f760949ca4abd3e208226551493e0ad78e48e3d8))
* **sync:** sync_errors upsert with backoff instead of append-only rows ([eccb6a7](https://github.com/2002Bishwajeet/journal/commit/eccb6a74400a6ca900c964e1163c0386f4817de3)), closes [#146](https://github.com/2002Bishwajeet/journal/issues/146)
* **tabs:** navigate to the tab closeTab activates when closing the active tab ([#191](https://github.com/2002Bishwajeet/journal/issues/191)) ([9990068](https://github.com/2002Bishwajeet/journal/commit/99900681da3e20dbbbb499a319dcec5ec12a12de))
* **yjs:** merge stored updates before compaction replaces them ([#264](https://github.com/2002Bishwajeet/journal/issues/264)) ([1b4471b](https://github.com/2002Bishwajeet/journal/commit/1b4471ba8618fbef9214b080b071777c2b4b7984))


### Features

* **agent-access:** add grants model — file format, resolver, drive load/save ([#165](https://github.com/2002Bishwajeet/journal/issues/165)) ([8a975c3](https://github.com/2002Bishwajeet/journal/commit/8a975c3f3a1756374bd518bf6582475b558cb572))
* **agent-access:** headless editor schema for the edit engine ([#316](https://github.com/2002Bishwajeet/journal/issues/316)) ([522ad82](https://github.com/2002Bishwajeet/journal/commit/522ad8298fea4dc3595b313ee9cad64bf36d61b7))
* **agent-access:** MCP server foundation, own app registration, read tools ([#167](https://github.com/2002Bishwajeet/journal/issues/167)) ([386c8e7](https://github.com/2002Bishwajeet/journal/commit/386c8e7d94f1bc2be211ba1b180d54b003d82461)), closes [#58](https://github.com/2002Bishwajeet/journal/issues/58) [#165](https://github.com/2002Bishwajeet/journal/issues/165) [#166](https://github.com/2002Bishwajeet/journal/issues/166)
* **agent-access:** MCP write tools with conflict-safe upload ([#169](https://github.com/2002Bishwajeet/journal/issues/169)) ([1be6cd8](https://github.com/2002Bishwajeet/journal/commit/1be6cd886c35208df199932c1681c087389ab2c2))
* **agent-access:** Settings → Agent access screen ([#168](https://github.com/2002Bishwajeet/journal/issues/168)) ([63fb136](https://github.com/2002Bishwajeet/journal/commit/63fb136207f5b759b4df805691b830c0fd6d60ee)), closes [#210](https://github.com/2002Bishwajeet/journal/issues/210)
* **agent-access:** show agent attribution in the note UI ([#170](https://github.com/2002Bishwajeet/journal/issues/170)) ([4769ef5](https://github.com/2002Bishwajeet/journal/commit/4769ef58df44d5b64dac0d7ae3ef05bdb2583497)), closes [#169](https://github.com/2002Bishwajeet/journal/issues/169)
* **agent:** markdown to Yjs edit engine with minimal diff ([#166](https://github.com/2002Bishwajeet/journal/issues/166)) ([45184a6](https://github.com/2002Bishwajeet/journal/commit/45184a6883e8b8a0cac2cfc9e31bf2608e46e8c1))
* **auth:** register with an explicit app slug and drive slugs ([797b2f0](https://github.com/2002Bishwajeet/journal/commit/797b2f0274ac13fed9f783d70026b5be37fba992))
* **e2e:** add e2e-only readiness hooks (window.__journalE2E) ([78c9842](https://github.com/2002Bishwajeet/journal/commit/78c9842f259203f5733e8da2ccfeef440b738893))
* **e2e:** add layer 3 live tier (HTTPS origin, login, live specs, hosted fallback) ([0582765](https://github.com/2002Bishwajeet/journal/commit/058276571f034dfdafbda306d686238b0a12f2f0))
* **e2e:** run the live Docker e2e tier locally with one command ([224a14b](https://github.com/2002Bishwajeet/journal/commit/224a14ba5dd19021f4c6cba054fed1c211471b7e))
* **export:** real markdown with images saved alongside notes ([#183](https://github.com/2002Bishwajeet/journal/issues/183)) ([56731f6](https://github.com/2002Bishwajeet/journal/commit/56731f69a270e168cf28d3d3e047f0e1dcabfa40))
* **images:** add /image slash command ([#180](https://github.com/2002Bishwajeet/journal/issues/180)) ([84f7680](https://github.com/2002Bishwajeet/journal/commit/84f76809a8073456abd8a7ceedabb4a748911441))
* **images:** add alt text control for images ([#181](https://github.com/2002Bishwajeet/journal/issues/181)) ([da0671c](https://github.com/2002Bishwajeet/journal/commit/da0671c1d0118d1f7f75f3c86a329fc4bd7dedbc))
* **images:** add click-to-zoom lightbox for images ([#182](https://github.com/2002Bishwajeet/journal/issues/182)) ([7fdf9fa](https://github.com/2002Bishwajeet/journal/commit/7fdf9fa5a85d3a848d43e6ff9826008411e44553))
* **images:** downscale, re-orient and strip EXIF before upload; accept HEIC ([#176](https://github.com/2002Bishwajeet/journal/issues/176)) ([afb60e5](https://github.com/2002Bishwajeet/journal/commit/afb60e5adef44d21148e1962e0f3dfdaae4f52ae))
* **images:** drop images at the drop point, not the cursor ([#180](https://github.com/2002Bishwajeet/journal/issues/180)) ([30ba7d2](https://github.com/2002Bishwajeet/journal/commit/30ba7d23ccbadc4c9472afec895206d82a32b4f2))
* **images:** keep uploaded images available offline by reusing the local upload row ([#179](https://github.com/2002Bishwajeet/journal/issues/179)) ([f5bb992](https://github.com/2002Bishwajeet/journal/commit/f5bb992f5925b92226606f3416272a2f68ce86c9))
* **mcp:** Claude Code plugin that installs the MCP server in one step ([c8dba6c](https://github.com/2002Bishwajeet/journal/commit/c8dba6c09d066a0e088c20b072e24cf5541565ec))
* **settings:** section registry, left nav on desktop, drill-in on mobile ([#210](https://github.com/2002Bishwajeet/journal/issues/210)) ([12e8d9b](https://github.com/2002Bishwajeet/journal/commit/12e8d9b4cbc8f4deccf0146006835936bf87d7c8)), closes [#168](https://github.com/2002Bishwajeet/journal/issues/168) [#227](https://github.com/2002Bishwajeet/journal/issues/227) [#168](https://github.com/2002Bishwajeet/journal/issues/168)


### Performance Improvements

* **boot:** skip persist() and SW registration on public share pages ([#155](https://github.com/2002Bishwajeet/journal/issues/155)) ([c4ada53](https://github.com/2002Bishwajeet/journal/commit/c4ada53ab9d71676a21ecdce7209f22dc30176df))
* cut boot JS in half by splitting the editor off the boot path ([f95a9f8](https://github.com/2002Bishwajeet/journal/commit/f95a9f8b56dcfc774d5d812f57dd422ac35599a6))
## [2.1.2](https://github.com/2002Bishwajeet/journal/compare/v2.1.1...v2.1.2) (2026-07-27)


### Bug Fixes

* **editor:** debounce a thunk instead of reading refs during render ([1741ab9](https://github.com/2002Bishwajeet/journal/commit/1741ab9b15f9e69b7f2ab8725217e9bb8f851bd6))
* **editor:** move image geometry out of the node view file ([3c433d7](https://github.com/2002Bishwajeet/journal/commit/3c433d70c5c76fc2bdb6fb3be61a2cac5df1c08f))
* **editor:** stop title edits from revoking a note's public share ([507f0eb](https://github.com/2002Bishwajeet/journal/commit/507f0eb59aa1ee7139ba9a795f66057738a5a4c2)), closes [#79](https://github.com/2002Bishwajeet/journal/issues/79)
* **sw:** precache the app shell as / so share links stop failing ([c973f87](https://github.com/2002Bishwajeet/journal/commit/c973f87d40ddb76b3e9302bb0f51f660d367e852)), closes [#105](https://github.com/2002Bishwajeet/journal/issues/105)
* **sync:** drop the cached key header when a note's visibility flips ([d393597](https://github.com/2002Bishwajeet/journal/commit/d39359796938099e7e406ae1413396ce8ea8f9ee)), closes [#80](https://github.com/2002Bishwajeet/journal/issues/80)


### Features

* **editor:** corner resize handles and float alignment for images ([dd2a5c4](https://github.com/2002Bishwajeet/journal/commit/dd2a5c450d5c3f654ddb07b48921f77032141f29))
* **editor:** let images be resized ([9302f5c](https://github.com/2002Bishwajeet/journal/commit/9302f5ce77c8182b64af14da1757b01d432db97b)), closes [#82](https://github.com/2002Bishwajeet/journal/issues/82)
* **editor:** proper drag handles for image resize ([aee2632](https://github.com/2002Bishwajeet/journal/commit/aee263207f4c63b89e99e222c15038f17447c6e1))
* **notes:** add "Open in Owner Console" to the note context menu ([ab28187](https://github.com/2002Bishwajeet/journal/commit/ab28187f7f4241a1e8bffeac2f4d7a609343e574)), closes [#81](https://github.com/2002Bishwajeet/journal/issues/81)
## [2.1.1](https://github.com/2002Bishwajeet/journal/compare/v2.1.0...v2.1.1) (2026-07-20)


### Bug Fixes

* **editor:** remove dead props.loading guard that broke the build ([555219c](https://github.com/2002Bishwajeet/journal/commit/555219cd1f0165077bfda67ab7db865743089e0d))
* **sync:** drop undecryptable cached key headers so notes stop retrying forever ([a6f4c62](https://github.com/2002Bishwajeet/journal/commit/a6f4c62100e24886ea1e9ca190bc9a4139e85675))
# [2.1.0](https://github.com/2002Bishwajeet/journal/compare/v2.0.0...v2.1.0) (2026-07-19)


### Bug Fixes

* **ux:** boot progress bar was permanently invisible ([bb55eb0](https://github.com/2002Bishwajeet/journal/commit/bb55eb04064c99948c34a35dec6aa6b520550c19))


### Features

* **ux:** linear boot-progress bar on the splash screen ([cbada7c](https://github.com/2002Bishwajeet/journal/commit/cbada7cc412883cb868cfa28664f7f90a0d57287))
* **ux:** rotating boot quips on the splash screen ([2e3de73](https://github.com/2002Bishwajeet/journal/commit/2e3de7345c736bcfdc314314519359092e5392c5))
# [2.0.0](https://github.com/2002Bishwajeet/journal/compare/v1.1.8...v2.0.0) (2026-07-19)


### Bug Fixes

* **broadcast:** acknowledge same-tab flush instead of a blind 50ms sleep ([5adefe2](https://github.com/2002Bishwajeet/journal/commit/5adefe24d46859988d0af03f97ed608c6b713d72))
* **db:** atomic replaceDocumentUpdates for compaction/merge ([0a27ca3](https://github.com/2002Bishwajeet/journal/commit/0a27ca367a1a1ec142331ec8ce3d699f0c5fbee1))
* **deps:** clear npm audit advisories (lockfile refresh) ([d860bca](https://github.com/2002Bishwajeet/journal/commit/d860bcaf49bba6f7edf291e229fec917e83456ed))
* **editor:** address code-review findings on internal note links ([0bca303](https://github.com/2002Bishwajeet/journal/commit/0bca303f16235d92ece8edae0ad4513d252e92b2))
* **editor:** flush pending save on unmount so trailing edits reach the server ([2e03db3](https://github.com/2002Bishwajeet/journal/commit/2e03db362744ddc9f193c3972a7882830eec3d61))
* **editor:** give slash-commands and note-link suggestions unique plugin keys ([ad13516](https://github.com/2002Bishwajeet/journal/commit/ad13516aac7f979ff55289fa1fd7ac68ae74dd58))
* **editor:** save on first edit; skip only Yjs-origin transactions ([3039d32](https://github.com/2002Bishwajeet/journal/commit/3039d328acaaad81f288d8c07d8deabb4a318726))
* **images:** use the matched server thumbnail size ([f132b4e](https://github.com/2002Bishwajeet/journal/commit/f132b4e7074ff8b0d5111d5b6ef1adea12dd3ff7))
* **notes:** build real heading/paragraph blocks for created notes; copy template Yjs docs on spawn ([e39d598](https://github.com/2002Bishwajeet/journal/commit/e39d598145d987f525812ebecb89bf21ebc425aa))
* **notes:** derive image payload key from max index, not count ([3471cf8](https://github.com/2002Bishwajeet/journal/commit/3471cf875ba31ab23b2b908210ba4137aea6554f))
* **notes:** guard peer note update against missing globalTransitId ([43ddab4](https://github.com/2002Bishwajeet/journal/commit/43ddab4f20c952f24445a7e173eae7aa01b8e408))
* **notes:** honor encrypt option (?? not ||) and isPublic ACL in createNote ([247114b](https://github.com/2002Bishwajeet/journal/commit/247114b32891aabeb5bb8eefd3a4799e171e0488))
* **notes:** preserve encryption/ACL when adding images to public or shared notes ([2a827cf](https://github.com/2002Bishwajeet/journal/commit/2a827cfd79f3058ad5bd6c2ee6ecdace2f14fe85))
* **notes:** stop [[ picker flashing "No notes found" while searching ([78b33c3](https://github.com/2002Bishwajeet/journal/commit/78b33c36872f3549ca30cd03ed973b72256e57ca))
* **search:** advancedSearch always errored and fell back to LIKE ([a0608eb](https://github.com/2002Bishwajeet/journal/commit/a0608eb65b288c52d33ca5075ab732d33e419fb0))
* **security:** project public note content to a minimal, non-sensitive subset ([fbae37d](https://github.com/2002Bishwajeet/journal/commit/fbae37db1b0fbfdca113fcb4bb75a5f0476ebd8f))
* **security:** scope SW api-cache to same-origin and drop opaque responses ([7bab181](https://github.com/2002Bishwajeet/journal/commit/7bab181be09f79d3e4c0ac24b8a4ed21b2d2e6df))
* **security:** validate the /auth/finalize redirect target ([4f3f9ef](https://github.com/2002Bishwajeet/journal/commit/4f3f9ef3197ddb3b678497024903455f242ff5ae))
* **security:** wipe local data on every logout, not just manual logout ([33941c6](https://github.com/2002Bishwajeet/journal/commit/33941c69be4c9ad2a609ea25cf7ca3d00d010bf4))
* **sync:** flush the active editor before reading a note's push blob ([f763c13](https://github.com/2002Bishwajeet/journal/commit/f763c13cdd4243dcc50197c4bf79b90ab4e3e5a1))
* **sync:** generation guard so a slow push can't clobber a pending edit ([2478641](https://github.com/2002Bishwajeet/journal/commit/24786417ce91c63d51a411df52347cd960ce768a))
* **sync:** hash all pushed metadata fields so pin/share changes sync ([ab60b02](https://github.com/2002Bishwajeet/journal/commit/ab60b021d898c45c547e0d28e4f2a783bd60dcee))
* **sync:** never replace real Yjs content with an empty doc ([a0fe257](https://github.com/2002Bishwajeet/journal/commit/a0fe257ac76663dd7fefb53614a39dad94101f80))
* **yjs:** drain updates queued during an in-flight save ([51ed17f](https://github.com/2002Bishwajeet/journal/commit/51ed17f303ee309d71a66d46e602ba565caa3296))


### Features

* **editor:** add a table-of-contents side panel ([950c188](https://github.com/2002Bishwajeet/journal/commit/950c1887106e4e62bd7237018ccf3033cfba149f))
* **editor:** add H4–H6 heading buttons to the toolbar ([2a1f7cc](https://github.com/2002Bishwajeet/journal/commit/2a1f7cc65a0663e2bb3e8a98d18424e8819e976b))
* **editor:** add heading extraction and reading-time helpers ([47a13e5](https://github.com/2002Bishwajeet/journal/commit/47a13e5959bb1498887cf0637316b52dde09a5df))
* **editor:** internal note links [[ + backlinks ([16afb52](https://github.com/2002Bishwajeet/journal/commit/16afb52c9d06be7fc1594948d98acbf5a9a0d6d1))
* **editor:** show reading time beside the word count ([c860131](https://github.com/2002Bishwajeet/journal/commit/c86013156998e9847270ebed85f04c74e85e0434))
* **flags:** gate daily notes and templates UI behind boolean feature flags ([1de71a5](https://github.com/2002Bishwajeet/journal/commit/1de71a569d2fdef8c3a24ca60092a00e4d61b062))
* **notes:** daily note — find-or-create today's note ([89d7c41](https://github.com/2002Bishwajeet/journal/commit/89d7c4106d6c8bf97548d7a330d98a716d4d6e3e))
* **notes:** full search + frequent notes in the [[ link picker ([30c9328](https://github.com/2002Bishwajeet/journal/commit/30c9328c1e7752b0e1b70f060cad1eda5efd0853))
* **notes:** note templates from a Templates folder ([aea0425](https://github.com/2002Bishwajeet/journal/commit/aea04256ac296e2bdd8d2ea917a7a2eeea53dec9))


### Performance Improvements

* **ai:** stop polling engine readiness once ready or disabled ([0172de0](https://github.com/2002Bishwajeet/journal/commit/0172de055f94f5070965c80a05ac51979fcc5f94))
* **db:** load PGlite v3 only when a v3 database actually exists ([80ebce4](https://github.com/2002Bishwajeet/journal/commit/80ebce4ec471b4cd1d9aa86ac880d3c4430ff882))
* **db:** park idle live queries; coalesce emissions ([2c31e46](https://github.com/2002Bishwajeet/journal/commit/2c31e46bcde91a1fecee121350bc91b91dd68278))
* **editor:** compute plain text once per debounce window, not per keystroke ([6c68140](https://github.com/2002Bishwajeet/journal/commit/6c68140cb043bfe055abea44e96c6671f2e07d5a))
* **notes:** fast dedicated query for [[ picker instead of advancedSearch ([fe3c387](https://github.com/2002Bishwajeet/journal/commit/fe3c38733fcec18393cf1f39a039c64bb145682d))
* **notes:** index modified-timestamp sort + debounce [[ picker queries ([662ca21](https://github.com/2002Bishwajeet/journal/commit/662ca21c49899a86eafe10e18e8425135f28c9bb))
* **notes:** stable note-list row identity so memo holds ([c9df839](https://github.com/2002Bishwajeet/journal/commit/c9df839ae7c3d70a6b91aaa4e45cd993273af0db))
* **pwa:** stop precaching WebLLM runtime; cache on first use ([26cfa2d](https://github.com/2002Bishwajeet/journal/commit/26cfa2de9cafe8fdb4747a47ddc7bf8e546abab7))
## [1.1.7](https://github.com/2002Bishwajeet/journal/compare/v1.1.6...v1.1.7) (2026-06-04)


### Bug Fixes

* address Vercel best practices review on find/replace ([8dc1c66](https://github.com/2002Bishwajeet/journal/commit/8dc1c6614bb2bf36c468206d7740f04d3e2a3b9f))
* **deploy:** serve built dist/ on Cloudflare and restore COEP/COOP ([2b6a302](https://github.com/2002Bishwajeet/journal/commit/2b6a302538485f6f379ef397a049c36a280e8557))
* **lint:** resolve eslint errors in peer-note fetch UI ([421109e](https://github.com/2002Bishwajeet/journal/commit/421109e37411063ec8ee3ea55dd143b924fc49ee))
* **test:** correct lifecycle transition in bootstrap test ([51fbd73](https://github.com/2002Bishwajeet/journal/commit/51fbd73a12eb24a6462d3841aa12af989af875e9))
* **types:** resolve tsc -b build errors in collaboration WS code ([5426e76](https://github.com/2002Bishwajeet/journal/commit/5426e76e0ca78359c62b8f03dedbd61f768b7f2c))


### Features

* add in-editor find and replace (Cmd+F / Cmd+H) ([753e3f8](https://github.com/2002Bishwajeet/journal/commit/753e3f8a84320abe203af9b99f2e350c9787c759))
* bootstrap collaborative note with sync record on invitation ([862fd3c](https://github.com/2002Bishwajeet/journal/commit/862fd3c277fa4c25cd1ef57133440b8b4200a0c6))
* collaboration feature — sync fixes, UI, distribution, peer websocket ([8eb8205](https://github.com/2002Bishwajeet/journal/commit/8eb8205cb814fa42f18931be5294b47cc4e1c02e))
* local-first peer-note fetch with revalidate-on-open ([70d4415](https://github.com/2002Bishwajeet/journal/commit/70d4415c0149e59d086ade8f2def3a237740ca0a))
* stamp lastEditedBy on collaborative edits and add peer fetch debug logging ([d3d1022](https://github.com/2002Bishwajeet/journal/commit/d3d10226e363d739f5b8b8370ae0b8015337be41))
* websocket process queue ([2ec2c8a](https://github.com/2002Bishwajeet/journal/commit/2ec2c8a76b22eceeaa5b237b8326c2644b7b33b6))


### Performance Improvements

* parallelize peer fetches and fix excludeFromAI type safety ([4e10b62](https://github.com/2002Bishwajeet/journal/commit/4e10b622cd0d7c2b78b1682a13cdff35bc1c3834))
# Changelog

All notable changes to Journal will be documented in this file.

## [1.1.0] - 2026-04-19

### Features

#### Editor
- **Underline** formatting with Cmd+U
- **Subscript** (Cmd+,) and **Superscript** (Cmd+.) support
- **Text alignment** — left, center, right, justify with keyboard shortcuts (Cmd+Shift+L/E/R/J)
- **Clear formatting** button and Cmd+\ shortcut on all toolbars and bubble menu
- **Duplicate block** via Cmd+Shift+D and slash command
- **Indent / outdent** paragraphs and headings with Tab/Shift+Tab
- **H4, H5, H6** headings in slash commands
- **Word count** and character count status bar at editor bottom
- **Table button** on mobile toolbar

#### Tags
- **Tag input** below note title — type `#` or comma-separated tags with autocomplete from existing tags
- **Tag chips** on note list items (up to 3 with overflow count)
- **Tag filter** in sidebar — click a tag to filter notes across all folders
- **Cross-folder filtering** via `?tag=` query parameter
- Tags sync automatically to Homebase via existing metadata pipeline

#### Navigation & UX
- **Keyboard shortcuts help modal** (Cmd+/) — lists all shortcuts in categorized two-column layout
- **Focus / zen mode** (Cmd+Shift+F) — hides sidebar, note list, and tab bar for distraction-free writing with centered narrow content
- **Note sorting** — sort by last modified, date created, or title A-Z via dropdown in note list header
- **Focus mode toggle button** in tab bar for discoverability

#### AI & Models
- **AI settings hook** with localStorage persistence and cross-tab sync
- **Model registry** — Qwen 2.5 1.5B (default), SmolLM2 360M, Qwen 2.5 0.5B, Llama 3.2 1B
- **Model selection** UI in Settings > AI & Models tab with download size and memory indicators
- **Grammar plugin** re-enabled with hallucination filtering guards
- **Settings modal redesign** — tabbed layout with General, AI & Models, Data & Security, About sections

### Performance
- **WebLLM moved to Web Worker** — zero main-thread blocking for AI inference
- **Note list virtualization** with @tanstack/react-virtual
- **Lightweight NoteListEntry** queries — only title + 150-char preview, no full content transfer
- **GIN/BTREE indexes** on metadata JSONB for faster folder and tag filtering
- **React Compiler** enabled in production builds for automatic memoization
- **NoteItem memoization** to prevent unnecessary re-renders
- **Debounced word count** updates (500ms) with proper cleanup

### Bug Fixes
- Fix settings and checklist save error
- Fix tab notes persisting across sessions
- Fix metadata mutations truncating note content
- Fix ChatBot accessing truncated content instead of full note
- Fix ResizeObserver infinite loop in virtualized list
- Fix WebLLM auto-init freezing UI on load
- Fix React Compiler causing dev server freeze (production-only)
- Fix Switch toggle invisible in light mode (bg-input → bg-zinc-300)
- Fix Settings modal scrollbar causing layout shift
- Fix duplicate Underline extension warning (StarterKit 3.x bundles it)
- Fix tags not appearing in sidebar after sync (missing query invalidation)
- Fix date grouping using wrong timestamp when sorting by creation date
- Fix null preview in tag-filtered note queries
- Fix word count setState after unmount (explicit timeout ref with cleanup)
- Fix EditorProvider initial-load guard preventing false metadata timestamp bumps
- Fix deprecated navigator.platform usage
- Fix AITabProps type mismatch for async return types
- Fix unused imports and lint errors across codebase

### Refactoring
- Consolidate 3 duplicate ToolbarButton components into shared variant system (desktop/mobile/bubble)
- Extract shared Kbd component to `ui/kbd.tsx`, used in KeyboardShortcutsModal and SearchModal
- Extract DuplicateBlock into proper TipTap command, reuse in slash menu
- Use semantic design tokens in TextAlignPicker instead of hardcoded colors
- Tag filtering uses URL query params instead of React state

### Tests
- AI settings and model registry tests (12)
- Editor extensions registration tests (14)
- Slash commands and filterCommands tests (11)
- Keyboard shortcuts tests (9)
- Tag query tests (4)
- **Total: 151 tests passing**

## [1.0.6] - 2026-04-15

Initial tracked release.
