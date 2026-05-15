import { BaseService } from './BaseService';
import { LLMService } from './LLMService';
import { MemoryManager, MemoryEntry } from './MemoryManager';
import fs from 'fs/promises';
import path from 'path';

export class LearningService extends BaseService {
  private llmService?: LLMService;
  private memoryManager?: MemoryManager;

  constructor() {
    super({ name: 'LearningService' });
  }

  async initialize(): Promise<void> {
    console.log('[LearningService] Initializing Continuous Knowledge Extraction Engine...');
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
    switch (method) {
      case 'indexLocalFiles':
        return this.indexLocalFiles(args?.[0] as string);
      case 'searchKnowledge':
        return this.searchKnowledge(args?.[0] as string);
      case 'summarizeWeb':
        return this.summarizeWeb(args?.[0] as string);
      case 'extractTranscript':
        return this.extractTranscript(args?.[0] as string);
      case 'analyzeMetadata':
        return this.analyzeMetadata(args?.[0] as string);
      case 'contextualLearn':
        return this.contextualLearn(args?.[0] as string);
      default:
        throw new Error(`Unknown method: ${method}`);
    }
  }

  private async indexLocalFiles(directory: string) {
    console.log(`[LearningService] Semantic indexing: ${directory}`);
    this.publish('learning:indexing_started', { directory });

    const filesToIndex: string[] = [];
    const walk = async (currentPath: string) => {
      const entries = await fs.readdir(currentPath, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(currentPath, entry.name);
        if (entry.isDirectory()) {
          await walk(fullPath);
        } else if (entry.isFile()) {
          filesToIndex.push(fullPath);
        }
      }
    };
    await walk(directory);

    const indexedCount = filesToIndex.length;
    for (const filePath of filesToIndex) {
      try {
        const content = await fs.readFile(filePath, 'utf-8');
        if (this.memoryManager) {
          const metadata = await this.analyzeMetadata(filePath);
          const summary = await this.summarizeContent(content);
          this.memoryManager.addEntry('code_context', content, { filePath, summary, metadata });
        }
      } catch (error) {
        console.warn(`[LearningService] Failed to index file ${filePath}:`, error);
      }
    }

    this.publish('learning:indexing_completed', { directory, indexedCount });
    return { success: true, indexedCount };
  }

  private async searchKnowledge(query: string) {
    console.log(`[LearningService] RAG Query: ${query}`);
    if (!this.memoryManager) {
      return { success: false, error: 'MemoryManager not available for knowledge search.' };
    }
    const relevantMemories = await this.memoryManager.queryMemory(query);
    if (relevantMemories.length > 0) {
      const context = relevantMemories.map(mem => mem.content).join('\n\n');
      return { success: true, context };
    } else {
      return { success: true, context: 'No relevant knowledge found.' };
    }
  }

  private async summarizeWeb(url: string) {
    console.log(`[LearningService] Web Extraction & Summarization: ${url}`);
    if (!this.llmService) {
      return { success: false, error: 'LLMService not available for web summarization.' };
    }
    // In a real scenario, this would involve web scraping first
    const mockContent = `This is a mock content from ${url}. It talks about various AI advancements and their impact on society.`;
    const summary = await this.llmService.generate(`Summarize the following web content: ${mockContent}`, { systemPrompt: 'You are a helpful assistant that summarizes web content.' });
    if (this.memoryManager) {
      this.memoryManager.addEntry('episodic', mockContent, { url, summary: summary.text });
    }
    return { success: true, summary: summary.text };
  }

  private async extractTranscript(mediaPath: string) {
    console.log(`[LearningService] Extracting transcript from: ${mediaPath}`);
    // In a real scenario, integrate with a speech-to-text service (e.g., Whisper)
    const mockTranscript = `[MOCK TRANSCRIPT] This is a simulated transcript for the media file at ${mediaPath}. The content discusses AI and its applications.`;
    if (this.memoryManager) {
      this.memoryManager.addEntry('episodic', mockTranscript, { mediaPath, type: 'transcript' });
    }
    return { success: true, transcript: mockTranscript };
  }

  private async analyzeMetadata(filePath: string) {
    console.log(`[LearningService] Analyzing metadata for: ${filePath}`);
    // In a real scenario, extract file metadata (creation date, author, file type, etc.)
    const stats = await fs.stat(filePath);
    const metadata = {
      fileName: path.basename(filePath),
      fileType: path.extname(filePath),
      size: stats.size,
      createdAt: stats.birthtime.toISOString(),
      modifiedAt: stats.mtime.toISOString(),
      // Add more sophisticated analysis like code language detection, etc.
    };
    if (this.memoryManager) {
      this.memoryManager.addEntry('episodic', metadata, { filePath, type: 'metadata' });
    }
    return { success: true, metadata };
  }

  private async contextualLearn(input: string) {
    console.log(`[LearningService] Performing contextual learning for: ${input}`);
    if (!this.llmService || !this.memoryManager) {
      return { success: false, error: 'LLMService or MemoryManager not available for contextual learning.' };
    }
    // Retrieve relevant context
    const contextEntries = await this.memoryManager.queryMemory(input, 5); // Get top 5 relevant memories
    const contextText = contextEntries.map(e => e.content).join('\n\n');

    const prompt = `Based on the following context, provide a concise learning summary or insight related to "${input}":\n\nContext:\n${contextText}\n\nLearning:`;
    const learning = await this.llmService.generate(prompt, { systemPrompt: 'You are a helpful assistant that extracts and summarizes learning from context.' });
    if (this.memoryManager) {
      this.memoryManager.addEntry('episodic', learning.text, { originalInput: input, type: 'learning_summary' });
    }
    return { success: true, learning: learning.text };
  }

  private async summarizeContent(content: string): Promise<string> {
    if (!this.llmService) {
      return 'LLMService not available for summarization.';
    }
    const prompt = `Summarize the following content concisely:\n\n${content}`; 
    const response = await this.llmService.generate(prompt, { systemPrompt: 'You are a helpful assistant that summarizes content.' });
    return response.text;
  }
}
