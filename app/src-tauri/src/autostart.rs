use serde::Serialize;
use tauri::{AppHandle, Runtime};
use tauri_plugin_autostart::ManagerExt;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AutostartStatusResult {
    pub enabled: bool,
    pub error_message: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AutostartUpdateResult {
    pub enabled: bool,
    pub error_message: Option<String>,
}

pub trait AutostartBackend {
    fn is_enabled(&self) -> Result<bool, String>;
    fn enable(&self) -> Result<(), String>;
    fn disable(&self) -> Result<(), String>;
}

pub struct TauriAutostartBackend<'a, R: Runtime> {
    app: &'a AppHandle<R>,
}

impl<'a, R: Runtime> TauriAutostartBackend<'a, R> {
    #[must_use]
    pub fn new(app: &'a AppHandle<R>) -> Self {
        Self { app }
    }
}

impl<R: Runtime> AutostartBackend for TauriAutostartBackend<'_, R> {
    fn is_enabled(&self) -> Result<bool, String> {
        self.app
            .autolaunch()
            .is_enabled()
            .map_err(|err| err.to_string())
    }

    fn enable(&self) -> Result<(), String> {
        self.app.autolaunch().enable().map_err(|err| err.to_string())
    }

    fn disable(&self) -> Result<(), String> {
        self.app
            .autolaunch()
            .disable()
            .map_err(|err| err.to_string())
    }
}

#[must_use]
pub fn format_autostart_error_pt_br(raw_error: &str, enabling: bool) -> String {
    let lower = raw_error.to_lowercase();
    let is_permission_error = lower.contains("permission")
        || lower.contains("denied")
        || lower.contains("unauthorized")
        || lower.contains("eperm")
        || lower.contains("eacces")
        || lower.contains("acesso negado");

    if is_permission_error {
        if enabling {
            "Não foi possível ativar o início automático: permissão negada pelo sistema."
                .to_string()
        } else {
            "Não foi possível desativar o início automático: permissão negada pelo sistema."
                .to_string()
        }
    } else if enabling {
        "Não foi possível ativar o início automático neste sistema.".to_string()
    } else {
        "Não foi possível desativar o início automático neste sistema.".to_string()
    }
}

#[must_use]
pub fn read_autostart_status(
    backend: &dyn AutostartBackend,
    fallback_enabled: bool,
) -> AutostartStatusResult {
    match backend.is_enabled() {
        Ok(enabled) => AutostartStatusResult {
            enabled,
            error_message: None,
        },
        Err(err) => AutostartStatusResult {
            enabled: fallback_enabled,
            error_message: Some(format_autostart_error_pt_br(&err, fallback_enabled)),
        },
    }
}

#[must_use]
pub fn apply_autostart_preference(
    backend: &dyn AutostartBackend,
    desired_enabled: bool,
) -> AutostartUpdateResult {
    let operation = if desired_enabled {
        backend.enable()
    } else {
        backend.disable()
    };

    match operation {
        Ok(()) => AutostartUpdateResult {
            enabled: desired_enabled,
            error_message: None,
        },
        Err(err) => {
            let actual_enabled = if desired_enabled {
                // Keep unchecked when enabling is refused by the OS (UC-03.02).
                false
            } else {
                backend.is_enabled().unwrap_or(false)
            };
            AutostartUpdateResult {
                enabled: actual_enabled,
                error_message: Some(format_autostart_error_pt_br(&err, desired_enabled)),
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::Cell;

    struct FakeAutostartBackend {
        enabled: Cell<bool>,
        fail_enable: Option<String>,
        fail_disable: Option<String>,
        fail_query: Option<String>,
    }

    impl FakeAutostartBackend {
        fn new(initial: bool) -> Self {
            Self {
                enabled: Cell::new(initial),
                fail_enable: None,
                fail_disable: None,
                fail_query: None,
            }
        }
    }

    impl AutostartBackend for FakeAutostartBackend {
        fn is_enabled(&self) -> Result<bool, String> {
            if let Some(err) = &self.fail_query {
                return Err(err.clone());
            }
            Ok(self.enabled.get())
        }

        fn enable(&self) -> Result<(), String> {
            if let Some(err) = &self.fail_enable {
                return Err(err.clone());
            }
            self.enabled.set(true);
            Ok(())
        }

        fn disable(&self) -> Result<(), String> {
            if let Some(err) = &self.fail_disable {
                return Err(err.clone());
            }
            self.enabled.set(false);
            Ok(())
        }
    }

    #[test]
    fn enables_and_disables_autostart_successfully() {
        let backend = FakeAutostartBackend::new(false);

        let enabled_res = apply_autostart_preference(&backend, true);
        assert_eq!(
            enabled_res,
            AutostartUpdateResult {
                enabled: true,
                error_message: None,
            }
        );
        assert!(backend.enabled.get());

        let status = read_autostart_status(&backend, false);
        assert_eq!(
            status,
            AutostartStatusResult {
                enabled: true,
                error_message: None,
            }
        );

        let disabled_res = apply_autostart_preference(&backend, false);
        assert_eq!(
            disabled_res,
            AutostartUpdateResult {
                enabled: false,
                error_message: None,
            }
        );
        assert!(!backend.enabled.get());
    }

    #[test]
    fn handles_permission_denied_on_enable_without_panicking_and_keeps_unchecked() {
        let mut backend = FakeAutostartBackend::new(false);
        backend.fail_enable = Some("Access is denied (os error 5)".to_string());

        let result = apply_autostart_preference(&backend, true);
        assert!(!result.enabled);
        let msg = result.error_message.expect("should return friendly error");
        assert!(msg.contains("permissão negada"));
        assert!(!msg.contains("os error"));
    }

    #[test]
    fn handles_generic_error_on_disable_and_status_query_gracefully() {
        let mut backend = FakeAutostartBackend::new(true);
        backend.fail_disable = Some("registry handle unavailable".to_string());
        backend.fail_query = Some("permission denied".to_string());

        let update = apply_autostart_preference(&backend, false);
        assert!(!update.enabled);
        assert_eq!(
            update.error_message.as_deref(),
            Some("Não foi possível desativar o início automático neste sistema.")
        );

        let status = read_autostart_status(&backend, false);
        assert!(!status.enabled);
        assert!(status.error_message.is_some());
    }
}
