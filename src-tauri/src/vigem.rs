use std::sync::{Arc, Mutex};

use serde::Serialize;
use tokio::sync::mpsc::UnboundedSender;

use crate::protocol::{InputFrame, RumbleFrame, MAX_SLOTS};

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "mode", rename_all = "camelCase")]
pub enum DriverStatus {
    Connected,
    PreviewMode { reason: String },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct RumbleEvent {
    pub slot: u8,
    pub frame: RumbleFrame,
}

pub trait GamepadDriver: Send + Sync {
    fn status(&self) -> DriverStatus;
    fn is_preview_mode(&self) -> bool {
        !matches!(self.status(), DriverStatus::Connected)
    }
    fn ensure_plugged(&self, slot: u8);
    fn unplug(&self, slot: u8);
    fn update_input(&self, slot: u8, frame: &InputFrame);
    fn reset_neutral(&self, slot: u8);
    fn reconnect(&self, occupied_slots: &[u8]) -> DriverStatus;
}

/// Preview-mode driver used in unit tests and non-Windows platforms.
#[derive(Debug)]
pub struct PreviewGamepadDriver {
    status: DriverStatus,
}

impl PreviewGamepadDriver {
    pub fn new(reason: impl Into<String>) -> Self {
        Self {
            status: DriverStatus::PreviewMode {
                reason: reason.into(),
            },
        }
    }
}

impl GamepadDriver for PreviewGamepadDriver {
    fn status(&self) -> DriverStatus {
        self.status.clone()
    }

    fn ensure_plugged(&self, _slot: u8) {}
    fn unplug(&self, _slot: u8) {}
    fn update_input(&self, _slot: u8, _frame: &InputFrame) {}
    fn reset_neutral(&self, _slot: u8) {}

    fn reconnect(&self, _occupied_slots: &[u8]) -> DriverStatus {
        self.status.clone()
    }
}

#[cfg(windows)]
mod win_impl {
    use std::sync::mpsc;
    use std::thread;

    use vigem_rust::{Client, NotificationReceiver, TargetHandle, X360Button, X360Notification, X360Report, Xbox360};

    use super::*;

    enum VigemCommand {
        EnsurePlugged(u8),
        Unplug(u8),
        UpdateInput(u8, InputFrame),
        ResetNeutral(u8),
        Reconnect {
            occupied_slots: Vec<u8>,
            reply: mpsc::Sender<DriverStatus>,
        },
    }

    struct PluggedPad {
        handle: TargetHandle<Xbox360>,
        // Keep the receiver spawned on a worker thread; dropping the handle ends it.
        _notify_active: bool,
    }

    fn input_to_x360_report(frame: &InputFrame) -> X360Report {
        X360Report {
            buttons: X360Button::from_bits_truncate(frame.buttons),
            left_trigger: frame.lt,
            right_trigger: frame.rt,
            thumb_lx: frame.lx,
            thumb_ly: frame.ly,
            thumb_rx: frame.rx,
            thumb_ry: frame.ry,
        }
    }

    fn spawn_notification_forwarder(
        slot: u8,
        rx: NotificationReceiver<X360Notification>,
        rumble_tx: UnboundedSender<RumbleEvent>,
    ) {
        thread::Builder::new()
            .name(format!("snapbox-rumble-{slot}"))
            .spawn(move || {
                while let Ok(note) = rx.recv() {
                    let event = RumbleEvent {
                        slot,
                        frame: RumbleFrame {
                            large_motor: note.large_motor,
                            small_motor: note.small_motor,
                            led: note.led_number,
                        },
                    };
                    if rumble_tx.send(event).is_err() {
                        break;
                    }
                }
            })
            .ok();
    }

    fn try_connect_client() -> (Option<Client>, DriverStatus) {
        match Client::connect() {
            Ok(client) => (Some(client), DriverStatus::Connected),
            Err(err) => (
                None,
                DriverStatus::PreviewMode {
                    reason: format!("ViGEmBus 未就绪：{err}"),
                },
            ),
        }
    }

    fn plug_slot(
        client: &Client,
        pads: &mut [Option<PluggedPad>; MAX_SLOTS],
        slot: u8,
        rumble_tx: &UnboundedSender<RumbleEvent>,
    ) {
        let idx = slot as usize;
        if idx >= MAX_SLOTS || pads[idx].is_some() {
            return;
        }
        let target = match client.new_x360_target().plug() {
            Ok(t) => t,
            Err(err) => {
                eprintln!("[vigem] failed to plug slot {slot}: {err}");
                return;
            }
        };
        let handle = match target.wait_for_ready() {
            Ok(h) => h,
            Err(err) => {
                eprintln!("[vigem] slot {slot} wait_for_ready failed: {err}");
                return;
            }
        };
        let notify_active = match handle.register_notification() {
            Ok(rx) => {
                spawn_notification_forwarder(slot, rx, rumble_tx.clone());
                true
            }
            Err(err) => {
                eprintln!("[vigem] slot {slot} register_notification failed: {err}");
                false
            }
        };
        pads[idx] = Some(PluggedPad {
            handle,
            _notify_active: notify_active,
        });
    }

    fn unplug_slot(pads: &mut [Option<PluggedPad>; MAX_SLOTS], slot: u8) {
        let idx = slot as usize;
        if idx >= MAX_SLOTS {
            return;
        }
        if let Some(pad) = pads[idx].take() {
            let _ = pad.handle.update(&X360Report::default());
            drop(pad.handle);
        }
    }

    pub struct VigemGamepadDriver {
        cmd_tx: mpsc::Sender<VigemCommand>,
        status: Arc<Mutex<DriverStatus>>,
    }

    impl VigemGamepadDriver {
        pub fn start(rumble_tx: UnboundedSender<RumbleEvent>) -> Self {
            let (client, initial_status) = try_connect_client();
            let status = Arc::new(Mutex::new(initial_status));
            let status_for_thread = Arc::clone(&status);
            let (cmd_tx, cmd_rx) = mpsc::channel::<VigemCommand>();

            thread::Builder::new()
                .name("snapbox-vigem-worker".to_string())
                .spawn(move || {
                    let mut client = client;
                    let mut pads: [Option<PluggedPad>; MAX_SLOTS] = [None, None, None, None];

                    while let Ok(cmd) = cmd_rx.recv() {
                        match cmd {
                            VigemCommand::EnsurePlugged(slot) => {
                                if let Some(ref c) = client {
                                    plug_slot(c, &mut pads, slot, &rumble_tx);
                                }
                            }
                            VigemCommand::Unplug(slot) => {
                                unplug_slot(&mut pads, slot);
                            }
                            VigemCommand::UpdateInput(slot, frame) => {
                                let idx = slot as usize;
                                if idx < MAX_SLOTS {
                                    if let Some(ref pad) = pads[idx] {
                                        let report = input_to_x360_report(&frame);
                                        if let Err(err) = pad.handle.update(&report) {
                                            eprintln!("[vigem] update slot {slot} failed: {err}");
                                        }
                                    }
                                }
                            }
                            VigemCommand::ResetNeutral(slot) => {
                                let idx = slot as usize;
                                if idx < MAX_SLOTS {
                                    if let Some(ref pad) = pads[idx] {
                                        let _ = pad.handle.update(&X360Report::default());
                                    }
                                }
                            }
                            VigemCommand::Reconnect {
                                occupied_slots,
                                reply,
                            } => {
                                // Clean up any existing pads first.
                                for s in 0..MAX_SLOTS as u8 {
                                    unplug_slot(&mut pads, s);
                                }
                                let (new_client, new_status) = try_connect_client();
                                client = new_client;
                                if let Some(ref c) = client {
                                    for slot in occupied_slots {
                                        plug_slot(c, &mut pads, slot, &rumble_tx);
                                    }
                                }
                                if let Ok(mut guard) = status_for_thread.lock() {
                                    *guard = new_status.clone();
                                }
                                let _ = reply.send(new_status);
                            }
                        }
                    }

                    for s in 0..MAX_SLOTS as u8 {
                        unplug_slot(&mut pads, s);
                    }
                })
                .expect("failed to spawn vigem worker thread");

            Self { cmd_tx, status }
        }
    }

    impl GamepadDriver for VigemGamepadDriver {
        fn status(&self) -> DriverStatus {
            self.status
                .lock()
                .map(|g| g.clone())
                .unwrap_or_else(|_| DriverStatus::PreviewMode {
                    reason: "驱动状态锁异常".to_string(),
                })
        }

        fn ensure_plugged(&self, slot: u8) {
            let _ = self.cmd_tx.send(VigemCommand::EnsurePlugged(slot));
        }

        fn unplug(&self, slot: u8) {
            let _ = self.cmd_tx.send(VigemCommand::Unplug(slot));
        }

        fn update_input(&self, slot: u8, frame: &InputFrame) {
            let _ = self.cmd_tx.send(VigemCommand::UpdateInput(slot, *frame));
        }

        fn reset_neutral(&self, slot: u8) {
            let _ = self.cmd_tx.send(VigemCommand::ResetNeutral(slot));
        }

        fn reconnect(&self, occupied_slots: &[u8]) -> DriverStatus {
            let (reply_tx, reply_rx) = mpsc::channel();
            if self
                .cmd_tx
                .send(VigemCommand::Reconnect {
                    occupied_slots: occupied_slots.to_vec(),
                    reply: reply_tx,
                })
                .is_err()
            {
                return DriverStatus::PreviewMode {
                    reason: "驱动工作线程已退出".to_string(),
                };
            }
            reply_rx
                .recv()
                .unwrap_or_else(|_| DriverStatus::PreviewMode {
                    reason: "驱动重连响应失败".to_string(),
                })
        }
    }
}

pub fn create_default_driver(rumble_tx: UnboundedSender<RumbleEvent>) -> Arc<dyn GamepadDriver> {
    #[cfg(windows)]
    {
        Arc::new(win_impl::VigemGamepadDriver::start(rumble_tx))
    }
    #[cfg(not(windows))]
    {
        let _ = rumble_tx;
        Arc::new(PreviewGamepadDriver::new(
            "当前平台不支持 ViGEmBus，已进入预览模式",
        ))
    }
}
