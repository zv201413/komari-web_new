# Web 终端复制

Komari 节点终端使用 xterm；OpenCode 等全屏程序启用鼠标跟踪后，普通拖动由远端程序处理。

## 操作

- Linux / Windows：按住 **Shift**，用鼠标左键拖选需要的文字，再松开 Shift。
- macOS：按住 **Option** 拖选；xterm 的默认选择修饰键与 Linux 不同。
- 选中后点击终端上方的 **复制选区** 按钮，或直接右键复制；macOS 也可用 **Command＋C**。
- **Ctrl＋Shift＋C** 是 Chrome 等浏览器的开发者工具快捷键，不用作终端复制快捷键。
- **Ctrl＋C** 保留终端中断功能。
- **Ctrl＋右键** 或 **Shift＋右键** 保留浏览器菜单，可用于原生复制、粘贴。
- 未选中文字且远端程序没有启用鼠标跟踪时，普通右键从剪贴板粘贴。
  全屏程序启用鼠标跟踪时，未选中的右键保留给程序和浏览器，不自动粘贴。

优先通过浏览器 Clipboard API 复制；HTTPS 或 localhost 以外的站点可能没有该接口，
此时尝试原生复制回退。浏览器仍拒绝时显示错误提示并保留选区。
右键粘贴使用 xterm 的 paste 接口，以保留程序启用的 bracketed paste 模式。

## 修复与更新

终端选区由 xterm 绘制，不能用 `window.getSelection()` 判断。
[`src/pages/terminal/index.tsx`](../src/pages/terminal/index.tsx) 使用 `term.hasSelection()` /
`term.getSelection()`；右键监听只绑定终端元素，复制也可在连接断开后进行。
有选区时提前阻止右键向远端发送鼠标报告，避免 `contextmenu` 触发前选区被清空。
按钮和右键共用选区复制逻辑；按钮按下不会清除终端选区，也不会向 PTY 发送字符。

此改动属于 Komari 节点终端前端；Docker 中单独启动的 ttyd 使用自己的网页，不受此改动影响。
本地修改后需要重新构建默认前端，并更新嵌入它的 Komari 服务端或 Docker 镜像，
然后刷新浏览器，才会在已部署站点生效。
