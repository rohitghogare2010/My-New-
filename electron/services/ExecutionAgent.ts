import { BaseService } from './BaseService';
import { ServiceManager } from './ServiceManager';
import { PlanStep } from './PlanningAgent';

export class ExecutionAgent extends BaseService {
  private serviceManager?: ServiceManager;
  private maxRetries = 3; // Default max retries for a step
  private retryDelayMs = 1000; // Delay before retrying a step

  constructor() {
    super({ name: 'ExecutionAgent' });
  }

  async initialize(): Promise<void> {
    console.log('[ExecutionAgent] Initializing Autonomous Execution Unit...');
    this.markReady();
  }

  setServiceManager(sm: ServiceManager) {
    this.serviceManager = sm;
  }

  async shutdown(): Promise<void> {
    this.setStatus('stopped');
  }

  async execute(method: string, args?: unknown[]): Promise<unknown> {
    if (method === 'runPlan') {
      return this.runPlan(args?.[0] as PlanStep[]);
    }
    return null;
  }

  private async runPlan(steps: PlanStep[]) {
    console.log(`[ExecutionAgent] Running plan with ${steps.length} steps`);
    const results: Record<string, any> = {};
    const stepStatus: Map<string, 'pending' | 'running' | 'completed' | 'failed' | 'cancelled'> = new Map();
    const runningPromises: Map<string, Promise<any>> = new Map();

    steps.forEach(step => stepStatus.set(step.id, 'pending'));

    const executeStep = async (step: PlanStep): Promise<any> => {
      stepStatus.set(step.id, 'running');
      this.publish('agent:step_started', { stepId: step.id, description: step.description });

      let attempts = 0;
      while (attempts <= this.maxRetries) {
        try {
          console.log(`[ExecutionAgent] Executing step ${step.id} (Attempt ${attempts + 1}): ${step.service}.${step.action}`);
          const service = this.serviceManager?.getService(step.service);
          if (!service) {
            throw new Error(`Service ${step.service} not found`);
          }

          // Resolve parameters, injecting results from completed steps
          const resolvedParams = this.resolveParams(step.params, results);
          
          const result = await service.execute(step.action, [resolvedParams]);
          results[step.id] = result;
          stepStatus.set(step.id, 'completed');
          this.publish('agent:step_completed', { stepId: step.id, result });
          return result;
        } catch (error) {
          console.error(`[ExecutionAgent] Step ${step.id} failed (Attempt ${attempts + 1}):`, error);
          this.publish('agent:step_failed', { stepId: step.id, error: (error as Error).message, attempt: attempts + 1 });

          attempts++;
          if (attempts <= this.maxRetries) {
            console.log(`[ExecutionAgent] Retrying step ${step.id} in ${this.retryDelayMs}ms...`);
            await new Promise(resolve => setTimeout(resolve, this.retryDelayMs));
          } else {
            stepStatus.set(step.id, 'failed');
            throw error; // Re-throw if all retries fail
          }
        }
      }
    };

    // Track steps that are ready to be executed (all dependencies met)
    const readySteps = new Set<string>();
    const completedStepIds = new Set<string>();

    // Initialize ready steps (those with no dependencies)
    steps.filter(step => step.dependencies.length === 0).forEach(step => readySteps.add(step.id));

    while (completedStepIds.size < steps.length) {
      const executableSteps = Array.from(readySteps).filter(stepId => !runningPromises.has(stepId));

      if (executableSteps.length === 0 && runningPromises.size === 0) {
        // No more steps can be executed, and no steps are currently running
        // This indicates a potential deadlock or an issue with plan dependencies
        const remainingSteps = steps.filter(step => !completedStepIds.has(step.id) && !stepStatus.get(step.id)?.startsWith('failed'));
        if (remainingSteps.length > 0) {
          console.error('[ExecutionAgent] Deadlock detected or unexecutable steps remaining:', remainingSteps.map(s => s.id));
          throw new Error('Plan execution halted due to unexecutable steps or deadlock.');
        }
        break; // All steps processed or failed
      }

      const newPromises = executableSteps.map(stepId => {
        const step = steps.find(s => s.id === stepId)!;
        const promise = executeStep(step).finally(() => {
          runningPromises.delete(stepId);
          completedStepIds.add(stepId);
          readySteps.delete(stepId);

          // Check for new ready steps whose dependencies are now met
          steps.filter(s => !completedStepIds.has(s.id) && !readySteps.has(s.id) && !runningPromises.has(s.id))
               .forEach(s => {
                 const allDependenciesMet = s.dependencies.every(depId => completedStepIds.has(depId));
                 if (allDependenciesMet) {
                   readySteps.add(s.id);
                 }
               });
        });
        runningPromises.set(stepId, promise);
        return promise;
      });

      if (newPromises.length > 0) {
        await Promise.race(newPromises); // Wait for at least one step to complete/fail
      } else {
        await new Promise(resolve => setTimeout(resolve, 100)); // Prevent busy-waiting
      }
    }

    return results;
  }

  private resolveParams(params: any, results: Record<string, any>): any {
    if (typeof params === 'string' && params.startsWith('$')) {
      const ref = params.substring(1);
      const [stepId, ...propertyPath] = ref.split('.');
      let value = results[stepId];
      if (value && propertyPath.length > 0) {
        for (const prop of propertyPath) {
          value = value[prop];
          if (value === undefined) break;
        }
      }
      return value !== undefined ? value : params; // Return original param if reference not found
    }
    
    if (Array.isArray(params)) {
      return params.map(p => this.resolveParams(p, results));
    }
    
    if (params !== null && typeof params === 'object') {
      const resolved: any = {};
      for (const key in params) {
        resolved[key] = this.resolveParams(params[key], results);
      }
      return resolved;
    }
    
    return params;
  }
}
