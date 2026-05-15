import { BaseService } from './BaseService';
import fs from 'fs/promises';
import path from 'path';
import { exec, spawn } from 'child_process';
import { promisify } from 'util';
import { LLMService } from './LLMService';
import axios from 'axios';

const execPromise = promisify(exec);

interface CodeAnalysis {
  language: string;
  framework?: string;
  files: CodeFile[];
  dependencies: Record<string, string>;
  entryPoints: string[];
  architecture: string;
}

interface CodeFile {
  path: string;
  size: number;
  lines: number;
  complexity: number;
  imports: string[];
  exports: string[];
}

interface ErrorFix {
  file: string;
  line?: number;
  error: string;
  suggestion: string;
  fixed: boolean;
}

interface TestOptions {
  framework: string;
  coverage: boolean;
}

export class CodingService extends BaseService {
  private llmService?: LLMService;
  private projectCache: Map<string, CodeAnalysis> = new Map();
  private availableModels: string[] = [];
  
  // Code execution sandbox
  private sandboxPath: string;
  private allowedCommands: string[] = ['npm', 'node', 'npx', 'git', 'python3', 'pip', 'cargo'];

  constructor() {
    super({ name: 'CodingService' });
    this.sandboxPath = path.join(process.cwd(), 'sandbox');
  }

  async initialize(): Promise<void> {
    console.log('[CodingService] Initializing Offline Coding Engine...');
    
    // Create sandbox directory
    await fs.mkdir(this.sandboxPath, { recursive: true });
    
    // Detect available coding models
    await this.detectCodingModels();
    
    this.markReady();
    console.log('[CodingService] Coding engine ready. Models:', this.availableModels);
  }

  private async detectCodingModels(): Promise<void> {
    try {
      const response = await axios.get('http://localhost:11434/api/tags', { timeout: 2000 });
      const models = response.data.models || [];
      
      const codingModelPatterns = ['coder', 'code', 'deepseek', 'qwen', 'starcode', 'codellama', 'magicoder'];
      
      for (const model of models) {
        const name = model.name?.toLowerCase() || '';
        if (codingModelPatterns.some(pattern => name.includes(pattern))) {
          this.availableModels.push(model.name);
        }
      }
      
      // If no specific coding models, use any available
      if (this.availableModels.length === 0 && models.length > 0) {
        this.availableModels.push(models[0].name);
      }
    } catch (error) {
      console.log('[CodingService] Ollama not available, using fallback mode');
    }
  }

  setLLMService(llmService: LLMService) {
    this.llmService = llmService;
  }

  async shutdown(): Promise<void> {
    this.setStatus('stopped');
  }

  async execute(method: string, args?: unknown[]): Promise<unknown> {
    switch (method) {
      case 'readFile':
        return this.readFile(args?.[0] as string);
      case 'writeFile':
        return this.writeFile(args?.[0] as string, args?.[1] as string);
      case 'listDirectory':
        return this.listDirectory(args?.[0] as string);
      case 'scaffoldProject':
        return this.scaffoldProject(args?.[0] as string, args?.[1] as string);
      case 'runCommand':
        return this.runCommand(args?.[0] as string, args?.[1] as string);
      case 'scanProject':
        return this.scanProject(args?.[0] as string);
      case 'detectErrors':
        return this.detectErrors(args?.[0] as string);
      case 'autoFixCode':
        return this.autoFixCode(args?.[0] as string, args?.[1] as string);
      case 'analyzeDependencies':
        return this.analyzeDependencies(args?.[0] as string);
      case 'generateCode':
        return this.generateCode(args?.[0] as string, args?.[1] as string);
      case 'generateArchitecture':
        return this.generateArchitecture(args?.[0] as string);
      case 'multiFileEdit':
        return this.multiFileEdit(args?.[0] as { filePath: string; content: string }[]);
      case 'gitCommit':
        return this.gitCommit(args?.[0] as string, args?.[1] as string);
      case 'generateTests':
        return this.generateTests(args?.[0] as string, args?.[1] as any);
      case 'analyzeArchitecture':
        return this.analyzeArchitecture(args?.[0] as string);
      case 'generateAPI':
        return this.generateAPI(args?.[0] as string, args?.[1] as string);
      case 'generateUI':
        return this.generateUI(args?.[0] as string, args?.[1] as string);
      case 'generateBackend':
        return this.generateBackend(args?.[0] as string, args?.[1] as string);
      case 'refactorCode':
        return this.refactorCode(args?.[0] as string, args?.[1] as string);
      case 'lintCode':
        return this.lintCode(args?.[0] as string);
      case 'getAvailableModels':
        return this.getAvailableModels();
      default:
        throw new Error(`Unknown method: ${method}`);
    }
  }

  private async readFile(filePath: string): Promise<{ success: boolean; content?: string; error?: string }> {
    try {
      const content = await fs.readFile(filePath, 'utf-8');
      return { success: true, content };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  private async writeFile(filePath: string, content: string): Promise<{ success: boolean; error?: string }> {
    try {
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await fs.writeFile(filePath, content, 'utf-8');
      return { success: true };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  private async listDirectory(dirPath: string): Promise<{ success: boolean; files?: any; error?: string }> {
    try {
      const entries = await fs.readdir(dirPath, { withFileTypes: true });
      const files = entries.map(entry => ({
        name: entry.name,
        type: entry.isDirectory() ? 'directory' : 'file',
        path: path.join(dirPath, entry.name)
      }));
      return { success: true, files };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  private async scaffoldProject(projectName: string, template: string): Promise<{ success: boolean; path?: string; error?: string }> {
    console.log(`[CodingService] Scaffolding project '${projectName}' with template '${template}'`);
    const projectPath = path.join(process.cwd(), 'projects', projectName);
    
    try {
      await fs.mkdir(projectPath, { recursive: true });
      
      // Generate appropriate scaffold based on template
      const scaffolds: Record<string, () => Promise<void>> = {
        'react': async () => {
          await this.writeFile(path.join(projectPath, 'package.json'), this.getReactPackageJson(projectName));
          await this.writeFile(path.join(projectPath, 'index.html'), this.getReactIndexHtml(projectName));
          await this.writeFile(path.join(projectPath, 'src', 'App.tsx'), this.getReactAppTsx());
          await this.writeFile(path.join(projectPath, 'src', 'main.tsx'), this.getReactMainTsx());
          await this.writeFile(path.join(projectPath, 'tsconfig.json'), this.getTsConfig());
          await this.writeFile(path.join(projectPath, 'vite.config.ts'), this.getViteConfig());
        },
        'node': async () => {
          await this.writeFile(path.join(projectPath, 'package.json'), this.getNodePackageJson(projectName));
          await this.writeFile(path.join(projectPath, 'src', 'index.ts'), this.getNodeIndexTs());
          await this.writeFile(path.join(projectPath, 'tsconfig.json'), this.getNodeTsConfig());
        },
        'python': async () => {
          await this.writeFile(path.join(projectPath, 'requirements.txt'), 'flask>=2.0.0\npytest>=7.0.0\n');
          await this.writeFile(path.join(projectPath, 'app.py'), this.getPythonApp());
          await this.writeFile(path.join(projectPath, 'test_app.py'), this.getPythonTest());
        },
        'next': async () => {
          await this.writeFile(path.join(projectPath, 'package.json'), this.getNextPackageJson(projectName));
          await this.writeFile(path.join(projectPath, 'app', 'page.tsx'), this.getNextPage());
          await this.writeFile(path.join(projectPath, 'app', 'layout.tsx'), this.getNextLayout());
        },
        'electron': async () => {
          await this.writeFile(path.join(projectPath, 'package.json'), this.getElectronPackageJson(projectName));
          await this.writeFile(path.join(projectPath, 'src', 'main.ts'), this.getElectronMain());
          await this.writeFile(path.join(projectPath, 'src', 'preload.ts'), this.getElectronPreload());
        },
        'api': async () => {
          await this.writeFile(path.join(projectPath, 'package.json'), this.getApiPackageJson(projectName));
          await this.writeFile(path.join(projectPath, 'server.js'), this.getApiServer());
          await this.writeFile(path.join(projectPath, 'routes.js'), this.getApiRoutes());
        }
      };
      
      const scaffoldFn = scaffolds[template.toLowerCase()];
      if (scaffoldFn) {
        await scaffoldFn();
      } else {
        // Default minimal scaffold
        await this.writeFile(path.join(projectPath, 'README.md'), `# ${projectName}\nTemplate: ${template}`);
      }
      
      return { success: true, path: projectPath };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  private getReactPackageJson(name: string): string {
    return JSON.stringify({
      name,
      version: '1.0.0',
      type: 'module',
      scripts: {
        dev: 'vite',
        build: 'tsc && vite build',
        preview: 'vite preview'
      },
      dependencies: {
        react: '^18.2.0',
        'react-dom': '^18.2.0'
      },
      devDependencies: {
        '@types/react': '^18.2.0',
        '@types/react-dom': '^18.2.0',
        '@vitejs/plugin-react': '^4.2.0',
        typescript: '^5.2.0',
        vite: '^5.0.0'
      }
    }, null, 2);
  }

  private getReactIndexHtml(name: string): string {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${name}</title>
</head>
<body>
  <div id="root"></div>
  <script type="module" src="/src/main.tsx"></script>
</body>
</html>`;
  }

  private getReactMainTsx(): string {
    return `import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);`;
  }

  private getReactAppTsx(): string {
    return `import { useState } from 'react';

function App() {
  const [count, setCount] = useState(0);

  return (
    <div>
      <h1>Welcome to JARVIS</h1>
      <p>Count: {count}</p>
      <button onClick={() => setCount(c => c + 1)}>Increment</button>
    </div>
  );
}

export default App;`;
  }

  private getTsConfig(): string {
    return JSON.stringify({
      compilerOptions: {
        target: 'ES2020',
        useDefineForClassFields: true,
        lib: ['ES2020', 'DOM', 'DOM.Iterable'],
        module: 'ESNext',
        skipLibCheck: true,
        moduleResolution: 'bundler',
        allowImportingTsExtensions: true,
        resolveJsonModule: true,
        isolatedModules: true,
        noEmit: true,
        jsx: 'react-jsx',
        strict: true,
        noUnusedLocals: true,
        noUnusedParameters: true,
        noFallthroughCasesInSwitch: true
      },
      include: ['src'],
      references: [{ path: './tsconfig.node.json' }]
    }, null, 2);
  }

  private getViteConfig(): string {
    return `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
});`;
  }

  private getNodePackageJson(name: string): string {
    return JSON.stringify({
      name,
      version: '1.0.0',
      type: 'module',
      main: 'dist/index.js',
      scripts: {
        build: 'tsc',
        start: 'node dist/index.js',
        dev: 'tsx watch src/index.ts'
      },
      dependencies: {},
      devDependencies: {
        typescript: '^5.2.0',
        '@types/node': '^20.8.0',
        tsx: '^4.7.0'
      }
    }, null, 2);
  }

  private getNodeIndexTs(): string {
    return `console.log('Hello from JARVIS!');

process.on('SIGTERM', () => {
  console.log('Shutting down...');
  process.exit(0);
});`;
  }

  private getNodeTsConfig(): string {
    return JSON.stringify({
      compilerOptions: {
        target: 'ES2022',
        module: 'ESNext',
        moduleResolution: 'node',
        esModuleInterop: true,
        strict: true,
        skipLibCheck: true,
        outDir: 'dist'
      },
      include: ['src/**/*']
    }, null, 2);
  }

  private getPythonApp(): string {
    return `from flask import Flask, jsonify

app = Flask(__name__)

@app.route('/')
def index():
    return jsonify({'message': 'Hello from JARVIS!'})

@app.route('/health')
def health():
    return jsonify({'status': 'healthy'})

if __name__ == '__main__':
    app.run(debug=True)`;
  }

  private getPythonTest(): string {
    return `import pytest
from app import app

def test_health():
    client = app.test_client()
    response = client.get('/health')
    assert response.status_code == 200
    assert response.json['status'] == 'healthy'`;
  }

  private getNextPackageJson(name: string): string {
    return JSON.stringify({
      name,
      version: '1.0.0',
      scripts: {
        dev: 'next dev',
        build: 'next build',
        start: 'next start'
      },
      dependencies: {
        react: '^18.2.0',
        'react-dom': '^18.2.0',
        next: '^14.0.0'
      }
    }, null, 2);
  }

  private getNextPage(): string {
    return `export default function Home() {
  return (
    <main>
      <h1>Welcome to JARVIS</h1>
    </main>
  );
}`;
  }

  private getNextLayout(): string {
    return `export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html>
      <body>{children}</body>
    </html>
  );
}`;
  }

  private getElectronPackageJson(name: string): string {
    return JSON.stringify({
      name,
      version: '1.0.0',
      main: 'dist/main.js',
      scripts: {
        dev: 'concurrently "vite" "wait-on http://localhost:5173 && electron ."',
        build: 'tsc && vite build && electron-builder'
      },
      dependencies: {
        electron: '^27.0.0'
      },
      devDependencies: {
        typescript: '^5.2.0',
        vite: '^5.0.0',
        'electron-builder': '^24.6.0'
      }
    }, null, 2);
  }

  private getElectronMain(): string {
    return `import { app, BrowserWindow } from 'electron';

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });
  
  if (process.env.NODE_ENV === 'development') {
    win.loadURL('http://localhost:5173');
  } else {
    win.loadFile('dist/index.html');
  }
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});`;
  }

  private getElectronPreload(): string {
    return `import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electron', {
  send: (channel: string, data: any) => ipcRenderer.send(channel, data),
  receive: (channel: string, callback: (data: any) => void) => {
    ipcRenderer.on(channel, (_event, data) => callback(data));
  }
});`;
  }

  private getApiPackageJson(name: string): string {
    return JSON.stringify({
      name,
      version: '1.0.0',
      main: 'server.js',
      scripts: {
        start: 'node server.js',
        dev: 'nodemon server.js'
      },
      dependencies: {
        express: '^4.18.0',
        cors: '^2.8.0'
      }
    }, null, 2);
  }

  private getApiServer(): string {
    return `const express = require('express');
const cors = require('cors');
const routes = require('./routes');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use('/api', routes);

app.listen(PORT, () => {
  console.log(\`Server running on port \${PORT}\`);
});`;
  }

  private getApiRoutes(): string {
    return `const express = require('express');
const router = express.Router();

router.get('/health', (req, res) => {
  res.json({ status: 'healthy' });
});

module.exports = router;`;
  }

  async runCommand(command: string, cwd?: string): Promise<{ success: boolean; stdout?: string; stderr?: string; error?: string }> {
    // Security: Validate command
    const cmdParts = command.trim().split(/\s+/);
    const cmdName = cmdParts[0];
    
    if (!this.allowedCommands.includes(cmdName)) {
      return { success: false, error: `Command '${cmdName}' not allowed in sandbox` };
    }

    try {
      const { stdout, stderr } = await execPromise(command, { 
        cwd: cwd || this.sandboxPath, 
        timeout: 60000,
        maxBuffer: 10 * 1024 * 1024
      });
      return { success: true, stdout, stderr };
    } catch (error) {
      const err = error as Error & { stderr?: string };
      return { success: false, stdout: err.stdout, stderr: err.stderr, error: err.message };
    }
  }

  async scanProject(projectPath: string): Promise<{ success: boolean; analysis?: CodeAnalysis; error?: string }> {
    try {
      const files: CodeFile[] = [];
      const dependencies: Record<string, string> = {};
      let architecture = 'unknown';
      
      const walk = async (dir: string, depth = 0) => {
        if (depth > 10) return; // Limit recursion depth
        
        const entries = await fs.readdir(dir, { withFileTypes: true });
        
        for (const entry of entries) {
          if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
          
          const fullPath = path.join(dir, entry.name);
          
          if (entry.isDirectory()) {
            await walk(fullPath, depth + 1);
          } else {
            const ext = path.extname(entry.name);
            if (['.ts', '.tsx', '.js', '.jsx', '.py', '.java', '.go', '.rs', '.cpp'].includes(ext)) {
              const content = await fs.readFile(fullPath, 'utf-8').catch(() => '');
              const lines = content.split('\n').length;
              
              files.push({
                path: fullPath,
                size: (await fs.stat(fullPath)).size,
                lines,
                complexity: this.estimateComplexity(content),
                imports: this.extractImports(content, ext),
                exports: this.extractExports(content, ext)
              });
            }
          }
        }
      };
      
      await walk(projectPath);
      
      // Try to detect package.json
      try {
        const pkgPath = path.join(projectPath, 'package.json');
        const pkgContent = await fs.readFile(pkgPath, 'utf-8');
        const pkg = JSON.parse(pkgContent);
        Object.assign(dependencies, pkg.dependencies || {}, pkg.devDependencies || {});
        
        if (pkg.dependencies?.react) architecture = 'React';
        else if (pkg.dependencies?.vue) architecture = 'Vue';
        else if (pkg.dependencies?.next) architecture = 'Next.js';
        else if (pkg.dependencies?.express) architecture = 'Express';
        else if (pkg.dependencies?.flask) architecture = 'Flask';
      } catch (e) {
        // No package.json
      }

      const entryPoints = files.filter(f => 
        f.path.includes('index.') || f.path.includes('main.') || f.path.includes('app.')
      ).map(f => f.path);

      const analysis: CodeAnalysis = {
        language: this.detectLanguage(files),
        files: files.length,
        dependencies,
        entryPoints,
        architecture
      };

      // Cache the analysis
      this.projectCache.set(projectPath, analysis);
      
      return { success: true, analysis };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  private detectLanguage(files: CodeFile[]): string {
    const extensions = new Set(files.map(f => path.extname(f.path)));
    if (extensions.has('.ts') || extensions.has('.tsx')) return 'TypeScript';
    if (extensions.has('.py')) return 'Python';
    if (extensions.has('.go')) return 'Go';
    if (extensions.has('.rs')) return 'Rust';
    if (extensions.has('.java')) return 'Java';
    return 'JavaScript';
  }

  private estimateComplexity(code: string): number {
    // Simple complexity estimation
    let complexity = 1;
    const patterns = ['if', 'else', 'for', 'while', 'switch', 'case', 'try', 'catch'];
    
    for (const pattern of patterns) {
      const regex = new RegExp(`\\b${pattern}\\b`, 'g');
      complexity += (code.match(regex) || []).length;
    }
    
    return complexity;
  }

  private extractImports(code: string, ext: string): string[] {
    const patterns: Record<string, RegExp> = {
      '.ts': /import\s+.*?from\s+['"](.+?)['"]/g,
      '.js': /import\s+.*?from\s+['"](.+?)['"]/g,
      '.py': /import\s+(\w+)|from\s+(\w+)\s+import/g
    };
    
    const imports: string[] = [];
    const regex = patterns[ext];
    if (regex) {
      let match;
      while ((match = regex.exec(code)) !== null) {
        imports.push(match[1] || match[2]);
      }
    }
    
    return imports;
  }

  private extractExports(code: string, ext: string): string[] {
    const patterns: Record<string, RegExp> = {
      '.ts': /export\s+(?:default\s+)?(?:const|function|class|interface|type)\s+(\w+)/g,
      '.js': /module\.exports\s*[=:]|(?:export\s+(?:default\s+)?(?:\w+)|export\s+{)/g
    };
    
    const exports: string[] = [];
    const regex = patterns[ext];
    if (regex) {
      let match;
      while ((match = regex.exec(code)) !== null) {
        exports.push(match[1] || 'default');
      }
    }
    
    return exports;
  }

  async detectErrors(filePath: string): Promise<{ success: boolean; errors?: ErrorFix[]; error?: string }> {
    if (!this.llmService) {
      return { success: false, error: 'LLMService not available' };
    }
    
    try {
      const fileContent = (await this.readFile(filePath)).content;
      if (!fileContent) {
        return { success: false, error: 'Could not read file' };
      }
      
      // Use local coding model for error detection
      const model = this.availableModels[0] || 'llama3';
      const prompt = `Analyze the following code and identify any errors. Return a JSON array of errors in format:
[{"line": number, "error": "description", "suggestion": "fix"}]

Code:
${fileContent}`;
      
      try {
        const response = await axios.post('http://localhost:11434/api/generate', {
          model,
          prompt,
          stream: false
        }, { timeout: 60000 });

        // Parse response as JSON
        const errors = JSON.parse(response.data.response || '[]');
        return { success: true, errors };
      } catch (modelError) {
        // Fallback to LLM service
        const response = await this.llmService.generate(prompt, { 
          systemPrompt: 'You are a coding assistant that detects errors. Return valid JSON.' 
        });
        
        try {
          const errors = JSON.parse(response.text || '[]');
          return { success: true, errors };
        } catch (parseError) {
          return { success: true, errors: [] };
        }
      }
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  async autoFixCode(filePath: string, errors: string): Promise<{ success: boolean; newContent?: string; error?: string }> {
    if (!this.llmService) {
      return { success: false, error: 'LLMService not available' };
    }
    
    try {
      const fileContent = (await this.readFile(filePath)).content;
      if (!fileContent) {
        return { success: false, error: 'Could not read file' };
      }
      
      const prompt = `Fix the following code errors and return ONLY the corrected code:

Original code:
${fileContent}

Errors:
${errors}

Provide only the fixed code, no explanations.`;
      
      const response = await this.llmService.generate(prompt, { 
        systemPrompt: 'You are a coding assistant that fixes errors. Return only the corrected code.' 
      });
      
      await this.writeFile(filePath, response.text);
      return { success: true, newContent: response.text };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  async analyzeDependencies(projectPath: string): Promise<{ success: boolean; dependencies?: any; error?: string }> {
    try {
      const analysis = await this.scanProject(projectPath);
      if (!analysis.success || !analysis.analysis) {
        return { success: false, error: analysis.error };
      }
      
      return { success: true, dependencies: analysis.analysis.dependencies };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  async generateCode(prompt: string, filePath: string): Promise<{ success: boolean; content?: string; error?: string }> {
    if (!this.llmService) {
      return { success: false, error: 'LLMService not available' };
    }
    
    console.log(`[CodingService] Generating code: ${prompt}`);
    
    try {
      // Use local coding model if available
      const model = this.availableModels[0] || 'llama3';
      
      try {
        const response = await axios.post('http://localhost:11434/api/generate', {
          model,
          prompt: `Generate code for the following request. Only output the code, no explanations:\n\n${prompt}`,
          stream: false
        }, { timeout: 120000 });

        const content = response.data.response;
        await this.writeFile(filePath, content);
        return { success: true, content };
      } catch (modelError) {
        // Fallback to LLM service
        const response = await this.llmService.generate(prompt, { 
          systemPrompt: 'You are a coding assistant that generates working code.' 
        });
        await this.writeFile(filePath, response.text);
        return { success: true, content: response.text };
      }
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  async generateArchitecture(prompt: string): Promise<{ success: boolean; architecture?: string; error?: string }> {
    if (!this.llmService) {
      return { success: false, error: 'LLMService not available' };
    }
    
    try {
      const response = await this.llmService.generate(prompt, { 
        systemPrompt: 'You are a software architect. Generate a detailed architecture description including components, data flow, and technology choices.' 
      });
      return { success: true, architecture: response.text };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  async analyzeArchitecture(projectPath: string): Promise<{ success: boolean; architecture?: any; error?: string }> {
    return this.scanProject(projectPath);
  }

  async generateAPI(spec: string, projectPath: string): Promise<{ success: boolean; error?: string }> {
    const files = [
      { filePath: path.join(projectPath, 'server.js'), content: this.getApiServer() },
      { filePath: path.join(projectPath, 'routes.js'), content: this.getApiRoutes() },
      { filePath: path.join(projectPath, 'package.json'), content: this.getApiPackageJson('api') }
    ];
    
    return this.multiFileEdit(files);
  }

  async generateUI(spec: string, projectPath: string): Promise<{ success: boolean; error?: string }> {
    const files = [
      { filePath: path.join(projectPath, 'index.html'), content: this.getReactIndexHtml('app') },
      { filePath: path.join(projectPath, 'src', 'App.tsx'), content: this.getReactAppTsx() },
      { filePath: path.join(projectPath, 'src', 'main.tsx'), content: this.getReactMainTsx() },
      { filePath: path.join(projectPath, 'package.json'), content: this.getReactPackageJson('app') }
    ];
    
    return this.multiFileEdit(files);
  }

  async generateBackend(spec: string, projectPath: string): Promise<{ success: boolean; error?: string }> {
    const files = [
      { filePath: path.join(projectPath, 'src', 'index.ts'), content: this.getNodeIndexTs() },
      { filePath: path.join(projectPath, 'package.json'), content: this.getNodePackageJson('app') },
      { filePath: path.join(projectPath, 'tsconfig.json'), content: this.getNodeTsConfig() }
    ];
    
    return this.multiFileEdit(files);
  }

  async refactorCode(prompt: string, filePath: string): Promise<{ success: boolean; content?: string; error?: string }> {
    return this.generateCode(
      `Refactor the following code: ${prompt}`,
      filePath
    );
  }

  async lintCode(filePath: string): Promise<{ success: boolean; issues?: any[]; error?: string }> {
    try {
      const ext = path.extname(filePath);
      let linter = '';
      
      if (['.ts', '.tsx'].includes(ext)) {
        linter = 'npx eslint --no-eslintrc --parser-options=ecmaVersion:2022,sourceType:module,ecmaFeatures:{jsx:true} --plugin react --rule "react/react: error"';
      } else if (['.js', '.jsx'].includes(ext)) {
        linter = 'npx eslint';
      } else if (ext === '.py') {
        linter = 'python3 -m py_compile';
      }
      
      if (linter) {
        const result = await this.runCommand(`${linter} "${filePath}"`);
        return { success: true, issues: result.stdout ? [result.stdout] : [] };
      }
      
      return { success: true, issues: [] };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  async multiFileEdit(files: { filePath: string; content: string }[]): Promise<{ success: boolean; error?: string }> {
    console.log(`[CodingService] Multi-file edit: ${files.length} files`);
    
    try {
      for (const file of files) {
        await this.writeFile(file.filePath, file.content);
      }
      return { success: true };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  async gitCommit(message: string, projectPath: string): Promise<{ success: boolean; stdout?: string; stderr?: string; error?: string }> {
    try {
      await this.runCommand('git add .', projectPath);
      const result = await this.runCommand(`git commit -m "${message}"`, projectPath);
      return result;
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  async generateTests(codePath: string, options: TestOptions): Promise<{ success: boolean; tests?: string; error?: string }> {
    if (!this.llmService) {
      return { success: false, error: 'LLMService not available' };
    }
    
    try {
      const codeContent = (await this.readFile(codePath)).content;
      if (!codeContent) {
        return { success: false, error: 'Could not read code file' };
      }
      
      const framework = options.framework || 'jest';
      const prompt = `Generate unit tests using ${framework} for:\n\n${codeContent}`;
      
      const response = await this.llmService.generate(prompt, { 
        systemPrompt: `You are a testing assistant. Generate ${framework} tests.` 
      });
      
      return { success: true, tests: response.text };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  getAvailableModels(): string[] {
    return this.availableModels;
  }
}