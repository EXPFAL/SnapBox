use std::net::SocketAddr;
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::extract::{Path, State};
use axum::http::{header, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::{Json, Router};
use futures_util::{SinkExt, StreamExt};
use rust_embed::RustEmbed;
use serde::Serialize;
use tokio::net::TcpListener;
use tokio::sync::{mpsc, oneshot};

use crate::protocol::{
    ClientControlMessage, ErrorCode, InputFrame, ServerControlMessage, PROTOCOL_VERSION,
};
use crate::room::{OutboundWsMessage, RoomManager};

pub const DEFAULT_PORT: u16 = 9380;
const FALLBACK_PORT_END: u16 = 9390;
const HELLO_TIMEOUT: Duration = Duration::from_secs(10);
const PING_INTERVAL: Duration = Duration::from_secs(2);
const IDLE_TIMEOUT: Duration = Duration::from_secs(15);

#[derive(RustEmbed)]
#[folder = "../apps/controller/dist"]
struct ControllerAssets;

#[derive(Clone)]
struct ServerAppState {
    room: Arc<RoomManager>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct HealthResponse {
    ok: bool,
    protocol_version: u32,
    server_version: &'static str,
}

fn now_epoch_ms() -> f64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs_f64() * 1000.0)
        .unwrap_or(0.0)
}

pub fn build_router(room: Arc<RoomManager>) -> Router {
    let state = ServerAppState { room };
    Router::new()
        .route("/ws", get(ws_handler))
        .route("/api/health", get(health_handler))
        .route("/", get(index_handler))
        .route("/{*path}", get(static_handler))
        .with_state(state)
}

async fn health_handler() -> Json<HealthResponse> {
    Json(HealthResponse {
        ok: true,
        protocol_version: PROTOCOL_VERSION,
        server_version: env!("CARGO_PKG_VERSION"),
    })
}

async fn index_handler() -> Response {
    serve_asset("index.html")
}

async fn static_handler(Path(path): Path<String>) -> Response {
    let cleaned = path.trim_start_matches('/');
    if cleaned.is_empty() {
        return serve_asset("index.html");
    }
    if ControllerAssets::get(cleaned).is_some() {
        serve_asset(cleaned)
    } else if !cleaned.contains('.') {
        // SPA fallback for extension-less routes.
        serve_asset("index.html")
    } else {
        (StatusCode::NOT_FOUND, "Not Found").into_response()
    }
}

fn serve_asset(path: &str) -> Response {
    let Some(file) = ControllerAssets::get(path) else {
        return (
            StatusCode::NOT_FOUND,
            "Controller assets not found. Run npm run build first.",
        )
            .into_response();
    };
    let mime = mime_guess::from_path(path).first_or_octet_stream();
    let cache_control = if path.starts_with("assets/") {
        "public, max-age=31536000, immutable"
    } else {
        "no-cache"
    };
    (
        [
            (header::CONTENT_TYPE, mime.as_ref().to_string()),
            (header::CACHE_CONTROL, cache_control.to_string()),
        ],
        file.data.into_owned(),
    )
        .into_response()
}

async fn ws_handler(ws: WebSocketUpgrade, State(state): State<ServerAppState>) -> Response {
    ws.on_upgrade(move |socket| handle_ws_connection(socket, state.room))
}

fn send_error_and_close(tx: &mpsc::UnboundedSender<OutboundWsMessage>, code: ErrorCode, msg: String) {
    let err = ServerControlMessage::Error {
        code,
        message: msg,
    };
    if let Ok(json) = serde_json::to_string(&err) {
        let _ = tx.send(OutboundWsMessage::Text(json));
    }
    let _ = tx.send(OutboundWsMessage::Close);
}

async fn handle_ws_connection(socket: WebSocket, room: Arc<RoomManager>) {
    let session_id = room.allocate_session_id();
    let (mut ws_tx, mut ws_rx) = socket.split();
    let (outbound_tx, mut outbound_rx) = mpsc::unbounded_channel::<OutboundWsMessage>();

    let writer_task = tokio::spawn(async move {
        while let Some(msg) = outbound_rx.recv().await {
            let result = match msg {
                OutboundWsMessage::Text(text) => ws_tx.send(Message::Text(text.into())).await,
                OutboundWsMessage::Binary(bytes) => ws_tx.send(Message::Binary(bytes.into())).await,
                OutboundWsMessage::Close => {
                    let _ = ws_tx.send(Message::Close(None)).await;
                    break;
                }
            };
            if result.is_err() {
                break;
            }
        }
    });

    // Step 1: Wait for Hello handshake within HELLO_TIMEOUT.
    let hello_result = tokio::time::timeout(HELLO_TIMEOUT, async {
        while let Some(Ok(msg)) = ws_rx.next().await {
            match msg {
                Message::Text(text) => match serde_json::from_str::<ClientControlMessage>(&text) {
                    Ok(ClientControlMessage::Hello {
                        protocol_version,
                        device_id,
                        nickname,
                        client_type,
                        ..
                    }) => {
                        return Some(room.handle_hello(
                            session_id,
                            protocol_version,
                            device_id,
                            nickname,
                            client_type,
                            outbound_tx.clone(),
                        ));
                    }
                    Ok(_) => {
                        send_error_and_close(
                            &outbound_tx,
                            ErrorCode::InvalidMessage,
                            "首条信令必须为 hello".to_string(),
                        );
                        return Some(Err((
                            ErrorCode::InvalidMessage,
                            "expected hello".to_string(),
                        )));
                    }
                    Err(e) => {
                        send_error_and_close(
                            &outbound_tx,
                            ErrorCode::InvalidMessage,
                            format!("无法解析 hello 信令：{e}"),
                        );
                        return Some(Err((ErrorCode::InvalidMessage, e.to_string())));
                    }
                },
                Message::Ping(_) | Message::Pong(_) => continue,
                Message::Close(_) => return None,
                Message::Binary(_) => {
                    send_error_and_close(
                        &outbound_tx,
                        ErrorCode::InvalidMessage,
                        "请先发送 hello 完成握手".to_string(),
                    );
                    return None;
                }
            }
        }
        None
    })
    .await;

    let joined = match hello_result {
        Ok(Some(Ok(_slot))) => true,
        Ok(Some(Err((code, message)))) => {
            if code != ErrorCode::InvalidMessage {
                send_error_and_close(&outbound_tx, code, message);
            }
            false
        }
        Ok(None) => false,
        Err(_) => {
            send_error_and_close(
                &outbound_tx,
                ErrorCode::InvalidMessage,
                "hello 握手超时".to_string(),
            );
            false
        }
    };

    if !joined {
        drop(outbound_tx);
        let _ = writer_task.await;
        return;
    }

    // Step 2: Active session loop with bidirectional ping/pong & binary input frames.
    let mut ping_ticker = tokio::time::interval(PING_INTERVAL);
    ping_ticker.tick().await; // skip immediate tick
    let mut last_activity = tokio::time::Instant::now();

    loop {
        tokio::select! {
            _ = ping_ticker.tick() => {
                if last_activity.elapsed() >= IDLE_TIMEOUT {
                    break;
                }
                let ping = ServerControlMessage::Ping { ts: now_epoch_ms() };
                if let Ok(json) = serde_json::to_string(&ping) {
                    if outbound_tx.send(OutboundWsMessage::Text(json)).is_err() {
                        break;
                    }
                }
            }
            maybe_msg = ws_rx.next() => {
                let Some(Ok(msg)) = maybe_msg else {
                    break;
                };
                last_activity = tokio::time::Instant::now();
                match msg {
                    Message::Binary(bytes) => {
                        if let Ok(frame) = InputFrame::decode(&bytes) {
                            room.handle_input(session_id, frame);
                        }
                    }
                    Message::Text(text) => {
                        if let Ok(ctrl) = serde_json::from_str::<ClientControlMessage>(&text) {
                            match ctrl {
                                ClientControlMessage::Ping { ts } => {
                                    let pong = ServerControlMessage::Pong { ts };
                                    if let Ok(json) = serde_json::to_string(&pong) {
                                        let _ = outbound_tx.send(OutboundWsMessage::Text(json));
                                    }
                                }
                                ClientControlMessage::Pong { ts } => {
                                    let rtt = (now_epoch_ms() - ts).max(0.0);
                                    room.update_rtt(session_id, rtt);
                                }
                                ClientControlMessage::Hello { .. } => {}
                            }
                        }
                    }
                    Message::Close(_) => break,
                    Message::Ping(_) | Message::Pong(_) => {}
                }
            }
        }
    }

    room.handle_disconnect(session_id);
    drop(outbound_tx);
    writer_task.abort();
}

struct RunningServer {
    port: u16,
    shutdown_tx: Option<oneshot::Sender<()>>,
    bind_error: Option<String>,
}

pub struct ServerController {
    room: Arc<RoomManager>,
    inner: Mutex<RunningServer>,
}

impl ServerController {
    pub fn new(room: Arc<RoomManager>) -> Self {
        Self {
            room,
            inner: Mutex::new(RunningServer {
                port: DEFAULT_PORT,
                shutdown_tx: None,
                bind_error: None,
            }),
        }
    }

    pub fn current_port(&self) -> u16 {
        self.inner.lock().unwrap().port
    }

    pub fn bind_error(&self) -> Option<String> {
        self.inner.lock().unwrap().bind_error.clone()
    }

    pub async fn start_with_fallback(&self) {
        let mut last_err = None;
        for port in DEFAULT_PORT..=FALLBACK_PORT_END {
            match self.bind_and_spawn(port).await {
                Ok(()) => return,
                Err(err) => last_err = Some(err),
            }
        }
        let mut inner = self.inner.lock().unwrap();
        inner.bind_error = last_err;
    }

    pub async fn restart(&self, port: u16) -> Result<(), String> {
        if port < 1024 {
            return Err("端口必须 >= 1024".to_string());
        }
        let old_tx = { self.inner.lock().unwrap().shutdown_tx.take() };
        if let Some(tx) = old_tx {
            let _ = tx.send(());
            tokio::time::sleep(Duration::from_millis(50)).await;
        }
        self.bind_and_spawn(port).await
    }

    async fn bind_and_spawn(&self, port: u16) -> Result<(), String> {
        let addr = SocketAddr::from(([0, 0, 0, 0], port));
        let listener = TcpListener::bind(addr).await.map_err(|err| {
            let msg = format!("无法监听端口 {port}：{err}");
            let mut inner = self.inner.lock().unwrap();
            inner.bind_error = Some(msg.clone());
            msg
        })?;

        let (shutdown_tx, shutdown_rx) = oneshot::channel::<()>();
        let router = build_router(Arc::clone(&self.room));

        tokio::spawn(async move {
            let _ = axum::serve(listener, router)
                .with_graceful_shutdown(async move {
                    let _ = shutdown_rx.await;
                })
                .await;
        });

        {
            let mut inner = self.inner.lock().unwrap();
            inner.port = port;
            inner.shutdown_tx = Some(shutdown_tx);
            inner.bind_error = None;
        }
        self.room.state_notify.notify_waiters();
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::protocol::{button_mask, ClientType, PlayerSlotState};
    use crate::vigem::PreviewGamepadDriver;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio_tungstenite::tungstenite::Message as TMsg;

    async fn http_get(addr: SocketAddr, path: &str) -> String {
        let mut stream = tokio::net::TcpStream::connect(addr).await.unwrap();
        let req = format!(
            "GET {path} HTTP/1.1\r\nHost: {addr}\r\nConnection: close\r\n\r\n"
        );
        stream.write_all(req.as_bytes()).await.unwrap();
        let mut resp = String::new();
        stream.read_to_string(&mut resp).await.unwrap();
        resp
    }

    #[tokio::test]
    async fn serves_health_controller_and_ws_gamepad_lifecycle() {
        let driver = Arc::new(PreviewGamepadDriver::new("test"));
        let room = Arc::new(RoomManager::new(driver));
        let router = build_router(Arc::clone(&room));

        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let (tx_stop, rx_stop) = oneshot::channel::<()>();
        let server_task = tokio::spawn(async move {
            let _ = axum::serve(listener, router)
                .with_graceful_shutdown(async move {
                    let _ = rx_stop.await;
                })
                .await;
        });

        // 1. Health endpoint
        let health = http_get(addr, "/api/health").await;
        assert!(health.starts_with("HTTP/1.1 200"));
        assert!(health.contains("\"protocolVersion\":1"));

        // 2. Embedded controller HTML
        let index = http_get(addr, "/").await;
        assert!(index.starts_with("HTTP/1.1 200"));
        assert!(index.contains("SnapBox Controller"));

        // 3. WebSocket hello -> binary input -> disconnect -> reconnect preserves slot
        let ws_url = format!("ws://{addr}/ws");
        let (mut ws, _) = tokio_tungstenite::connect_async(&ws_url).await.unwrap();

        let hello = serde_json::to_string(&ClientControlMessage::Hello {
            protocol_version: PROTOCOL_VERSION,
            device_id: "integration-dev-1".to_string(),
            nickname: "TestPad".to_string(),
            client_type: ClientType::WebAndroid,
            user_agent: None,
        })
        .unwrap();
        ws.send(TMsg::Text(hello.clone().into())).await.unwrap();

        let welcome_msg = ws.next().await.unwrap().unwrap();
        let TMsg::Text(welcome_text) = welcome_msg else {
            panic!("expected welcome text frame");
        };
        let welcome: ServerControlMessage = serde_json::from_str(&welcome_text).unwrap();
        match welcome {
            ServerControlMessage::Welcome { slot, preview_mode, .. } => {
                assert_eq!(slot, 0);
                assert!(preview_mode);
            }
            _ => panic!("expected welcome message"),
        }

        // Send binary 18-byte InputFrame
        let input = InputFrame {
            seq: 1,
            buttons: button_mask::A | button_mask::RIGHT_SHOULDER,
            lt: 100,
            rt: 255,
            lx: 12000,
            ly: -8000,
            rx: 0,
            ry: 0,
            flags: 0,
        };
        ws.send(TMsg::Binary(input.encode().to_vec().into()))
            .await
            .unwrap();
        tokio::time::sleep(Duration::from_millis(50)).await;

        let snap = room.snapshot(addr.port(), "127.0.0.1", None);
        assert_eq!(snap.slots[0].state, PlayerSlotState::Connected);
        assert_eq!(snap.slots[0].input.buttons, input.buttons);
        assert_eq!(snap.slots[0].input.lx, 12000);
        assert_eq!(snap.slots[0].input.rt, 255);

        // Disconnect and verify grace period
        ws.close(None).await.unwrap();
        drop(ws);
        tokio::time::sleep(Duration::from_millis(50)).await;
        assert_eq!(
            room.snapshot(addr.port(), "127.0.0.1", None).slots[0].state,
            PlayerSlotState::Reconnecting
        );

        // Reconnect with same deviceId -> restores slot 0
        let (mut ws2, _) = tokio_tungstenite::connect_async(&ws_url).await.unwrap();
        ws2.send(TMsg::Text(hello.into())).await.unwrap();
        let TMsg::Text(w2_text) = ws2.next().await.unwrap().unwrap() else {
            panic!("expected welcome2 text frame");
        };
        let w2: ServerControlMessage = serde_json::from_str(&w2_text).unwrap();
        assert!(matches!(w2, ServerControlMessage::Welcome { slot: 0, .. }));

        let _ = tx_stop.send(());
        let _ = server_task.await;
    }
}
