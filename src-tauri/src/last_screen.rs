//! iOS: shows the last screen while the app starts again after iOS ended it (#1654).
//!
//! webview_recovery.rs covers a page that iOS killed with a picture of the last screen (#1187).
//! When iOS ends the whole app, that picture goes with it. So:
//!
//! - Leaving the foreground also saves the picture. It shows note text, so the file is encrypted
//!   with a key derived from the database key (db_key.rs), has complete file protection, and is in
//!   the caches folder, which no backup holds.
//! - Coming back deletes it: the file exists only while the app is away.
//! - A launch shows it over the web view until the page is back where it was
//!   (`window.__JOURNAL_RESTORED__`, src/lib/resumeRestore.ts).
//! - The page decides whether a picture may exist (`keep`, src/lib/native/lastScreen.ts): iOS can't
//!   see an unlocked note or a failed boot. `false` also takes it off the screen.

use std::fs;
use std::io;
use std::path::Path;

use ring::{aead, hkdf};
use serde::{Deserialize, Serialize};
use tauri::Url;

/// Keeps the picture's key apart from the database's and the page's (deriveKey in databaseKey.ts).
const KEY_INFO: &[u8] = b"journal-last-screen";
const MAX_AGE_SECS: u64 = 24 * 60 * 60;

/// What the app looked like when the picture was taken, or looks like at this launch.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
struct Look {
    version: String,
    /// The web view's size in points, so also the orientation.
    size: (u32, u32),
    dark: bool,
    /// The app's theme is "system". Any other theme can't change while the app is away.
    follows_os: bool,
    /// Unix time in seconds.
    at: u64,
}

impl Look {
    /// Whether a picture that looks like this still fits a launch that looks like `now`.
    fn fits(&self, now: &Look) -> bool {
        self.version == now.version
            && self.size == now.size
            && (!self.follows_os || self.dark == now.dark)
            && now
                .at
                .checked_sub(self.at)
                .is_some_and(|age| age <= MAX_AGE_SECS)
    }
}

/// Whether the picture of `screen` is saved. The app can be active again before it is taken.
fn may_save(page_allows: bool, app_active: bool, screen: Option<&Url>) -> bool {
    page_allows && !app_active && screen.is_some_and(launch_returns_to)
}

/// First parts of the routes in src/App.tsx outside `JournalLayout`. A new one goes here too.
const NOT_RECORDED: [&str; 8] = [
    "auth",
    "capture",
    "mcp",
    "open-shared",
    "save-shared",
    "share-target",
    "voice",
    "welcome",
];

/// A launch goes back to the last folder, note or Today only: what `JournalLayout` shows, and so
/// what src/hooks/useSessionPersistence.ts records.
fn launch_returns_to(screen: &Url) -> bool {
    let parts: Vec<&str> = screen
        .path_segments()
        .into_iter()
        .flatten()
        .filter(|part| !part.is_empty())
        .collect();
    screen.query().is_none() && (1..=2).contains(&parts.len()) && !NOT_RECORDED.contains(&parts[0])
}

/// Whether the picture no longer fits the web view it covers. On every launch UIKit first gives the
/// web view no size at all, and then its own again.
fn was_resized(cover: (u32, u32), web_view: (u32, u32)) -> bool {
    web_view != (0, 0) && web_view != cover
}

fn picture_key(database_key: &[u8]) -> aead::LessSafeKey {
    let info = [KEY_INFO];
    let secret = hkdf::Salt::new(hkdf::HKDF_SHA256, &[0; 32]).extract(database_key);
    let key = secret
        .expand(&info, &aead::AES_256_GCM)
        .expect("HKDF-SHA256 gives 32 bytes");
    aead::LessSafeKey::new(key.into())
}

/// The file: a nonce, then the encrypted look as one line of JSON and the JPEG.
fn seal(key: &aead::LessSafeKey, look: &Look, jpeg: &[u8]) -> Result<Vec<u8>, String> {
    let mut nonce = [0; aead::NONCE_LEN];
    getrandom::fill(&mut nonce).map_err(|e| e.to_string())?;
    let mut data = serde_json::to_vec(look).map_err(|e| e.to_string())?;
    data.push(b'\n');
    data.extend_from_slice(jpeg);
    key.seal_in_place_append_tag(
        aead::Nonce::assume_unique_for_key(nonce),
        aead::Aad::empty(),
        &mut data,
    )
    .map_err(|e| e.to_string())?;
    Ok([&nonce, data.as_slice()].concat())
}

fn open(key: &aead::LessSafeKey, sealed: &[u8]) -> Option<(Look, Vec<u8>)> {
    let nonce = aead::Nonce::try_assume_unique_for_key(sealed.get(..aead::NONCE_LEN)?).ok()?;
    let mut data = sealed[aead::NONCE_LEN..].to_vec();
    let plain = key
        .open_in_place(nonce, aead::Aad::empty(), &mut data)
        .ok()?;
    let end = plain.iter().position(|byte| *byte == b'\n')?;
    let look = serde_json::from_slice(&plain[..end]).ok()?;
    Some((look, plain[end + 1..].to_vec()))
}

/// The saved picture. One that doesn't open (damaged, or another key's) is deleted.
fn read(path: &Path, key: &aead::LessSafeKey) -> Option<(Look, Vec<u8>)> {
    let sealed = fs::read(path).ok()?;
    let picture = open(key, &sealed);
    if picture.is_none() {
        let _ = delete(path);
    }
    picture
}

fn delete(path: &Path) -> io::Result<()> {
    match fs::remove_file(path) {
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(()),
        result => result,
    }
}

#[cfg(target_os = "ios")]
pub use sys::*;

#[cfg(target_os = "ios")]
mod sys {
    use std::cell::{Cell, RefCell};
    use std::path::PathBuf;
    use std::ptr::NonNull;
    use std::rc::Rc;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::time::{Duration, SystemTime, UNIX_EPOCH};

    use block2::RcBlock;
    use objc2::rc::Retained;
    use objc2::runtime::{AnyObject, Bool};
    use objc2::{MainThreadMarker, MainThreadOnly};
    use objc2_core_foundation::{CGPoint, CGRect, CGSize};
    use objc2_foundation::{
        NSData, NSDataWritingOptions, NSNotification, NSNotificationCenter, NSString,
    };
    use objc2_ui_kit::{
        UIAccessibilityIsReduceMotionEnabled, UIApplication,
        UIApplicationDidBecomeActiveNotification, UIApplicationState, UIBackgroundTaskIdentifier,
        UIBackgroundTaskInvalid, UIColor, UIImage, UIImageView, UITraitEnvironment,
        UIUserInterfaceStyle, UIView, UIViewAnimationOptions,
    };
    use tauri::plugin::{Builder, TauriPlugin};
    use tauri::webview::{PageLoadEvent, PlatformWebview};
    use tauri::{AppHandle, Manager, RunEvent, Runtime, WebviewWindow, WindowEvent};

    use super::{delete, may_save, picture_key, read, seal, was_resized, Look};
    use crate::{db_key, webview_recovery};

    const JPEG_QUALITY: f64 = 0.8;
    const FADE_SECS: f64 = 0.2;
    /// A launch that takes longer shows the progress line.
    const PROGRESS_AFTER: Duration = Duration::from_secs(1);
    const PROGRESS_HEIGHT: f64 = 2.0;
    const PROGRESS_SECS: f64 = 1.2;

    /// What the page last said (`keep`). A new page has to say it again.
    static PAGE_ALLOWS: AtomicBool = AtomicBool::new(false);

    thread_local! {
        /// Main thread only: the picture over the web view during a launch.
        static COVER: RefCell<Option<Retained<UIImageView>>> = const { RefCell::new(None) };
    }

    #[tauri::command]
    fn keep<R: Runtime>(window: WebviewWindow<R>, keep: bool) -> Result<(), String> {
        PAGE_ALLOWS.store(keep, Ordering::SeqCst);
        if keep {
            return Ok(());
        }
        let _ = window.with_webview(|_| uncover(false));
        delete(&path(window.app_handle())?).map_err(|e| e.to_string())
    }

    pub fn plugin<R: Runtime>() -> TauriPlugin<R> {
        Builder::new("journal-last-screen")
            .invoke_handler(tauri::generate_handler![keep])
            .on_page_load(|webview, payload| {
                if webview.label() == "main" && payload.event() == PageLoadEvent::Started {
                    PAGE_ALLOWS.store(false, Ordering::SeqCst);
                }
            })
            .on_event(|_, event| match event {
                // A link opens another screen than the one in the picture.
                RunEvent::Opened { .. } => uncover(false),
                RunEvent::WindowEvent {
                    event: WindowEvent::Resized(_),
                    ..
                } if cover_was_resized() => uncover(false),
                _ => {}
            })
            .build()
    }

    fn path<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
        let caches = app.path().app_cache_dir().map_err(|e| e.to_string())?;
        Ok(caches.join("last-screen"))
    }

    /// # Safety
    /// Runs on the main thread, as `with_webview`'s callbacks do.
    unsafe fn web_view(platform: &PlatformWebview) -> &UIView {
        // `inner()` is the WKWebView.
        &*platform.inner().cast::<UIView>()
    }

    fn points(view: &UIView) -> (u32, u32) {
        let size = view.bounds().size;
        (size.width.round() as u32, size.height.round() as u32)
    }

    fn look<R: Runtime>(app: &AppHandle<R>, web_view: &UIView) -> Look {
        // SAFETY: a plain property, read on the main thread.
        let style = unsafe { web_view.traitCollection().userInterfaceStyle() };
        Look {
            version: app.package_info().version.to_string(),
            size: points(web_view),
            dark: style == UIUserInterfaceStyle::Dark,
            // `set_style` in lib.rs overrides it for the light and dark themes.
            follows_os: web_view.window().map_or(true, |window| {
                window.overrideUserInterfaceStyle() == UIUserInterfaceStyle::Unspecified
            }),
            at: SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map_or(0, |time| time.as_secs()),
        }
    }

    /// Time in the background until this is dropped: iOS suspends the app soon after it leaves the
    /// foreground, and the picture comes from the page's process.
    struct BackgroundTime {
        task: Rc<Cell<UIBackgroundTaskIdentifier>>,
        mtm: MainThreadMarker,
    }

    impl BackgroundTime {
        fn begin(mtm: MainThreadMarker) -> Self {
            // SAFETY: a constant of UIKit's.
            let task = Rc::new(Cell::new(unsafe { UIBackgroundTaskInvalid }));
            // iOS ends an app that still holds the task when the time is over.
            let expired = RcBlock::new({
                let task = task.clone();
                move || end_task(&task, mtm)
            });
            let app = UIApplication::sharedApplication(mtm);
            task.set(app.beginBackgroundTaskWithExpirationHandler(Some(&expired)));
            BackgroundTime { task, mtm }
        }
    }

    impl Drop for BackgroundTime {
        fn drop(&mut self) {
            end_task(&self.task, self.mtm);
        }
    }

    fn end_task(task: &Cell<UIBackgroundTaskIdentifier>, mtm: MainThreadMarker) {
        // SAFETY: a constant of UIKit's.
        let none = unsafe { UIBackgroundTaskInvalid };
        let id = task.replace(none);
        if id != none {
            UIApplication::sharedApplication(mtm).endBackgroundTask(id);
        }
    }

    /// Saves the picture that webview_recovery.rs is about to take, if the rules allow it.
    ///
    /// # Safety
    /// Runs on the main thread, and so does the function it returns.
    pub unsafe fn saver<R: Runtime>(
        app: AppHandle<R>,
        platform: &PlatformWebview,
    ) -> impl Fn(&AnyObject) + 'static {
        let web_view = web_view(platform);
        let mtm = web_view.mtm();
        let look = look(&app, web_view);
        let screen = webview_recovery::platform_url(platform);
        let background_time = BackgroundTime::begin(mtm);
        move |image| {
            let _until_saved = &background_time;
            let active = UIApplication::sharedApplication(mtm).applicationState()
                == UIApplicationState::Active;
            if !may_save(PAGE_ALLOWS.load(Ordering::SeqCst), active, screen.as_ref()) {
                return;
            }
            if let Some(Err(e)) = image
                .downcast_ref::<UIImage>()
                .map(|image| save(&app, &look, image))
            {
                eprintln!("can't save the picture of the last screen: {e}");
            }
        }
    }

    fn save<R: Runtime>(app: &AppHandle<R>, look: &Look, image: &UIImage) -> Result<(), String> {
        let Some(key) = db_key::last_screen_key(app) else {
            return Ok(());
        };
        let jpeg = image
            .jpeg_representation(JPEG_QUALITY)
            .ok_or("it has no pixels")?;
        let sealed = seal(&picture_key(&key), look, &jpeg.to_vec())?;
        let path = path(app)?;
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
        }
        NSData::with_bytes(&sealed)
            .writeToFile_options_error(
                &NSString::from_str(&path.to_string_lossy()),
                NSDataWritingOptions::Atomic | NSDataWritingOptions::FileProtectionComplete,
            )
            .map_err(|e| e.localizedDescription().to_string())
    }

    /// Covers a launch with the saved picture, if it still fits. Before the first frame, and before
    /// the app becomes active, which deletes the file.
    pub fn show<R: Runtime>(window: &WebviewWindow<R>) -> tauri::Result<()> {
        let window_ = window.clone();
        window.with_webview(move |platform| {
            // SAFETY: on the main thread.
            let covered = cover(window_.app_handle(), unsafe { web_view(&platform) });
            delete_once_active(window_.app_handle().clone());
            if covered.is_none() {
                return;
            }
            let waiting = window_.clone();
            std::thread::spawn(move || {
                std::thread::sleep(PROGRESS_AFTER);
                let _ = waiting.with_webview(|_| show_progress());
            });
            std::thread::spawn(move || {
                let restored = webview_recovery::wait_until_restored(&window_);
                let _ = window_.with_webview(move |_| uncover(restored));
            });
        })
    }

    fn delete_once_active<R: Runtime>(app: AppHandle<R>) {
        let active = RcBlock::new(move |_: NonNull<NSNotification>| {
            if let Err(e) = path(&app).and_then(|path| delete(&path).map_err(|e| e.to_string())) {
                eprintln!("can't delete the picture of the last screen: {e}");
            }
        });
        // SAFETY: UIKit posts it on the main thread, where the block then runs. The center keeps
        // the observer for as long as the app runs.
        unsafe {
            NSNotificationCenter::defaultCenter().addObserverForName_object_queue_usingBlock(
                Some(UIApplicationDidBecomeActiveNotification),
                None,
                None,
                &active,
            );
        }
    }

    fn cover<R: Runtime>(app: &AppHandle<R>, web_view: &UIView) -> Option<()> {
        let key = picture_key(&db_key::last_screen_key(app)?);
        let (then, jpeg) = read(&path(app).ok()?, &key)?;
        if !then.fits(&look(app, web_view)) {
            return None;
        }
        let image = UIImage::imageWithData(&NSData::with_bytes(&jpeg))?;
        let view =
            UIImageView::initWithImage(UIImageView::alloc(web_view.mtm()), Some(&image));
        view.setFrame(web_view.bounds());
        // Takes the taps, which would otherwise reach the page behind it.
        view.setUserInteractionEnabled(true);
        if let (false, Some(window)) = (then.follows_os, web_view.window()) {
            // The status bar and the progress line, until the page sets it (`set_style`).
            window.setOverrideUserInterfaceStyle(if then.dark {
                UIUserInterfaceStyle::Dark
            } else {
                UIUserInterfaceStyle::Light
            });
        }
        web_view.addSubview(&view);
        COVER.with(|cover| cover.replace(Some(view)));
        Some(())
    }

    fn cover_was_resized() -> bool {
        COVER.with(|cover| {
            let cover = cover.borrow();
            cover.as_ref().is_some_and(|view| {
                view.superview()
                    .is_some_and(|web_view| was_resized(points(view), points(&web_view)))
            })
        })
    }

    fn uncover(fade: bool) {
        let Some(view) = COVER.with(|cover| cover.take()) else {
            return;
        };
        if !fade {
            view.removeFromSuperview();
            return;
        }
        view.setUserInteractionEnabled(false);
        let mtm = view.mtm();
        let fading = view.clone();
        UIView::animateWithDuration_animations_completion(
            FADE_SECS,
            &RcBlock::new(move || fading.setAlpha(0.0)),
            Some(&RcBlock::new(move |_: Bool| view.removeFromSuperview())),
            mtm,
        );
    }

    /// A thin line under the status bar with a bar that runs along it. With Reduce Motion the bar
    /// fills the line and fades in and out.
    fn show_progress() {
        COVER.with(|cover| {
            let cover = cover.borrow();
            let Some(cover) = cover.as_ref() else {
                return;
            };
            let mtm = cover.mtm();
            let width = cover.bounds().size.width;
            let part = |x: f64, y: f64, width: f64| {
                CGRect::new(CGPoint::new(x, y), CGSize::new(width, PROGRESS_HEIGHT))
            };
            let line = UIView::initWithFrame(
                UIView::alloc(mtm),
                part(0.0, cover.safeAreaInsets().top, width),
            );
            line.setClipsToBounds(true);
            let still = UIAccessibilityIsReduceMotionEnabled();
            let (start, options) = if still {
                (part(0.0, 0.0, width), UIViewAnimationOptions::Autoreverse)
            } else {
                (
                    part(-width / 3.0, 0.0, width / 3.0),
                    UIViewAnimationOptions::CurveEaseInOut,
                )
            };
            let bar = UIView::initWithFrame(UIView::alloc(mtm), start);
            bar.setBackgroundColor(Some(&UIColor::labelColor()));
            line.addSubview(&bar);
            cover.addSubview(&line);
            let end = part(width, 0.0, width / 3.0);
            UIView::animateWithDuration_delay_options_animations_completion(
                PROGRESS_SECS,
                0.0,
                options | UIViewAnimationOptions::Repeat,
                &RcBlock::new(move || {
                    if still {
                        bar.setAlpha(0.2);
                    } else {
                        bar.setFrame(end);
                    }
                }),
                None,
                mtm,
            );
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn look() -> Look {
        Look {
            version: "2.75.3".into(),
            size: (402, 874),
            dark: false,
            follows_os: true,
            at: 1_800_000_000,
        }
    }

    fn url(path: &str) -> Url {
        Url::parse(&format!("http://localhost:23941{path}")).unwrap()
    }

    #[test]
    fn rules_a_picture_is_saved_while_the_page_allows_it() {
        let note = url("/folder-1/note-1");
        assert!(may_save(true, false, Some(&note)));
        assert!(!may_save(false, false, Some(&note)));
    }

    #[test]
    fn rules_no_picture_is_saved_once_the_app_is_active_again() {
        assert!(!may_save(true, true, Some(&url("/folder-1/note-1"))));
    }

    #[test]
    fn rules_only_a_screen_that_a_launch_returns_to_is_saved() {
        for path in ["/folder-1/note-1", "/folder-1", "/folder-1/", "/today"] {
            assert!(may_save(true, false, Some(&url(path))), "{path}");
        }
        for path in [
            "/",
            "/folder-1?tag=x",
            "/save-shared?url=x",
            "/share/frodo.dotyou.cloud/note-1",
            "/share-target",
            "/capture",
            "/voice",
            "/save-shared",
            "/open-shared",
            "/welcome",
            "/auth/finalize",
            "/mcp/code",
        ] {
            assert!(!may_save(true, false, Some(&url(path))), "{path}");
        }
        assert!(!may_save(true, false, None));
    }

    #[test]
    fn rules_a_picture_of_the_same_app_is_shown() {
        assert!(look().fits(&look()));
    }

    #[test]
    fn rules_no_picture_of_another_version_is_shown() {
        let now = Look {
            version: "2.76.0".into(),
            ..look()
        };
        assert!(!look().fits(&now));
    }

    #[test]
    fn rules_no_picture_of_another_size_or_orientation_is_shown() {
        for size in [(440, 956), (874, 402)] {
            assert!(!look().fits(&Look { size, ..look() }), "{size:?}");
        }
    }

    #[test]
    fn rules_no_picture_of_another_theme_is_shown() {
        let dark_now = Look {
            dark: true,
            ..look()
        };
        assert!(!look().fits(&dark_now));
        let light_theme = Look {
            follows_os: false,
            ..look()
        };
        assert!(light_theme.fits(&dark_now), "the app's own theme stays");
    }

    #[test]
    fn rules_no_picture_older_than_a_day_is_shown() {
        let after = |secs| Look {
            at: look().at + secs,
            ..look()
        };
        assert!(look().fits(&after(MAX_AGE_SECS)));
        assert!(!look().fits(&after(MAX_AGE_SECS + 1)));
        assert!(!after(1).fits(&look()), "the clock was set back");
    }

    #[test]
    fn rules_the_picture_goes_when_the_device_turns_but_stays_while_a_launch_lays_out() {
        let cover = look().size;
        assert!(was_resized(cover, (874, 402)));
        assert!(!was_resized(cover, cover));
        assert!(!was_resized(cover, (0, 0)), "UIKit's first layout");
    }

    const JPEG: &[u8] = b"\xff\xd8 Dear diary,\n\xff\xd9";

    /// A saved picture in a folder of its own, removed when dropped.
    struct Saved(std::path::PathBuf);

    impl Saved {
        fn new(name: &str, contents: &[u8]) -> Self {
            let path = std::env::temp_dir()
                .join(format!("journal-last-screen-{name}-{}", std::process::id()));
            fs::write(&path, contents).unwrap();
            Saved(path)
        }
    }

    impl Drop for Saved {
        fn drop(&mut self) {
            let _ = fs::remove_file(&self.0);
        }
    }

    #[test]
    fn file_opens_with_its_own_key() {
        let key = picture_key(&[7; 32]);
        let saved = Saved::new("opens", &seal(&key, &look(), JPEG).unwrap());
        assert_eq!(read(&saved.0, &key), Some((look(), JPEG.to_vec())));
        assert!(saved.0.exists());
    }

    #[test]
    fn file_cant_be_read_without_the_key() {
        let sealed = seal(&picture_key(&[7; 32]), &look(), JPEG).unwrap();
        for part in [b"Dear diary".as_slice(), b"2.75.3"] {
            assert!(!sealed.windows(part.len()).any(|bytes| bytes == part));
        }
        let saved = Saved::new("other-key", &sealed);
        assert_eq!(read(&saved.0, &picture_key(&[8; 32])), None);
        assert!(!saved.0.exists());
    }

    #[test]
    fn file_key_isnt_the_database_key() {
        let sealed = seal(&picture_key(&[7; 32]), &look(), JPEG).unwrap();
        let database_key = aead::UnboundKey::new(&aead::AES_256_GCM, &[7; 32]).unwrap();
        assert_eq!(open(&aead::LessSafeKey::new(database_key), &sealed), None);
    }

    #[test]
    fn file_that_is_damaged_is_ignored_and_deleted() {
        let key = picture_key(&[7; 32]);
        let sealed = seal(&key, &look(), JPEG).unwrap();
        let mut damaged: Vec<Vec<u8>> = [0, aead::NONCE_LEN, sealed.len() / 2, sealed.len() - 1]
            .map(|at| {
                let mut bytes = sealed.clone();
                bytes[at] ^= 1;
                bytes
            })
            .into();
        damaged.extend([vec![], sealed[..5].to_vec(), sealed[..sealed.len() - 1].to_vec()]);
        for (n, contents) in damaged.iter().enumerate() {
            let saved = Saved::new(&format!("damaged-{n}"), contents);
            assert_eq!(read(&saved.0, &key), None, "{n}");
            assert!(!saved.0.exists(), "{n}");
        }
    }

    #[test]
    fn file_that_is_missing_is_no_picture_and_no_error_to_delete() {
        let path = std::env::temp_dir().join("journal-last-screen-missing");
        assert_eq!(read(&path, &picture_key(&[7; 32])), None);
        assert!(delete(&path).is_ok());
    }
}
