# Setup Guide — Inference Control Center

## Prerequisites

### 1. Docker Desktop + NVIDIA Runtime

Install Docker Desktop for Windows (WSL2 backend recommended):
https://www.docker.com/products/docker-desktop

Install NVIDIA Container Toolkit via WSL2:
```bash
# In WSL2 terminal
curl -fsSL https://nvidia.github.io/libnvidia-container/gpgkey | sudo gpg --dearmor -o /usr/share/keyrings/nvidia-container-toolkit-keyring.gpg
curl -s -L https://nvidia.github.io/libnvidia-container/stable/deb/nvidia-container-toolkit.list | \
  sed 's#deb https://#deb [signed-by=/usr/share/keyrings/nvidia-container-toolkit-keyring.gpg] https://#g' | \
  sudo tee /etc/apt/sources.list.d/nvidia-container-toolkit.list
sudo apt-get update && sudo apt-get install -y nvidia-container-toolkit
sudo nvidia-ctk runtime configure --runtime=docker
sudo systemctl restart docker
```

Verify Docker GPU access:
```bash
docker run --rm --gpus all nvidia/cuda:12.0.0-base-ubuntu22.04 nvidia-smi
```

### 2. Node.js (development only)

Install Node.js 20+ from https://nodejs.org/

### 3. Build Tools (for better-sqlite3 native module)

Install Visual Studio Build Tools 2022:
https://visualstudio.microsoft.com/downloads/#build-tools-for-visual-studio-2022

Or via winget:
```
winget install Microsoft.VisualStudio.2022.BuildTools
```

Select "Desktop development with C++" workload.

## Dev Install

```bash
cd D:\Projects\Inference-Control-Center
npm install
npm run dev
```

If `better-sqlite3` fails to build:
```bash
npm install --ignore-scripts
npx electron-rebuild -f -w better-sqlite3
```

## Pulling Engine Images

Before first use, pull the engine Docker images:

```bash
# vLLM
docker pull vllm/vllm-openai:latest

# SGLang
docker pull lmsysorg/sglang:latest

# TensorRT-LLM (Triton server — large image ~20GB)
docker pull nvcr.io/nvidia/tritonserver:24.01-trtllm-python-py3
```

The app will also trigger pulls on first launch if images are not present.

## TensorRT-LLM Engine Build

TensorRT-LLM requires building engine files before serving. This is a separate workflow
that the app helps you understand but does not automate (it's model-specific).

Basic workflow:
1. Pull the TRT-LLM build image
2. Convert HF model weights to TRT-LLM format
3. Build the engine with desired quantization (FP16, FP8, NVFP4)
4. Point the profile's local model path to the built engine directory

See TensorRT-LLM documentation: https://github.com/NVIDIA/TensorRT-LLM

### NVFP4 on RTX 5090

RTX 5090 (Blackwell/Ada) supports NVFP4 quantization. Requirements:
- TensorRT-LLM ≥ 0.8 with FP4 kernel support
- Model family must have NVFP4 conversion support (Llama 3, Qwen 2 are good candidates)
- Select "NVFP4" in the TRT-LLM profile tab and check the compatibility assessment

## Hugging Face Token

For gated models (Llama 3, Gemma, etc.):
1. Go to Settings in the app
2. Enter your HF token (https://huggingface.co/settings/tokens)
3. The token is stored in the local SQLite database (not synced anywhere)

## OpenCode Integration

After launching a model server:
1. Go to the OpenCode tab in the right panel
2. Click "Generate Config Snippet"
3. Copy the JSON snippet or write it directly to your OpenCode config file

The generated snippet uses the OpenAI-compatible provider format.

## Feature Roadmap

### Planned
- Streaming output in test client
- GPU utilization metrics via `nvidia-smi` polling
- Multi-GPU tensor parallel launch UI
- Model download progress tracking
- Profile import/export JSON
- Engine log file persistence (indexed by session)
- Quantization wizard for AWQ/GPTQ selection
- VRAM calculator with model + context estimates
- Auto-detect running containers on startup (re-attach)
- OpenCode auto-update on engine launch

### Under Consideration  
- LoRA adapter management per profile
- Batch inference test tab
- Benchmark mode (measure tok/s)
- Side-by-side engine comparison
- Model file browser / local model directory scanner
