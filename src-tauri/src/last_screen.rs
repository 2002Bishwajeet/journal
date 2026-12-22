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

/// A launch goes back to the last folder or note only (src/hooks/useSessionPersistence.ts).
fn launch_returns_to(screen: &Url) -> bool {
    let depth = screen
        .path_segments()
        .map_or(0, |parts| parts.filter(|part| !part.is_empty()).count());
    screen.query().is_none() && (1..=2).contains(&depth)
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
        for path in ["/folder-1/note-1", "/folder-1", "/folder-1/"] {
            assert!(may_save(true, false, Some(&url(path))), "{path}");
        }
        for path in [
            "/",
            "/folder-1?tag=x",
            "/save-shared?url=x",
            "/share/frodo.dotyou.cloud/note-1",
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
