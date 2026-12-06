"""Native Transformers interfaces for HF Jev inference."""

from transformers import AutoConfig, AutoModel

from .configuration_jev import JevConfig
from .modeling_jev import JevForAudioDecision

AutoConfig.register(JevConfig.model_type, JevConfig, exist_ok=True)
AutoModel.register(JevConfig, JevForAudioDecision, exist_ok=True)

__all__ = ["JevConfig", "JevForAudioDecision"]
