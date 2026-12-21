fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new().app_manifest(
            tauri_build::AppManifest::new().commands(&[
                "check_for_update",
                "install_update",
                "get_app_version",
                "orbit_get_status",
                "orbit_start_session",
                "orbit_set_permission",
                "orbit_stop_all",
                "orbit_pointer_move",
                "orbit_pointer_click",
            ]),
        ),
    )
    .expect("failed to build Tauri application");
}
