# AutoClick GUI

一个基于 Tauri 构建的跨平台鼠标自动点击工具，支持序列点击、直接点击和窗口消息发送等多种模式。
<img width="704" height="1420" alt="image" src="https://github.com/user-attachments/assets/78ba5cac-8ff4-4225-a84b-3ec55960edfb" />


## ✨ 主要功能

- 🖱️ **多种点击模式**
  - **序列点击**：保存多个坐标位置，按顺序自动点击
  - **直接点击**：指定单个位置进行点击
  - **窗口消息**：向指定窗口发送点击消息（后台运行）

- ⚙️ **丰富的配置选项**
  - 自定义点击延迟（毫秒）
  - 设置重复次数
  - 选择鼠标按键（左键/右键/中键）
  - 单击/双击模式切换

- ⏰ **定时任务**
  - 设置定时自动执行
  - 精确到时分秒

- ⌨️ **全局快捷键**
  - `Ctrl+Alt+A` - 捕获当前鼠标位置
  - `Ctrl+Alt+R` - 开始点击
  - `Ctrl+Alt+S` - 停止点击

## 🚀 快速开始

### 环境要求

- Node.js 18+
- Rust 1.70+
- pnpm（推荐）或 npm/yarn

### 安装依赖

```bash
# 使用 pnpm
pnpm install

# 或使用 npm
npm install
```

### 开发模式

```bash
# 启动开发服务器
pnpm tauri dev
```

### 构建发布版

```bash
# 构建应用
pnpm tauri build
```

构建后的应用将在 `src-tauri/target/release/` 目录下生成。

## 📖 使用说明

### 序列点击模式

1. 选择"序列点击"模式
2. 新建或选择一个点击序列
3. 使用 `Ctrl+Alt+A` 添加位置到序列
4. 配置点击参数（延迟、次数、按键等）
5. 点击"开始"按钮或按 `Ctrl+Alt+R` 开始执行

### 直接点击模式

1. 选择"直接点击"模式
2. 点击"捕获位置"或使用快捷键获取坐标
3. 配置点击参数
4. 开始执行

### 窗口消息模式

1. 切换到"窗口消息"主模式
2. 从下拉列表选择目标窗口
3. 设置点击坐标
4. 应用将在后台向指定窗口发送点击消息

## 🏗️ 技术栈

- **前端**：原生 HTML5 + CSS3 + JavaScript
- **后端**：Rust + Tauri
- **UI 框架**：自定义 CSS 设计
- **构建工具**：Tauri CLI

## 📁 项目结构

```
autoclick-gui/
├── src/                 # 前端源代码
│   ├── index.html      # 主页面
│   ├── main.js         # 核心逻辑
│   └── styles.css      # 样式文件
├── src-tauri/           # Tauri 后端
│   ├── src/           # Rust 源代码
│   ├── Cargo.toml     # Rust 项目配置
│   └── tauri.conf.json # Tauri 配置
└── README.md           # 项目说明文档
```

## 🔧 开发指南

### 添加新功能

1. 在 `src-tauri/src/main.rs` 中实现 Rust 后端逻辑
2. 在 Tauri 配置中注册新的命令
3. 在 `src/main.js` 中调用 Rust 命令
4. 更新 UI 以展示新功能

### 调试技巧

- 前端调试：打开开发者工具（F12）
- 后端调试：查看 `debug.log` 文件
- 使用 `RUST_LOG=debug pnpm tauri dev` 获取详细日志

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！

## 📄 许可证

MIT License

## 🙏 致谢

感谢 [Tauri](https://tauri.app/) 提供的优秀跨平台桌面应用框架。
