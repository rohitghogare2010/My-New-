import { BaseService } from './BaseService';
import fs from 'fs/promises';
import path from 'path';
import { app } from 'electron';
import { LLMService } from './LLMService';

export interface MemoryEntry {
  id: string;
  type: 'conversation' | 'task' | 'project' | 'user_preference' | 'episodic' | 'code_context';
  content: any;
  embedding?: number[];
  timestamp: number;
  metadata?: any;
  summary?: string; // Add summary field
}

export class MemoryManager extends BaseService {
  private shortTermMemory: MemoryEntry[] = [];
  private episodicMemory: MemoryEntry[] = [];
  private memoryFilePath: string;
  private llmService?: LLMService;

  constructor() {
    super({ name: 'MemoryManager' });
    const userDataPath = app?.getPath('userData') || '.';
    this.memoryFilePath = path.join(userDataPath, 'jarvis-ai-os', 'memory.json');
  }

  async initialize(): Promise<void> {
    console.log('[MemoryManager] Initializing Cognitive Storage System...');
    try {
      await fs.mkdir(path.dirname(this.memoryFilePath), { recursive: true });
      if (await this.fileExists(this.memoryFilePath)) {
        const data = await fs.readFile(this.memoryFilePath, 'utf-8');
        this.episodicMemory = JSON.parse(data);
        console.log(`[MemoryManager] Loaded ${this.episodicMemory.length} entries from long-term memory.`);
      }
    } catch (error) {
      console.log('[MemoryManager] No existing memory found, starting fresh.');
    }
    
    this.subscribe('ai:response', async (event) => {
      const entry = this.addEntry('conversation', {
        prompt: event.payload.prompt,
        response: event.payload.text
      });
      // Optionally summarize conversation entries
      if (this.llmService) {
        entry.summary = await this.llmService.summarizeConversation([`User: ${event.payload.prompt}`, `AI: ${event.payload.text}`]);
        this.publish('memory:updated', entry);
      }
    });

    this.markReady();
  }

  setLLMService(llmService: LLMService) {
    this.llmService = llmService;
  }

  private async fileExists(path: string): Promise<boolean> {
    try {
      await fs.access(path);
      return true;
    } catch {
      return false;
    }
  }

  async shutdown(): Promise<void> {
    await this.persistMemory();
    this.setStatus('stopped');
  }

  async execute(method: string, args?: unknown[]): Promise<unknown> {
    switch (method) {
      case 'addEntry':
        return this.addEntry(args?.[0] as any, args?.[1], args?.[2]);
      case 'queryMemory':
        return this.queryMemory(args?.[0] as string, args?.[1] as number);
      case 'getShortTerm':
        return this.shortTermMemory;
      case 'summarizeMemory':
        return this.summarizeMemory(args?.[0] as MemoryEntry[]);
      default:
        throw new Error(`Unknown method: ${method}`);
    }
  }

  public addEntry(type: MemoryEntry['type'], content: any, metadata?: any): MemoryEntry {
    const entry: MemoryEntry = {
      id: Math.random().toString(36).substring(7),
      type,
      content,
      timestamp: Date.now(),
      metadata,
      embedding: this.generateMockEmbedding(JSON.stringify(content))
    };
    
    this.shortTermMemory.push(entry);
    this.episodicMemory.push(entry);
    
    if (this.shortTermMemory.length > 50) {
      this.shortTermMemory.shift();
    }

    console.log(`[MemoryManager] New memory stored: ${entry.id}`);
    this.publish('memory:added', entry);
    return entry;
  }

  private generateMockEmbedding(text: string): number[] {
    // In a real implementation, call Ollama /embeddings
    return Array.from({ length: 128 }, () => Math.random());
  }

  private async queryMemory(query: string, limit: number = 10): Promise<MemoryEntry[]> {
    console.log(`[MemoryManager] Querying memory for: ${query}`);
    const queryEmbedding = this.generateMockEmbedding(query);

    const results = this.episodicMemory.map(entry => {
      const contentStr = JSON.stringify(entry.content).toLowerCase();
      let score = 0;

      // Keyword matching
      const keywords = query.toLowerCase().split(/\s+/).filter(Boolean);
      keywords.forEach(kw => {
        if (contentStr.includes(kw)) score += 1;
      });

      // Type boosting (e.g., exact matches in task/project are more relevant)
      if (entry.type === 'task' && contentStr.includes(query.toLowerCase())) score += 2;
      if (entry.type === 'project' && contentStr.includes(query.toLowerCase())) score += 2;

      // Recency boost: more recent memories get a higher score
      const ageInHours = (Date.now() - entry.timestamp) / (1000 * 60 * 60);
      score += Math.max(0, 5 - ageInHours / 24); // Max 5 points for very recent, decays over time

      // Embedding similarity (mocked for now)
      if (entry.embedding) {
        score += this.cosineSimilarity(queryEmbedding, entry.embedding) * 5; // Max 5 points for similarity
      }
      
      return { entry, score };
    })
    .filter(res => res.score > 0) // Only return relevant entries
    .sort((a, b) => b.score - a.score) // Sort by score descending
    .map(res => res.entry);

    return results.slice(0, limit);
  }

  private cosineSimilarity(vec1: number[], vec2: number[]): number {
    if (vec1.length === 0 || vec2.length === 0) return 0;
    const dotProduct = vec1.reduce((sum, val, i) => sum + val * vec2[i], 0);
    const magnitude1 = Math.sqrt(vec1.reduce((sum, val) => sum + val * val, 0));
    const magnitude2 = Math.sqrt(vec2.reduce((sum, val) => sum + val * val, 0));
    if (magnitude1 === 0 || magnitude2 === 0) return 0;
    return dotProduct / (magnitude1 * magnitude2);
  }

  private async summarizeMemory(entries: MemoryEntry[]): Promise<string> {
    if (!this.llmService) {
      return 'LLMService not available for summarization.';
    }
    const contentToSummarize = entries.map(e => JSON.stringify(e.content)).join('\n\n');
    const prompt = `Summarize the following memory entries:
${contentToSummarize}

Provide a concise summary.`;
    try {
      const response = await this.llmService.generate(prompt, { systemPrompt: 'You are a helpful assistant that summarizes memory entries.' });
      return response.text;
    } catch (error) {
      console.error('[MemoryManager] Memory summarization error:', error);
      return 'Failed to summarize memory entries.';
    }
  }

  private async persistMemory(): Promise<void> {
    try {
      await fs.writeFile(this.memoryFilePath, JSON.stringify(this.episodicMemory, null, 2));
      console.log('[MemoryManager] Memory persisted to disk.');
    } catch (error) {
      console.error('[MemoryManager] Failed to persist memory:', error);
    }
  }
}
