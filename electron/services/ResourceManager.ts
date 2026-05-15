import { BaseService } from './BaseService';
import { exec } from 'child_process';
import { promisify } from 'util';
import os from 'os';

const execAsync = promisify(exec);

interface GPUInfo {
  vramUsed: number; // in MB
  vramTotal: number; // in MB
  temperature: number; // in Celsius
  load: number; // percentage
  model: string;
}

export class ResourceManager extends BaseService {
  private activeModels: Map<string, { vram: number; lastUsed: number }> = new Map();
  private vramLimit: number = 24 * 1024; // Default 24GB in MB
  private currentVRAMUsage: number = 0;
  private gpuMonitorInterval: NodeJS.Timeout | null = null;

  constructor() {
    super({ name: 'ResourceManager' });
  }

  async initialize(): Promise<void> {
    console.log('[ResourceManager] Initializing GPU & Resource Orchestrator...');
    await this.updateGPUStatus(); // Initial status update
    this.gpuMonitorInterval = setInterval(() => this.updateGPUStatus(), 5000); // Monitor every 5 seconds
    this.markReady();
  }

  async shutdown(): Promise<void> {
    if (this.gpuMonitorInterval) {
      clearInterval(this.gpuMonitorInterval);
    }
    this.setStatus('stopped');
  }

  async execute(method: string, args?: unknown[]): Promise<unknown> {
    switch (method) {
      case 'getGPUStatus':
        return this.getGPUStatus();
      case 'requestModelLoad':
        return this.requestModelLoad(args?.[0] as string, args?.[1] as number);
      case 'unloadModel':
        return this.unloadModel(args?.[0] as string);
      case 'optimizeVRAM':
        return this.optimizeVRAM();
      case 'setVRAMLimit':
        this.vramLimit = args?.[0] as number; return true;
      default:
        throw new Error(`Unknown method: ${method}`);
    }
  }

  private async getGPUStatus(): Promise<GPUInfo & { activeModels: string[] }> {
    const gpuInfo = await this.queryNvidiaSmi();
    return {
      ...gpuInfo,
      activeModels: Array.from(this.activeModels.keys()),
    };
  }

  private async queryNvidiaSmi(): Promise<GPUInfo> {
    if (os.platform() === 'linux') {
      try {
        const { stdout } = await execAsync('nvidia-smi --query-gpu=memory.used,memory.total,temperature.gpu,utilization.gpu,name --format=csv,noheader,nounits');
        const [vramUsed, vramTotal, temperature, load, model] = stdout.trim().split(', ');
        return {
          vramUsed: parseInt(vramUsed, 10),
          vramTotal: parseInt(vramTotal, 10),
          temperature: parseInt(temperature, 10),
          load: parseInt(load, 10),
          model: model,
        };
      } catch (error) {
        console.warn('[ResourceManager] nvidia-smi not found or error:', error);
      }
    }
    // Fallback for non-Linux or nvidia-smi not available
    return {
      vramUsed: this.currentVRAMUsage, // Use internal tracking
      vramTotal: this.vramLimit,
      temperature: 55, // Mock data
      load: 30, // Mock data
      model: 'Generic GPU',
    };
  }

  private async updateGPUStatus() {
    const gpuInfo = await this.queryNvidiaSmi();
    this.currentVRAMUsage = gpuInfo.vramUsed;
    this.publish('resource:gpu_status_update', gpuInfo);

    // Simulate thermal monitoring and throttling
    if (gpuInfo.temperature > 75) {
      console.warn('[ResourceManager] GPU temperature high, throttling might be active.');
      this.publish('resource:gpu_throttling', { reason: 'high_temp', temperature: gpuInfo.temperature });
    }
  }

  private async requestModelLoad(modelId: string, estimatedVRAM: number): Promise<boolean> {
    console.log(`[ResourceManager] Requesting load for model: ${modelId} (${estimatedVRAM}MB)`);

    if (this.activeModels.has(modelId)) {
      this.activeModels.get(modelId)!.lastUsed = Date.now();
      return true; // Already loaded
    }

    if (this.currentVRAMUsage + estimatedVRAM > this.vramLimit) {
      console.warn(`[ResourceManager] Insufficient VRAM for ${modelId}. Attempting to optimize...`);
      await this.optimizeVRAM();
      if (this.currentVRAMUsage + estimatedVRAM > this.vramLimit) {
        this.publish('resource:model_load_failed', { modelId, reason: 'insufficient_vram' });
        return false; // Still not enough VRAM after optimization
      }
    }

    this.activeModels.set(modelId, { vram: estimatedVRAM, lastUsed: Date.now() });
    this.currentVRAMUsage += estimatedVRAM;
    this.publish('resource:model_loaded', { modelId, vram: estimatedVRAM });
    console.log(`[ResourceManager] Model ${modelId} loaded. Current VRAM: ${this.currentVRAMUsage}MB`);
    return true;
  }

  private async unloadModel(modelId: string): Promise<boolean> {
    if (this.activeModels.has(modelId)) {
      const model = this.activeModels.get(modelId)!;
      this.currentVRAMUsage -= model.vram;
      this.activeModels.delete(modelId);
      this.publish('resource:model_unloaded', { modelId });
      console.log(`[ResourceManager] Model ${modelId} unloaded. Current VRAM: ${this.currentVRAMUsage}MB`);
      return true;
    }
    return false;
  }

  private async optimizeVRAM(): Promise<void> {
    console.log('[ResourceManager] Optimizing VRAM: Unloading least recently used models.');
    const sortedModels = Array.from(this.activeModels.entries()).sort(([, a], [, b]) => a.lastUsed - b.lastUsed);

    for (const [modelId, model] of sortedModels) {
      if (this.currentVRAMUsage + model.vram > this.vramLimit) {
        await this.unloadModel(modelId);
        if (this.currentVRAMUsage + model.vram <= this.vramLimit) break; // Enough space now
      }
    }
    this.publish('resource:vram_optimized', { currentVRAMUsage: this.currentVRAMUsage });
  }

  // Simulated inference batching (logic would be within LLM/Media services)
  public async batchInference(modelId: string, data: any[]): Promise<any[]> {
    console.log(`[ResourceManager] Simulating batch inference for ${modelId} with ${data.length} items.`);
    // In a real scenario, this would coordinate with the LLM/Media service
    // to process multiple requests in a single GPU pass.
    await new Promise(resolve => setTimeout(resolve, 100 * data.length)); // Simulate work
    return data.map((_, i) => `Result for item ${i}`);
  }
}
