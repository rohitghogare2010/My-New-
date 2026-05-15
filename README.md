# JARVIS AI OS 2.0

JARVIS (Just A Rather Very Intelligent System) is a next-generation AI Operating System Assistant designed for Windows, inspired by cinematic AI systems. It features a premium holographic interface, multi-agent architecture, and deep system integration.

## 🚀 Core Features

- **Holographic Dashboard**: A futuristic 3D interface built with React Three Fiber and Three.js.
- **AI Assistant**: Advanced natural language processing with context awareness and memory.
- **Multi-Agent System**: Dedicated agents for Coding, Research, Creative tasks, and System Control.
- **System Monitor**: Real-time diagnostics for CPU, Memory, Disk, and Network.
- **Media Engine**: AI-powered image and video generation (stubs included).
- **Coding Agent**: File system operations and project scaffolding capabilities.
- **Learning Engine**: Knowledge indexing and retrieval system.

## 🛠 Tech Stack

- **Frontend**: Electron, React, TypeScript, Tailwind CSS, Framer Motion, Three.js.
- **Backend**: Node.js (Electron Main Process), Service-based architecture.
- **State Management**: Zustand.
- **Styling**: Tailwind CSS with custom glassmorphism and holographic effects.

## 📦 Installation & Development

### Prerequisites

- Node.js (v18 or higher)
- npm or pnpm

### Setup

1. Clone the repository:
   ```bash
   git clone <repository-url>
   cd jarvis-ai-os
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Run in development mode:
   ```bash
   npm run electron:dev
   ```

4. Build for production:
   ```bash
   npm run build
   ```

## 🏗 Architecture

The project follows a modular service-based architecture in the Electron main process:

- `BaseService`: Abstract foundation for all services.
- `ServiceManager`: Handles lifecycle and communication between services.
- `SystemService`: OS-level telemetry and controls.
- `AIOSService`: Intent analysis and conversation management.
- `LLMService`: Interface for local and cloud language models.
- `VoiceService`: Speech recognition and synthesis.
- `CodingService`: File system and developer tools.
- `LearningService`: Knowledge management.
- `MediaService`: Image and video generation.

## 📜 License

This project is licensed under the MIT License.
