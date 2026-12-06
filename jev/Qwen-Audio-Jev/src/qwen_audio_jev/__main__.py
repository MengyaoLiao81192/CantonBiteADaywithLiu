"""Allow ``python -m qwen_audio_jev`` alongside the console command."""

from .cli import main

raise SystemExit(main())
