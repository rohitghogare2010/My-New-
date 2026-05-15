import { app, BrowserWindow, ipcMain } from 'electron';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ServiceManager } from './services/ServiceManager';
import { SystemService } from './services/SystemService';
import { AIOSService } from './services/AIOSService';
import { LLMService } from './services/LLMService';
import { VoiceService } from './services/VoiceService';
import { CodingService } from './services/CodingService';
import { LearningService } from './services/LearningService';
import { MediaService } from './services/MediaService';
import { MemoryManager } from './services/MemoryManager';
import { AgentCoordinator } from './services/AgentCoordinator';
import { ResearchAgent } from './services/ResearchAgent';
import { WindowsAutomationService } from './services/WindowsAutomationService';
import { TaskQueue } from './services/TaskQueue';
import { Logger } from './services/Logger';
import { PluginManager } from './services/PluginManager';
import { PlanningAgent } from './services/PlanningAgent';
import { ExecutionAgent } from './services/ExecutionAgent';
import { ResourceManager } from './services/ResourceManager';
import { SecurityService } from './services/SecurityService';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

let mainWindow: BrowserWindow | null = null;
let serviceManager: ServiceManager;

const isDev = process.env.NODE_ENV !== 'production' || !app.isPackaged;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: '#0a0a0f',
    frame: false,
    titleBarStyle: 'hidden',
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
    show: false,
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
    if (isDev) {
      mainWindow?.webContents.openDevTools();
    }
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function initializeServices() {
  serviceManager = new ServiceManager();
  
  // Register core services
  serviceManager.registerService(new SystemService());
  const aiosService = new AIOSService();
  serviceManager.registerService(aiosService);
  serviceManager.registerService(new LLMService());
  serviceManager.registerService(new VoiceService());
  serviceManager.registerService(new CodingService());
  serviceManager.registerService(new LearningService());
  serviceManager.registerService(new MediaService());
  serviceManager.registerService(new MemoryManager());
  const agentCoordinator = new AgentCoordinator();
  serviceManager.registerService(agentCoordinator);
  serviceManager.registerService(new ResearchAgent());
  serviceManager.registerService(new WindowsAutomationService());
  serviceManager.registerService(new TaskQueue());
  serviceManager.registerService(new Logger());
  serviceManager.registerService(new PluginManager());
  const planningAgent = new PlanningAgent();
  serviceManager.registerService(planningAgent);
  const executionAgent = new ExecutionAgent();
  serviceManager.registerService(executionAgent);
  serviceManager.registerService(new ResourceManager());
  serviceManager.registerService(new SecurityService());
  
  // Initialize all services
  serviceManager.initialize();

  // Inject dependencies
  const llmService = serviceManager.getService("LLMService") as LLMService;
  const memoryManager = serviceManager.getService("MemoryManager") as MemoryManager;
  const learningService = serviceManager.getService("LearningService") as LearningService;
  const codingService = serviceManager.getService("CodingService") as CodingService;
  const systemService = serviceManager.getService("SystemService") as SystemService;
  const securityService = serviceManager.getService("SecurityService") as SecurityService;
  const resourceManager = serviceManager.getService("ResourceManager") as ResourceManager;

  llmService.setMemoryManager(memoryManager);
  memoryManager.setLLMService(llmService);
  learningService.setLLMService(llmService);
  learningService.setMemoryManager(memoryManager);
  planningAgent.setLLMService(llmService);
  planningAgent.setMemoryManager(memoryManager);
  codingService.setLLMService(llmService);
  systemService.setResourceManager(resourceManager); // Inject ResourceManager into SystemService
  // No direct dependencies for SecurityService for now, but it can be injected into others if needed.
  aiosService.setLLMService(llmService);
  aiosService.setMemoryManager(memoryManager);

  const taskQueue = serviceManager.getService("TaskQueue") as TaskQueue;
  executionAgent.setServiceManager(serviceManager);
  taskQueue.setServiceManager(serviceManager);

  const voiceService = serviceManager.getService("VoiceService") as VoiceService;
  const mediaService = serviceManager.getService("MediaService") as MediaService;

  agentCoordinator.setAgents(planningAgent, executionAgent, taskQueue);
  voiceService.setAgentCoordinator(agentCoordinator);
  mediaService.setResourceManager(resourceManager);
  
  console.log('[JARVIS] Services initialized:', serviceManager.getServiceNames());
}

function setupIPC() {
  // Window controls
  ipcMain.handle('window:minimize', () => {
    mainWindow?.minimize();
  });

  ipcMain.handle('window:maximize', () => {
    if (mainWindow?.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow?.maximize();
    }
  });

  ipcMain.handle('window:close', () => {
    mainWindow?.close();
  });

  ipcMain.handle('window:isMaximized', () => {
    return mainWindow?.isMaximized() ?? false;
  });

  // Service communication
  ipcMain.handle('service:call', async (_event, serviceName: string, method: string, args?: unknown[]) => {
    try {
      const service = serviceManager.getService(serviceName);
      if (!service) {
        throw new Error(`Service ${serviceName} not found`);
      }
      const result = await service.execute(method, args);
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  });

  ipcMain.handle('service:getStatus', async (_event, serviceName: string) => {
    const service = serviceManager.getService(serviceName);
    return service?.getStatus() ?? null;
  });

  ipcMain.handle('service:list', () => {
    return serviceManager.getServiceNames();
  });

  // System stats
  ipcMain.handle('system:getStats', async () => {
    const systemService = serviceManager.getService('SystemService') as SystemService;
    return systemService?.getStats() ?? null;
  });

  // AI interaction
  ipcMain.handle('ai:process', async (_event, input: string) => {
    const agentCoordinator = serviceManager.getService('AgentCoordinator') as AgentCoordinator;
    return agentCoordinator ? await agentCoordinator.execute('processRequest', [input]) : null;
  });

  // LLM interactions
  ipcMain.handle('llm:generate', async (_event, prompt: string, options?: Record<string, unknown>) => {
    const llmService = serviceManager.getService('LLMService');
    return llmService ? await llmService.execute('generate', [prompt, options]) : null;
  });

  // Subscribe to service events
  ipcMain.on('service:subscribe', (event, serviceName: string, eventName: string) => {
    const service = serviceManager.getService(serviceName);
    if (service) {
      service.on(eventName, (data: unknown) => {
        event.sender.send(`service:${serviceName}:${eventName}`, data);
      });
    }
  });
}

app.whenReady().then(() => {
  console.log('[JARVIS] Initializing AI Operating System...');
  initializeServices();
  setupIPC();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    serviceManager?.shutdown();
    app.quit();
  }
});

app.on('before-quit', () => {
  serviceManager?.shutdown();
});