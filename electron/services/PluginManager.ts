import { BaseService } from './BaseService';
import fs from 'fs/promises';
import path from 'path';
import { Worker } from 'worker_threads';

export interface PluginMetadata {
  id: string;
  name: string;
  version: string;
  description: string;
  entry: string; // Path to the main plugin file
  permissions?: string[]; // List of permissions required by the plugin
  status?: 'loaded' | 'unloaded' | 'error';
}

export class PluginManager extends BaseService {
  private pluginsDir: string;
  private loadedPlugins: Map<string, PluginMetadata> = new Map();
  private activePluginWorkers: Map<string, Worker> = new Map();

  constructor() {
    super({ name: 'PluginManager' });
    this.pluginsDir = path.join(process.env.APPDATA || process.env.HOME || '.', 'jarvis-ai-os', 'plugins');
  }

  async initialize(): Promise<void> {
    console.log('[PluginManager] Initializing Plugin System...');
    try {
      await fs.mkdir(this.pluginsDir, { recursive: true });
      await this.scanAndLoadPlugins();
    } catch (error) {
      console.error('[PluginManager] Failed to initialize plugins:', error);
    }
    this.markReady();
  }

  async shutdown(): Promise<void> {
    console.log('[PluginManager] Shutting down plugins...');
    for (const worker of this.activePluginWorkers.values()) {
      worker.terminate();
    }
    this.activePluginWorkers.clear();
    this.setStatus('stopped');
  }

  async execute(method: string, args?: unknown[]): Promise<unknown> {
    switch (method) {
      case 'listPlugins':
        return Array.from(this.loadedPlugins.values());
      case 'loadPlugin':
        return this.loadPlugin(args?.[0] as string);
      case 'unloadPlugin':
        return this.unloadPlugin(args?.[0] as string);
      case 'reloadPlugin':
        return this.reloadPlugin(args?.[0] as string);
      case 'callPluginMethod':
        return this.callPluginMethod(args?.[0] as string, args?.[1] as string, args?.[2] as any[]);
      default:
        throw new Error(`Unknown method: ${method}`);
    }
  }

  private async scanAndLoadPlugins() {
    const entries = await fs.readdir(this.pluginsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        const pluginId = entry.name;
        const manifestPath = path.join(this.pluginsDir, pluginId, 'manifest.json');
        try {
          const data = await fs.readFile(manifestPath, 'utf-8');
          const manifest: PluginMetadata = JSON.parse(data);
          manifest.status = 'unloaded'; // Initially unloaded
          this.loadedPlugins.set(manifest.id, manifest);
          console.log(`[PluginManager] Discovered plugin: ${manifest.name} v${manifest.version}`);
          this.publish('plugin:discovered', manifest);
        } catch (error) {
          console.warn(`[PluginManager] Could not read manifest for plugin ${pluginId}:`, (error as Error).message);
        }
      }
    }
  }

  private async loadPlugin(pluginId: string): Promise<boolean> {
    const plugin = this.loadedPlugins.get(pluginId);
    if (!plugin) {
      console.warn(`[PluginManager] Plugin ${pluginId} not found.`);
      return false;
    }
    if (plugin.status === 'loaded') {
      console.log(`[PluginManager] Plugin ${pluginId} already loaded.`);
      return true;
    }

    const pluginPath = path.join(this.pluginsDir, plugin.id, plugin.entry);
    try {
      // Basic sandboxing using Worker threads
      const worker = new Worker(pluginPath, {
        workerData: { pluginId: plugin.id, permissions: plugin.permissions || [] },
        // Further sandboxing could involve custom inspectors, resource limits, etc.
      });

      worker.on('message', (msg) => {
        console.log(`[PluginManager] Message from plugin ${plugin.id}:`, msg);
        this.publish(`plugin:${plugin.id}:message`, msg);
      });

      worker.on('error', (err) => {
        console.error(`[PluginManager] Error in plugin ${plugin.id}:`, err);
        plugin.status = 'error';
        this.publish('plugin:error', { pluginId: plugin.id, error: err.message });
      });

      worker.on('exit', (code) => {
        if (code !== 0) {
          console.error(`[PluginManager] Plugin ${plugin.id} stopped with exit code ${code}`);
          plugin.status = 'error';
          this.publish('plugin:exit', { pluginId: plugin.id, code });
        }
        this.activePluginWorkers.delete(plugin.id);
      });

      this.activePluginWorkers.set(plugin.id, worker);
      plugin.status = 'loaded';
      this.loadedPlugins.set(plugin.id, plugin);
      console.log(`[PluginManager] Loaded plugin: ${plugin.name} v${plugin.version}`);
      this.publish('plugin:loaded', plugin);
      return true;
    } catch (error) {
      console.error(`[PluginManager] Failed to load plugin ${plugin.id}:`, (error as Error).message);
      plugin.status = 'error';
      this.publish('plugin:error', { pluginId: plugin.id, error: (error as Error).message });
      return false;
    }
  }

  private async unloadPlugin(pluginId: string): Promise<boolean> {
    const plugin = this.loadedPlugins.get(pluginId);
    if (!plugin || plugin.status !== 'loaded') {
      console.warn(`[PluginManager] Plugin ${pluginId} not loaded.`);
      return false;
    }

    const worker = this.activePluginWorkers.get(pluginId);
    if (worker) {
      await worker.terminate();
      this.activePluginWorkers.delete(pluginId);
    }
    plugin.status = 'unloaded';
    this.loadedPlugins.set(pluginId, plugin);
    console.log(`[PluginManager] Unloaded plugin: ${plugin.name}`);
    this.publish('plugin:unloaded', plugin);
    return true;
  }

  private async reloadPlugin(pluginId: string): Promise<boolean> {
    console.log(`[PluginManager] Reloading plugin: ${pluginId}`);
    const unloaded = await this.unloadPlugin(pluginId);
    if (unloaded) {
      return this.loadPlugin(pluginId);
    }
    return false;
  }

  private async callPluginMethod(pluginId: string, methodName: string, args: any[]): Promise<any> {
    const worker = this.activePluginWorkers.get(pluginId);
    if (!worker) {
      throw new Error(`Plugin ${pluginId} is not loaded or active.`);
    }

    return new Promise((resolve, reject) => {
      const messageId = `${Date.now()}-${Math.random().toString(36).substring(7)}`;
      const timeout = setTimeout(() => {
        worker.off('message', handler);
        reject(new Error(`Plugin method call timed out for ${pluginId}.${methodName}`));
      }, 5000); // 5 second timeout

      const handler = (msg: any) => {
        if (msg.type === 'plugin_response' && msg.messageId === messageId) {
          clearTimeout(timeout);
          worker.off('message', handler);
          if (msg.error) {
            reject(new Error(msg.error));
          } else {
            resolve(msg.result);
          }
        }
      };
      worker.on('message', handler);

      worker.postMessage({ type: 'call_method', messageId, methodName, args });
    });
  }
}
