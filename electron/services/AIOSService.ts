import { BaseService } from './BaseService';
import { LLMService } from './LLMService';
import { MemoryManager, MemoryEntry } from './MemoryManager';

interface ConversationContext {
  history: Array<{ role: 'user' | 'assistant'; content: string; timestamp: number }>;
  preferences: Record<string, unknown>;
  currentTask?: string;
}

interface IntentResult {
  intent: string;
  confidence: number;
  entities: Record<string, string>;
}

export class AIOSService extends BaseService {
  private conversationContext: ConversationContext = {
    history: [],
    preferences: {},
  };
  private llmService?: LLMService;
  private memoryManager?: MemoryManager;

  constructor() {
    super({ name: 'AIOSService' });
  }

  async initialize(): Promise<void> {
    console.log('[AIOSService] Initializing JARVIS AI core...');
    
    try {
      // Simulate initialization
      await new Promise(resolve => setTimeout(resolve, 500));
      
      this.markReady();
      console.log('[AIOSService] JARVIS AI core ready');
    } catch (error) {
      this.setError(`Initialization failed: ${(error as Error).message}`);
      throw error;
    }
  }

  setLLMService(llmService: LLMService) {
    this.llmService = llmService;
  }

  setMemoryManager(memoryManager: MemoryManager) {
    this.memoryManager = memoryManager;
  }

  async shutdown(): Promise<void> {
    console.log('[AIOSService] Shutting down...');
    this.conversationContext.history = [];
    this.setStatus('stopped');
    console.log('[AIOSService] Shut down successfully');
  }

  async execute(method: string, args?: unknown[]): Promise<unknown> {
    switch (method) {
      case 'process':
        return this.process(args?.[0] as string);
      case 'getContext':
        return this.conversationContext;
      case 'clearHistory':
        return this.clearHistory();
      case 'setPreference':
        return this.setPreference(args?.[0] as string, args?.[1]);
      default:
        throw new Error(`Unknown method: ${method}`);
    }
  }

  async process(input: string): Promise<{
    text: string;
    intent: string;
    confidence: number;
    suggestions?: string[];
  }> {
    const trimmedInput = input.trim();
    
    // Add to history
    this.conversationContext.history.push({
      role: 'user',
      content: trimmedInput,
      timestamp: Date.now(),
    });

    if (!this.llmService) {
      return { text: "LLMService not available.", intent: "error", confidence: 1.0 };
    }

    let context: MemoryEntry[] = [];
    if (this.memoryManager) {
      context = await this.memoryManager.queryMemory(trimmedInput);
    }

    const systemPrompt = `You are JARVIS, an AI Operating System Assistant. Your goal is to understand user requests and provide helpful responses or identify actions to take. You have access to various services. Analyze the user's input and relevant memory context to determine the user's intent and formulate a response. If an action is implied, suggest it.

Available Services and Actions (for planning, not direct execution by you):
- CodingService: readFile, writeFile, listDirectory, runCommand, scanProject, detectErrors, autoFixCode, analyzeDependencies, generateCode, generateArchitecture, multiFileEdit, gitCommit, generateTests
- SystemService: getStats, openApp, executeCommand, getScreenshot, analyzeScreen, typeText, pressKey, mouseClick, getClipboard, setClipboard, detectWindow, screenOCR
- MediaService: generateImage, generateVideo, upscaleImage, batchGenerateImages
- VoiceService: speak, startListening, stopListening, setLanguage
- LLMService: generate, summarizeConversation
- MemoryManager: addEntry, queryMemory, summarizeMemory
- LearningService: indexLocalFiles, searchKnowledge, summarizeWeb, extractTranscript, analyzeMetadata, contextualLearn

Memory Context:\n${context.map(entry => entry.content).join('\n') || 'No relevant memory context.'}

User Input: ${trimmedInput}

Based on the above, determine the user's intent (e.g., 'greeting', 'system_control', 'information', 'task', 'file_operation', 'coding', 'media_generation', 'learning', 'unknown') and provide a concise, helpful response. If you identify a clear action, suggest it. Your output should be a JSON object with 'text', 'intent', 'confidence', and optionally 'suggestions'.
Example: { "text": "Hello! How can I assist you today?", "intent": "greeting", "confidence": 0.9 }
Example: { "text": "I can help you create a React project. Would you like me to proceed?", "intent": "task", "confidence": 0.8, "suggestions": ["Create React project", "Tell me more about React"] }`;

    try {
      const llmResponse = await this.llmService.generate(systemPrompt, { responseFormat: { type: 'json_object' } });
      const parsedResponse = JSON.parse(llmResponse.text);

      const responseText = parsedResponse.text || "I'm sorry, I couldn't process that request.";
      const intent = parsedResponse.intent || "unknown";
      const confidence = parsedResponse.confidence || 0.5;
      const suggestions = parsedResponse.suggestions || [];

      // Add response to history
      this.conversationContext.history.push({
        role: 'assistant',
        content: responseText,
        timestamp: Date.now(),
      });

      // Keep history manageable
      if (this.conversationContext.history.length > 50) {
        this.conversationContext.history = this.conversationContext.history.slice(-50);
      }

      this.publish('ai:intent', { input: trimmedInput, intent, confidence, suggestions });
      return { text: responseText, intent, confidence, suggestions };

    } catch (error) {
      console.error('[AIOSService] Error processing with LLM:', error);
      const fallbackResponse = "I'm experiencing some difficulties understanding your request at the moment. Please try again.";
      this.conversationContext.history.push({
        role: 'assistant',
        content: fallbackResponse,
        timestamp: Date.now(),
      });
      return { text: fallbackResponse, intent: "error", confidence: 1.0 };
    }
  }

  private clearHistory(): boolean {
    this.conversationContext.history = [];
    return true;
  }

  private setPreference(key: string, value: unknown): void {
    this.conversationContext.preferences[key] = value;
  }
}
