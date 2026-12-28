pub mod network;
pub mod protocol;
pub mod room;
pub mod server;
pub mod system;
pub mod vigem;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde::Serialize;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};
use tokio::sync::mpsc::unbounded_channel;

use crate::network::{
    default_lan_ip, list_lan_interfaces as discover_interfaces, NetworkInterfaceInfo,
};
use crate::protocol::RumbleFrame;
use crate::room::{RoomManager, RoomSnapshot};
use crate::server::ServerController;
use crate::system::{
    collect_diagnostics, configure_firewall_rule_elevated, open_external_url,
    open_joy_cpl as launch_joy_cpl, start_vigem_service_elevated, SystemDiagnostics,
    VIGEM_RELEASE_URL,
};
use crate::vigem::{create_default_driver, DriverStatus, RumbleEvent};

const STATE_EVENT_NAME: &str = "snapbox://state";

pub struct AppState {
    pub room: Arc<RoomManager>,
    pub server: Arc<ServerController>,
    pub selected_ip: Mutex<String>,
    pub minimize_to_tray: AtomicBool,
}

impl AppState {
    fn current_snapshot(&self) -> RoomSnapshot {
        let ip = self.selected_ip.lock().unwrap().clone();
        self.room
            .snapshot(self.server.current_port(), &ip, self.server.bind_error())
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct AppInfo {
    pub name: &'static str,
    pub version: &'static str,
    pub protocol_version: u32,
}

#[tauri::command]
fn get_app_info() -> AppInfo {
    AppInfo {
        name: "SnapBox",
        version: env!("CARGO_PKG_VERSION"),
        protocol_version: protocol::PROTOCOL_VERSION,
    }
}

#[tauri::command]
fn get_room_snapshot(state: State<'_, AppState>) -> RoomSnapshot {
    state.current_snapshot()
}

#[tauri::command]
fn list_network_interfaces() -> Vec<NetworkInterfaceInfo> {
    discover_interfaces()
}

#[tauri::command]
fn select_network_ip(state: State<'_, AppState>, ip: String) -> RoomSnapshot {
    let trimmed = ip.trim().to_string();
    if !trimmed.is_empty() {
        *state.selected_ip.lock().unwrap() = trimmed;
    }
    let snap = state.current_snapshot();
    state.room.state_notify.notify_waiters();
    snap
}

#[tauri::command]
async fn set_server_port(state: State<'_, AppState>, port: u16) -> Result<RoomSnapshot, String> {
    state.server.restart(port).await?;
    Ok(state.current_snapshot())
}

#[tauri::command]
fn set_room_locked(state: State<'_, AppState>, locked: bool) -> RoomSnapshot {
    state.room.set_room_locked(locked);
    state.current_snapshot()
}

#[tauri::command]
fn swap_slots(state: State<'_, AppState>, slot_a: u8, slot_b: u8) -> Result<RoomSnapshot, String> {
    state.room.swap_slots(slot_a, slot_b)?;
    Ok(state.current_snapshot())
}

#[tauri::command]
fn kick_slot(state: State<'_, AppState>, slot: u8) -> Result<RoomSnapshot, String> {
    state.room.kick_slot(slot, "已被主机移出房间".to_string())?;
    Ok(state.current_snapshot())
}

#[tauri::command]
fn reconnect_vigem(state: State<'_, AppState>) -> DriverStatus {
    state.room.reconnect_driver()
}

#[tauri::command]
fn test_rumble(state: State<'_, AppState>, slot: u8, large_motor: u8, small_motor: u8) {
    state.room.handle_rumble(
        slot,
        RumbleFrame {
            large_motor,
            small_motor,
            led: slot,
        },
    );
    let room = Arc::clone(&state.room);
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_millis(260)).await;
        room.handle_rumble(
            slot,
            RumbleFrame {
                large_motor: 0,
                small_motor: 0,
                led: slot,
            },
        );
    });
}

#[tauri::command]
fn get_system_diagnostics(state: State<'_, AppState>) -> SystemDiagnostics {
    collect_diagnostics(state.minimize_to_tray.load(Ordering::Acquire))
}

#[tauri::command]
fn set_minimize_to_tray(state: State<'_, AppState>, enabled: bool) -> SystemDiagnostics {
    state.minimize_to_tray.store(enabled, Ordering::Release);
    collect_diagnostics(enabled)
}

#[tauri::command]
async fn start_vigem_service(state: State<'_, AppState>) -> Result<RoomSnapshot, String> {
    tauri::async_runtime::spawn_blocking(start_vigem_service_elevated)
        .await
        .map_err(|err| format!("任务执行失败：{err}"))??;
    tokio::time::sleep(Duration::from_millis(400)).await;
    state.room.reconnect_driver();
    Ok(state.current_snapshot())
}

#[tauri::command]
async fn configure_firewall_rule(state: State<'_, AppState>) -> Result<SystemDiagnostics, String> {
    let port = state.server.current_port();
    let minimize = state.minimize_to_tray.load(Ordering::Acquire);
    tauri::async_runtime::spawn_blocking(move || configure_firewall_rule_elevated(port))
        .await
        .map_err(|err| format!("任务执行失败：{err}"))??;
    Ok(collect_diagnostics(minimize))
}

#[tauri::command]
fn open_vigem_download_page() -> Result<(), String> {
    open_external_url(VIGEM_RELEASE_URL)
}

#[tauri::command]
fn open_joy_cpl() -> Result<(), String> {
    launch_joy_cpl()
}

fn show_main_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        if win.is_minimized().unwrap_or(false) {
            let _ = win.unminimize();
        }
        let _ = win.show();
        let _ = win.set_focus();
    }
}

fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let show_item = MenuItem::with_id(app, "show", "显示主窗口", true, None::<&str>)?;
    let lock_item = MenuItem::with_id(app, "toggle_lock", "切换锁房状态", true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "quit", "退出 SnapBox", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show_item, &lock_item, &sep, &quit_item])?;

    let mut builder = TrayIconBuilder::with_id("snapbox-tray")
        .menu(&menu)
        .tooltip("SnapBox 虚拟手柄中心")
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "show" => show_main_window(app),
            "toggle_lock" => {
                let state = app.state::<AppState>();
                let locked = state.current_snapshot().room_locked;
                state.room.set_room_locked(!locked);
            }
            "quit" => {
                app.state::<AppState>().room.shutdown_all();
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    let _tray = builder.build(app)?;
    Ok(())
}

fn spawn_background_tasks(app: AppHandle, room: Arc<RoomManager>, server: Arc<ServerController>) {
    // 1. Start LAN HTTP/WebSocket server with fallback port range.
    let server_start = Arc::clone(&server);
    tauri::async_runtime::spawn(async move {
        server_start.start_with_fallback().await;
    });

    // 2. Grace-period expiration ticker (every 1s).
    let room_expire = Arc::clone(&room);
    tauri::async_runtime::spawn(async move {
        let mut interval = tokio::time::interval(Duration::from_secs(1));
        loop {
            interval.tick().await;
            room_expire.expire_reconnecting_slots();
        }
    });

    // 3. Throttled state & telemetry emitter (~30Hz when dirty, immediate on structural changes).
    let room_emit = Arc::clone(&room);
    tauri::async_runtime::spawn(async move {
        let mut ticker = tokio::time::interval(Duration::from_millis(33));
        loop {
            tokio::select! {
                _ = room_emit.state_notify.notified() => {
                    let _ = room_emit.take_dirty();
                    let state = app.state::<AppState>();
                    let _ = app.emit(STATE_EVENT_NAME, state.current_snapshot());
                }
                _ = ticker.tick() => {
                    if room_emit.take_dirty() {
                        let state = app.state::<AppState>();
                        let _ = app.emit(STATE_EVENT_NAME, state.current_snapshot());
                    }
                }
            }
        }
    });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            // Defer outside the synchronous WM_COPYDATA WndProc so WebView2's
            // cross-process COM SetIsVisible(true) call isn't rejected with
            // RPC_E_CANTCALLOUT_ININPUTSYNCCALL (which leaves a white frame).
            let handle = app.clone();
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(Duration::from_millis(15)).await;
                show_main_window(&handle);
            });
        }))
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if let Some(state) = window.try_state::<AppState>() {
                    if state.minimize_to_tray.load(Ordering::Acquire) {
                        api.prevent_close();
                        let _ = window.hide();
                    } else {
                        state.room.shutdown_all();
                    }
                }
            }
        })
        .setup(|app| {
            let (rumble_tx, mut rumble_rx) = unbounded_channel::<RumbleEvent>();
            let driver = create_default_driver(rumble_tx);
            let room = Arc::new(RoomManager::new(driver));
            let server = Arc::new(ServerController::new(Arc::clone(&room)));
            let selected_ip = Mutex::new(default_lan_ip());

            app.manage(AppState {
                room: Arc::clone(&room),
                server: Arc::clone(&server),
                selected_ip,
                minimize_to_tray: AtomicBool::new(true),
            });

            let room_r = Arc::clone(&room);
            tauri::async_runtime::spawn(async move {
                while let Some(ev) = rumble_rx.recv().await {
                    room_r.handle_rumble(ev.slot, ev.frame);
                }
            });

            if let Err(err) = setup_tray(app.handle()) {
                eprintln!("[tray] failed to initialize system tray: {err}");
            }

            spawn_background_tasks(app.handle().clone(), room, server);

            // Create main window only after AppState, tray, and server tasks are ready
            // to eliminate first-frame invoke('get_room_snapshot') race conditions.
            if let Some(window_config) = app.config().app.windows.first().cloned() {
                tauri::WebviewWindowBuilder::from_config(app.handle(), &window_config)?.build()?;
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_app_info,
            get_room_snapshot,
            list_network_interfaces,
            select_network_ip,
            set_server_port,
            set_room_locked,
            swap_slots,
            kick_slot,
            reconnect_vigem,
            test_rumble,
            get_system_diagnostics,
            set_minimize_to_tray,
            start_vigem_service,
            configure_firewall_rule,
            open_vigem_download_page,
            open_joy_cpl,
        ])
        .run(tauri::generate_context!())
        .expect("error while running SnapBox application");
}
