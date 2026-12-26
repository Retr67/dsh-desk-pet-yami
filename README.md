# dsh-desk-pet · 金色暗影 Yami 桌宠

DeepSeek Harness（DSH）Web 界面右下角的桌面宠物——**金色暗影 · Golden Darkness（ヤミ）**，出自漫画家**矢吹健太朗**×**长谷见沙贵**的《To Love-Ru》。它会根据当前 Agent 的工作状态自动切换动作/表情，可以用鼠标拖到界面任意位置。

> ## ⚠️ 重要声明
> **本仓库仅供学习与交流，无任何商业盈利目的。**
> - 角色「金色暗影 Yami」及其形象版权归《To Love-Ru》原作者（矢吹健太朗 / 长谷见沙贵）及出版社（集英社）所有；
> - 如涉及侵权，或原作者 / 版权方要求删除，请[提 issue](https://github.com/Retr67/dsh-desk-pet-yami/issues) 或邮件联系，我们会在收到通知后 **立即下架相关内容**。

## 快捷操作

- 单击、轻触或右键打开设置。按 Esc 关闭。键盘聚焦桌宠后可用方向键微调位置。
- 选小、标准或大三档。拖动后自动记住相对位置，窗口缩小时会把桌宠留在可见范围内。
- 遮住输入框时选择「只显示状态条」。点击状态条即可重新展开。打开「空闲 30 秒自动收起」后，任务开始时会自行展开。手动收起优先。
- 选择「回到右下角」恢复初始位置。偏好只保存在当前浏览器的 `dsh.desk-pet.yami.v1` 中。禁用本地存储也能使用本页设置。
- 页面切到后台会暂停查询。连接中断会降低查询频率，恢复后自动更新。插件仅读取当前汇总状态，无需通知、屏幕或文件访问权限。

## ✨ 状态与触发（10 个状态）

| 状态 | 触发时机 |
| --- | --- |
| 😴 `rest` 休息中 | Agent 空闲，且空闲未满 8 秒 |
| 🪑 `sitting` 坐下了 | Agent 连续空闲 **超过 8 秒**，自动坐下 |
| 🧍 `stand` 站起来了 | 从「坐下」恢复活动时，先站起约 0.7 秒再干活 |
| 🤔 `think` 思考中 | 模型正在流式生成 |
| 🛠 `work` 工作中 | 正在执行工具 / Agent 运行中 |
| ⏳ `wait` 等待中 | 有审批请求待处理 |
| ❌ `error` 出错了 | 某一步 / 回合报错（约 3 秒） |
| ✅ `done` 完成了 | 一个回合刚结束（约 2.5 秒） |
| 🐣 `greet` 你好呀 | 插件刚加载（约 2.6 秒） |
| ✋ `drag` 拖动中 | 你用鼠标拖动它 |


## 安装与卸载

使用已有的 DSH、Node.js 与 npm。在此目录运行 `node manage.mjs install web`。Windows 也可运行 `.\install.ps1`，macOS 或 Linux 可运行 `sh install.sh`。默认在本地打包，安装后重启目标 DSH，再刷新网页。请保留 `.dsh-packages`，DSH 可能继续引用其中的文件。

用 `node manage.mjs upgrade web` 升级，用 `node manage.mjs remove web` 卸载。将 `web` 换为你的配置名。若未自动找到 DSH，请通过 `DSH_CLI` 指向本机已安装的命令行入口 `bin.js`。操作前备份目标配置与原安装包。回退可重新安装可信旧包，再按需恢复设置。


## 访问范围

默认从本机的 `localhost`、`127.0.0.1` 或 `[::1]` 访问。升级后请刷新网页，让面板带上新版请求标记。反向代理部署可在本插件条目的 `config.allowedOrigin` 中明确指定唯一 HTTPS 来源，如 `https://dsh.example.invalid`，不带路径或末尾斜杠。代理须保留正确的 Host，并自行负责登录验证。来源校验不能代替 DSH 的身份验证。

## 🧩 结构与实现

```
dsh-desk-pet/
├── dsh/
│   ├── index.js        # host 侧：监听 Agent 事件合成状态 + 提供 HTTP 路由
│   └── client.js       # 浏览器侧：渲染桌宠 + 轮询状态 + 拖动 + 空闲坐下
├── assets/sprites/     # 10 张状态切图（透明 PNG）
├── cordis.patch.yml    # bundle 补丁层
├── package.json        # dsh.bundle / dsh.client 声明
├── LICENSE
└── README.md
```

- Host 侧监听 `agent/status`、`agent/error`、`llm/stream`、`tools/execute`、`approval/request`，按优先级合成状态（wait > error > work（工具）> think > work（任务） > done > rest）。
- 状态通过 `/desk-pet/status`（JSON）暴露，素材通过 `/desk-pet/sprites/*.png` 直出（`Content-Type: image/png`，浏览器私有缓存 1 小时）。
- 浏览器侧为原生 DOM + `fetch`，零依赖、无构建步骤。

运行 `npm test` 可检查十张素材、并行任务、审批与异常恢复。

## 🙏 致谢与原作者溯源

本插件**并非从零开发**，而是社区流传的 DSH 桌面宠物实现的衍生版本，按可追溯的线索如实声明：

- **页面内桌宠流派原创**：本仓库所采用的「住在 DSH Web 界面右下角的桌宠」实现思路，衍生于 [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet)（MIT，DeepSeek Harness 页面内桌宠）。若与你的新作品雷同，血脉在此。
- **本变体（8/10 状态）**：源码来自 **`Zzzzjjhh/dsh-desk-pet`**（私有仓库，作者署名 Zhengjh）。本仓库是在其基础上扩展了 `sitting` / `stand` 两个坐下/站起状态。
- **原始素材**：插件原始素材取自 **`dh-img` 桌宠素材包**；本仓库中的 10 张精灵图，其**透明抠图与清理**由本仓库维护者（Retr67）手工完成。

> 📌 如果 `Zzzzjjhh/dsh-desk-pet` 或 `dh-img` 素材包的原作者看到本仓库，或你知道更上游的原作者，欢迎[提 issue](https://github.com/Retr67/dsh-desk-pet-yami/issues) 告知，我们会补充正式署名并致谢。

**素材隐私说明**　保留原有精灵图、来源署名与 AI 生成标识。图片元数据中可能关联用户的编号已脱敏，图像像素保持不变。

## 📄 许可

- **代码**：MIT License（见 `LICENSE`）
- **角色与素材**：角色形象版权归《To Love-Ru》原作者 / 集英社所有；素材仅限个人学习，非商业用途。任何商业使用与再分发风险由使用者自负。

---
*非营利 · 仅供学习 · 侵权请联系下架*
