# komari-web_new

**当前版本：v1.5.0**。与服务端、探针正式版本保持一致。

> **Komari 生态**: [`komari_new`](https://github.com/zv201413/komari_new) (服务端) · [`komari-agent_new`](https://github.com/zv201413/komari-agent_new) (探针) · [`Komari_ttyd`](https://github.com/zv201413/Komari_ttyd) (Docker) · **`komari-web_new`** (本仓库, 前端 UI 源码, 编译进 server 后无需单独使用)

参与翻译Komari？
- 直接提PR

We use AI to assist with translations. If you find any issues, please let us know!

How to contribute to Komari translations?
- Directly PR

## 开发环境配置

> 我不是计科专业的，代码质量可能达不到平均水平，React是边学边写的，在此之前我从未接触过前端开发，请多包涵。

### 前置 Nodejs

如果未安装，请访问 [Node.js 官网](https://nodejs.org/) 下载并安装。版本建议为 22 及以上。

### 安装依赖

```bash
npm install
```

> 所有指令均在项目根目录下执行

### 修改API地址

1. 复制 `.env.example` 文件并重命名为 `.env.development`。

2. 修改 `.env.development` 文件中的 `VITE_API_TARGET` 为你的开发环境地址。

### 启动开发服务器

```bash
npm run dev
```

### 构建

```bash
npm run build
```

## 主题相关

终端 2FA 的自定义分钟／小时信任时间与留空每次验证规则见
[终端验证](./docs/terminal-auth.md)。

OpenCode 等全屏程序的文字选择、复制快捷键与右键行为见
[Web 终端复制](./docs/terminal-copy.md)。

保存、确认和确定操作的回车行为及组件接入约定见
[回车保存与确认](./docs/keyboard-submit.md)。

如果你需要基于本项目进行二次开发，可以参考以下步骤：

1. 完成开发环境配置

> 如果你是在 Linux 系统下开发，可以直接运行脚本 `build-theme.sh` 快速生成主题包。

2. 修改 `komari-theme.json` 中的相关配置，具体可参考 [主题配置文件 | Komari](https://komari-document.pages.dev/dev/theme.html#%E4%B8%BB%E9%A2%98%E9%85%8D%E7%BD%AE%E6%96%87%E4%BB%B6)

   `configuration` 会根据 `type` 复用 `data` 字段：

   - `managed`: `data` 为配置项数组，后台会生成主题设置表单。
   - `raw`: `data` 为 HTML 字符串，后台会在主内容区域渲染该 HTML。
   - `redirect`: `data` 为站内相对路径，以实际部署的站点根目录（如 `VITE_BASE_URL`）为基准；例如根目录为 `/` 时 `settings` 或 `../settings` 会导航到 `/settings`，根目录为 `/abc/` 时会导航到 `/abc/settings`。

3. 发挥你的想象和创造力，设计并实现你独特的主题风格！

4. 构建主题

   ```bash
   npm run build
   ```

5. 生成的主题文件位于 `dist` 目录下，创建一个新的文件夹 `my-theme`（名称自定），将 `dist` 目录下复制到 `my-theme` 文件夹中。

6. 将 `komari-theme.json` 文件复制到 `my-theme` 文件夹中。

7. 将 `my-theme` 文件夹打包为 ZIP 文件。

8. 在 Komari 的主题管理页面上传并应用你的自定义主题。

## DNS64/NAT64 and connection source

Agent installation commands enable the third-party nat64.net DNS64 fallback by default.
They generate `--fallback-dns`: system DNS and direct connections are tried first,
then DNS64 is used only after lookup or connection failure. Update the agent to use this behavior;
older generated `--custom-dns 2a00:1098:2c::1` commands are compatible with the new agent.
Uncheck it beside the generated command to disable it. Node admin views show reported IPs
and the verified connection source separately; unlisted relay exits cannot grant node login IP trust.
The backend must be updated together with the frontend. See [IP trust policy](https://github.com/zv201413/komari_new/blob/main/docs/node-ip-trust.md).
