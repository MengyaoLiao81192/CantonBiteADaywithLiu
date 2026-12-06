# 《揾食广东：刘看山的一天》（Canton Bite: A Day with Liu）

> **2026 知乎黑客松 S3「湾区共创季」参赛作品**
> 一款开罗像素风 × 粤语语音实时交互 × 本地端侧语音 AI（Qwen-Audio-Jev + Breeze-TTS-2）的岭南寻味互动游戏。跟随刘看山从早茶楼、午市菜场到晚间凉茶铺，用真实的广东话与 12 位粤港澳街坊对话、讨价还价、把脉抓药、触发 20 大爆笑空耳名场面。

---

## 核心特色与技术创新

### 1. 三幕全天候岭南烟火沉浸体验 + 隐藏终章
- **第一幕 · 08:00 叹早茶**：6 位粤港澳茶客同台点单（虾饺、叉烧包、艇仔粥、肠粉、马蹄糕、唔该斟茶），支持「叩指礼」敲桌、物体声控变形（十三道褶虾饺 / 三瓣开花叉烧包）与满洲花窗彩蛋。
- **第二幕 · 12:30 行午市**：四档口立体全景地图（明哥肉档 / 海叔海鲜档 / 豆姨豆腐档 / 芳姐蔬菜档），还原广东街市「无论男女喊老板 / 老细」「搭条葱免费送」与「下次再来帮衬」熟客讲价民俗；预算内买齐食材可解锁 5 道广府经典成菜，集齐 5 菜触发隐藏角色「麦霸表哥·阿豪」西关大圆桌满汉宴与广东四大寻味明信片（潮汕 / 中山 / 顺德 / 开平）。
- **第三幕 · 15:30 饮凉茶**：老中医把脉节奏小游戏（弦数脉 / 滑数脉 / 浮数脉）、9 味岭南草药砂锅现熬与声控猛火彩蛋；通关后进入复古 90s 霓虹 KTV 终章，伴随公版广东名曲《步步高 × 彩云追月 × 月光光》摇滚改编版与 Web Audio 实时音高跟唱。

### 2. 本地 `Qwen-Audio-3.1-Jev-Tiny` 单字独立空耳音频决策引擎
- 在 [scripts/jev_mishear_server.py](scripts/jev_mishear_server.py) 与 [jev/](jev/) 中完整实装了基于 `FunAudioLLM/Qwen-Audio-3.1-Jev-Tiny` 的本地推理服务（原生适配 Apple Silicon MPS `bfloat16` 与 CPU，~2.8s 启动）：
  - **20 组单字完全独立候选集（`WORD_JEV_GROUPS`）**：每个目标词仅在自身「正确粤语读音 + 当前词专属空耳变体 + 无关/无声」的 $n$ 项独立组内打分，彻底杜绝跨词串台。
  - **严格 `0.7 / n` 概率门控**：仅当当前词专属空耳变体概率严格超过 `0.7 / n`（且非高置信度正确发音）时触发该词对应的 16:9 像素空耳名场面 CG，低置信度绝不强行分配。
- 详见 [jev/README.md](jev/README.md)。

### 3. 本地 `Breeze-TTS-2` 角色分声部粤语语音库
- 通过 [scripts/build_voicebank_breeze.py](scripts/build_voicebank_breeze.py) 与 12 位粤港澳 NPC 专属声学锚点合成 **262 条地道粤语人声台词**，涵盖早茶点单、街市叫卖、把脉问诊、图鉴语录与全部 20 套空耳名场面配音。

### 4. 完整收集系统与知乎文化共创
- **风味图鉴（42 张词卡）**：含粤语读音、粤拼、480×270 港片字幕短片与实拍视频搜索途径；
- **独立「知乎锦囊精选」（12 篇）**：涵盖早茶礼俗、街市粤语、岭南本草、湾区风物 4 大主题站内深度阅读，文末提供「上知乎拓展」；
- **20 套爆笑空耳 CG + 15 项 100% 可达成隐藏成就**（成就与空耳彻底解耦具体场景，仅按数量计数）；
- **刘看山换装商店**：10 套广府主题服装 × 10 顶帽子 × 全 6 姿态 = 126 张 384×384 像素锁合贴合立绘，全关卡实时同步换装；
- **全三关三语自适应**：支持 `简中 / English / 中英双语` 一键切换（含全部三关「偷瞄小抄」）。

---

## 快速启动

### 1. 安装依赖并启动游戏（Node.js >= 18）

```bash
# 安装后端与前端依赖
npm install
npm --prefix web install

# 构建前端静态资源
npm run build:web

# 启动游戏服务（默认 http://127.0.0.1:3001）
npm start
```

打开浏览器访问 `http://127.0.0.1:3001` 即可开玩（无需任何第三方 API Key 即可完整离线游玩）。

### 2. （可选）启动本地 Qwen-Audio-3.1-Jev-Tiny 音频空耳分类服务

需 Python >= 3.10 与 `ffmpeg`：

```bash
# 一键安装 .venv-jev、vendored Qwen-Audio-Jev 运行时并下载 Tiny 模型权重
npm run setup:jev

# 启动本地 Jev 推理服务（默认监听 http://127.0.0.1:3002）
npm run start:jev
```

### 3. 运行后端单元测试

```bash
npm run test:server
```

---

## 目录结构

```text
.
├── server/                 # 无状态 Node.js Express 后端（粤语评测、Jev 接入、知乎热榜/锦囊、12 项单测）
│   ├── lib/                # cantoneseJudge.js / mishearRules.js / jevClassifier.js / zhihuClient.js
│   ├── routes/             # voice.js / chapters.js / zhihu.js / health.js
│   └── tests/              # api.test.js (12/12 PASS)
├── web/                    # React + TypeScript + Vite 开罗像素风前端
│   ├── src/                # 三大关卡组件、图鉴/商店/成就/画廊页、语音录音与空耳匹配器
│   └── public/game-assets/ # 像素立绘、126 张换装贴合图、20 张空耳 CG、15 张成就 CG、262 条粤语语音与短片
├── jev/                    # 本地 Qwen-Audio-3.1-Jev-Tiny 运行时源码（Apache-2.0）、依赖与一键部署脚本
├── scripts/                # Jev 推理服务 (jev_mishear_server.py)、Breeze-TTS-2 语音合成与质检脚本
├── data/                   # chapters.json（3 幕剧情、42 词卡、12 NPC、15 隐藏成就）
├── docs/                   # 完整策划案、实现清单、音画规格、技术契约与 QA Bug 验收追踪表
├── research/               # 黑客松游戏与感官交互获奖案例库
└── .env.example            # 可选环境变量配置模板
```

---

## 开源与合规说明

- 所有游戏内置音频（含 KTV 终章《步步高》《彩云追月》《月光光》公版百年广东名曲摇滚改编）均为原创或公版零版权风险资产；
- `jev/Qwen-Audio-Jev/` 遵循上游 Apache-2.0 协议并完整保留 `LICENSE` 与 `THIRD_PARTY_NOTICES.md`。
