# 06 · 《揾食广东：刘看山的一天》并行 Agent 分工与任务分发手册

> **分工铁律**：每个 Agent 只改自己独占目录下的文件，全部通过 `05_技术架构与数据契约.md` 对接；**Day 1–Day 2 上午先拼出 0→1 逻辑能玩的成品，Day 2 下午–Day 4 再往里加素材、微玩法、隐藏成就和 AiWorks 公网部署（1→100）。**

---

## 1. 六大解耦角色与文件边界（适配前端 + 轻 Node 后端上 AiWorks）

| 角色代号 | 负责什么 | 独占可修改文件（禁止越界） |
| :--- | :--- | :--- |
| **Agent-A · 策划与文案** | 维护 3 章剧情/引言、持续补充隐藏成就创意（`04 §5`）、随改动同步 `02` 清单 | `docs/game/01_*`, `02_*`, `04_*` |
| **Agent-B · 知乎卡片与桥接** | 产出 15 张词汇卡与 8 个隐藏成就离线 JSON（含真实知乎链接与 `bridge_jump_url`）、写 Node 后端 `/api/game/chapters` 与 `/api/game/zhihu-hint`（1.5 秒保底） | `game/server/routes/zhihu.js`, `game/data/chapters.json`, `game/server/tests/zhihu.test.js` |
| **Agent-C · 粤语语音与 Node 服务** | 搭建轻 Node 后端入口（适配知乎 AiWorks 无库部署）与 `POST /api/game/evaluate-voice`（先做 `mock_tier`，再接严格粤语裁判模型） | `game/server/index.js`, `game/server/routes/voice.js`, `game/server/tests/voice.test.js` |
| **Agent-D · 像素前端引擎** | 基于 React + TS + `480×270` 像素舞台做全部界面：`player_id` 本地存档、一般玩家/开发者身份切换、可跳过引言、图鉴（按身份控制权限+跳知乎+跳 Bridge）、隐藏成就浮窗、三章主循环与微玩法 | `game/web/src/**`, `game/web/index.html`（及原 `app/web` 首页 10 行读取 `?from=game&card=` 钩子） |
| **Agent-E1 · 场景与分镜生成官** | 以 `concept-art/01`、`03` 为主视觉锚点，调用绘图能力生成 3 张独立 `16:9` 纯场景底图（早茶/午市/凉茶，中下前景留白）+ 3 格引言分镜图 | `game/web/public/game-assets/sprites/bg/**` |
| **Agent-E2 · 角色与小部件生成官** | 以 `concept-art/02` 为锚点，专门批量生成并切分刘看山 6 态透明底精灵、3 位 NPC、15 个 `32×32` 食物/药材道具、以及紫烟/火焰/金光/小葱/奖杯等像素小部件 | `game/web/public/game-assets/sprites/liu/**`, `npc/**`, `items/**`, `fx/**` |
| **Agent-E3 · 像素 UI 与音频生成官** | 以 `concept-art/04` 为锚点产出像素按钮/卡片边框套件，并生成 15 条标准粤语示范音、核心交互 SFX 与轻循环 BGM | `game/web/public/game-assets/ui/**`, `game/web/public/game-assets/audio/**` |
| **Agent-F · 联调、部署与验收** | Day 2 中午验收 0→1 成品、Day 3 协助部署到知乎 AiWorks（HTTPS）验证公网麦克风、Day 4 全流程测试（玩家/开发者双身份+隐藏成就）并录 90 秒演示视频 | `game/tests/e2e/*`, 勾选 `docs/game/02_*` |

*(注：若最终仍希望放进现有 `app/web` 与 `app/server` 同仓统一打包，只需把 `game/web` 映射到 `app/web/src/game`，保持各自独占目录互不踩踏即可。)*

---

## 2. 三个合流节点（3.5 天节奏）

1. **节点 1（Day 1 晚）**：`Agent-B`、`Agent-C` 交出轻 Node 后端（含 `mock_tier` 与 15 张卡 JSON）；`Agent-D` 交出可点通所有页面的灰盒前端（含 `player_id` 与身份切换）。
2. **节点 2（Day 2 中午 · 0→1 成品达成）**：引言（可跳过）+ 一般玩家渐进解锁（玩过即开下一关）+ 开发者全开 + 图鉴权限控制与跳 `Zhihu Bridge` + 三章基础语音流程联调跑通。
3. **节点 3（Day 3 晚 · 1→100 完整版 + AiWorks 上线）**：换上正式像素图与音频，装完叩指礼 / 砍价条 / 音量控火 3 个微玩法、8 个隐藏成就浮窗、知乎直答锦囊，并打通 AiWorks HTTPS 公网访问。Day 4 上午只修 Bug 与录视频。

---

## 3. 可直接复制给各 Agent 的派发指令

### 派发给 `Agent-B · 知乎卡片与桥接`
```text
你是《揾食广东：刘看山的一天》的「知乎卡片与桥接工程师（Agent-B）」。
请先阅读：
- /Users/viola/zhihu-bridge/docs/game/04_总文案库与知乎双语卡片表.md
- /Users/viola/zhihu-bridge/docs/game/05_技术架构与数据契约.md

任务顺序（先 0→1，再 1→100）：
1. [Day 1 · 0→1] 按 05 文档 §4.1 输出完整 3 章 15 张双语词汇卡与 8 个隐藏成就的离线 JSON（game/data/chapters.json），每张卡必须含 zhihu_links、bridge_jump_url 和 bridge_seed_text，并实现 GET /api/game/chapters。
2. [Day 2–3 · 1→100] 实现 POST /api/game/zhihu-hint：优先调用知乎搜索/直答，1.5 秒超时或未开 live 开关时平滑回退本地双语提示，绝不报错。
3. 编写自动化测试验证接口字段完整与降级可用。
```

### 派发给 `Agent-C · 粤语语音与 Node 服务`
```text
你是《揾食广东：刘看山的一天》的「粤语语音与 Node 后端工程师（Agent-C）」。
请先阅读：
- /Users/viola/zhihu-bridge/docs/game/01_玩家视角游戏策划与界面跳转.md (§4)
- /Users/viola/zhihu-bridge/docs/game/04_总文案库与知乎双语卡片表.md (§4)
- /Users/viola/zhihu-bridge/docs/game/05_技术架构与数据契约.md (§1, §3, §4.2)

任务顺序（先 0→1，再 1→100）：
1. [Day 1 · 0→1] 搭建轻量 Node.js 后端（无数据库写入，适配知乎 AiWorks 部署），挂载 /api/game/chapters、/api/game/evaluate-voice、/api/game/zhihu-hint，读取并日志记录 X-Player-Id；先跑通 mock_tier (1/2/3) 确定性返回。
2. [Day 1 晚–Day 2 · 0→1] 接入支持粤语的语音判定模型，用严格裁判 Prompt 区分普通话与粤语声调（普通话或明显跑调稳定判 T3 <50 并输出爆笑空耳梗）。
3. 确保无硬编码密钥，全部从环境变量读取，并附测试。
```

### 派发给 `Agent-D · 像素前端引擎`
```text
你是《揾食广东：刘看山的一天》的「像素前端工程师（Agent-D）」。
请先阅读 docs/game/ 下的 01、02、03、04、05 全部文档。

任务顺序（严格先 0→1，再 1→100）：
1. [Day 1 – Day 2 上午 · 0→1] 用像素占位块先把完整逻辑跑成可玩成品：
   - 独立 player_id 分配（LIU-XXXX）与 localStorage 持久化（刷新不丢档）；
   - 设置内「一般玩家 / 开发者」身份切换 + 麦克风自检条 + 备用按钮模式；
   - 开场引言《刘看山吃在广东》（两种身份均可跳过）；
   - 一般玩家渐进解锁关卡（只要玩过即可选重玩或下一关，不强求赢），开发者三关全开；
   - 文化图鉴（一般玩家仅开放见过并学习到的卡片，开发者 15 张全开；卡片支持跳知乎外链与一键跳 Zhihu Bridge）；
   - 三章统一语音主循环与结算。
2. [Day 2 下午 – Day 3 · 1→100] 热替换正式像素素材与音频，补上：
   - 隐藏成就引擎（初代 8 个，配置驱动易扩展）与右上角像素解锁浮窗；
   - 第1章叩指礼敲两下、第2章先夸后砍心情条与跳价、第3章音量控火条、翻车4秒救场与偷看猫纸弹窗。
```

### 派发给 `Agent-E1 · 场景与三光线生成官`
```text
你是《揾食广东：刘看山的一天》的「场景与三光线生成官（Agent-E1）」。
请先阅读 docs/game/03_像素美术与音画规格书.md §2，以 concept-art/01 和 03 为开罗像素风格锚点。
任务：
1. 生成近第一人称视角的「早上早茶近景（bg_ch1.jpg）」与「中午午市多商贩长卷（猪肉档+无标价菜档）」。
2. 基于已生成的凉茶铺午后底图，补齐「17:15 夕阳金橘（bg_ch3_sunset.jpg）」与「18:30 日落晚霞暖灯（bg_ch3_dusk.jpg）」两套光线视图，以及安可结尾饭桌图。
```

### 派发给 `Agent-E2 · NPC半身像与可变形小部件生成官`
```text
你是《揾食广东：刘看山的一天》的「NPC半身像与小部件生成官（Agent-E2）」。
请先阅读 docs/game/03_像素美术与音画规格书.md §3 与 04 文档 §6 人物图鉴。
任务：
1. 生成 6 位粤港澳特色 NPC 的开罗像素半身像（3×2 纯白底切透明 PNG）：西关阿妈、凉茶阿爷、穿经典蓝白深圳校服的高中生阿杰、老茶客炳叔、街市芳姐、烧腊明哥。
2. 生成可变形物体小部件（白面团、长眼方砖怪饺、开花叉烧包、压扁价签、充气巨红价签、巨无霸大葱、长眼紫烟怪兽）。
```

### 派发给 `Agent-E3 · 零Emoji像素Icon与8-bit音频官`
```text
你是《揾食广东：刘看山的一天》的「零Emoji像素Icon与音频官（Agent-E3）」。
请先阅读 docs/game/03_像素美术与音画规格书.md §1 与 §4。
任务：
1. 生成 4×4 纯白底 16 个开罗像素 UI Icon 图标表（播放、图鉴、奖杯、齿轮、麦克风、喇叭、便签纸、闹钟、钱袋、火苗、红心、人物、知乎徽章、拱桥、锁头、音符）并切透明 PNG，彻底替换掉前端全部 Emoji。
2. 用香港粤语语音预录客人点单、过半催促、要走挽留及 NPC 思考过渡词（“等我谂谂先…”）音频；并在前端实现柔和可爱的 8-bit 失真复古粤语风 Web Audio BGM。
```

### 派发给 `Agent-F · 联调、部署与验收`
```text
你是《揾食广东：刘看山的一天》的「联调、部署与质检官（Agent-F）」。
请先阅读 docs/game/00_README_文档体系与开发排期.md、02_游戏实现清单 与 05_技术架构与数据契约。
任务：
1. Day 2 中午验收 0→1 逻辑成品（验证一般玩家渐进解锁、图鉴收录规则、开发者全解锁、刷新留档、跳 Zhihu Bridge）。
2. Day 3 晚协助把「前端 + 轻 Node 后端」部署到知乎 AiWorks（HTTPS），实测公网麦克风可用、无密钥泄露。
3. Day 4 上午做最终双身份验收（真麦 + 备用按钮模式 + 隐藏成就触发）并录制 90 秒一镜到底演示视频。
```
