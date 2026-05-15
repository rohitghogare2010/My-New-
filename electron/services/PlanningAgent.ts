import { BaseService } from './BaseService';
import { LLMService } from './LLMService';
import { MemoryManager, MemoryEntry } from './MemoryManager';

export interface PlanStep {
  id: string;
  service: string;
  action: string;
  params: any;
  status: 'pending' | 'completed' | 'failed' | 'cancelled';
  dependencies: string[];
  description?: string;
}

export class PlanningAgent extends BaseService {
  private llmService?: LLMService;
  private memoryManager?: MemoryManager;

  constructor() {
    super({ name: 'PlanningAgent' });
  }

  async initialize(): Promise<void> {
    console.log('[PlanningAgent] Initializing Strategic Reasoning Engine...');
    this.markReady();
  }

  setLLMService(llmService: LLMService) {
    this.llmService = llmService;
  }

  setMemoryManager(memoryManager: MemoryManager) {
    this.memoryManager = memoryManager;
  }

  async shutdown(): Promise<void> {
    this.setStatus('stopped');
  }

  async execute(method: string, args?: unknown[]): Promise<unknown> {
    if (method === 'createPlan') {
      return this.createPlan(args?.[0] as string);
    }
    return null;
  }

  private async createPlan(goal: string): Promise<PlanStep[]> {
    console.log(`[PlanningAgent] Planning for goal: ${goal}`);
    
    if (!this.llmService) {
      throw new Error('LLMService not initialized in PlanningAgent');
    }

    let context: MemoryEntry[] = [];
    if (this.memoryManager) {
      context = await this.memoryManager.queryMemory(goal);
      console.log(`[PlanningAgent] Retrieved ${context.length} memory entries for context.`);
    }

    const availableServices = [
      'CodingService: readFile(path), writeFile(path, content), listDirectory(path), runCommand(command), scanProject(projectPath), detectErrors(filePath), autoFixCode(filePath, errors)',
      'SystemService: getStats(), openApp(name), executeCommand(command)',
      'MediaService: generateImage(prompt), generateVideo(prompt)',
      'VoiceService: speak(text)',
      'LLMService: generate(prompt)',
      'MemoryManager: addEntry(type, content, metadata), queryMemory(query)',
      'TaskQueue: addTask(type, payload, priority)',
      'AgentCoordinator: processRequest(input)'
    ].join('\n- ');

    const systemPrompt = `You are the Planning Agent for JARVIS 2.0. Your job is to break down a user request into a sequence of service calls.

Available Services and Actions:
- ${availableServices}

Output a JSON array of steps. Each step MUST have:
- id: unique string
- service: the service name
- action: the method to call
- params: object with arguments. If a parameter needs output from a previous step, use '$<step_id>' (e.g., 'params': {'content': '$1.result.content'}).
- dependencies: array of IDs this step depends on.
- description: a brief description of the step.

Example for "Create a react app and tell me when it's done":
[
  {"id": "1", "service": "CodingService", "action": "runCommand", "params": {"command": "npx create-react-app my-app"}, "dependencies": [], "description": "Create a new React application using create-react-app."},
  {"id": "2", "service": "VoiceService", "action": "speak", "params": {"text": "I have started creating the React app for you."},
   "dependencies": ["1"], "description": "Announce the start of React app creation."},
  {"id": "3", "service": "VoiceService", "action": "speak", "params": {"text": "The React app has been created successfully."},
   "dependencies": ["1"], "description": "Announce the successful completion of React app creation."}
]

Example for "Summarize this repository":
[
  {"id": "1", "service": "CodingService", "action": "scanProject", "params": {"projectPath": "."}, "dependencies": [], "description": "Scan the current project directory to list all files."},
  {"id": "2", "service": "LLMService", "action": "generate", "params": {"prompt": "Summarize the following file structure and content: $1.result.files"}, "dependencies": ["1"], "description": "Generate a summary of the project based on the scanned files."},
  {"id": "3", "service": "MemoryManager", "action": "addEntry", "params": {"type": "project", "content": "$2.result.text", "metadata": {"goal": "${goal}"}}, "dependencies": ["2"], "description": "Store the project summary in memory."},
  {"id": "4", "service": "VoiceService", "action": "speak", "params": {"text": "I have summarized the repository and stored it in memory."},
   "dependencies": ["3"], "description": "Inform the user that the repository has been summarized."}
]

ONLY return the JSON array. Ensure all parameters are correctly formatted for the service calls.
`;

    const fullPrompt = `${systemPrompt}\n\n${context.length > 0 ? `Relevant Memory Context:\n${context.map(e => e.content).join('\n')}\n\n` : ''}User Request: ${goal}`;

    try {
      const response = await this.llmService.generate(fullPrompt);
      const planText = response.text;
      
      const jsonMatch = planText.match(/```json\n([\s\S]*?)\n```/);
      let steps: PlanStep[];

      if (jsonMatch && jsonMatch[1]) {
        steps = JSON.parse(jsonMatch[1]);
      } else {
        // Fallback if LLM doesn't wrap in ```json
        steps = JSON.parse(planText);
      }
      
      steps.forEach(step => {
        step.status = 'pending';
        if (!step.dependencies) step.dependencies = [];
      });

      this.publish('plan:created', { goal, steps });
      return steps;
    } catch (error) {
      console.error('[PlanningAgent] Planning error:', error);
      this.publish('plan:failed', { goal, error: (error as Error).message });
      // Fallback to a simple plan if LLM fails
      return [
        { id: '1', service: 'LLMService', action: 'generate', params: { prompt: `Could not generate a detailed plan. Here's a direct response to: ${goal}` }, status: 'pending', dependencies: [], description: 'Fallback: Direct LLM response due to planning failure.' }
      ];
    }
  }
}
