use serde::Serialize;

#[cfg(windows)]
use std::os::windows::process::CommandExt;
use std::process::Command;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

pub const FIREWALL_RULE_NAME: &str = "SnapBox LAN Server";
pub const VIGEM_RELEASE_URL: &str = "https://github.com/nefarius/ViGEmBus/releases/latest";

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum VigemServiceState {
    Running,
    Stopped,
    NotInstalled,
    Unknown,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemDiagnostics {
    pub vigem_service_state: VigemServiceState,
    pub firewall_rule_installed: bool,
    pub minimize_to_tray: bool,
}

fn configure_hidden(cmd: &mut Command) {
    #[cfg(windows)]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    #[cfg(not(windows))]
    {
        let _ = cmd;
    }
}

pub fn parse_sc_query_output(stdout: &str, stderr: &str, _success: bool) -> VigemServiceState {
    let combined = format!("{stdout}\n{stderr}");
    let upper = combined.to_ascii_uppercase();

    if combined.contains("1060") || upper.contains("DOES NOT EXIST") {
        return VigemServiceState::NotInstalled;
    }
    if upper.contains("RUNNING") {
        return VigemServiceState::Running;
    }
    if upper.contains("STOPPED")
        || upper.contains("START_PENDING")
        || upper.contains("STOP_PENDING")
        || upper.contains("PAUSED")
    {
        return VigemServiceState::Stopped;
    }
    VigemServiceState::Unknown
}

pub fn resolve_vigem_service_state(
    driver_file_exists: bool,
    stdout: &str,
    stderr: &str,
    success: bool,
) -> VigemServiceState {
    if !driver_file_exists {
        return VigemServiceState::NotInstalled;
    }
    parse_sc_query_output(stdout, stderr, success)
}

fn driver_binary_exists() -> bool {
    #[cfg(windows)]
    {
        let root = std::env::var_os("SystemRoot").unwrap_or_else(|| "C:\\Windows".into());
        std::path::Path::new(&root)
            .join("System32")
            .join("drivers")
            .join("ViGEmBus.sys")
            .exists()
    }
    #[cfg(not(windows))]
    {
        false
    }
}

pub fn detect_vigem_service_state() -> VigemServiceState {
    #[cfg(windows)]
    {
        let has_binary = driver_binary_exists();
        if !has_binary {
            return VigemServiceState::NotInstalled;
        }
        let mut cmd = Command::new("sc.exe");
        cmd.args(["query", "ViGEmBus"]);
        configure_hidden(&mut cmd);
        match cmd.output() {
            Ok(out) => {
                let stdout = String::from_utf8_lossy(&out.stdout);
                let stderr = String::from_utf8_lossy(&out.stderr);
                resolve_vigem_service_state(has_binary, &stdout, &stderr, out.status.success())
            }
            Err(_) => VigemServiceState::Unknown,
        }
    }
    #[cfg(not(windows))]
    {
        VigemServiceState::NotInstalled
    }
}

pub fn detect_firewall_rule() -> bool {
    #[cfg(windows)]
    {
        let mut cmd = Command::new("netsh");
        cmd.args([
            "advfirewall",
            "firewall",
            "show",
            "rule",
            &format!("name={FIREWALL_RULE_NAME}"),
        ]);
        configure_hidden(&mut cmd);
        match cmd.output() {
            Ok(out) => {
                if !out.status.success() {
                    return false;
                }
                let stdout = String::from_utf8_lossy(&out.stdout);
                stdout.contains(FIREWALL_RULE_NAME)
            }
            Err(_) => false,
        }
    }
    #[cfg(not(windows))]
    {
        false
    }
}

pub fn collect_diagnostics(minimize_to_tray: bool) -> SystemDiagnostics {
    SystemDiagnostics {
        vigem_service_state: detect_vigem_service_state(),
        firewall_rule_installed: detect_firewall_rule(),
        minimize_to_tray,
    }
}

pub fn start_vigem_service_elevated() -> Result<String, String> {
    #[cfg(windows)]
    {
        if !driver_binary_exists() {
            return Err("未检测到 ViGEmBus.sys 驱动文件，请先安装 ViGEmBus 驱动。".to_string());
        }
        let mut cmd = Command::new("powershell.exe");
        cmd.args([
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            "Start-Process powershell.exe -ArgumentList '-NoProfile','-Command','sc.exe config ViGEmBus start= demand; sc.exe start ViGEmBus' -Verb RunAs -Wait -WindowStyle Hidden",
        ]);
        configure_hidden(&mut cmd);
        let out = cmd
            .output()
            .map_err(|err| format!("无法拉起管理员提权窗口：{err}"))?;
        if !out.status.success() {
            let stderr = String::from_utf8_lossy(&out.stderr);
            return Err(format!(
                "启动 ViGEmBus 服务未完成（可能已取消 UAC 授权）{}",
                if stderr.trim().is_empty() {
                    String::new()
                } else {
                    format!("：{}", stderr.trim())
                }
            ));
        }
        Ok("已请求启动 ViGEmBus 服务".to_string())
    }
    #[cfg(not(windows))]
    {
        Err("仅支持在 Windows 上启动 ViGEmBus 服务".to_string())
    }
}

pub fn configure_firewall_rule_elevated(port: u16) -> Result<String, String> {
    if port < 1024 {
        return Err("端口必须 >= 1024".to_string());
    }
    #[cfg(windows)]
    {
        let inner_script = format!(
            "netsh advfirewall firewall delete rule name='{FIREWALL_RULE_NAME}' >$null 2>&1; \
             netsh advfirewall firewall add rule name='{FIREWALL_RULE_NAME}' dir=in action=allow protocol=TCP localport={port} profile=private"
        );
        let escaped = inner_script.replace('\'', "''");
        let command = format!(
            "Start-Process powershell.exe -ArgumentList '-NoProfile','-Command','{escaped}' -Verb RunAs -Wait -WindowStyle Hidden"
        );
        let mut cmd = Command::new("powershell.exe");
        cmd.args(["-NoProfile", "-NonInteractive", "-Command", &command]);
        configure_hidden(&mut cmd);
        let out = cmd
            .output()
            .map_err(|err| format!("无法拉起管理员提权窗口：{err}"))?;
        if !out.status.success() {
            let stderr = String::from_utf8_lossy(&out.stderr);
            return Err(format!(
                "配置防火墙规则未完成（可能已取消 UAC 授权）{}",
                if stderr.trim().is_empty() {
                    String::new()
                } else {
                    format!("：{}", stderr.trim())
                }
            ));
        }
        Ok(format!("已放行 TCP 端口 {port}（专用网络）"))
    }
    #[cfg(not(windows))]
    {
        Err("仅支持在 Windows 上配置防火墙规则".to_string())
    }
}

pub fn open_external_url(url: &str) -> Result<(), String> {
    if !url.starts_with("https://") && !url.starts_with("http://") {
        return Err("不允许打开非 HTTP/HTTPS 链接".to_string());
    }
    #[cfg(windows)]
    {
        let mut cmd = Command::new("cmd.exe");
        cmd.args(["/C", "start", "", url]);
        configure_hidden(&mut cmd);
        cmd.spawn()
            .map(|_| ())
            .map_err(|err| format!("无法打开浏览器：{err}"))
    }
    #[cfg(not(windows))]
    {
        let _ = url;
        Err("当前平台暂不支持打开链接".to_string())
    }
}

pub fn open_joy_cpl() -> Result<(), String> {
    #[cfg(windows)]
    {
        let mut cmd = Command::new("control.exe");
        cmd.arg("joy.cpl");
        configure_hidden(&mut cmd);
        cmd.spawn()
            .map(|_| ())
            .map_err(|err| format!("无法打开 Windows 游戏控制器面板：{err}"))
    }
    #[cfg(not(windows))]
    {
        Err("joy.cpl 仅在 Windows 上可用".to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_running_service() {
        let out = "SERVICE_NAME: ViGEmBus\n        STATE              : 4  RUNNING";
        assert_eq!(
            parse_sc_query_output(out, "", true),
            VigemServiceState::Running
        );
    }

    #[test]
    fn parses_stopped_service() {
        let out = "SERVICE_NAME: ViGEmBus\n        STATE              : 1  STOPPED\n        WIN32_EXIT_CODE    : 31  (0x1f)";
        assert_eq!(
            parse_sc_query_output(out, "", true),
            VigemServiceState::Stopped
        );
    }

    #[test]
    fn parses_missing_service_1060() {
        let out = "[SC] EnumQueryServicesStatus:OpenService FAILED 1060:\nThe specified service does not exist as an installed service.";
        assert_eq!(
            parse_sc_query_output(out, "", false),
            VigemServiceState::NotInstalled
        );
    }

    #[test]
    fn parses_unknown_output() {
        assert_eq!(
            parse_sc_query_output("something unexpected", "", false),
            VigemServiceState::Unknown
        );
    }

    #[test]
    fn orphaned_service_without_driver_file_reports_not_installed() {
        let stopped = "SERVICE_NAME: ViGEmBus\n        STATE              : 1  STOPPED";
        assert_eq!(
            resolve_vigem_service_state(false, stopped, "", true),
            VigemServiceState::NotInstalled
        );
        assert_eq!(
            resolve_vigem_service_state(true, stopped, "", true),
            VigemServiceState::Stopped
        );
    }
}
