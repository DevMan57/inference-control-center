# Inference Control Center

Local inference server control center for TensorRT-LLM, vLLM, and SGLang on Windows 11.

## What It Does

- Search Hugging Face and inspect model metadata
- Get honest engine recommendations (TensorRT-LLM / vLLM / SGLang) with explanations
- Create and manage launch profiles per model
- Launch, stop, restart, unload engine servers via Docker
- View live logs and server status
- Test endpoints directly (chat, raw JSON, model list, health)
- Export working endpoints to OpenCode provider config
- Optional advisor panel for engine recommendation analysis

## Requirements

- Windows 11 x64
- NVIDIA GPU (RTX series recommended; RTX 5090 32GB optimal)
- [Docker Desktop for Windows](https://www.docker.com/products/docker-desktop) with WSL2 backend
- [NVIDIA Container Toolkit](https://docs.nvidia.com/datacenter/cloud-native/container-toolkit/install-guide.html) for Docker GPU support
- Node.js 20+ (dev only)

## Dev Setup

```bash
cd D:\Projects\Inference-Control-Center
npm install
npm run dev
```

The app opens in dev mode with DevTools in a detached window.

## Build & Package

```bash
npm run package:win
```

Output: `dist-app/` containing the NSIS installer and unpacked app.

The installer is at: `dist-app/Inference-Control-Center-0.1.0-setup.exe`

## Launcher

After installation, the app launches via:
- Start Menu → Inference Control Center
- Desktop shortcut (optional during install)
- Direct: `%ProgramFiles%\Inference Control Center\InferenceControlCenter.exe`

## App Data Locations

| Location | Contents |
|---|---|
| `%APPDATA%\Inference Control Center\data.json` | Profiles, settings, HF cache (6h TTL) |
| `%APPDATA%\Inference Control Center\logs\` | Saved log files |
| `%LOCALAPPDATA%\Inference Control Center\` | Electron cache |

## Directory Structure

```
src/main/           Electron main process — IPC, services, engines
src/preload/        Electron preload — contextBridge typed API
src/renderer/       React SPA — UI components, stores, styles
src/shared/         Shared TypeScript types and IPC channel definitions
build/              Icon generation script (gen-icon.mjs)
resources/          App static assets (icon generated at build time)
docs/               Setup and packaging guides
```

## Engine Notes

### vLLM
Broadest model compatibility. Recommended default for most HF models.
Docker image: `vllm/vllm-openai:latest`

### TensorRT-LLM
Best throughput on NVIDIA hardware. Requires a separate engine build step.
Docker image: `nvcr.io/nvidia/tritonserver:24.01-trtllm-python-py3`

### SGLang
Best for structured output, constrained generation, and multimodal models.
Docker image: `lmsysorg/sglang:latest`

## OpenCode Integration

The **OpenCode** tab (right panel) handles two things:

- **Export** — generates an OpenCode provider config snippet for the running endpoint. Writes directly to your OpenCode config file, merging with existing providers (not overwriting).
- **Advisor** — analyzes a HF model and recommends the best engine with confidence ratings. Hit **Apply to Profile** to set the engine without leaving the panel.

Set your OpenCode config path in Settings and it pre-fills automatically.

## License

MIT — see [LICENSE](LICENSE)
