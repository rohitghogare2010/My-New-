import { BaseService } from './BaseService';
import { PlanningAgent, PlanStep } from './PlanningAgent';
import { ExecutionAgent } from './ExecutionAgent';
import { TaskQueue, Task } from './TaskQueue';

export interface AgentTask {
  id: string;
  agentType: 'planning' | 'execution' | 'coordination';
  goal: string;
  status: 'pending' | 'planning' | 'executing' | 'completed' | 'failed' | 'cancelled';
  plan?: PlanStep[];
  executionResults?: any;
  error?: string;
  taskId?: string; // Link to TaskQueue task ID
}

export class AgentCoordinator extends BaseService {
  private activeAgentTasks: Map<string, AgentTask> = new Map();
  private planningAgent?: PlanningAgent;
  private executionAgent?: ExecutionAgent;
  private taskQueue?: TaskQueue;

  constructor() {
    super({ name: 'AgentCoordinator' });
  }

  async initialize(): Promise<void> {
    console.log('[AgentCoordinator] Initializing Neural Coordination Hub...');
    this.markReady();

    // Subscribe to TaskQueue events to update AgentTask status
    this.subscribe('task:started', (task: Task) => this.handleTaskQueueEvent(task));
    this.subscribe('task:completed', (task: Task) => this.handleTaskQueueEvent(task));
    this.subscribe('task:failed', (task: Task) => this.handleTaskQueueEvent(task));
    this.subscribe('task:progress', (task: Task) => this.handleTaskQueueEvent(task));
  }

  setAgents(planning: PlanningAgent, execution: ExecutionAgent, taskQueue: TaskQueue) {
    this.planningAgent = planning;
    this.executionAgent = execution;
    this.taskQueue = taskQueue;
  }

  async shutdown(): Promise<void> {
    this.setStatus('stopped');
  }

  async execute(method: string, args?: unknown[]): Promise<unknown> {
    switch (method) {
      case 'processRequest':
        return this.processRequest(args?.[0] as string);
      case 'getAgentTaskStatus':
        return this.activeAgentTasks.get(args?.[0] as string);
      default:
        throw new Error(`Unknown method: ${method}`);
    }
  }

  private async processRequest(input: string): Promise<AgentTask> {
    console.log(`[AgentCoordinator] Processing request: ${input}`);
    
    if (!this.planningAgent || !this.executionAgent || !this.taskQueue) {
      throw new Error('Agents or TaskQueue not initialized in Coordinator');
    }

    const agentTask: AgentTask = {
      id: `agentTask-${Date.now()}-${Math.random().toString(36).substring(7)}`,
      agentType: 'coordination',
      goal: input,
      status: 'pending',
    };
    this.activeAgentTasks.set(agentTask.id, agentTask);
    this.publish('agent:task_created', agentTask);

    try {
      // 1. Plan
      agentTask.status = 'planning';
      this.publish('agent:task_updated', agentTask);
      const plan = await this.planningAgent.execute('createPlan', [input]) as PlanStep[];
      agentTask.plan = plan;

      // 2. Add execution to TaskQueue
      agentTask.status = 'executing';
      this.publish('agent:task_updated', agentTask);
      const taskQueueTask = this.taskQueue.addTask('ExecutionAgent', { plan, agentTaskId: agentTask.id }, 'high');
      agentTask.taskId = taskQueueTask.id;
      
      return agentTask;
    } catch (error) {
      console.error('[AgentCoordinator] Error processing request:', error);
      agentTask.status = 'failed';
      agentTask.error = (error as Error).message;
      this.publish('agent:task_updated', agentTask);
      throw error;
    }
  }

  private handleTaskQueueEvent(task: Task) {
    const agentTaskId = task.payload.agentTaskId;
    if (!agentTaskId) return;

    const agentTask = this.activeAgentTasks.get(agentTaskId);
    if (!agentTask) return;

    switch (task.status) {
      case 'running':
        agentTask.status = 'executing';
        break;
      case 'completed':
        agentTask.status = 'completed';
        agentTask.executionResults = task.result;
        this.publish('agent:task_completed', agentTask);
        this.activeAgentTasks.delete(agentTaskId);
        break;
      case 'failed':
        agentTask.status = 'failed';
        agentTask.error = task.error;
        this.publish('agent:task_failed', agentTask);
        this.activeAgentTasks.delete(agentTaskId);
        break;
      case 'cancelled':
        agentTask.status = 'cancelled';
        this.publish('agent:task_cancelled', agentTask);
        this.activeAgentTasks.delete(agentTaskId);
        break;
    }
    this.publish('agent:task_updated', agentTask);
  }
}
