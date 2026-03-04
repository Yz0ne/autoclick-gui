use serde::Deserialize;
use std::ffi::OsString;
use std::os::windows::ffi::OsStringExt;
use windows::Win32::Foundation::{HANDLE, HWND, LPARAM, POINT, WPARAM};
use windows::Win32::Graphics::Gdi::ScreenToClient;
use windows::Win32::System::ProcessStatus::GetModuleBaseNameW;
use windows::Win32::System::Threading::{OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION};
use windows::Win32::UI::Input::KeyboardAndMouse::{
    SendInput, INPUT, INPUT_0, INPUT_MOUSE, MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP,
    MOUSEEVENTF_MIDDLEDOWN, MOUSEEVENTF_MIDDLEUP, MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP,
    MOUSEINPUT, MOUSE_EVENT_FLAGS,
};
use windows::Win32::UI::WindowsAndMessaging::{
    EnumWindows, GetCursorPos, GetWindowTextW, IsWindowVisible, SendMessageW, SetCursorPos,
    WM_LBUTTONDOWN, WM_LBUTTONUP, WM_MBUTTONDOWN, WM_MBUTTONUP, WM_RBUTTONDOWN, WM_RBUTTONUP,
};
#[derive(Deserialize)]
struct ClickPosition {
    x: i32,
    y: i32,
    button: String,
    click_type: String,
}

#[derive(Deserialize)]
struct WindowClickPosition {
    hwnd: isize,
    x: i32,
    y: i32,
    button: String,
    click_type: String,
}

#[derive(Clone, serde::Serialize)]
struct WindowInfo {
    hwnd: isize,
    title: String,
    process_name: String,
}

fn create_mouse_input(flags: MOUSE_EVENT_FLAGS, x: i32, y: i32) -> INPUT {
    INPUT {
        r#type: INPUT_MOUSE,
        Anonymous: INPUT_0 {
            mi: MOUSEINPUT {
                dx: x,
                dy: y,
                mouseData: 0,
                dwFlags: flags,
                time: 0,
                dwExtraInfo: 0,
            },
        },
    }
}

/// 获取当前鼠标位置
#[tauri::command]
async fn get_cursor_pos() -> Result<(i32, i32), String> {
    let mut point = POINT::default();
    unsafe {
        GetCursorPos(&mut point).map_err(|_| "获取鼠标位置失败！")?;
    }
    Ok((point.x, point.y))
}

/// 在指定位置点击（模拟鼠标输入）
#[tauri::command]
async fn click_at_position(position: ClickPosition) -> Result<(), String> {
    unsafe {
        let _ = SetCursorPos(position.x, position.y);
        std::thread::sleep(std::time::Duration::from_millis(5));

        let (down_flag, up_flag) = match position.button.as_str() {
            "right" => (MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP),
            "middle" => (MOUSEEVENTF_MIDDLEDOWN, MOUSEEVENTF_MIDDLEUP),
            _ => (MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP),
        };

        let click_count = if position.click_type == "double" {
            2
        } else {
            1
        };

        for _ in 0..click_count {
            let down = create_mouse_input(down_flag, 0, 0);
            SendInput(&[down], std::mem::size_of::<INPUT>() as i32);

            std::thread::sleep(std::time::Duration::from_millis(10));

            let up = create_mouse_input(up_flag, 0, 0);
            SendInput(&[up], std::mem::size_of::<INPUT>() as i32);

            if click_count > 1 {
                std::thread::sleep(std::time::Duration::from_millis(10));
            }
        }
    }
    Ok(())
}

/// 枚举窗口的回调函数
unsafe extern "system" fn enum_windows_callback(hwnd: HWND, lparam: LPARAM) -> windows::core::BOOL {
    let windows_list = &mut *(lparam.0 as *mut Vec<WindowInfo>);

    // 检查窗口是否可见
    if !IsWindowVisible(hwnd).as_bool() {
        return windows::core::BOOL(1);
    }

    // 获取窗口标题
    let mut title_buf = [0u16; 512];
    let title_len = GetWindowTextW(hwnd, &mut title_buf);
    if title_len == 0 {
        return windows::core::BOOL(1);
    }
    let title = OsString::from_wide(&title_buf[..title_len as usize])
        .to_string_lossy()
        .to_string();

    // 过滤掉空标题和系统窗口
    if title.is_empty() || title == "Program Manager" {
        return windows::core::BOOL(1);
    }

    // 获取进程名
    let mut process_name = String::new();

    // 获取窗口所属进程
    let mut process_id: u32 = 0;
    use windows::Win32::UI::WindowsAndMessaging::GetWindowThreadProcessId;
    GetWindowThreadProcessId(hwnd, Some(&mut process_id));

    if process_id != 0 {
        if let Ok(handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, process_id) {
            let mut name_buf = [0u16; 260];
            let len = GetModuleBaseNameW(HANDLE(handle.0), None, &mut name_buf);
            if len > 0 {
                process_name = OsString::from_wide(&name_buf[..len as usize])
                    .to_string_lossy()
                    .to_string();
            }
        }
    }

    windows_list.push(WindowInfo {
        hwnd: hwnd.0 as isize,
        title,
        process_name,
    });

    windows::core::BOOL(1)
}

/// 获取窗口列表
#[tauri::command]
async fn get_window_list() -> Result<Vec<WindowInfo>, String> {
    let mut windows_list: Vec<WindowInfo> = Vec::new();

    unsafe {
        EnumWindows(
            Some(enum_windows_callback),
            LPARAM(&mut windows_list as *mut Vec<WindowInfo> as isize),
        )
        .map_err(|_| "枚举窗口失败！")?;
    }

    // 按标题排序
    windows_list.sort_by(|a, b| a.title.cmp(&b.title));

    Ok(windows_list)
}

/// 通过 SendMessage 发送鼠标点击到窗口
#[tauri::command]
async fn send_message_click(position: WindowClickPosition) -> Result<(), String> {
    let hwnd = HWND(position.hwnd as *mut std::ffi::c_void);

    unsafe {
        // 检查窗口是否有效
        if !IsWindowVisible(hwnd).as_bool() {
            return Err("窗口不可见或已关闭".to_string());
        }

        // 将屏幕坐标转换为窗口客户区坐标
        let mut client_point = POINT {
            x: position.x,
            y: position.y,
        };
        if !ScreenToClient(hwnd, &mut client_point).as_bool() {
            return Err("坐标转换失败".to_string());
        }

        // 计算 lParam: 低16位是x坐标，高16位是y坐标 (使用相对于客户区的坐标)
        let lparam =
            LPARAM((((client_point.y & 0xFFFF) as i32) << 16 | (client_point.x & 0xFFFF)) as isize);

        let (down_msg, up_msg) = match position.button.as_str() {
            "right" => (WM_RBUTTONDOWN, WM_RBUTTONUP),
            "middle" => (WM_MBUTTONDOWN, WM_MBUTTONUP),
            _ => (WM_LBUTTONDOWN, WM_LBUTTONUP),
        };

        // 发送鼠标按下
        SendMessageW(hwnd, down_msg, Some(WPARAM(0)), Some(lparam));
        std::thread::sleep(std::time::Duration::from_millis(10));

        // 发送鼠标释放
        SendMessageW(hwnd, up_msg, Some(WPARAM(0)), Some(lparam));

        // 如果是双击，发送两次
        if position.click_type == "double" {
            std::thread::sleep(std::time::Duration::from_millis(10));
            SendMessageW(hwnd, down_msg, Some(WPARAM(0)), Some(lparam));
            std::thread::sleep(std::time::Duration::from_millis(10));
            SendMessageW(hwnd, up_msg, Some(WPARAM(0)), Some(lparam));
        }
    }

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            get_cursor_pos,
            click_at_position,
            get_window_list,
            send_message_click
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
