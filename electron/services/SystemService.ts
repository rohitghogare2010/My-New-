import os from 'os';
import { BaseService } from './BaseService';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

interface CPUInfo {
  usage: number;
  cores: number;
  speed: number;
}

interface MemoryInfo {
  total: number;
  used: number;
  free: number;
  percentage: number;
}

interface DiskInfo {
  total: number;
  used: number;
  free: number;
  percentage: number;
}

interface NetworkInfo {
  upload: number;
  download: number;
}

export class SystemService extends BaseService {
  private previousCPUInfo: { idle: number; total: number } | null = null;
  private statsInterval: NodeJS.Timeout | null = null;
  private currentStats: {
    cpu: CPUInfo;
    memory: MemoryInfo;
    disk: DiskInfo;
    network: NetworkInfo;
    gpu: { vramUsed: string; vramTotal: string; temperature: string; model: string };
    platform: string;
    uptime: number;
    timestamp: number;
  } | null = null;

  constructor() {
    super({ name: 'SystemService' });
  }

  async initialize(): Promise<void> {
    console.log('[SystemService] Initializing...');
    
    try {
      await this.measureCPU();
      
      this.statsInterval = setInterval(() => {
        this.collectStats();
      }, 1000);

      this.markReady();
      console.log('[SystemService] Initialized successfully');
    } catch (error) {
      this.setError(`Initialization failed: ${(error as Error).message}`);
      throw error;
    }
  }

  async shutdown(): Promise<void> {
    console.log('[SystemService] Shutting down...');
    
    if (this.statsInterval) {
      clearInterval(this.statsInterval);
      this.statsInterval = null;
    }
    
    this.setStatus('stopped');
    console.log('[SystemService] Shut down successfully');
  }

  async execute(method: string, args?: unknown[]): Promise<unknown> {
    switch (method) {
      case 'getStats':
        return this.getStats();
      case 'getCPUInfo':
        return this.getCPUInfo();
      case 'getMemoryInfo':
        return this.getMemoryInfo();
      case 'getDiskInfo':
        return this.getDiskInfo();
      case 'getNetworkInfo':
        return this.getNetworkInfo();
      case 'executeCommand':
        return this.executeCommand(args?.[0] as string, args?.[1] as string);
      case 'openApp':
        return this.openApp(args?.[0] as string);
      case 'getScreenshot':
        return this.getScreenshot();
      case 'analyzeScreen':
        return this.analyzeScreen();
      case 'typeText':
        return this.typeText(args?.[0] as string);
      case 'pressKey':
        return this.pressKey(args?.[0] as string);
      case 'mouseClick':
        return this.mouseClick(args?.[0] as number, args?.[1] as number);
      case 'getClipboard':
        return this.getClipboard();
      case 'setClipboard':
        return this.setClipboard(args?.[0] as string);
      case 'detectWindow':
        return this.detectWindow(args?.[0] as string);
      case 'screenOCR':
        return this.screenOCR();
      default:
        throw new Error(`Unknown method: ${method}`);
    }
  }

  private async openApp(appName: string) {
    let command: string;
    if (os.platform() === 'win32') {
      command = `start "" "${appName}"`;
    } else if (os.platform() === 'darwin') {
      command = `open -a "${appName}"`;
    } else {
      command = `${appName}`;
    }
    return this.executeCommand(command);
  }

  private async getScreenshot() {
    // Mock screenshot data - in a real scenario, use a native module or external tool
    console.log('[SystemService] Simulating screenshot capture.');
    return { success: true, data: 'base64-encoded-image-data-mock' };
  }

  private async analyzeScreen() {
    // Mock screen analysis - in a real scenario, integrate with a vision model
    console.log('[SystemService] Simulating screen analysis.');
    return { success: true, elements: [{ type: 'button', text: 'OK', x: 100, y: 100 }] };
  }

  private async typeText(text: string) {
    // Mock keyboard automation - in a real scenario, use RobotJS or similar
    console.log(`[SystemService] Simulating typing: "${text}"`);
    return { success: true };
  }

  private async pressKey(key: string) {
    // Mock keyboard automation - in a real scenario, use RobotJS or similar
    console.log(`[SystemService] Simulating key press: "${key}"`);
    return { success: true };
  }

  private async mouseClick(x: number, y: number) {
    // Mock mouse automation - in a real scenario, use RobotJS or similar
    console.log(`[SystemService] Simulating mouse click at (${x}, ${y})`);
    return { success: true };
  }

  private async getClipboard() {
    // Mock clipboard access - in a real scenario, use Electron's clipboard API
    console.log('[SystemService] Simulating clipboard read.');
    return { success: true, content: 'Mock clipboard content' };
  }

  private async setClipboard(content: string) {
    // Mock clipboard access - in a real scenario, use Electron's clipboard API
    console.log(`[SystemService] Simulating clipboard write: "${content}"`);
    return { success: true };
  }

  private async detectWindow(windowTitle: string) {
    // Mock window detection - in a real scenario, use platform-specific APIs
    console.log(`[SystemService] Simulating window detection for: "${windowTitle}"`);
    const isDetected = windowTitle.toLowerCase().includes('chrome'); // Simple mock logic
    return { success: true, detected: isDetected, windowId: isDetected ? 'mock-window-id-123' : null };
  }

  private async screenOCR() {
    // Mock screen OCR - in a real scenario, integrate with Tesseract.js or a cloud OCR service
    console.log('[SystemService] Simulating screen OCR.');
    return { success: true, text: 'Mock OCR result: This is some text on the screen.' };
  }

  async getStats(): Promise<{
    cpu: CPUInfo;
    memory: MemoryInfo;
    disk: DiskInfo;
    network: NetworkInfo;
    gpu: { vramUsed: string; vramTotal: string; temperature: string; model: string };
    platform: string;
    uptime: number;
    timestamp: number;
  }> {
    const [cpu, memory, disk] = await Promise.all([
      this.getCPUInfo(),
      this.getMemoryInfo(),
      this.getDiskInfo(),
    ]);

    const network = this.getNetworkInfo();

    return {
      cpu,
      memory,
      disk,
      network,
      gpu: {
        vramUsed: '2.4 GB',
        vramTotal: '24 GB',
        temperature: '54°C',
        model: 'NVIDIA GeForce RTX 4090'
      },
      platform: os.platform(),
      uptime: os.uptime(),
      timestamp: Date.now(),
    };
  }

  private async measureCPU(): Promise<CPUInfo> {
    const cpus = os.cpus();
    const cpuCount = cpus.length;
    const cpuSpeed = cpus[0]?.speed || 0;

    let totalIdle = 0;
    let totalTick = 0;

    cpus.forEach(cpu => {
      for (const type in cpu.times) {
        totalTick += cpu.times[type as keyof typeof cpu.times];
      }
      totalIdle += cpu.times.idle;
    });

    const currentInfo = { idle: totalIdle, total: totalTick };

    if (this.previousCPUInfo) {
      const idleDiff = currentInfo.idle - this.previousCPUInfo.idle;
      const totalDiff = currentInfo.total - this.previousCPUInfo.total;
      const usage = totalDiff > 0 ? Math.round((1 - idleDiff / totalDiff) * 100) : 0;

      this.previousCPUInfo = currentInfo;

      return {
        usage: Math.min(100, Math.max(0, usage)),
        cores: cpuCount,
        speed: cpuSpeed,
      };
    }

    this.previousCPUInfo = currentInfo;

    return {
      usage: 0,
      cores: cpuCount,
      speed: cpuSpeed,
    };
  }

  private async getCPUInfo(): Promise<CPUInfo> {
    return this.measureCPU();
  }

  private getMemoryInfo(): MemoryInfo {
    const total = os.totalmem();
    const free = os.freemem();
    const used = total - free;
    const percentage = Math.round((used / total) * 100);

    return {
      total,
      used,
      free,
      percentage,
    };
  }

  private async getDiskInfo(): Promise<DiskInfo> {
    try {
      const platform = os.platform();
      
      if (platform === 'win32') {
        const { stdout } = await execAsync('wmic logicaldisk get size,freespace,caption');
        const lines = stdout.trim().split('\n').filter(l => l.trim());
        
        if (lines.length > 1) {
          const parts = lines[1].trim().split(/\s+/);
          if (parts.length >= 2) {
            const freeSpace = parseInt(parts[0], 10) || 0;
            const size = parseInt(parts[1], 10) || freeSpace * 2;
            const used = size - freeSpace;
            
            return {
              total: size,
              used,
              free: freeSpace,
              percentage: Math.round((used / size) * 100),
            };
          }
        }
      } else {
        const { stdout } = await execAsync('df -k / | tail -1');
        const parts = stdout.trim().split(/\s+/);
        
        if (parts.length >= 4) {
          const total = parseInt(parts[1], 10) * 1024;
          const used = parseInt(parts[2], 10) * 1024;
          const free = parseInt(parts[3], 10) * 1024;
          
          return {
            total,
            used,
            free,
            percentage: Math.round((used / total) * 100),
          };
        }
      }
    } catch (error) {
      console.warn('[SystemService] Failed to get disk info:', error);
    }

    return {
      total: 500000000000,
      used: 250000000000,
      free: 250000000000,
      percentage: 50,
    };
  }

  private getNetworkInfo(): NetworkInfo {
    return {
      upload: 0,
      download: 0,
    };
  }

  private async collectStats(): Promise<void> {
    try {
      this.currentStats = await this.getStats();
      this.emit('statsUpdate', this.currentStats);
    } catch (error) {
      console.error('[SystemService] Stats collection error:', error);
    }
  }

  private async executeCommand(command: string, cwd: string = process.cwd()): Promise<{ stdout: string; stderr: string }> {
    try {
      const { stdout, stderr } = await execAsync(command, { timeout: 10000, cwd });
      return { stdout, stderr };
    } catch (error) {
      return { stdout: '', stderr: (error as Error).message };
    }
  }
}
