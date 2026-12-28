pub mod network;
pub mod protocol;
pub mod room;
pub mod server;
pub mod vigem;

use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::sync::mpsc::unbounded_channel;

use crate::network::{default_lan_ip, list_lan_interfaces as discover_interfaces, NetworkInterfaceInfo};
use crate::protocol::RumbleFrame;
use crate::room::{RoomManager, RoomSnapshot};
use crate::server::ServerController;
use crate::vigem::{create_default_driver, DriverStatus, RumbleEvent};

const STATE_EVENT_NAME: &str = "snapbox://state";

pub struct AppState {
    pub room: Arc<RoomManager>,
    pub server: Arc<ServerController>,
    pub selected_ip: Mutex<String>,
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
    let (rumble_tx, mut rumble_rx) = unbounded_channel::<RumbleEvent>();
    let driver = create_default_driver(rumble_tx);
    let room = Arc::new(RoomManager::new(driver));
    let server = Arc::new(ServerController::new(Arc::clone(&room)));
    let selected_ip = Mutex::new(default_lan_ip());

    let room_for_rumble = Arc::clone(&room);
    tauri::Builder::default()
        .manage(AppState {
            room: Arc::clone(&room),
            server: Arc::clone(&server),
            selected_ip,
        })
        .setup(move |app| {
            // Forward ViGEmBus rumble notifications to RoomManager & clients.
            let room_r = Arc::clone(&room_for_rumble);
            tauri::async_runtime::spawn(async move {
                while let Some(ev) = rumble_rx.recv().await {
                    room_r.handle_rumble(ev.slot, ev.frame);
                }
            });

            spawn_background_tasks(
                app.handle().clone(),
                Arc::clone(&room),
                Arc::clone(&server),
            );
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
        ])
        .run(tauri::generate_context!())
        .expect("error while running SnapBox application");
}
