#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod audio;
mod instance;
use restbank_domain::Command;
use restbank_engine::{
    Engine,
    preferences::{Backend, CloseBehavior, Preferences, app_root, client_directory, local_directory},
};
use restbank_protocol::{ClientMessage, CommandRequest, ServerMessage, Snapshot};
use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::{path::PathBuf, sync::Arc};
use tauri::{Emitter, Manager};
use tokio::sync::{Mutex, mpsc};
use uuid::Uuid;

#[derive(Clone, Serialize)]
struct View {
    snapshot: Option<Snapshot>,
    connection: String,
    endpoint: String,
    has_token: bool,
    pending: Option<Uuid>,
    error: Option<String>,
    profile: String,
    preview: bool,
    backend: Backend,
    next_backend: Backend,
    close_behavior: CloseBehavior,
    import_available: bool,
    initializing: bool,
    tray_available: bool,
    backup_path: Option<String>,
}

struct Inner {
    view: View,
    client_id: Uuid,
    pending: Option<CommandRequest>,
    audio: audio::Audio,
}

#[derive(Clone)]
struct Client {
    inner: Arc<Mutex<Inner>>,
    tx: mpsc::Sender<ClientMessage>,
    preferences_directory: PathBuf,
    local: Arc<LocalControl>,
    quitting: Arc<AtomicBool>,
}

struct LocalControl {
    engine: Engine,
    clock: Mutex<Option<tauri::async_runtime::JoinHandle<()>>>,
    gate: Mutex<()>,
}

async fn publish(client: &Client, app: &tauri::AppHandle) {
    let view = client.inner.lock().await.view.clone();
    let _ = app.emit("restbank:view", view);
}

#[tauri::command]
async fn get_view(client: tauri::State<'_, Client>) -> Result<View, String> {
    Ok(client.inner.lock().await.view.clone())
}

#[tauri::command]
async fn send_command(
    command: Command,
    client: tauri::State<'_, Client>,
    app: tauri::AppHandle,
) -> Result<(), String> {
    if client.quitting.load(Ordering::SeqCst) {
        return Err("Application is closing.".into());
    }
    let mut inner = client.inner.lock().await;
    #[cfg(debug_assertions)]
    if matches!(
        &command,
        Command::DevAddBreakBalance | Command::DevAddFiveMinutes | Command::DevResetBreakBalance
    )
        && (std::env::var("POMO_RESTBANK_DEV").as_deref() != Ok("1")
            || inner.view.backend != Backend::Local)
    {
        return Err("Test balance is only available in local development mode.".into());
    }
    if inner.pending.is_some() {
        return Err("A command is pending. Wait for its result or press Retry.".into());
    }
    if let Command::SaveSettings { tick_volume, .. } = &command {
        inner
            .audio
            .prepare(*tick_volume)
            .map_err(|e| format!("Could not prepare tick audio: {e}"))?;
    }
    let revision = inner
        .view
        .snapshot
        .as_ref()
        .ok_or("Waiting for timer state.")?
        .state
        .revision;
    let request = CommandRequest {
        command_id: Uuid::new_v4(),
        client_id: inner.client_id,
        expected_revision: revision,
        command,
    };
    inner.pending = Some(request.clone());
    inner.view.pending = Some(request.command_id);
    inner.view.error = None;
    drop(inner);
    client
        .tx
        .send(ClientMessage::Command { request })
        .await
        .map_err(|_| "Timer worker stopped.".to_string())?;
    publish(&client, &app).await;
    Ok(())
}

#[tauri::command]
async fn retry_pending(client: tauri::State<'_, Client>) -> Result<(), String> {
    let inner = client.inner.lock().await;
    let request = inner.pending.clone().ok_or("No pending command.")?;
    drop(inner);
    client
        .tx
        .send(ClientMessage::Command { request })
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn request_history(client: tauri::State<'_, Client>) -> Result<(), String> {
    client
        .tx
        .send(ClientMessage::History)
        .await
        .map_err(|e| e.to_string())
}

async fn receive(client: &Client, app: &tauri::AppHandle, message: ServerMessage) {
    if client.quitting.load(Ordering::SeqCst) {
        return;
    }
    let mut inner = client.inner.lock().await;
    let mut reset = None;
    let incoming = match &message {
        ServerMessage::Snapshot { snapshot, initial } => Some((snapshot.clone(), *initial)),
        ServerMessage::Result {
            command_id,
            ok,
            error,
            snapshot,
            reset_progress,
        } => {
            if let Some(pending) = &inner.pending
                && pending.command_id == *command_id
            {
                if *ok && matches!(pending.command, Command::Reset) {
                    reset = Some(reset_progress);
                }
                inner.pending = None;
                inner.view.pending = None;
            }
            inner.view.error = if *ok { None } else { error.clone() };
            Some((snapshot.clone(), false))
        }
        ServerMessage::Error { message } => {
            inner.view.error = Some(message.clone());
            None
        }
        ServerMessage::History { .. } => {
            let _ = app.emit("restbank:history", &message);
            None
        }
        _ => None,
    };
    if let Some((snapshot, initial)) = incoming {
        // Broadcasts queued before a result can contain older state; never regress.
        let newer = inner.view.snapshot.as_ref().is_none_or(|s| {
            (snapshot.state.revision, snapshot.state.tick_sequence)
                >= (s.state.revision, s.state.tick_sequence)
        });
        if newer || initial {
            if let Err(error) = inner.audio.update(&snapshot, initial) {
                inner.view.error = Some(format!("Audio unavailable: {error}"));
            }
            inner.view.snapshot = Some(snapshot);
        }
        inner.view.connection = "connected".into();
    }
    drop(inner);
    publish(client, app).await;
    if let Some(progress) = reset {
        let _ = app.emit("restbank:reset", progress);
    }
}

async fn local_worker(
    client: Client,
    app: tauri::AppHandle,
    mut commands: mpsc::Receiver<ClientMessage>,
) {
    let engine = client.local.engine.clone();
    let mut events = engine.events.subscribe();
    receive(
        &client,
        &app,
        ServerMessage::Snapshot {
            snapshot: engine.snapshot().await,
            initial: true,
        },
    )
    .await;
    loop {
        tokio::select! {
            command = commands.recv() => {
                let Some(command) = command else { break; };
                let _guard = client.local.gate.lock().await;
                let response = match command {
                    ClientMessage::Command { request } => engine.command(&request).await,
                    ClientMessage::History => engine.history().await.unwrap_or_else(|message| ServerMessage::Error { message }),
                    _ => continue,
                };
                receive(&client, &app, response).await;
            }
            event = events.recv() => {
                let (snapshot, initial) = match event {
                    Ok(snapshot) => (snapshot, false),
                    Err(tokio::sync::broadcast::error::RecvError::Lagged(_)) => (engine.snapshot().await, true),
                    Err(_) => break,
                };
                receive(&client, &app, ServerMessage::Snapshot { snapshot, initial }).await;
            }
        }
    }
}

#[tauri::command]
async fn save_application_preferences(
    close_behavior: CloseBehavior,
    client: tauri::State<'_, Client>,
    app: tauri::AppHandle,
) -> Result<(), String> {
    if client.quitting.load(Ordering::SeqCst) {
        return Err("Application is closing.".into());
    }
    let mut inner = client.inner.lock().await;
    Preferences {
        backend: Backend::Local,
        close_behavior,
    }
    .save(&client.preferences_directory)
    .map_err(|e| e.to_string())?;
    inner.view.close_behavior = close_behavior;
    drop(inner);
    publish(&client, &app).await;
    Ok(())
}

pub(crate) fn show_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

async fn quit(client: &Client, app: &tauri::AppHandle) -> Result<(), String> {
    if client.quitting.swap(true, Ordering::SeqCst) {
        return Ok(());
    }
    let _guard = client.local.gate.lock().await;
    let engine = client.local.engine.clone();
    // Let an in-flight durable tick finish before cancellation. Never abort a SQLite transaction.
    let runtime_guard = engine.runtime.lock().await;
    if let Some(clock) = client.local.clock.lock().await.take() {
        clock.abort();
        let _ = clock.await;
    }
    drop(runtime_guard);
    if let Err(error) = engine.close().await {
        client.quitting.store(false, Ordering::SeqCst);
        *client.local.clock.lock().await = Some(tauri::async_runtime::spawn(engine.run_clock()));
        client.inner.lock().await.view.error = Some(format!(
            "Could not save before quitting: {error}. Fix storage and try again."
        ));
        show_window(app);
        publish(client, app).await;
        return Err(error.to_string());
    }
    client.inner.lock().await.audio.cleanup();
    app.exit(0);
    Ok(())
}

#[tauri::command]
async fn quit_application(
    client: tauri::State<'_, Client>,
    app: tauri::AppHandle,
) -> Result<(), String> {
    quit(&client, &app).await
}

fn create_tray(app: &tauri::AppHandle) -> tauri::Result<()> {
    use tauri::{
        menu::{Menu, MenuItem},
        tray::TrayIconBuilder,
    };
    let open = MenuItem::with_id(app, "open", "Open", true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &quit_item])?;
    let mut builder = TrayIconBuilder::with_id("restbank")
        .menu(&menu)
        .tooltip("Pomo Restbank")
        .show_menu_on_left_click(true);
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => show_window(app),
            "quit" => {
                let client = app.state::<Client>().inner().clone();
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    let _ = quit(&client, &app).await;
                });
            }
            _ => {}
        })
        .build(app)?;
    Ok(())
}

fn run() -> anyhow::Result<()> {
    let args: Vec<_> = std::env::args().collect();
    let preview = args.iter().any(|a| a == "--preview");
    let argument = |name: &str| args.windows(2).find(|a| a[0] == name).map(|a| a[1].clone());
    let data_override = argument("--data-dir").map(PathBuf::from);
    let profile = argument("--profile").unwrap_or_else(|| "default".into());
    anyhow::ensure!(
        !profile.is_empty()
            && profile.len() <= 48
            && profile
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || c == b'-' || c == b'_'),
        "Profile must use 1–48 ASCII letters, digits, underscores or hyphens."
    );
    let root = app_root()?;
    let preferences_directory = data_override
        .clone()
        .unwrap_or_else(|| client_directory(&root, preview, &profile));
    let prefs = Preferences::load(&preferences_directory)?;
    let local_dir = data_override.unwrap_or_else(|| local_directory(&root, preview));
    let Some(instance) = tauri::async_runtime::block_on(instance::Instance::claim(&local_dir))?
    else {
        return Ok(());
    };
    let profile_lock = restbank_engine::preferences::lock_profile(&preferences_directory)?;
    let application = tauri::Builder::default()
        .setup(move |app| {
            std::fs::create_dir_all(&local_dir)?;
            app.manage(profile_lock);
            let engine = tauri::async_runtime::block_on(async {
                if !local_dir.join("restbank.sqlite3").exists() {
                    restbank_engine::migration::initialize_local(&local_dir, None, preview).await?;
                }
                Engine::open(&local_dir.join("restbank.sqlite3"), preview).await
            })?;
            let snapshot = Some(tauri::async_runtime::block_on(engine.snapshot()));
            let clock = tauri::async_runtime::spawn(engine.clone().run_clock());
            let local = Arc::new(LocalControl {
                engine,
                clock: Mutex::new(Some(clock)),
                gate: Mutex::new(()),
            });
            let (tx, rx) = mpsc::channel(32);
            let client = Client {
                inner: Arc::new(Mutex::new(Inner {
                    view: View {
                        snapshot,
                        connection: "connected".into(),
                        endpoint: String::new(),
                        has_token: false,
                        pending: None,
                        error: None,
                        profile,
                        preview,
                        backend: Backend::Local,
                        next_backend: Backend::Local,
                        close_behavior: prefs.close_behavior,
                        import_available: false,
                        initializing: false,
                        tray_available: false,
                        backup_path: None,
                    },
                    client_id: Uuid::new_v4(),
                    pending: None,
                    audio: audio::Audio::new()?,
                })),
                tx,
                preferences_directory,
                local,
                quitting: Arc::new(AtomicBool::new(false)),
            };
            app.manage(client.clone());
            tauri::WebviewWindowBuilder::from_config(app, &app.config().app.windows[0])?
                .data_directory(local_dir.join("webview"))
                .title(
                    if cfg!(debug_assertions) && std::env::var("POMO_RESTBANK_DEV").as_deref() == Ok("1") {
                        "Pomo Restbank [DEV]"
                    } else if preview {
                        "Pomo Restbank — TEST MODE"
                    } else {
                        "Pomo Restbank"
                    },
                )
                .build()?;
            let tray_result = create_tray(app.handle());
            tauri::async_runtime::block_on(async {
                let mut inner = client.inner.lock().await;
                inner.view.tray_available = tray_result.is_ok();
                if let Err(error) = tray_result {
                    inner.view.error = Some(format!(
                        "Tray unavailable: {error}. The window will stay open when closed; use Exit now in Settings to exit."
                    ));
                }
            });
            tauri::async_runtime::spawn(instance.serve(app.handle().clone()));
            tauri::async_runtime::spawn(local_worker(client, app.handle().clone(), rx));
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let client = window.state::<Client>().inner().clone();
                let app = window.app_handle().clone();
                tauri::async_runtime::spawn(async move {
                    let (behavior, tray) = {
                        let inner = client.inner.lock().await;
                        (inner.view.close_behavior, inner.view.tray_available)
                    };
                    if behavior == CloseBehavior::Quit {
                        let _ = quit(&client, &app).await;
                    } else if tray {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.hide();
                        }
                    } else {
                        show_window(&app);
                        publish(&client, &app).await;
                    }
                });
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_view,
            send_command,
            retry_pending,
            request_history,
            save_application_preferences,
            quit_application
        ])
        .build(tauri::generate_context!())?;
    application.run(|app, event| {
        if let tauri::RunEvent::ExitRequested { api, .. } = event
            && !app.state::<Client>().quitting.load(Ordering::SeqCst)
        {
            api.prevent_exit();
            let client = app.state::<Client>().inner().clone();
            let app = app.clone();
            tauri::async_runtime::spawn(async move {
                let _ = quit(&client, &app).await;
            });
        }
    });
    Ok(())
}

fn main() {
    if let Err(error) = run() {
        eprintln!("Pomo Restbank: {error:#}");
        #[cfg(windows)]
        {
            #[link(name = "user32")]
            unsafe extern "system" {
                fn MessageBoxW(
                    window: isize,
                    text: *const u16,
                    title: *const u16,
                    flags: u32,
                ) -> i32;
            }
            let text: Vec<u16> = format!("Pomo Restbank: {error:#}")
                .encode_utf16()
                .chain(Some(0))
                .collect();
            let title: Vec<u16> = "Pomo Restbank".encode_utf16().chain(Some(0)).collect();
            unsafe {
                MessageBoxW(0, text.as_ptr(), title.as_ptr(), 0x10);
            }
        }
        std::process::exit(1);
    }
}
