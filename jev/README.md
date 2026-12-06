# Qwen-Audio-3.1-Jev-Tiny 单字独立音频空耳决策服务

本目录包含《揾食广东：刘看山的一天》接入的本地 **Qwen-Audio-3.1-Jev-Tiny** 音频决策运行时与一键部署脚本，服务主入口位于 [scripts/jev_mishear_server.py](../scripts/jev_mishear_server.py)。

## 核心设计（单字独立空耳组 + 严格 `0.7 / n` 阈值）

1. **单字完全独立（零跨词共享）**：
   - 20 个带有空耳名场面的粤语目标词（`C1_01`–`C1_08`、`C2_01`–`C2_05`、`C3_01`–`C3_06`、`C3_08`）各自拥有完全独立的 `WORD_JEV_GROUPS[card_id]` 候选集，绝不共享或串台。
   - 每个词的独立决策组包含 $n$ 个选项：`correct`（地道目标词读音）+ 仅属于该词的 `mishear_*` 谐音变体 + `other`（无关语音或无声）。
2. **严格 `0.7 / n` 概率门控**：
   - 仅当当前词未被高置信度判为正确（`correct_prob < 0.70`）且当前词专属空耳变体概率 **严格大于 `0.7 / n`** 时，才触发该词对应的空耳名场面 CG；不达标绝不强行分配。
3. **本地 Apple Silicon MPS / CPU 原生运行**：
   - 直接以 `JevForAudioDecision.from_pretrained(..., dtype=torch.bfloat16, attn_implementation="sdpa").to("mps")` 加载 `FunAudioLLM/Qwen-Audio-3.1-Jev-Tiny`，无需 CUDA 即可在 MacBook 上 ~2.8s 启动并实时推理。

## 快速安装与启动

需提前安装 `python3`（>= 3.10）与 `ffmpeg`：

```bash
# 1. 一键创建 .venv-jev、安装 vendored Qwen-Audio-Jev 运行时并拉取 Tiny 权重
npm run setup:jev

# 2. 启动常驻推理服务（默认监听 http://127.0.0.1:3002）
npm run start:jev

# 3. 健康检查
curl http://127.0.0.1:3002/health
```

> 说明：`jev/Qwen-Audio-Jev/` 保留了上游 [QwenAudio/Qwen-Audio-Jev](https://github.com/QwenAudio/Qwen-Audio-Jev) 运行时源码与原始 `LICENSE` / `THIRD_PARTY_NOTICES.md`；大模型权重文件（~1.76 GB）不提交至 Git 仓库，由 `setup_jev.sh` 从 HuggingFace 自动拉取缓存。
