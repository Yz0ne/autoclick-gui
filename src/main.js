const { invoke } = window.__TAURI__.core;

/**
 * 全局状态
 * @description 应用程序的全局状态管理
 */
let sequences = [];
let currentSequenceIndex = -1;
let isRunning = false;
let scheduleTimer = null;
let currentTimeTimer = null;

// 主模式: mouse (模拟鼠标) / window (窗口消息)
let currentMainMode = "mouse";

// 点击类型: sequence (序列点击) / direct (直接点击)
let currentClickType = "sequence";

// 直接点击位置
let capturedPosition = { x: 0, y: 0 };

// 窗口模式相关状态
let windowList = [];
let selectedWindow = null;
let windowClickPosition = { x: 0, y: 0 };

// 序列模式下窗口选择（用于序列点击时获取窗口内坐标）
let windowListSeq = [];
let selectedWindowSeq = null;
let windowClickPositionSeq = { x: 0, y: 0 };

// 弹窗回调
let modalConfirmCallback = null;

/**
 * 初始化
 * @description 应用启动时的初始化操作
 */
window.addEventListener("DOMContentLoaded", async () => {
  startCursorTracking();
  setupHotkeys();
  loadSequences();
  startCurrentTimeUpdate();
  setupEventListeners();
  updateTimerState();
  applyTheme();
  await setupGlobalShortcuts();
  
  // 初始化 UI 显示状态
  initUIState();
});

/**
 * 初始化 UI 显示状态
 * @description 确保首次加载时 UI 显示正确
 */
function initUIState() {
  // 隐藏直接点击内容（默认是序列点击）
  const directContent = document.getElementById("directContent");
  const windowSelectContent = document.getElementById("windowSelectContent");
  directContent.style.display = "none";
  
  // 默认是模拟鼠标模式，隐藏窗口选择
  windowSelectContent.style.display = "none";
  
  // 检查URL参数或默认设置是否为窗口模式
  // 这里只是初始化，实际刷新在 switchMainMode 中处理
  if (currentMainMode === "window") {
    windowSelectContent.style.display = "block";
  }
}

// 全局快捷键注册
async function setupGlobalShortcuts() {
  try {
    const { register } = window.__TAURI__.globalShortcut;
    
    // Ctrl+Alt+R 开始
    await register("CommandOrControl+Alt+R", () => {
      if (!isRunning) {
        startRunning();
      }
    });
    
    // Ctrl+Alt+S 停止
    await register("CommandOrControl+Alt+S", () => {
      if (isRunning) {
        stopRunning();
      }
    });
    
    console.log("全局快捷键已注册: Ctrl+Alt+R 开始, Ctrl+Alt+S 停止");
  } catch (error) {
    console.error("注册全局快捷键失败:", error);
  }
}

/**
 * 切换主题
 * @description 根据主模式切换明亮/深色主题
 */
function applyTheme() {
  if (currentMainMode === "window") {
    document.documentElement.setAttribute("data-theme", "dark");
  } else {
    document.documentElement.removeAttribute("data-theme");
  }
}

/**
 * 开始跟踪鼠标位置
 * @description 定时获取并更新鼠标位置显示
 */
function startCursorTracking() {
  setInterval(async () => {
    try {
      const pos = await invoke("get_cursor_pos");
      updateCursorPosition(pos[0], pos[1]);
    } catch (error) {
      console.error("获取鼠标位置失败:", error);
    }
  }, 100);
}

/**
 * 更新鼠标位置显示
 * @description 更新界面上的坐标显示
 * @param {number} x - X 坐标
 * @param {number} y - Y 坐标
 */
function updateCursorPosition(x, y) {
  document.getElementById("cursorX").textContent = x;
  document.getElementById("cursorY").textContent = y;
}

/**
 * 更新当前时间
 * @description 每秒更新当前时间显示
 */
function startCurrentTimeUpdate() {
  const update = () => {
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, "0");
    const minutes = String(now.getMinutes()).padStart(2, "0");
    const seconds = String(now.getSeconds()).padStart(2, "0");
    document.getElementById("currentTime").textContent =
      `${hours}:${minutes}:${seconds}`;
  };

  update();
  setInterval(update, 1000);
}

/**
 * 设置快捷键
 * @description 设置全局快捷键监听
 */
function setupHotkeys() {
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.altKey && e.key.toLowerCase() === "a") {
      e.preventDefault();
      
      if (currentClickType === "sequence") {
        // 序列点击模式 - 无论什么模式都添加到序列
        addPositionToSequence();
      } else {
        // 直接点击模式
        if (currentMainMode === "mouse") {
          captureCurrentPosition();
        } else {
          // 窗口模式直接点击
          if (selectedWindow) {
            captureWindowPosition();
          } else {
            showStatus("请先选择窗口", "stopped");
          }
        }
      }
    }
  });
}

/**
 * 设置事件监听器
 * @description 绑定所有 UI 事件
 */
function setupEventListeners() {
  // 主模式切换
  const mainModeRadios = document.querySelectorAll('input[name="mainMode"]');
  mainModeRadios.forEach((radio) => {
    radio.addEventListener("change", switchMainMode);
  });

  // 点击类型切换
  const clickTypeRadios = document.querySelectorAll('input[name="clickType"]');
  clickTypeRadios.forEach((radio) => {
    radio.addEventListener("change", switchClickType);
  });

  // 序列操作
  document
    .getElementById("newSequenceBtn")
    .addEventListener("click", createNewSequence);
  document
    .getElementById("deleteSequenceBtn")
    .addEventListener("click", deleteCurrentSequence);
  document
    .getElementById("sequenceSelect")
    .addEventListener("change", selectSequence);

  // 模拟鼠标直接点击位置捕获
  document
    .getElementById("capturePosBtn")
    .addEventListener("click", captureCurrentPosition);

  // 窗口模式 - 直接点击
  document
    .getElementById("refreshWindowBtn")
    .addEventListener("click", refreshWindowList);
  document
    .getElementById("windowSelect")
    .addEventListener("change", selectWindow);
  document
    .getElementById("captureWindowPosBtn")
    .addEventListener("click", captureWindowPosition);

  // 窗口模式 - 序列点击（用于序列点击中的窗口选择）
  const refreshBtnSeq = document.getElementById("refreshWindowBtnSeq");
  if (refreshBtnSeq) {
    refreshBtnSeq.addEventListener("click", refreshWindowListSeq);
  }
  const windowSelectSeq = document.getElementById("windowSelectSeq");
  if (windowSelectSeq) {
    windowSelectSeq.addEventListener("change", selectWindowSeq);
  }
  const captureBtnSeq = document.getElementById("captureWindowPosBtnSeq");
  if (captureBtnSeq) {
    captureBtnSeq.addEventListener("click", captureWindowPositionSeq);
  }

  // 开始/停止
  document
    .getElementById("startButton")
    .addEventListener("click", startRunning);
  document.getElementById("stopButton").addEventListener("click", stopRunning);

  // 定时
  document
    .getElementById("enableTimer")
    .addEventListener("change", updateTimerState);
}

/**
 * 切换主模式
 * @description 在模拟鼠标和窗口消息模式之间切换
 * @param {Event} e - 单选框变化事件
 */
function switchMainMode(e) {
  currentMainMode = e.target.value;

  // 切换主题
  applyTheme();

  // 获取所有相关内容元素
  const windowSelectContent = document.getElementById("windowSelectContent");
  const directContent = document.getElementById("directContent");
  const mouseDirectCard = document.getElementById("mouseDirectCard");
  const windowDirectCard = document.getElementById("windowDirectCard");

  // 重置点击类型到序列点击
  document.querySelector('input[name="clickType"][value="sequence"]').checked = true;
  currentClickType = "sequence";

  // 重置显示
  document.getElementById("sequenceContent").style.display = "flex";
  directContent.style.display = "none";
  windowSelectContent.style.display = "none";

  if (currentMainMode === "window") {
    // 窗口模式：显示窗口选择（序列点击）
    windowSelectContent.style.display = "block";
    // 自动刷新两个窗口列表
    refreshWindowList();
    refreshWindowListSeq();
  } else {
    // 模拟鼠标模式：隐藏窗口选择
    windowSelectContent.style.display = "none";
  }

  // 更新状态显示
  const modeNames = {
    mouse: "模拟鼠标",
    window: "窗口消息"
  };
  showStatus(`已切换到${modeNames[currentMainMode]}模式`, "completed");
}

/**
 * 切换点击类型
 * @description 在序列点击和直接点击之间切换
 * @param {Event} e - 单选框变化事件
 */
function switchClickType(e) {
  currentClickType = e.target.value;

  // 切换显示内容
  const sequenceContent = document.getElementById("sequenceContent");
  const directContent = document.getElementById("directContent");
  const windowSelectContent = document.getElementById("windowSelectContent");
  const mouseDirectCard = document.getElementById("mouseDirectCard");
  const windowDirectCard = document.getElementById("windowDirectCard");

  if (currentClickType === "sequence") {
    sequenceContent.style.display = "flex";
    directContent.style.display = "none";
    
    // 窗口模式下序列点击需要显示窗口选择
    if (currentMainMode === "window") {
      windowSelectContent.style.display = "block";
    } else {
      windowSelectContent.style.display = "none";
    }
  } else {
    sequenceContent.style.display = "none";
    directContent.style.display = "flex";
    windowSelectContent.style.display = "none";
    
    // 根据主模式显示对应的直接点击卡片
    if (currentMainMode === "mouse") {
      mouseDirectCard.style.display = "block";
      windowDirectCard.style.display = "none";
    } else {
      mouseDirectCard.style.display = "none";
      windowDirectCard.style.display = "block";
    }
  }

  showStatus(
    `已切换到${currentClickType === "sequence" ? "序列" : "直接"}点击`,
    "completed",
  );
}

/**
 * 更新定时器状态
 * @description 根据定时开关启用或禁用定时输入
 */
function updateTimerState() {
  const enableTimer = document.getElementById("enableTimer").checked;
  const timerInputs = document.getElementById("timerInputs");

  if (enableTimer) {
    timerInputs.classList.remove("disabled");
  } else {
    timerInputs.classList.add("disabled");
  }
}

/**
 * 捕获当前位置 (模拟鼠标模式)
 * @description 获取当前鼠标位置并显示
 */
async function captureCurrentPosition() {
  try {
    const pos = await invoke("get_cursor_pos");
    capturedPosition = { x: pos[0], y: pos[1] };
    document.getElementById("capturedX").textContent = pos[0];
    document.getElementById("capturedY").textContent = pos[1];
    showStatus(`已捕获位置：(${pos[0]}, ${pos[1]})`, "completed");
  } catch (error) {
    console.error("捕获位置失败:", error);
    showStatus("捕获位置失败：" + error, "stopped");
  }
}

/**
 * 刷新窗口列表
 * @description 获取当前所有可见窗口并显示在下拉框中
 */
async function refreshWindowList() {
  try {
    showStatus("正在刷新窗口列表...", "running");
    windowList = await invoke("get_window_list");

    const select = document.getElementById("windowSelect");
    select.innerHTML = '<option value="">选择窗口...</option>';

    windowList.forEach((win, index) => {
      const option = document.createElement("option");
      option.value = index;
      const displayTitle =
        win.title.length > 25 ? win.title.substring(0, 25) + "..." : win.title;
      option.textContent = win.process_name
        ? `${win.process_name} - ${displayTitle}`
        : displayTitle;
      option.dataset.hwnd = win.hwnd;
      option.dataset.title = win.title;
      select.appendChild(option);
    });

    showStatus(`已刷新窗口列表 (${windowList.length}个窗口)`, "completed");
  } catch (error) {
    console.error("刷新窗口列表失败:", error);
    showStatus("刷新窗口列表失败：" + error, "stopped");
  }
}

/**
 * 选择窗口
 * @description 用户选择窗口后更新选中状态
 */
function selectWindow(e) {
  const index = parseInt(e.target.value);
  if (isNaN(index) || index < 0) {
    selectedWindow = null;
    document.getElementById("selectedWindowTitle").textContent = "未选择";
    return;
  }

  selectedWindow = windowList[index];
  document.getElementById("selectedWindowTitle").textContent = selectedWindow.title;
  showStatus(`已选择窗口：${selectedWindow.title}`, "completed");
}

/**
 * 捕获窗口坐标
 * @description 获取当前鼠标位置作为窗口内坐标
 */
async function captureWindowPosition() {
  if (!selectedWindow) {
    showStatus("请先选择一个窗口", "stopped");
    return;
  }

  try {
    const pos = await invoke("get_cursor_pos");
    windowClickPosition = { x: pos[0], y: pos[1] };
    document.getElementById("windowX").textContent = pos[0];
    document.getElementById("windowY").textContent = pos[1];
    showStatus(`已捕获窗口内位置：(${pos[0]}, ${pos[1]})`, "completed");
  } catch (error) {
    console.error("捕获位置失败:", error);
    showStatus("捕获位置失败：" + error, "stopped");
  }
}

/**
 * 刷新窗口列表 (序列模式)
 */
async function refreshWindowListSeq() {
  try {
    showStatus("正在刷新窗口列表...", "running");
    windowListSeq = await invoke("get_window_list");

    const select = document.getElementById("windowSelectSeq");
    select.innerHTML = '<option value="">选择窗口...</option>';

    windowListSeq.forEach((win, index) => {
      const option = document.createElement("option");
      option.value = index;
      const displayTitle =
        win.title.length > 25 ? win.title.substring(0, 25) + "..." : win.title;
      option.textContent = win.process_name
        ? `${win.process_name} - ${displayTitle}`
        : displayTitle;
      option.dataset.hwnd = win.hwnd;
      option.dataset.title = win.title;
      select.appendChild(option);
    });

    showStatus(`已刷新窗口列表 (${windowListSeq.length}个窗口)`, "completed");
  } catch (error) {
    console.error("刷新窗口列表失败:", error);
    showStatus("刷新窗口列表失败：" + error, "stopped");
  }
}

/**
 * 选择窗口 (序列模式)
 */
function selectWindowSeq(e) {
  const index = parseInt(e.target.value);
  if (isNaN(index) || index < 0) {
    selectedWindowSeq = null;
    document.getElementById("selectedWindowTitleSeq").textContent = "未选择";
    return;
  }

  selectedWindowSeq = windowListSeq[index];
  document.getElementById("selectedWindowTitleSeq").textContent = selectedWindowSeq.title;
  showStatus(`已选择窗口：${selectedWindowSeq.title}`, "completed");
}

/**
 * 捕获窗口坐标 (序列模式)
 */
async function captureWindowPositionSeq() {
  if (!selectedWindowSeq) {
    showStatus("请先选择一个窗口", "stopped");
    return;
  }

  try {
    const pos = await invoke("get_cursor_pos");
    windowClickPositionSeq = { x: pos[0], y: pos[1] };
    document.getElementById("windowXSeq").textContent = pos[0];
    document.getElementById("windowYSeq").textContent = pos[1];
    showStatus(`已捕获窗口内位置：(${pos[0]}, ${pos[1]})`, "completed");
  } catch (error) {
    console.error("捕获位置失败:", error);
    showStatus("捕获位置失败：" + error, "stopped");
  }
}

/**
 * 加载序列数据
 * @description 从本地存储加载序列数据
 */
function loadSequences() {
  const saved = localStorage.getItem("autoclick-sequences");
  if (saved) {
    try {
      sequences = JSON.parse(saved);
      // 如果有序列，默认选中第一个
      if (sequences.length > 0) {
        currentSequenceIndex = 0;
      }
      updateSequenceSelect();
      renderPositions();
    } catch (error) {
      console.error("加载序列失败:", error);
      sequences = [];
    }
  }
}

/**
 * 保存序列数据
 * @description 将序列数据保存到本地存储
 */
function saveSequences() {
  localStorage.setItem("autoclick-sequences", JSON.stringify(sequences));
}

/**
 * 更新序列选择下拉框
 * @description 更新下拉框的选项
 */
function updateSequenceSelect() {
  const select = document.getElementById("sequenceSelect");

  if (sequences.length === 0) {
    select.innerHTML = '<option value="">选择或新建序列...</option>';
    return;
  }

  select.innerHTML = sequences
    .map(
      (seq, index) =>
        `<option value="${index}">${seq.name} (${seq.positions.length}个位置)</option>`,
    )
    .join("");

  if (currentSequenceIndex >= 0 && currentSequenceIndex < sequences.length) {
    select.value = currentSequenceIndex;
  }
}

/**
 * 创建新序列
 * @description 创建一个新的空序列
 */
function createNewSequence() {
  const name = `序列 ${sequences.length + 1}`;
  const newSequence = {
    id: Date.now(),
    name: name,
    positions: [],
    createdAt: new Date().toLocaleString(),
  };

  sequences.push(newSequence);
  currentSequenceIndex = sequences.length - 1;
  saveSequences();
  updateSequenceSelect();
  renderPositions();
  showStatus(`已创建序列：${name}`, "completed");
}

/**
 * 删除当前序列
 * @description 删除当前选中的序列
 */
function deleteCurrentSequence() {
  if (currentSequenceIndex === -1) {
    showStatus("请先选择序列", "stopped");
    return;
  }

  showConfirm(
    "删除序列",
    `确定要删除序列 "${sequences[currentSequenceIndex].name}" 吗？`,
    (confirmed) => {
      if (confirmed) {
        sequences.splice(currentSequenceIndex, 1);
        currentSequenceIndex = sequences.length > 0 ? 0 : -1;
        saveSequences();
        updateSequenceSelect();
        renderPositions();
        showStatus("序列已删除", "completed");
      }
    },
  );
}

/**
 * 选择序列
 * @description 切换到指定的序列
 * @param {Event} e - 选择事件
 */
function selectSequence(e) {
  const index = parseInt(e.target.value);
  currentSequenceIndex = index;
  renderPositions();
}

/**
 * 添加位置到序列
 * @description 获取当前鼠标位置并添加到当前序列
 */
async function addPositionToSequence() {
  if (currentSequenceIndex === -1) {
    showStatus("请先选择或创建序列", "stopped");
    return;
  }

  // 窗口模式下需要先选择窗口
  if (currentMainMode === "window") {
    // 窗口模式下序列点击使用的是 selectedWindowSeq
    if (!selectedWindowSeq) {
      showStatus("请先选择窗口", "stopped");
      return;
    }
  }

  try {
    const pos = await invoke("get_cursor_pos");
    const x = pos[0];
    const y = pos[1];

    const position = {
      x: x,
      y: y,
      addedAt: new Date().toLocaleString(),
    };

    sequences[currentSequenceIndex].positions.push(position);
    saveSequences();
    renderPositions();
    updateSequenceSelect();
    showStatus(`已添加位置：(${x}, ${y})`, "completed");
  } catch (error) {
    console.error("添加位置失败:", error);
    showStatus("添加位置失败：" + error, "stopped");
  }
}

/**
 * 渲染位置列表
 * @description 渲染当前序列的位置列表
 */
function renderPositions() {
  const container = document.getElementById("positionsList");
  const countSpan = document.getElementById("positionCount");

  if (
    currentSequenceIndex === -1 ||
    sequences[currentSequenceIndex].positions.length === 0
  ) {
    container.innerHTML =
      '<div class="empty-state">暂无位置，按 Ctrl+Alt+A 添加</div>';
    countSpan.textContent = "0";
    return;
  }

  const positions = sequences[currentSequenceIndex].positions;
  countSpan.textContent = positions.length;

  container.innerHTML = positions
    .map(
      (pos, index) =>
        `<div class="position-item" data-index="${index}">
          <div class="position-index">#${index + 1}</div>
          <div class="position-coords">${pos.x}, ${pos.y}</div>
          <div class="position-actions">
            <button class="btn-up" onclick="event.stopPropagation(); movePosition(${index}, -1)" title="上移">↑</button>
            <button class="btn-down" onclick="event.stopPropagation(); movePosition(${index}, 1)" title="下移">↓</button>
            <button class="btn-delete" onclick="event.stopPropagation(); deletePosition(${index})" title="删除">×</button>
          </div>
        </div>`,
    )
    .join("");
}

/**
 * 移动位置
 * @description 在序列中移动位置顺序
 * @param {number} index - 位置索引
 * @param {number} direction - 移动方向 (-1 上移，1 下移)
 */
function movePosition(index, direction) {
  const positions = sequences[currentSequenceIndex].positions;
  const newIndex = index + direction;

  if (newIndex < 0 || newIndex >= positions.length) {
    return;
  }

  const temp = positions[index];
  positions[index] = positions[newIndex];
  positions[newIndex] = temp;

  saveSequences();
  renderPositions();
}

/**
 * 删除位置
 * @description 从序列中删除指定位置
 * @param {number} index - 位置索引
 */
function deletePosition(index) {
  showConfirm(
    "删除位置",
    `确定要删除第 ${index + 1} 个位置吗？`,
    (confirmed) => {
      if (confirmed) {
        sequences[currentSequenceIndex].positions.splice(index, 1);
        saveSequences();
        renderPositions();
        updateSequenceSelect();
        showStatus("位置已删除", "completed");
      }
    },
  );
}

/**
 * 开始运行
 * @description 开始执行点击任务
 */
async function startRunning() {
  if (isRunning) return;

  const clickDelay = parseInt(document.getElementById("clickDelay").value);
  const repeatCount = parseInt(document.getElementById("repeatCount").value);
  const mouseButton = document.getElementById("mouseButton").value;
  const clickType = document.getElementById("clickType").value;
  const enableTimer = document.getElementById("enableTimer").checked;

  if (clickDelay < 0) {
    showStatus("延迟时间无效", "stopped");
    return;
  }

  if (repeatCount < 1) {
    showStatus("重复次数无效", "stopped");
    return;
  }

  let positions = [];

  // 根据点击类型获取位置
  if (currentClickType === "sequence") {
    if (currentSequenceIndex === -1) {
      showStatus("请先选择序列", "stopped");
      return;
    }

    positions = sequences[currentSequenceIndex].positions;
    if (positions.length === 0) {
      showStatus("序列中没有位置", "stopped");
      return;
    }
  } else {
    // 直接点击
    if (currentMainMode === "mouse") {
      if (capturedPosition.x === 0 && capturedPosition.y === 0) {
        showStatus("请先捕获位置", "stopped");
        return;
      }
      positions = [capturedPosition];
    } else {
      // 窗口模式
      if (!selectedWindow) {
        showStatus("请先选择窗口", "stopped");
        return;
      }
      if (windowClickPosition.x === 0 && windowClickPosition.y === 0) {
        showStatus("请先捕获窗口内坐标", "stopped");
        return;
      }
      positions = [windowClickPosition];
    }
  }

  isRunning = true;
  document.getElementById("startButton").disabled = true;
  document.getElementById("stopButton").disabled = false;

  // 定时功能
  if (enableTimer) {
    const scheduleHour = parseInt(
      document.getElementById("scheduleHour").value,
    );
    const scheduleMinute = parseInt(
      document.getElementById("scheduleMinute").value,
    );
    const scheduleSecond = parseInt(
      document.getElementById("scheduleSecond").value,
    );

    if (
      scheduleHour < 0 ||
      scheduleHour > 23 ||
      scheduleMinute < 0 ||
      scheduleMinute > 59 ||
      scheduleSecond < 0 ||
      scheduleSecond > 59
    ) {
      showStatus("时间参数无效", "stopped");
      resetRunningState();
      return;
    }

    const now = new Date();
    const scheduleTime = new Date();
    scheduleTime.setHours(scheduleHour, scheduleMinute, scheduleSecond, 0);

    if (scheduleTime <= now) {
      scheduleTime.setDate(scheduleTime.getDate() + 1);
    }

    await showCountdown(scheduleTime);
    if (!isRunning) {
      resetRunningState();
      return;
    }
  }

  await executeClicks(positions, clickDelay, repeatCount, mouseButton, clickType);
  resetRunningState();
}

/**
 * 执行点击
 * @description 按顺序执行所有位置点击
 * @param {Array} positions - 位置数组
 * @param {number} delay - 点击延迟 (ms)
 * @param {number} repeatCount - 重复次数
 * @param {string} mouseButton - 鼠标按键 (left/right/middle)
 * @param {string} clickType - 点击类型 (single/double)
 */
async function executeClicks(
  positions,
  delay,
  repeatCount,
  mouseButton,
  clickType,
) {
  const totalClicks =
    positions.length * repeatCount * (clickType === "double" ? 2 : 1);
  let currentClick = 0;

  for (let round = 0; round < repeatCount; round++) {
    if (!isRunning) break;

    for (let i = 0; i < positions.length; i++) {
      if (!isRunning) break;

      const pos = positions[i];
      currentClick++;

      const typeText =
        currentClickType === "sequence"
          ? `${i + 1}/${positions.length}`
          : "直接点击";
      showStatus(
        `执行中：${round + 1}/${repeatCount} 轮，${typeText} (${currentClick}/${totalClicks})`,
        "running",
      );

      try {
        if (currentMainMode === "window") {
          // 使用 SendMessage 发送窗口消息
          // 根据点击类型选择对应的窗口变量
          const windowToUse = currentClickType === "sequence" ? selectedWindowSeq : selectedWindow;
          if (!windowToUse) {
            showStatus("请先选择窗口", "stopped");
            return;
          }
          
          await invoke("send_message_click", {
            position: {
              hwnd: windowToUse.hwnd,
              x: pos.x,
              y: pos.y,
              button: mouseButton,
              click_type: clickType,
            },
          });
        } else {
          // 使用 SendInput 模拟鼠标点击
          await invoke("click_at_position", {
            position: {
              x: pos.x,
              y: pos.y,
              button: mouseButton,
              click_type: clickType,
            },
          });
        }
      } catch (error) {
        console.error("点击失败:", error);
        showStatus("点击失败：" + error, "stopped");
        return;
      }

      if (delay > 0 && clickType !== "double") {
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  if (isRunning) {
    showStatus(`完成 ${totalClicks} 次点击`, "completed");
  }
}

/**
 * 显示倒计时
 * @description 显示等待到定时时间的倒计时
 * @param {Date} targetTime - 目标时间
 */
function showCountdown(targetTime) {
  return new Promise((resolve) => {
    const update = () => {
      if (!isRunning) {
        resolve();
        return;
      }

      const now = new Date();
      const diff = targetTime - now;

      if (diff <= 0) {
        resolve();
        return;
      }

      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);

      const timeStr = `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
      const targetStr = `${String(targetTime.getHours()).padStart(2, "0")}:${String(targetTime.getMinutes()).padStart(2, "0")}:${String(targetTime.getSeconds()).padStart(2, "0")}`;

      showStatus(`等待到 ${targetStr} (剩余 ${timeStr})`, "running");
      scheduleTimer = setTimeout(update, 1000);
    };

    update();
  });
}

/**
 * 停止运行
 * @description 停止当前的点击任务
 */
function stopRunning() {
  if (!isRunning) return;

  if (scheduleTimer) {
    clearTimeout(scheduleTimer);
    scheduleTimer = null;
  }

  showStatus("已停止", "stopped");
  resetRunningState();
}

/**
 * 重置运行状态
 * @description 重置 UI 和运行状态
 */
function resetRunningState() {
  isRunning = false;
  document.getElementById("startButton").disabled = false;
  document.getElementById("stopButton").disabled = true;
}

/**
 * 显示状态信息
 * @description 在状态栏显示消息
 * @param {string} message - 消息内容
 * @param {string} type - 消息类型 (running/stopped/completed)
 */
function showStatus(message, type) {
  const statusElement = document.getElementById("status");
  statusElement.textContent = message;
  statusElement.classList.add("show", type);
}

/**
 * 显示确认弹窗
 * @description 显示确认对话框
 * @param {string} title - 标题
 * @param {string} message - 消息
 * @param {Function} callback - 确认回调
 */
function showConfirm(title, message, callback) {
  document.getElementById("modalTitle").textContent = title;
  document.getElementById("modalMessage").textContent = message;
  document.getElementById("modalInput").style.display = "none";
  document.getElementById("customModal").classList.add("show");

  modalConfirmCallback = callback;
}

/**
 * 关闭弹窗
 * @description 关闭当前弹窗
 */
function closeModal() {
  document.getElementById("customModal").classList.remove("show");
  modalConfirmCallback = null;
}

/**
 * 处理确定按钮
 * @description 弹窗确定按钮点击事件
 */
function handleModalConfirm() {
  if (modalConfirmCallback) {
    modalConfirmCallback(true);
  }
  closeModal();
}

/**
 * 处理取消按钮
 * @description 弹窗取消按钮点击事件
 */
function handleModalCancel() {
  if (modalConfirmCallback) {
    modalConfirmCallback(false);
  }
  closeModal();
}
