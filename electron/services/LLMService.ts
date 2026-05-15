import { BaseService } from './BaseService';
import axios from 'axios';
import { MemoryManager, MemoryEntry } from './MemoryManager';

interface LLMConfig {
  provider: 'ollama' | 'mock';
  model: string;
  endpoint: string;
  temperature?: number;
  maxTokens?: number;
}

interface GenerationOptions {
  temperature?: number;
  maxTokens?: number;
  topP?: number;
  stop?: string[];
  stream?: boolean;
  context?: MemoryEntry[];
  tools?: any[];
  systemPrompt?: string;
  responseFormat?: { type: 'json_object' };
}

export class LLMService extends BaseService {
  private llmConfig: LLMConfig;
  private generationCount = 0;
  private totalTokensUsed = 0;
  private tools: any[] = [];
  private modelRoutes: Record<string, string> = {
    'coding': 'deepseek-coder',
    'reasoning': 'qwen',
    'general': 'llama3',
    'vision': 'llava',
    'summarization': 'llama3',
  };
  private memoryManager?: MemoryManager;

  constructor() {
    super({ name: 'LLMService' });
    
    this.llmConfig = {
      provider: 'ollama',
      model: 'llama3', // Default local model
      endpoint: 'http://localhost:11434',
      temperature: 0.7,
      maxTokens: 2048,
    };
  }

  public registerTool(tool: any) {
    this.tools.push(tool);
    console.log(`[LLMService] Tool registered: ${tool.name}`);
  }

  setMemoryManager(memoryManager: MemoryManager) {
    this.memoryManager = memoryManager;
  }

  async initialize(): Promise<void> {
    console.log('[LLMService] Initializing Local LLM Service (Ollama)...');
    
    try {
      await this.checkOllamaStatus();
      this.markReady();
      console.log(`[LLMService] Initialized with local provider: ${this.llmConfig.provider}`);
    } catch (error) {
      console.warn('[LLMService] Ollama not detected, falling back to mock mode for development');
      this.llmConfig.provider = 'mock';
      this.markReady();
    }
  }

  private async checkOllamaStatus(): Promise<boolean> {
    try {
      const response = await axios.get(`${this.llmConfig.endpoint}/api/tags`);
      return response.status === 200;
    } catch (error) {
      throw new Error('Ollama connection failed');
    }
  }

  async shutdown(): Promise<void> {
    this.setStatus('stopped');
  }

  async execute(method: string, args?: unknown[]): Promise<unknown> {
    switch (method) {
      case 'generate':
        return this.generate(args?.[0] as string, args?.[1] as GenerationOptions);
      case 'configure':
        return this.configureLLM(args?.[0] as Partial<LLMConfig>);
      case 'getConfig':
        return this.getConfig();
      case 'getStats':
        return this.getStats();
      case 'summarizeConversation':
        return this.summarizeConversation(args?.[0] as string[]);
      default:
        throw new Error(`Unknown method: ${method}`);
    }
  }

  async generate(prompt: string, options?: GenerationOptions): Promise<{
    text: string;
    model: string;
    tokens: number;
    finishReason: string;
    stream?: AsyncIterable<string>;
    getFullText?: () => Promise<string>;
  }> {
    const generationOptions = {
      temperature: options?.temperature ?? this.llmConfig.temperature ?? 0.7,
      maxTokens: options?.maxTokens ?? this.llmConfig.maxTokens ?? 2048,
      stream: options?.stream ?? false,
      systemPrompt: options?.systemPrompt,
      tools: options?.tools || this.tools,
      responseFormat: options?.responseFormat,
    };

    let selectedModel = this.llmConfig.model; // Default model
    // More sophisticated model routing based on prompt content or explicit request
    if (generationOptions.systemPrompt?.toLowerCase().includes('code generation') || prompt.toLowerCase().includes('code')) {
      selectedModel = this.modelRoutes['coding'];
    } else if (generationOptions.systemPrompt?.toLowerCase().includes('reasoning') || prompt.toLowerCase().includes('reason')) {
      selectedModel = this.modelRoutes['reasoning'];
    } else if (generationOptions.systemPrompt?.toLowerCase().includes('summarize') || prompt.toLowerCase().includes('summarize')) {
      selectedModel = this.modelRoutes['summarization'];
    } else if (generationOptions.systemPrompt?.toLowerCase().includes('vision') || prompt.toLowerCase().includes('image analysis')) {
      selectedModel = this.modelRoutes['vision'];
    } else {
      selectedModel = this.modelRoutes['general'];
    }

    try {
      if (this.llmConfig.provider === 'ollama') {
        return await this.callOllama(prompt, { ...generationOptions, model: selectedModel });
      } else {
        return this.mockResponse(prompt, generationOptions);
      }
    } catch (error) {
      console.error('[LLMService] Generation error:', error);
      return this.mockResponse(prompt, generationOptions);
    }
  }

  private async callOllama(prompt: string, options: GenerationOptions): Promise<any> {
    const messages: any[] = [];

    if (options.systemPrompt) {
      messages.push({ role: 'system', content: options.systemPrompt });
    }

    // Inject context from memory if available
    if (this.memoryManager && options.context) {
      options.context.forEach(entry => {
        messages.push({ role: 'system', content: `Memory Context: ${entry.content}` });
      });
    }

    messages.push({ role: 'user', content: prompt });

    const requestBody: any = {
      model: options.model || this.llmConfig.model,
      messages: messages,
      stream: options.stream,
      options: {
        temperature: options.temperature,
        num_predict: options.maxTokens,
      },
      format: options.responseFormat?.type === 'json_object' ? 'json' : undefined,
      // Ollama's tool calling is still evolving, this is a simplified representation
      // A more robust implementation would involve parsing tool definitions and handling tool_calls
      tools: options.tools && options.tools.length > 0 ? options.tools : undefined,
    };

    if (options.stream) {
      const response = await fetch(`${this.llmConfig.endpoint}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });

      if (!response.body) {
        throw new Error('Failed to get stream from Ollama');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let fullText = '';

      const stream = (async function* () {
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';

            for (const line of lines) {
              if (line.trim() === '') continue;
              try {
                const json = JSON.parse(line);
                if (json.message && json.message.content) {
                  fullText += json.message.content;
                  yield json.message.content;
                }
              } catch (e) {
                // console.warn('Failed to parse stream chunk:', e);
              }
            }
          }
          if (buffer) {
            try {
              const json = JSON.parse(buffer);
              if (json.message && json.message.content) {
                fullText += json.message.content;
                yield json.message.content;
              }
            } catch (e) {
              // console.warn('Failed to parse final stream chunk:', e);
            }
          }
        } finally {
          reader.releaseLock();
        }
      })();

      return {
        text: '', 
        model: options.model || this.llmConfig.model,
        tokens: 0, 
        finishReason: 'stream_ended',
        stream: stream,
        getFullText: async () => {
          for await (const chunk of stream) { /* consume stream */ }
          return fullText;
        }
      };

    } else {
      const response = await axios.post(`${this.llmConfig.endpoint}/api/chat`, requestBody);

      this.generationCount++;
      const text = response.data.message.content;
      const tokens = response.data.eval_count || Math.floor(text.length / 4);
      this.totalTokensUsed += tokens;

      this.publish('ai:response', {
        prompt,
        text: text,
        model: this.llmConfig.model
      });

      return {
        text: text,
        model: this.llmConfig.model,
        tokens: tokens,
        finishReason: 'stop',
      };
    }
  }

  private mockResponse(prompt: string, options: GenerationOptions): any {
    const responses = [
      `[OFFLINE MODE] I understand you're asking about: "${prompt.slice(0, 50)}...". As your JARVIS assistant, I'm ready to help with any tasks you need.`,
      `[LOCAL AI] Processing your request regarding: "${prompt.slice(0, 40)}...". I'll analyze this and provide a comprehensive response.`,
    ];

    const randomResponse = responses[Math.floor(Math.random() * responses.length)];
    const tokens = Math.floor(randomResponse.length / 4);

    return {
      text: randomResponse,
      model: 'mock-local-v1',
      tokens,
      finishReason: 'stop',
      stream: (async function* () { yield randomResponse; })()
    };
  }

  private configureLLM(config: Partial<LLMConfig>): void {
    this.llmConfig = { ...this.llmConfig, ...config };
  }

  private getConfig(): LLMConfig {
    return { ...this.llmConfig };
  }

  private getStats() {
    return {
      generations: this.generationCount,
      totalTokens: this.totalTokensUsed,
      isOffline: this.llmConfig.provider === 'ollama' || this.llmConfig.provider === 'mock',
      gpu: {
        vramUsed: '2.4GB', // Mock data
        vramTotal: '8GB',
        temperature: '54°C'
      }
    };
  }

  private async summarizeConversation(conversationHistory: string[]): Promise<string> {
    if (!this.llmConfig) {
      throw new Error('LLMService not initialized for summarization');
    }

    const prompt = `Summarize the following conversation:
${conversationHistory.join('\n')}

Provide a concise summary.`;

    try {
      const response = await this.generate(prompt, { systemPrompt: 'You are a helpful assistant that summarizes conversations.', model: this.modelRoutes['summarization'] });
      return response.text;
    } catch (error) {
      console.error('[LLMService] Conversation summarization error:', error);
      return 'Failed to summarize conversation.';
    }
  }
}
