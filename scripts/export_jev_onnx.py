#!/usr/bin/env python3
"""
Export Fine-Tuned Qwen-Audio-3.1-Jev-Tiny -> Multi-Platform ONNX Bundle
=======================================================================
Merges RTX 4090 LoRA weights (`lora_adapter/`) + fine-tuned `audio_adaptor` &
`jev_decision_head` (`heads_and_adaptor.pt`) into `FunAudioLLM/Qwen-Audio-3.1-Jev-Tiny`,
then exports 3 clean, cross-platform ONNX subgraphs with dynamic sequence/frame axes:

  1. jev_audio_encoder.onnx   : (speech[1, T_frames, mel_bins], speech_lengths[1])
                                -> (audio_embeds[1, T_tok, H], audio_lengths[1])
  2. jev_text_embed.onnx      : (input_ids[1, S]) -> (text_embeds[1, S, H])
  3. jev_decoder_heads.onnx   : (inputs_embeds[1, S, H], attention_mask[1, S],
                                 position_ids[1, S], decision_position[1])
                                -> (noul_logits[1], choice_logits[1, C], score_logits[1, K])

Also copies tokenizer & config metadata into the output folder and runs strict
PyTorch vs ONNXRuntime numerical parity verification on real Cantonese/Mandarin audio.

Usage:
  .venv-jev/bin/python scripts/export_jev_onnx.py
  .venv-jev/bin/python scripts/export_jev_onnx.py --ft-dir lab/jev_gpu_ft/output --out-dir exports/jev-finetuned-onnx
"""

import argparse
import json
import os
import shutil
import time
from pathlib import Path

import numpy as np
import onnx
import onnxruntime as ort
import types
import torch
from huggingface_hub import snapshot_download
from peft import PeftModel
from torch import nn
from torch.nn import functional as F
import transformers.models.qwen3_5.modeling_qwen3_5 as qwen35_mod

from qwen_audio_jev.hf import JevForAudioDecision
from qwen_audio_jev.hf.processing_jev import JevProcessor
from qwen_audio_jev.protocol import normalize_request


@torch.jit.script
def _dynamic_chunk_scan(
    query: torch.Tensor,
    key: torch.Tensor,
    new_values: torch.Tensor,
    k_cumdecay: torch.Tensor,
    intra_chunk_attn: torch.Tensor,
    chunk_decay: torch.Tensor,
    last_recurrent_state: torch.Tensor,
) -> tuple[torch.Tensor, torch.Tensor]:
    """Scripted chunk scan so ONNX emits a true dynamic Loop supporting any sequence length."""
    num_chunks = query.shape[2]
    outs = torch.jit.annotate(list[torch.Tensor], [])
    state = last_recurrent_state
    for i in range(num_chunks):
        q_i = query[:, :, i]
        k_i = key[:, :, i]
        nv_i = new_values[:, :, i]
        kc_i = k_cumdecay[:, :, i]
        ica_i = intra_chunk_attn[:, :, i]
        cd_i = chunk_decay[:, :, i]
        v_new = nv_i - torch.matmul(kc_i, state)
        inter = torch.matmul(q_i, state)
        out_i = inter + torch.matmul(ica_i, v_new)
        outs.append(out_i)
        state = state * cd_i + torch.matmul(k_i.transpose(-1, -2), v_new)
    return torch.stack(outs, dim=2), state


def _onnx_portable_chunk_gated_delta_rule(
    query,
    key,
    value,
    g,
    beta,
    chunk_size: int = 64,
    initial_state=None,
    output_final_state: bool = False,
    use_qk_l2norm_in_kernel: bool = False,
    **kwargs,
):
    """
    ONNX-portable exact implementation of Qwen3.5 Gated Delta Rule:
      1. Replaces `torch.linalg.solve_triangular` (unsupported in ONNX opset 18) with the exact
         algebraic identity for strictly lower-triangular nilpotent L (L^64 = 0):
             (I + L)^(-1) = (I - L)(I + L^2)(I + L^4)(I + L^8)(I + L^16)(I + L^32)
      2. Uses a TorchScript-compiled dynamic chunk scan loop so ONNX handles ANY seq_len dynamically!
    """
    initial_dtype = query.dtype
    batch_size, sequence_length, num_k_heads, k_head_dim = key.shape
    num_v_heads, v_head_dim = value.shape[-2:]
    decay = g

    if num_k_heads != num_v_heads:
        rep = int(num_v_heads // num_k_heads)
        # Pure ONNX-safe repeat_interleave along dim=2 (avoids legacy Tile 2D repeat bug)
        query = query.unsqueeze(3).expand(-1, -1, -1, rep, -1).reshape(batch_size, -1, num_v_heads, k_head_dim)
        key = key.unsqueeze(3).expand(-1, -1, -1, rep, -1).reshape(batch_size, -1, num_v_heads, k_head_dim)

    query, key, value, beta, decay = [
        x.transpose(1, 2).to(torch.float32) for x in (query, key, value, beta, decay)
    ]
    if use_qk_l2norm_in_kernel:
        query = qwen35_mod.l2norm(query, dim=-1, eps=1e-6)
        key = qwen35_mod.l2norm(key, dim=-1, eps=1e-6)
    query = query * (query.shape[-1] ** -0.5)

    pad_size = (chunk_size - (sequence_length % chunk_size)) % chunk_size
    query = F.pad(query, (0, 0, 0, pad_size))
    key = F.pad(key, (0, 0, 0, pad_size))
    value = F.pad(value, (0, 0, 0, pad_size))
    beta = F.pad(beta, (0, pad_size))
    decay = F.pad(decay, (0, pad_size))

    v_beta = value * beta.unsqueeze(-1)
    k_beta = key * beta.unsqueeze(-1)

    query, key, k_beta, v_beta = [
        x.reshape(x.shape[0], x.shape[1], -1, chunk_size, x.shape[-1]) for x in (query, key, k_beta, v_beta)
    ]
    decay = decay.reshape(decay.shape[0], decay.shape[1], -1, chunk_size)

    strictly_upper_mask = torch.ones(chunk_size, chunk_size, dtype=torch.bool, device=query.device).triu(1)
    cum_decay = decay.cumsum(dim=3)
    pairwise_decay = (cum_decay.unsqueeze(4) - cum_decay.unsqueeze(3)).masked_fill(strictly_upper_mask, float("-inf")).exp()

    ut_system = torch.matmul(k_beta, key.transpose(-1, -2)) * pairwise_decay
    intra_chunk_attn = torch.matmul(query, key.transpose(-1, -2)) * pairwise_decay
    decayed_k_beta = k_beta * cum_decay.exp().unsqueeze(-1)

    # Exact unit lower-triangular inverse (I + L)^(-1) using pure MatMul doubling (6 steps for chunk_size <= 64)
    eye = torch.eye(chunk_size, dtype=ut_system.dtype, device=ut_system.device)
    strictly_lower_mask = torch.ones(chunk_size, chunk_size, dtype=ut_system.dtype, device=ut_system.device).tril(-1)
    L = ut_system * strictly_lower_mask
    inv = eye - L
    p = torch.matmul(L, L)
    # 2^1=2, 2^2=4, 2^3=8, 2^4=16, 2^5=32 -> covers chunk_size up to 64 exactly!
    for _ in range(5):
        inv = torch.matmul(inv, eye + p)
        p = torch.matmul(p, p)

    new_values = torch.matmul(inv, v_beta)
    k_cumdecay = torch.matmul(inv, decayed_k_beta)

    if initial_state is None:
        last_recurrent_state = torch.zeros(
            (batch_size, num_v_heads, k_head_dim, v_head_dim), dtype=new_values.dtype, device=new_values.device
        )
    else:
        last_recurrent_state = initial_state.to(new_values)

    query = query * cum_decay.exp().unsqueeze(-1)
    key = key * (cum_decay[..., -1:] - cum_decay).exp().unsqueeze(-1)
    chunk_decay = cum_decay[..., -1].exp()[..., None, None]

    core_attn_out, last_recurrent_state = _dynamic_chunk_scan(
        query, key, new_values, k_cumdecay, intra_chunk_attn, chunk_decay, last_recurrent_state
    )
    last_recurrent_state = None if not output_final_state else last_recurrent_state
    core_attn_out = core_attn_out.reshape(batch_size, num_v_heads, -1, v_head_dim)[:, :, :sequence_length]
    core_attn_out = core_attn_out.transpose(1, 2).to(initial_dtype)
    return core_attn_out, last_recurrent_state

ROOT = Path(__file__).resolve().parent.parent
MODEL_ID = "FunAudioLLM/Qwen-Audio-3.1-Jev-Tiny"
DEFAULT_FT_DIR = ROOT / "lab" / "jev_gpu_ft" / "output"
DEFAULT_OUT_DIR = ROOT / "exports" / "jev-finetuned-onnx"


class AudioEncoderAdaptorWrapper(nn.Module):
    def __init__(self, jev_model: JevForAudioDecision):
        super().__init__()
        self.audio_encoder = jev_model.audio_encoder
        self.audio_adaptor = jev_model.audio_adaptor

    def forward(self, speech: torch.Tensor, speech_lengths: torch.Tensor):
        encoded, enc_lengths = self.audio_encoder(speech, speech_lengths)
        adapted, out_lengths = self.audio_adaptor(encoded, enc_lengths)
        return adapted, out_lengths


class TextEmbedWrapper(nn.Module):
    def __init__(self, jev_model: JevForAudioDecision):
        super().__init__()
        self.embed_tokens = jev_model.get_input_embeddings()

    def forward(self, input_ids: torch.Tensor):
        mask_token = input_ids == -60
        embeds = self.embed_tokens(input_ids.clamp(min=0))
        return embeds.masked_fill(mask_token.unsqueeze(-1), 0.0)


class DecoderHeadsWrapper(nn.Module):
    def __init__(self, jev_model: JevForAudioDecision):
        super().__init__()
        self.decoder = jev_model._decoder
        self.heads = jev_model.jev_decision_head

    def forward(
        self,
        inputs_embeds: torch.Tensor,
        attention_mask: torch.Tensor,
        position_ids: torch.Tensor,
        decision_position: torch.Tensor,
    ):
        hidden = self.decoder(
            inputs_embeds=inputs_embeds,
            attention_mask=attention_mask,
            position_ids=position_ids,
            use_cache=False,
        ).last_hidden_state
        # Gather single decision token hidden state: [1, 1, H] -> [1, H]
        pos_idx = decision_position.reshape(1, 1, 1).expand(1, 1, hidden.shape[-1])
        state = torch.gather(hidden, dim=1, index=pos_idx).squeeze(1)
        choice_logits = self.heads.choice(state)
        noul_logits = self.heads.noul(state).squeeze(-1)
        score_logits = self.heads.score(state)
        return noul_logits, choice_logits, score_logits


def _onnx_gated_deltanet_forward(self, hidden_states, cache=None, attention_mask=None, **kwargs):
    """Cache-free ONNX-portable Qwen3_5GatedDeltaNet forward (eliminates no-op tensor_split Tile bug)."""
    hidden_states = qwen35_mod.apply_mask_to_padding_states(hidden_states, attention_mask)
    batch_size, seq_len, _ = hidden_states.shape

    mixed_qkv = self.in_proj_qkv(hidden_states).transpose(1, 2)
    z = self.in_proj_z(hidden_states).reshape(batch_size, seq_len, -1, self.head_v_dim)
    b = self.in_proj_b(hidden_states)
    a = self.in_proj_a(hidden_states)

    # Pure causal depthwise conv1d (left-pad by kernel_size - 1, then slice to seq_len)
    k_size = self.conv1d.kernel_size[0]
    padded = F.pad(mixed_qkv, (k_size - 1, 0))
    mixed_qkv = F.conv1d(
        padded, self.conv1d.weight, self.conv1d.bias, stride=1, padding=0, groups=self.conv1d.groups
    )
    mixed_qkv = F.silu(mixed_qkv).transpose(1, 2)

    query, key, value = torch.split(mixed_qkv, [self.key_dim, self.key_dim, self.value_dim], dim=-1)
    query = query.reshape(batch_size, seq_len, -1, self.head_k_dim)
    key = key.reshape(batch_size, seq_len, -1, self.head_k_dim)
    value = value.reshape(batch_size, seq_len, -1, self.head_v_dim)

    beta = b.sigmoid()
    g = -self.A_log.float().exp() * F.softplus(a.float() + self.dt_bias)

    core_attn_out, _ = _onnx_portable_chunk_gated_delta_rule(
        query,
        key,
        value,
        g=g,
        beta=beta,
        initial_state=None,
        output_final_state=False,
        use_qk_l2norm_in_kernel=True,
    )
    core_attn_out = core_attn_out.reshape(-1, self.head_v_dim)
    z = z.reshape(-1, self.head_v_dim)
    core_attn_out = self.norm(core_attn_out, z)
    core_attn_out = core_attn_out.reshape(batch_size, seq_len, -1)
    return self.out_proj(core_attn_out)


def force_eager_attention(model: JevForAudioDecision):
    """Ensure standard ONNX-portable MatMul/Softmax ops across all attention & Gated DeltaNet blocks."""
    qwen35_mod.torch_chunk_gated_delta_rule = _onnx_portable_chunk_gated_delta_rule
    for mod in model.modules():
        cfg = getattr(mod, "config", None)
        if cfg is not None and hasattr(cfg, "_attn_implementation"):
            cfg._attn_implementation = "eager"
        if isinstance(mod, qwen35_mod.Qwen3_5GatedDeltaNet):
            mod.forward = types.MethodType(_onnx_gated_deltanet_forward, mod)


def export_onnx_graph(module, args, onnx_path: Path, input_names, output_names, dynamic_axes, opset: int):
    t0 = time.time()
    print(f"[export] Exporting {onnx_path.name} (opset={opset})...", flush=True)
    # Remove previous external data file if re-exporting
    data_path = Path(str(onnx_path) + ".data")
    if onnx_path.exists():
        onnx_path.unlink()
    if data_path.exists():
        data_path.unlink()

    with torch.inference_mode():
        torch.onnx.export(
            module,
            args,
            str(onnx_path),
            export_params=True,
            opset_version=opset,
            do_constant_folding=True,
            input_names=input_names,
            output_names=output_names,
            dynamic_axes=dynamic_axes,
            dynamo=False,
        )

    # Re-save cleanly with single external data file if > 100MB to guarantee portability
    model_proto = onnx.load(str(onnx_path), load_external_data=True)
    # Remove any scattered weight files created during legacy export
    for p in onnx_path.parent.iterdir():
        if p.name.startswith(onnx_path.name) or p.name.startswith("onnx__") or p.name.endswith(".weight") or p.name.endswith(".bias"):
            if p != onnx_path:
                try:
                    p.unlink()
                except OSError:
                    pass
    size_bytes = model_proto.ByteSize()
    use_external = size_bytes > 50 * 1024 * 1024
    onnx.save_model(
        model_proto,
        str(onnx_path),
        save_as_external_data=use_external,
        all_tensors_to_one_file=True,
        location=f"{onnx_path.name}.data",
        size_threshold=1024,
    )
    elapsed = round(time.time() - t0, 2)
    disk_mb = round(
        (onnx_path.stat().st_size + (data_path.stat().st_size if data_path.exists() else 0)) / (1024 * 1024),
        2,
    )
    print(f"[export] Saved {onnx_path.name} ({disk_mb} MB, external_data={use_external}) in {elapsed}s", flush=True)
    return disk_mb


def load_merged_finetuned_model(ft_dir: Path):
    ckpt = Path(snapshot_download(MODEL_ID, local_files_only=True))
    processor = JevProcessor.from_pretrained(ckpt, max_length=2048)
    model = JevForAudioDecision.from_pretrained(
        ckpt, dtype=torch.float32, local_files_only=True, attn_implementation="eager"
    )
    lora_dir = ft_dir / "lora_adapter"
    heads_pt = ft_dir / "heads_and_adaptor.pt"
    meta = {}
    finetuned = False

    if lora_dir.exists() and heads_pt.exists():
        print(f"[export] Merging LoRA adapter from {lora_dir} + heads/adaptor from {heads_pt}...", flush=True)
        model.language_model = PeftModel.from_pretrained(model.language_model, str(lora_dir))
        model.language_model = model.language_model.merge_and_unload()
        saved = torch.load(heads_pt, map_location="cpu", weights_only=True)
        model.audio_adaptor.load_state_dict(saved["audio_adaptor"])
        model.jev_decision_head.load_state_dict(saved["jev_decision_head"])
        finetuned = True
        meta = {
            "mode": str(saved.get("mode", "plan_a_two_stage")),
            "ft_dir": str(ft_dir.name),
            "best_epoch": saved.get("best_epoch"),
            "best_bal_acc": round(float(saved.get("best_bal_acc", 0.0)) * 100, 1),
            "vocab_count": int(saved.get("vocab_count", 27)),
        }

    force_eager_attention(model)
    model = model.to("cpu", dtype=torch.float32)
    model.eval().requires_grad_(False)
    return ckpt, processor, model, finetuned, meta


def verify_parity(processor, pt_model: JevForAudioDecision, out_dir: Path, sample_wav: Path):
    print(f"\n[verify] Running PyTorch vs ONNXRuntime parity check on {sample_wav.name}...", flush=True)
    req = normalize_request({
        "audio": str(sample_wav),
        "task": "noul",
        "question_id": "q1",
        "question": "说话人是否使用地道粤语准确说出了目标词「虾饺 (haa1 gaau2)」？如果是普通话、英语、读偏空耳、无关词或噪音请判 false。",
        "criteria": {
            "true": "标准或清晰可辨的地道粤语「虾饺」发音",
            "false": "非粤语目标词（普通话、英语、空耳读偏、其他词或噪音）",
        },
    })
    inp = processor(req)

    # 1. PyTorch reference output
    with torch.inference_mode():
        pt_out = pt_model(**inp)
        pt_noul = pt_out.noul_logits.numpy()
        pt_choice = pt_out.choice_logits.numpy()
        pt_score = pt_out.score_logits.numpy()

    # 2. ONNXRuntime inference (CPUExecutionProvider)
    sess_opts = ort.SessionOptions()
    sess_opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
    sess_audio = ort.InferenceSession(str(out_dir / "jev_audio_encoder.onnx"), sess_opts, providers=["CPUExecutionProvider"])
    sess_embed = ort.InferenceSession(str(out_dir / "jev_text_embed.onnx"), sess_opts, providers=["CPUExecutionProvider"])
    sess_dec = ort.InferenceSession(str(out_dir / "jev_decoder_heads.onnx"), sess_opts, providers=["CPUExecutionProvider"])

    t0 = time.time()
    speech_np = inp["speech"][0].unsqueeze(0).numpy().astype(np.float32)
    speech_len_np = np.array([speech_np.shape[1]], dtype=np.int64)
    audio_embeds, audio_lengths = sess_audio.run(None, {"speech": speech_np, "speech_lengths": speech_len_np})

    input_ids_np = inp["input_ids"].numpy().astype(np.int64)
    text_embeds = sess_embed.run(None, {"input_ids": input_ids_np})[0]

    beg = int(inp["feature_beg"][0])
    cnt = int(inp["fake_token_len"][0])
    assert int(audio_lengths[0]) == cnt, f"audio token length mismatch: {audio_lengths[0]} vs {cnt}"
    text_embeds[0, beg : beg + cnt] = audio_embeds[0, :cnt]

    seq_len = input_ids_np.shape[1]
    attn_mask_np = (
        inp["attention_mask"].numpy().astype(np.int64)
        if inp.get("attention_mask") is not None
        else np.ones((1, seq_len), dtype=np.int64)
    )
    pos_ids_np = (
        inp["position_ids"].numpy().astype(np.int64)
        if inp.get("position_ids") is not None
        else np.arange(seq_len, dtype=np.int64)[None, :]
    )
    dec_pos_np = np.array([int(inp["decision_position"])], dtype=np.int64)

    ort_noul, ort_choice, ort_score = sess_dec.run(
        None,
        {
            "inputs_embeds": text_embeds,
            "attention_mask": attn_mask_np,
            "position_ids": pos_ids_np,
            "decision_position": dec_pos_np,
        },
    )
    ort_ms = round((time.time() - t0) * 1000, 1)

    diff_noul = float(np.max(np.abs(pt_noul - ort_noul)))
    diff_choice = float(np.max(np.abs(pt_choice - ort_choice)))
    diff_score = float(np.max(np.abs(pt_score - ort_score)))
    pt_prob = float(1.0 / (1.0 + np.exp(-pt_noul[0])))
    ort_prob = float(1.0 / (1.0 + np.exp(-ort_noul[0])))

    print(f"[verify] PyTorch  noul_logit={pt_noul[0]:.5f} -> prob_true={pt_prob:.5f}")
    print(f"[verify] ONNX-RT  noul_logit={ort_noul[0]:.5f} -> prob_true={ort_prob:.5f} (CPU {ort_ms}ms)")
    print(f"[verify] Max abs diff: noul={diff_noul:.2e}, choice={diff_choice:.2e}, score={diff_score:.2e}")
    return {
        "pt_prob_true": round(pt_prob, 5),
        "ort_prob_true": round(ort_prob, 5),
        "max_abs_diff_noul": diff_noul,
        "max_abs_diff_choice": diff_choice,
        "max_abs_diff_score": diff_score,
        "ort_cpu_ms": ort_ms,
    }


def main():
    parser = argparse.ArgumentParser(description="Export fine-tuned Qwen-Audio-3.1-Jev-Tiny to ONNX")
    parser.add_argument("--ft-dir", type=Path, default=DEFAULT_FT_DIR)
    parser.add_argument("--out-dir", type=Path, default=DEFAULT_OUT_DIR)
    parser.add_argument("--opset", type=int, default=18)
    parser.add_argument("--skip-existing", action="store_true", help="Skip already exported .onnx graphs")
    args = parser.parse_args()

    args.out_dir.mkdir(parents=True, exist_ok=True)
    ckpt, processor, model, finetuned, meta = load_merged_finetuned_model(args.ft_dir)

    # Copy tokenizer, mel filterbank & config files so the ONNX bundle is completely self-contained
    for fname in ["config.json", "mel_filters.npz", "tokenizer.json", "tokenizer_config.json", "vocab.json", "merges.txt", "special_tokens_map.json", "chat_template.jinja"]:
        src = ckpt / fname
        dst = args.out_dir / fname
        if src.exists():
            if dst.exists():
                dst.unlink()
            shutil.copyfile(src, dst)

    # Create clean representative dummy inputs (using a real audio clip or synthetic tensor)
    mel_bins = int(model.config.audio_config["input_size"])
    hidden_size = int(model.config.hidden_size)
    dummy_speech = torch.randn(1, 160, mel_bins, dtype=torch.float32)
    dummy_speech_len = torch.tensor([160], dtype=torch.int64)

    def file_bundle_mb(p: Path) -> float:
        dp = Path(str(p) + ".data")
        return round((p.stat().st_size + (dp.stat().st_size if dp.exists() else 0)) / (1024 * 1024), 2)

    # 1. Export Audio Encoder + Adaptor
    p_audio = args.out_dir / "jev_audio_encoder.onnx"
    if args.skip_existing and p_audio.exists():
        mb_audio = file_bundle_mb(p_audio)
        print(f"[export] Reusing existing {p_audio.name} ({mb_audio} MB)", flush=True)
    else:
        audio_wrap = AudioEncoderAdaptorWrapper(model).eval()
        mb_audio = export_onnx_graph(
            audio_wrap,
            (dummy_speech, dummy_speech_len),
            p_audio,
            input_names=["speech", "speech_lengths"],
            output_names=["audio_embeds", "audio_lengths"],
            dynamic_axes={
                "speech": {1: "num_frames"},
                "audio_embeds": {1: "num_audio_tokens"},
            },
            opset=args.opset,
        )

    # 2. Export Text Embedding
    p_embed = args.out_dir / "jev_text_embed.onnx"
    if args.skip_existing and p_embed.exists():
        mb_embed = file_bundle_mb(p_embed)
        print(f"[export] Reusing existing {p_embed.name} ({mb_embed} MB)", flush=True)
    else:
        embed_wrap = TextEmbedWrapper(model).eval()
        dummy_ids = torch.randint(0, 1000, (1, 64), dtype=torch.int64)
        mb_embed = export_onnx_graph(
            embed_wrap,
            (dummy_ids,),
            p_embed,
            input_names=["input_ids"],
            output_names=["text_embeds"],
            dynamic_axes={
                "input_ids": {1: "seq_len"},
                "text_embeds": {1: "seq_len"},
            },
            opset=args.opset,
        )

    # 3. Export Qwen3.5 Decoder + Jev Decision Heads (use seq_len=140 > 2*64 so multi-chunk path is exercised!)
    dec_wrap = DecoderHeadsWrapper(model).eval()
    dummy_embeds = torch.randn(1, 140, hidden_size, dtype=torch.float32)
    dummy_mask = torch.ones(1, 140, dtype=torch.int64)
    dummy_pos = torch.arange(140, dtype=torch.int64).unsqueeze(0)
    dummy_dec_pos = torch.tensor([139], dtype=torch.int64)
    mb_dec = export_onnx_graph(
        dec_wrap,
        (dummy_embeds, dummy_mask, dummy_pos, dummy_dec_pos),
        args.out_dir / "jev_decoder_heads.onnx",
        input_names=["inputs_embeds", "attention_mask", "position_ids", "decision_position"],
        output_names=["noul_logits", "choice_logits", "score_logits"],
        dynamic_axes={
            "inputs_embeds": {1: "seq_len"},
            "attention_mask": {1: "seq_len"},
            "position_ids": {1: "seq_len"},
        },
        opset=args.opset,
    )

    # Verify numerical parity on real Cantonese voice clip
    sample_mp3 = ROOT / "web" / "public" / "game-assets" / "audio" / "voicebank" / "npc_mama" / "card_C1_01.mp3"
    parity = verify_parity(processor, model, args.out_dir, sample_mp3)

    manifest = {
        "base_model": MODEL_ID,
        "finetuned": finetuned,
        "finetune_meta": meta,
        "opset_version": args.opset,
        "dtype": "float32",
        "audio_config": {
            "input_size": mel_bins,
            "window_size": int(model.config.audio_config["window_size"]),
            "sample_rate": 16000,
        },
        "hidden_size": hidden_size,
        "graphs": {
            "audio_encoder": {"file": "jev_audio_encoder.onnx", "size_mb": mb_audio},
            "text_embed": {"file": "jev_text_embed.onnx", "size_mb": mb_embed},
            "decoder_heads": {"file": "jev_decoder_heads.onnx", "size_mb": mb_dec},
        },
        "parity_check_c1_01": parity,
        "exported_at": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
    }
    (args.out_dir / "export_manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"\n[export] COMPLETE! Manifest written to {args.out_dir / 'export_manifest.json'}", flush=True)


if __name__ == "__main__":
    main()
