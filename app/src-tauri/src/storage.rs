use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};

pub const CURRENT_PROFILE_VERSION: u32 = 1;
pub const MAX_TEXT_FIELD_LENGTH: usize = 32;
pub const PROFILE_FILE_NAME: &str = "pet-profile.json";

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

    let (color_variant, color_recovered) = sanitize_label(obj.get("colorVariant"), "pink");
    if color_recovered {
        recovered = true;
    }

    let (name, name_recovered) = sanitize_label(obj.get("name"), "Axolote");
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

pub fn save_profile_at(path: &Path, profile: &PetProfile) -> Result<PetProfile, String> {
    let clean = sanitize_profile(profile);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|err| format!("failed to create profile directory: {err}"))?;
    }

    let json = serde_json::to_string_pretty(&clean)
        .map_err(|err| format!("failed to serialize pet profile: {err}"))?;

    let tmp_path = path.with_extension("json.tmp");
    fs::write(&tmp_path, json.as_bytes())
        .map_err(|err| format!("failed to write temporary profile file: {err}"))?;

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

#[must_use]
pub fn load_or_init_profile_at(path: &Path) -> ProfileLoadResult {
    match fs::read_to_string(path) {
        Ok(contents) => {
            let result = parse_or_recover_profile(&contents);
            if result.recovered {
                let _ = save_profile_at(path, &result.profile);
            }
            result
        }
        Err(err) if err.kind() == ErrorKind::NotFound => {
            let default_profile = PetProfile::default();
            let _ = save_profile_at(path, &default_profile);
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
}
