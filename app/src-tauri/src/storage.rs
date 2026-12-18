use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, MutexGuard};

pub const CURRENT_PROFILE_VERSION: u32 = 1;
pub const MAX_TEXT_FIELD_LENGTH: usize = 32;
pub const MAX_DISPLAY_TARGET_LENGTH: usize = 64;
pub const DEFAULT_DISPLAY_TARGET: &str = "all";
pub const PROFILE_FILE_NAME: &str = "pet-profile.json";

fn default_display_target() -> String {
    DEFAULT_DISPLAY_TARGET.to_string()
}

const fn default_always_on_top() -> bool {
    true
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum PetSpecies {
    Axolotl,
    Stingray,
    Jellyfish,
}

impl Default for PetSpecies {
    fn default() -> Self {
        Self::Axolotl
    }
}

impl PetSpecies {
    fn from_str_checked(value: &str) -> Option<Self> {
        match value {
            "axolotl" => Some(Self::Axolotl),
            "stingray" => Some(Self::Stingray),
            "jellyfish" => Some(Self::Jellyfish),
            _ => None,
        }
    }

    #[must_use]
    pub const fn default_name(self) -> &'static str {
        match self {
            Self::Axolotl => "Axolote",
            Self::Stingray => "Arraia",
            Self::Jellyfish => "Água-viva",
        }
    }

    #[must_use]
    pub const fn default_color_variant(self) -> &'static str {
        match self {
            Self::Axolotl => "pink",
            Self::Stingray => "ocean",
            Self::Jellyfish => "bioluminescent",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ChaosLevel {
    Calm,
    Normal,
    Mischievous,
}

impl Default for ChaosLevel {
    fn default() -> Self {
        Self::Normal
    }
}

impl ChaosLevel {
    fn from_str_checked(value: &str) -> Option<Self> {
        match value {
            "calm" => Some(Self::Calm),
            "normal" => Some(Self::Normal),
            "mischievous" => Some(Self::Mischievous),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PetProfile {
    pub species: PetSpecies,
    pub color_variant: String,
    pub name: String,
    pub chaos_level: ChaosLevel,
    pub autostart: bool,
    #[serde(default = "default_display_target")]
    pub display_target: String,
    #[serde(default = "default_always_on_top")]
    pub always_on_top: bool,
    pub version: u32,
}

impl Default for PetProfile {
    fn default() -> Self {
        Self {
            species: PetSpecies::Axolotl,
            color_variant: "pink".to_string(),
            name: "Axolote".to_string(),
            chaos_level: ChaosLevel::Normal,
            autostart: false,
            display_target: default_display_target(),
            always_on_top: default_always_on_top(),
            version: CURRENT_PROFILE_VERSION,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ProfileLoadResult {
    pub profile: PetProfile,
    pub recovered: bool,
}

fn sanitize_label(value: Option<&Value>, fallback: &str) -> (String, bool) {
    let Some(raw) = value.and_then(Value::as_str) else {
        return (fallback.to_string(), true);
    };

    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return (fallback.to_string(), true);
    }

    let char_count = trimmed.chars().count();
    if char_count > MAX_TEXT_FIELD_LENGTH {
        let truncated: String = trimmed.chars().take(MAX_TEXT_FIELD_LENGTH).collect();
        return (truncated, true);
    }

    (trimmed.to_string(), trimmed != raw)
}

#[must_use]
pub fn validate_profile_value(value: &Value) -> ProfileLoadResult {
    let Some(obj) = value.as_object() else {
        return ProfileLoadResult {
            profile: PetProfile::default(),
            recovered: true,
        };
    };

    let mut recovered = false;

    let species = match obj.get("species").and_then(Value::as_str) {
        Some(raw) => match PetSpecies::from_str_checked(raw) {
            Some(valid) => valid,
            None => {
                recovered = true;
                PetSpecies::Axolotl
            }
        },
        None => {
            recovered = true;
            PetSpecies::Axolotl
        }
    };

    let (color_variant, color_recovered) =
        sanitize_label(obj.get("colorVariant"), species.default_color_variant());
    if color_recovered {
        recovered = true;
    }

    let (name, name_recovered) = sanitize_label(obj.get("name"), species.default_name());
    if name_recovered {
        recovered = true;
    }

    let chaos_level = match obj.get("chaosLevel").and_then(Value::as_str) {
        Some(raw) => match ChaosLevel::from_str_checked(raw) {
            Some(valid) => valid,
            None => {
                recovered = true;
                ChaosLevel::Normal
            }
        },
        None => {
            recovered = true;
            ChaosLevel::Normal
        }
    };

    let autostart = match obj.get("autostart").and_then(Value::as_bool) {
        Some(flag) => flag,
        None => {
            recovered = true;
            false
        }
    };

    let display_target = match obj.get("displayTarget") {
        None => default_display_target(),
        Some(raw) => match raw.as_str() {
            Some(text) => {
                let trimmed = text.trim();
                if trimmed.is_empty() {
                    recovered = true;
                    default_display_target()
                } else if trimmed.chars().count() > MAX_DISPLAY_TARGET_LENGTH {
                    recovered = true;
                    trimmed.chars().take(MAX_DISPLAY_TARGET_LENGTH).collect()
                } else {
                    if trimmed != text {
                        recovered = true;
                    }
                    trimmed.to_string()
                }
            }
            None => {
                recovered = true;
                default_display_target()
            }
        },
    };

    let always_on_top = match obj.get("alwaysOnTop") {
        None => default_always_on_top(),
        Some(raw) => match raw.as_bool() {
            Some(flag) => flag,
            None => {
                recovered = true;
                default_always_on_top()
            }
        },
    };

    let version = match obj.get("version").and_then(Value::as_u64) {
        Some(v) if (1..=u64::from(u32::MAX)).contains(&v) => {
            #[allow(clippy::cast_possible_truncation)]
            {
                v as u32
            }
        }
        _ => {
            recovered = true;
            CURRENT_PROFILE_VERSION
        }
    };

    ProfileLoadResult {
        profile: PetProfile {
            species,
            color_variant,
            name,
            chaos_level,
            autostart,
            display_target,
            always_on_top,
            version,
        },
        recovered,
    }
}

#[must_use]
pub fn parse_or_recover_profile(raw_json: &str) -> ProfileLoadResult {
    if raw_json.trim().is_empty() {
        return ProfileLoadResult {
            profile: PetProfile::default(),
            recovered: true,
        };
    }

    match serde_json::from_str::<Value>(raw_json) {
        Ok(value) => validate_profile_value(&value),
        Err(_) => ProfileLoadResult {
            profile: PetProfile::default(),
            recovered: true,
        },
    }
}

#[must_use]
pub fn sanitize_profile(profile: &PetProfile) -> PetProfile {
    let serialized = serde_json::to_value(profile).unwrap_or(Value::Null);
    validate_profile_value(&serialized).profile
}

#[must_use]
pub fn profile_file_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join(PROFILE_FILE_NAME)
}

static PROFILE_IO_LOCK: Mutex<()> = Mutex::new(());
static TEMP_FILE_COUNTER: AtomicU64 = AtomicU64::new(0);

fn lock_profile_io() -> MutexGuard<'static, ()> {
    PROFILE_IO_LOCK
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
}

fn unique_temp_path(path: &Path) -> PathBuf {
    let seq = TEMP_FILE_COUNTER.fetch_add(1, Ordering::Relaxed);
    let pid = std::process::id();
    let file_name = path
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or(PROFILE_FILE_NAME);
    let tmp_name = format!("{file_name}.{pid}.{seq}.tmp");
    match path.parent() {
        Some(parent) if !parent.as_os_str().is_empty() => parent.join(tmp_name),
        _ => PathBuf::from(tmp_name),
    }
}

fn save_profile_at_unlocked(path: &Path, profile: &PetProfile) -> Result<PetProfile, String> {
    let clean = sanitize_profile(profile);
    if let Some(parent) = path.parent().filter(|p| !p.as_os_str().is_empty()) {
        fs::create_dir_all(parent)
            .map_err(|err| format!("failed to create profile directory: {err}"))?;
    }

    let json = serde_json::to_string_pretty(&clean)
        .map_err(|err| format!("failed to serialize pet profile: {err}"))?;

    let tmp_path = unique_temp_path(path);
    if let Err(err) = fs::write(&tmp_path, json.as_bytes()) {
        let _ = fs::remove_file(&tmp_path);
        return Err(format!("failed to write temporary profile file: {err}"));
    }

    if let Err(rename_err) = fs::rename(&tmp_path, path) {
        // Fallback for filesystems where rename over an existing file can fail.
        let write_result = fs::write(path, json.as_bytes());
        let _ = fs::remove_file(&tmp_path);
        write_result.map_err(|write_err| {
            format!("failed to persist profile file ({rename_err}; {write_err})")
        })?;
    }

    Ok(clean)
}

pub fn save_profile_at(path: &Path, profile: &PetProfile) -> Result<PetProfile, String> {
    let _guard = lock_profile_io();
    save_profile_at_unlocked(path, profile)
}

#[must_use]
pub fn load_or_init_profile_at(path: &Path) -> ProfileLoadResult {
    let _guard = lock_profile_io();
    match fs::read_to_string(path) {
        Ok(contents) => {
            let result = parse_or_recover_profile(&contents);
            if result.recovered {
                let _ = save_profile_at_unlocked(path, &result.profile);
            }
            result
        }
        Err(err) if err.kind() == ErrorKind::NotFound => {
            let default_profile = PetProfile::default();
            let _ = save_profile_at_unlocked(path, &default_profile);
            ProfileLoadResult {
                profile: default_profile,
                recovered: true,
            }
        }
        Err(_) => ProfileLoadResult {
            profile: PetProfile::default(),
            recovered: true,
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn temp_profile_path(tag: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        std::env::temp_dir()
            .join(format!("tomagotchi_test_{tag}_{nanos}"))
            .join(PROFILE_FILE_NAME)
    }

    #[test]
    fn default_profile_matches_uc_01_03() {
        let profile = PetProfile::default();
        assert_eq!(profile.species, PetSpecies::Axolotl);
        assert_eq!(profile.color_variant, "pink");
        assert_eq!(profile.name, "Axolote");
        assert_eq!(profile.chaos_level, ChaosLevel::Normal);
        assert!(!profile.autostart);
        assert_eq!(profile.version, 1);
    }

    #[test]
    fn serializes_camel_case_and_parses_cleanly() {
        let profile = PetProfile {
            species: PetSpecies::Axolotl,
            color_variant: "lavender".to_string(),
            name: "Pipoca".to_string(),
            chaos_level: ChaosLevel::Mischievous,
            autostart: true,
            display_target: "HDMI-A-1".to_string(),
            always_on_top: false,
            version: 1,
        };

        let json = serde_json::to_string_pretty(&profile).expect("serialize profile");
        assert!(json.contains("\"colorVariant\""));
        assert!(json.contains("\"chaosLevel\""));

        let parsed = parse_or_recover_profile(&json);
        assert!(!parsed.recovered);
        assert_eq!(parsed.profile, profile);
    }

    #[test]
    fn recovers_without_panic_from_corrupted_json() {
        for raw in ["", "   ", "{broken", "null", "[]", "42", "\"text\""] {
            let result = parse_or_recover_profile(raw);
            assert!(result.recovered);
            assert_eq!(result.profile, PetProfile::default());
        }
    }

    #[test]
    fn recovers_invalid_fields_while_preserving_valid_ones() {
        let raw = r#"{
            "species": "dragon",
            "colorVariant": "",
            "name": "  Coral  ",
            "chaosLevel": "invalid",
            "autostart": "nope",
            "version": 0
        }"#;

        let result = parse_or_recover_profile(raw);
        assert!(result.recovered);
        assert_eq!(result.profile.species, PetSpecies::Axolotl);
        assert_eq!(result.profile.color_variant, "pink");
        assert_eq!(result.profile.name, "Coral");
        assert_eq!(result.profile.chaos_level, ChaosLevel::Normal);
        assert!(!result.profile.autostart);
        assert_eq!(result.profile.version, 1);
    }

    #[test]
    fn uses_species_default_name_and_color_when_empty() {
        let raw_stingray = r#"{
            "species": "stingray",
            "colorVariant": "   ",
            "name": "",
            "chaosLevel": "calm",
            "autostart": false,
            "version": 1
        }"#;
        let stingray = parse_or_recover_profile(raw_stingray);
        assert!(stingray.recovered);
        assert_eq!(stingray.profile.species, PetSpecies::Stingray);
        assert_eq!(stingray.profile.color_variant, "ocean");
        assert_eq!(stingray.profile.name, "Arraia");

        let raw_jellyfish = r#"{
            "species": "jellyfish",
            "colorVariant": "",
            "name": "   ",
            "chaosLevel": "normal",
            "autostart": true,
            "version": 1
        }"#;
        let jellyfish = parse_or_recover_profile(raw_jellyfish);
        assert!(jellyfish.recovered);
        assert_eq!(jellyfish.profile.species, PetSpecies::Jellyfish);
        assert_eq!(jellyfish.profile.color_variant, "bioluminescent");
        assert_eq!(jellyfish.profile.name, "Água-viva");
    }

    #[test]
    fn initializes_missing_file_and_recovers_corrupt_file_on_disk() {
        let path = temp_profile_path("init_and_recover");
        let dir = path.parent().expect("temp dir parent").to_path_buf();

        let first = load_or_init_profile_at(&path);
        assert!(first.recovered);
        assert_eq!(first.profile, PetProfile::default());
        assert!(path.exists());

        let second = load_or_init_profile_at(&path);
        assert!(!second.recovered);
        assert_eq!(second.profile, PetProfile::default());

        let updated = PetProfile {
            name: "Nori".to_string(),
            chaos_level: ChaosLevel::Mischievous,
            ..PetProfile::default()
        };
        save_profile_at(&path, &updated).expect("save profile");
        let reloaded = load_or_init_profile_at(&path);
        assert!(!reloaded.recovered);
        assert_eq!(reloaded.profile.name, "Nori");
        assert_eq!(reloaded.profile.chaos_level, ChaosLevel::Mischievous);

        fs::write(&path, "{not valid json").expect("corrupt file");
        let recovered = load_or_init_profile_at(&path);
        assert!(recovered.recovered);
        assert_eq!(recovered.profile, PetProfile::default());

        let after_recovery = load_or_init_profile_at(&path);
        assert!(!after_recovery.recovered);

        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn serializes_concurrent_saves_and_loads_without_corruption_or_temp_collision() {
        let path = temp_profile_path("concurrent_writes");
        let dir = path.parent().expect("temp dir parent").to_path_buf();

        let init = load_or_init_profile_at(&path);
        assert!(init.recovered);

        let thread_count = 8usize;
        let iterations = 25usize;
        let barrier = std::sync::Arc::new(std::sync::Barrier::new(thread_count));
        let mut handles = Vec::with_capacity(thread_count);

        for worker_idx in 0..thread_count {
            let thread_path = path.clone();
            let thread_barrier = std::sync::Arc::clone(&barrier);
            let chaos = match worker_idx % 3 {
                0 => ChaosLevel::Calm,
                1 => ChaosLevel::Normal,
                _ => ChaosLevel::Mischievous,
            };

            handles.push(std::thread::spawn(move || {
                thread_barrier.wait();
                for step in 0..iterations {
                    let profile = PetProfile {
                        name: format!("Axo-{worker_idx}-{step}"),
                        chaos_level: chaos,
                        ..PetProfile::default()
                    };
                    let saved = save_profile_at(&thread_path, &profile)
                        .expect("concurrent save_profile_at must succeed");
                    assert_eq!(saved.chaos_level, chaos);

                    let loaded = load_or_init_profile_at(&thread_path);
                    assert!(
                        !loaded.recovered,
                        "concurrent load must never observe partial or corrupted JSON"
                    );
                    assert!(loaded.profile.name.starts_with("Axo-"));
                }
            }));
        }

        for handle in handles {
            handle.join().expect("worker thread must finish cleanly");
        }

        let final_state = load_or_init_profile_at(&path);
        assert!(!final_state.recovered);
        assert!(final_state.profile.name.starts_with("Axo-"));

        let leftover_tmp_files: Vec<_> = fs::read_dir(&dir)
            .expect("read profile dir")
            .filter_map(Result::ok)
            .filter(|entry| entry.file_name().to_string_lossy().ends_with(".tmp"))
            .collect();
        assert!(
            leftover_tmp_files.is_empty(),
            "no temporary files should remain after serialized saves"
        );

        let _ = fs::remove_dir_all(dir);
    }
}
