import { BaseService } from './BaseService';
import { ServiceManager } from './ServiceManager';

export interface Task {
  id: string;
  type: string;
  priority: 'low' | 'medium' | 'high' | number;
  payload: any;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  progress: number;
  result?: any;
  error?: string;
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
}

export class TaskQueue extends BaseService {
  private queue: Task[] = [];
  private activeTasks: Map<string, Task> = new Map();
  private maxConcurrentTasks = 3;
  private serviceManager?: ServiceManager;

  constructor() {
    super({ name: 'TaskQueue' });
  }

  async initialize(): Promise<void> {
    console.log('[TaskQueue] Initializing Asynchronous Task Processor...');
    this.markReady();
  }

  setServiceManager(sm: ServiceManager) {
    this.serviceManager = sm;
  }

  async shutdown(): Promise<void> {
    this.setStatus('stopped');
  }

  async execute(method: string, args?: unknown[]): Promise<unknown> {
    switch (method) {
      case 'addTask':
        return this.addTask(args?.[0] as string, args?.[1], args?.[2] as any);
      case 'getTask':
        return this.getTask(args?.[0] as string);
      case 'cancelTask':
        return this.cancelTask(args?.[0] as string);
      case 'listTasks':
        return this.listTasks();
      default:
        throw new Error(`Unknown method: ${method}`);
    }
  }

  private addTask(type: string, payload: any, priority: Task['priority'] = 'medium'): Task {
    const task: Task = {
      id: Math.random().toString(36).substring(7),
      type,
      priority,
      payload,
      status: 'pending',
      progress: 0,
      createdAt: Date.now(),
    };

    this.queue.push(task);
    this.queue.sort((a, b) => {
      const priorityMap: any = { high: 3, medium: 2, low: 1 };
      const aVal = typeof a.priority === 'number' ? a.priority : (priorityMap[a.priority] || 0);
      const bVal = typeof b.priority === 'number' ? b.priority : (priorityMap[b.priority] || 0);
      return bVal - aVal;
    });

    console.log(`[TaskQueue] Task added: ${task.id} (${task.type})`);
    this.publish('task:added', task);
    
    this.processQueue();
    return task;
  }

  private async processQueue() {
    if (this.activeTasks.size >= this.maxConcurrentTasks || this.queue.length === 0) {
      return;
    }

    const task = this.queue.shift()!;
    this.activeTasks.set(task.id, task);
    
    task.status = 'running';
    task.startedAt = Date.now();
    this.publish('task:started', task);

    this.runTaskWorker(task);
    this.processQueue(); 
  }

  private async runTaskWorker(task: Task) {
    try {
      console.log(`[TaskQueue] Processing task ${task.id}...`);
      
      if (this.serviceManager) {
        const service = this.serviceManager.getService(task.type);
        if (service) {
          task.result = await service.execute('processTask', [task.payload]);
        } else {
          await this.simulateWork(task);
        }
      } else {
        await this.simulateWork(task);
      }

      task.status = 'completed';
      task.progress = 100;
      task.completedAt = Date.now();
      this.publish('task:completed', task);
    } catch (error) {
      task.status = 'failed';
      task.error = (error as Error).message;
      this.publish('task:failed', task);
    } finally {
      this.activeTasks.delete(task.id);
      this.processQueue();
    }
  }

  private async simulateWork(task: Task) {
    for (let i = 0; i <= 100; i += 20) {
      task.progress = i;
      this.publish('task:progress', { taskId: task.id, progress: i });
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  }

  private getTask(id: string): Task | undefined {
    return this.activeTasks.get(id) || this.queue.find(t => t.id === id);
  }

  private cancelTask(id: string): boolean {
    const queueIndex = this.queue.findIndex(t => t.id === id);
    if (queueIndex !== -1) {
      this.queue.splice(queueIndex, 1);
      return true;
    }
    const activeTask = this.activeTasks.get(id);
    if (activeTask) {
      activeTask.status = 'cancelled';
      this.activeTasks.delete(id);
      this.processQueue();
      return true;
    }
    return false;
  }

  private listTasks(): Task[] {
    return [...Array.from(this.activeTasks.values()), ...this.queue];
  }
}
