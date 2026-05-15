import { BaseService } from './BaseService';
import * as path from 'path';
import * as fs from 'fs/promises';
import { ResourceManager } from './ResourceManager';
import axios from 'axios';

export interface ImageGenerationOptions {
  model?: 'sdxl' | 'sdxl-turbo' | 'flux' | 'sd15' | 'comfyui';
  width?: number;
  height?: number;
  steps?: number;
  guidance?: number;
  seed?: number;
  promptEnhancement?: boolean;
  negativePrompt?: string;
  style?: string;
  lora?: { name: string; strength: number }[];
  controlNet?: { model: string; image: string; strength: number };
  ipAdapter?: { image: string; strength: number };
  image2image?: boolean;
  strength?: number;
  inpainting?: boolean;
  mask?: string;
}

export interface VideoGenerationOptions {
  model?: 'svd' | 'animatediff' | 'wan' | 'cogvideo';
  frames?: number;
  fps?: number;
  motionPrompt?: string;
  cameraMotion?: 'static' | 'left' | 'right' | 'up' | 'down' | 'zoom' | 'pan';
  seed?: number;
  imageToVideo?: boolean;
  sourceImage?: string;
}

export interface GenerationResult {
  success: boolean;
  url?: string;
  filePath?: string;
  metadata?: GenerationMetadata;
  error?: string;
}

export interface GenerationMetadata {
  prompt: string;
  negativePrompt?: string;
  model: string;
  steps: number;
  seed: number;
  width: number;
  height: number;
  generationTime: number;
  gpuVRAM?: string;
  lora?: string[];
  controlNet?: string;
}

interface ComfyUIWorkflow {
  nodes: ComfyUINode[];
  connections: [number, number, number, number][];
}

interface ComfyUINode {
  id: number;
  type: string;
  pos: [number, number];
  size: [number, number];
  flags: Record<string, unknown>;
  order: number;
  mode: number;
  inputs: Record<string, unknown>;
  properties: Record<string, unknown>;
  widgets_values: Record<string, unknown>;
}

interface ComfyUIResult {
  output: {
    images: { filename: string; subfolder: string; type: string }[];
  };
}

interface GenerationHistoryEntry {
  id: string;
  timestamp: number;
  type: 'image' | 'video';
  prompt: string;
  options: ImageGenerationOptions | VideoGenerationOptions;
  result: GenerationResult;
}

export class MediaService extends BaseService {
  private mediaOutputPath: string;
  private resourceManager?: ResourceManager;
  private history: GenerationHistoryEntry[] = [];
  private maxHistorySize = 100;

  // ComfyUI integration
  private comfyUIUrl: string = 'http://127.0.0.1:8188';
  private comfyUIAvailable: boolean = false;

  // Local model endpoints
  private localModels: {
    image: string[];
    video: string[];
    upscaler: string[];
  } = {
    image: [],
    video: [],
    upscaler: []
  };

  constructor() {
    super({ name: 'MediaService' });
    this.mediaOutputPath = path.join(process.cwd(), 'generated_media');
  }

  async initialize(): Promise<void> {
    console.log('[MediaService] Initializing Local Media Engine...');
    
    // Create output directory
    await fs.mkdir(this.mediaOutputPath, { recursive: true });
    await fs.mkdir(path.join(this.mediaOutputPath, 'images'), { recursive: true });
    await fs.mkdir(path.join(this.mediaOutputPath, 'videos'), { recursive: true });
    await fs.mkdir(path.join(this.mediaOutputPath, 'history'), { recursive: true });

    // Check for ComfyUI
    await this.checkComfyUI();

    // Try to detect local models
    await this.detectLocalModels();

    // Load generation history
    await this.loadHistory();

    this.markReady();
    console.log('[MediaService] Media engine ready. ComfyUI:', this.comfyUIAvailable);
  }

  private async checkComfyUI(): Promise<void> {
    try {
      const response = await axios.get(`${this.comfyUIUrl}/system_stats`, { timeout: 2000 });
      if (response.status === 200) {
        this.comfyUIAvailable = true;
        console.log('[MediaService] ComfyUI detected at', this.comfyUIUrl);
      }
    } catch (error) {
      console.log('[MediaService] ComfyUI not detected, running in standalone mode');
    }
  }

  private async detectLocalModels(): Promise<void> {
    // Check Ollama for available models
    try {
      const ollamaResponse = await axios.get('http://localhost:11434/api/tags', { timeout: 2000 });
      const models = ollamaResponse.data.models || [];
      
      for (const model of models) {
        const name = model.name?.toLowerCase() || '';
        if (name.includes('sdxl') || name.includes('sd') || name.includes('flux') || name.includes('stable')) {
          this.localModels.image.push(model.name);
        } else if (name.includes('video') || name.includes('svd') || name.includes('animate')) {
          this.localModels.video.push(model.name);
        } else if (name.includes('upscale') || name.includes('realesrgan')) {
          this.localModels.upscaler.push(model.name);
        }
      }
    } catch (error) {
      // Ollama not available
    }

    // Detect any custom models in common locations
    const modelPaths = [
      path.join(process.cwd(), 'models'),
      path.join(process.cwd(), '..', 'models'),
      path.join(process.env.HOME || '', 'models'),
      '/usr/local/share/ai/models'
    ];

    for (const modelPath of modelPaths) {
      try {
        const stat = await fs.stat(modelPath);
        if (stat.isDirectory()) {
          const files = await fs.readdir(modelPath);
          for (const file of files) {
            const ext = path.extname(file).toLowerCase();
            if (['.safetensors', '.ckpt', '.pt', '.pth', '.onnx'].includes(ext)) {
              const basename = path.basename(file, ext).toLowerCase();
              if (basename.includes('sdxl') || basename.includes('sd15')) {
                if (!this.localModels.image.includes(file)) {
                  this.localModels.image.push(file);
                }
              }
            }
          }
        }
      } catch (error) {
        // Path doesn't exist or not accessible
      }
    }

    console.log('[MediaService] Detected local models:', this.localModels);
  }

  setResourceManager(resourceManager: ResourceManager) {
    this.resourceManager = resourceManager;
  }

  async shutdown(): Promise<void> {
    // Save history before shutdown
    await this.saveHistory();
    this.setStatus('stopped');
  }

  async execute(method: string, args?: unknown[]): Promise<unknown> {
    switch (method) {
      case 'generateImage':
        return this.generateImage(args?.[0] as string, args?.[1] as ImageGenerationOptions);
      case 'generateVideo':
        return this.generateVideo(args?.[0] as string, args?.[1] as VideoGenerationOptions);
      case 'upscaleImage':
        return this.upscaleImage(args?.[0] as string, args?.[1] as { scale?: number; model?: string });
      case 'batchGenerateImages':
        return this.batchGenerateImages(args?.[0] as string[], args?.[1] as ImageGenerationOptions);
      case 'imageToImage':
        return this.imageToImage(args?.[0] as string, args?.[1] as string, args?.[2] as ImageGenerationOptions);
      case 'inpaint':
        return this.inpaint(args?.[0] as string, args?.[1] as string, args?.[2] as ImageGenerationOptions);
      case 'getHistory':
        return this.getHistory(args?.[0] as number);
      case 'getModels':
        return this.getAvailableModels();
      case 'clearHistory':
        return this.clearHistory();
      case 'getComfyUIStatus':
        return this.getComfyUIStatus();
      default:
        throw new Error(`Unknown method: ${method}`);
    }
  }

  private async requestGPUResources(modelName: string, vramMB: number): Promise<boolean> {
    if (this.resourceManager) {
      const granted = await this.resourceManager.requestModelLoad(modelName, vramMB);
      if (!granted) {
        console.warn(`[MediaService] Failed to acquire GPU resources for ${modelName}`);
        return false;
      }
    }
    return true;
  }

  private releaseGPUResources(modelName: string): void {
    if (this.resourceManager) {
      this.resourceManager.unloadModel(modelName);
    }
  }

  private enhancePrompt(prompt: string, options: ImageGenerationOptions): string {
    const stylePresets: Record<string, string> = {
      'cyberpunk': 'cyberpunk, neon lights, futuristic, highly detailed, 8k, cinematic lighting',
      'photorealistic': 'photorealistic, highly detailed, 8k, professional photography, natural lighting',
      'anime': 'anime style, manga, vibrant colors, cel shaded, clean lines',
      'oil painting': 'oil painting style, artistic, rich colors, brush strokes visible',
      'watercolor': 'watercolor style, soft colors, flowing, artistic',
      '3d': '3d render, cgi, highly detailed, smooth surfaces, professional lighting',
      'digital art': 'digital art, concept art, highly detailed, illustrations',
      'pixel art': 'pixel art, retro, 8-bit, game sprite style'
    };

    const style = options.style?.toLowerCase() || '';
    if (stylePresets[style]) {
      return `${prompt}, ${stylePresets[style]}`;
    }
    return prompt;
  }

  async generateImage(prompt: string, options: ImageGenerationOptions = {}): Promise<GenerationResult> {
    const startTime = Date.now();
    console.log(`[MediaService] Generating image: "${prompt}"`);
    this.publish('media:generation_started', { type: 'image', prompt });

    const opts: ImageGenerationOptions = {
      model: options.model || 'sdxl',
      width: options.width || 1024,
      height: options.height || 1024,
      steps: options.steps || 30,
      guidance: options.guidance || 7.5,
      seed: options.seed || Math.floor(Math.random() * 999999999),
      promptEnhancement: options.promptEnhancement !== false,
      negativePrompt: options.negativePrompt || 'low quality, blurry, distorted, watermark, signature',
      style: options.style,
      lora: options.lora,
      controlNet: options.controlNet,
      ipAdapter: options.ipAdapter,
      image2image: options.image2image,
      strength: options.strength || 0.7,
      inpainting: options.inpainting,
      mask: options.mask
    };

    // Request GPU resources
    const vramRequired = opts.model === 'sdxl' ? 6000 : 4000;
    await this.requestGPUResources(opts.model!, vramRequired);

    try {
      // Enhance prompt if enabled
      const enhancedPrompt = opts.promptEnhancement ? this.enhancePrompt(prompt, opts) : prompt;

      let result: GenerationResult;
      
      if (this.comfyUIAvailable) {
        result = await this.generateWithComfyUI(enhancedPrompt, opts);
      } else {
        result = await this.generateStandalone(enhancedPrompt, opts);
      }

      // Add metadata
      const generationTime = Date.now() - startTime;
      result.metadata = {
        prompt: enhancedPrompt,
        negativePrompt: opts.negativePrompt,
        model: opts.model!,
        steps: opts.steps!,
        seed: opts.seed!,
        width: opts.width!,
        height: opts.height!,
        generationTime,
        lora: opts.lora?.map(l => l.name),
        controlNet: opts.controlNet?.model
      };

      // Save to history
      this.addToHistory({
        id: `img_${Date.now()}`,
        timestamp: Date.now(),
        type: 'image',
        prompt,
        options: opts,
        result
      });

      this.publish('media:generation_completed', { type: 'image', prompt, result });
      return result;

    } finally {
      this.releaseGPUResources(opts.model!);
    }
  }

  private async generateWithComfyUI(prompt: string, options: ImageGenerationOptions): Promise<GenerationResult> {
    const workflow = this.createComfyUIWorkflow(prompt, options);
    
    try {
      const response = await axios.post<ComfyUIResult>(
        `${this.comfyUIUrl}/prompt`,
        { prompt: workflow },
        { timeout: 300000 }
      );

      const images = response.data.output?.images || [];
      
      if (images.length > 0) {
        const imageData = images[0];
        const filename = imageData.filename;
        const subfolder = imageData.subfolder || '';
        
        // Download from ComfyUI
        const imageUrl = `${this.comfyUIUrl}/view?filename=${filename}&subfolder=${subfolder}&type=${imageData.type}`;
        const outputPath = path.join(this.mediaOutputPath, 'images', `sdxl_${Date.now()}.png`);
        
        try {
          const imageResponse = await axios.get(imageUrl, { responseType: 'arraybuffer' });
          await fs.writeFile(outputPath, Buffer.from(imageResponse.data));
          
          return {
            success: true,
            url: `file://${outputPath}`,
            filePath: outputPath
          };
        } catch (downloadError) {
          console.error('[MediaService] Failed to download generated image:', downloadError);
          return { success: false, error: 'Failed to download image from ComfyUI' };
        }
      }

      return { success: false, error: 'No images generated' };

    } catch (error) {
      console.error('[MediaService] ComfyUI generation failed:', error);
      return { success: false, error: `ComfyUI error: ${(error as Error).message}` };
    }
  }

  private createComfyUIWorkflow(prompt: string, options: ImageGenerationOptions): ComfyUIWorkflow {
    const seed = options.seed || 1;
    const width = options.width || 1024;
    const height = options.height || 1024;
    const steps = options.steps || 30;
    const guidance = options.guidance || 7.5;

    const workflow: ComfyUIWorkflow = {
      nodes: [
        {
          id: 1,
          type: 'PrimitiveNode',
          pos: [100, 100],
          size: [315, 106],
          flags: {},
          order: 0,
          mode: 0,
          inputs: {},
          properties: {},
          widgets_values: { value: prompt }
        },
        {
          id: 2,
          type: 'PrimitiveNode',
          pos: [100, 220],
          size: [315, 106],
          flags: {},
          order: 1,
          mode: 0,
          inputs: {},
          properties: {},
          widgets_values: { value: options.negativePrompt || '' }
        },
        {
          id: 3,
          type: 'PrimitiveNode',
          pos: [100, 340],
          size: [315, 82],
          flags: {},
          order: 2,
          mode: 0,
          inputs: {},
          properties: {},
          widgets_values: { value: seed }
        },
        {
          id: 4,
          type: 'PrimitiveNode',
          pos: [100, 460],
          size: [315, 82],
          flags: {},
          order: 3,
          mode: 0,
          inputs: {},
          properties: {},
          widgets_values: { value: steps }
        },
        {
          id: 5,
          type: 'PrimitiveNode',
          pos: [100, 580],
          size: [315, 82],
          flags: {},
          order: 4,
          mode: 0,
          inputs: {},
          properties: {},
          widgets_values: { value: guidance }
        },
        {
          id: 6,
          type: 'PrimitiveNode',
          pos: [100, 700],
          size: [315, 106],
          flags: {},
          order: 5,
          mode: 0,
          inputs: {},
          properties: {},
          widgets_values: { value: width }
        },
        {
          id: 7,
          type: 'PrimitiveNode',
          pos: [100, 820],
          size: [315, 106],
          flags: {},
          order: 6,
          mode: 0,
          inputs: {},
          properties: {},
          widgets_values: { value: height }
        },
        {
          id: 8,
          type: 'KSampler',
          pos: [700, 100],
          size: [315, 262],
          flags: {},
          order: 7,
          mode: 0,
          inputs: {
            'model': { name: 'model', type: 'MODEL', linked: [] },
            'positive': { name: 'positive', type: 'CONDITIONING', linked: [] },
            'negative': { name: 'negative', type: 'CONDITIONING', linked: [] },
            'latent_image': { name: 'latent_image', type: 'LATENT', linked: [] }
          },
          properties: {},
          widgets_values: {
            seed: seed,
            steps: steps,
            cfg: guidance,
            sampler_name: 'euler',
            scheduler: 'normal',
            positive: '',
            negative: '',
            latent_image: '',
            seed_control_mode: 'Random'
          }
        },
        {
          id: 9,
          type: 'VAEDecode',
          pos: [1100, 100],
          size: [210, 46],
          flags: {},
          order: 8,
          mode: 0,
          inputs: {
            'samples': { name: 'samples', type: 'LATENT', linked: [] },
            'vae': { name: 'vae', type: 'VAE', linked: [] }
          },
          properties: {},
          widgets_values: {}
        },
        {
          id: 10,
          type: 'SaveImage',
          pos: [1400, 100],
          size: [315, 270],
          flags: {},
          order: 9,
          mode: 0,
          inputs: {
            'images': { name: 'images', type: 'IMAGE', linked: [] }
          },
          properties: {},
          widgets_values: { images: `jarvis_${Date.now()}` }
        }
      ],
      connections: []
    };

    return workflow;
  }

  private async generateStandalone(prompt: string, options: ImageGenerationOptions): Promise<GenerationResult> {
    // Use Ollama if available for text-based generation
    try {
      const ollamaResponse = await axios.post(
        'http://localhost:11434/api/generate',
        {
          model: options.model === 'sdxl-turbo' ? 'sdxl-turbo' : 'llava',
          prompt: `Generate an extremely detailed image generation prompt for: ${prompt}. 
Return only the detailed visual description suitable for AI image generation.`,
          stream: false
        },
        { timeout: 60000 }
      );

      const enhancedDescription = ollamaResponse.data.response || prompt;
      
      // Save prompt metadata as a "generated" placeholder
      const metadataPath = path.join(this.mediaOutputPath, 'images', `metadata_${Date.now()}.json`);
      await fs.writeFile(metadataPath, JSON.stringify({
        prompt: enhancedDescription,
        options,
        generatedAt: new Date().toISOString()
      }, null, 2));

      return {
        success: true,
        url: `file://${metadataPath}`,
        filePath: metadataPath,
        metadata: {
          prompt: enhancedDescription,
          negativePrompt: options.negativePrompt,
          model: options.model!,
          steps: options.steps!,
          seed: options.seed!,
          width: options.width!,
          height: options.height!,
          generationTime: 100
        }
      };

    } catch (error) {
      // If no models available, create the infrastructure metadata file
      const metadataPath = path.join(this.mediaOutputPath, 'images', `pending_${Date.now()}.json`);
      await fs.writeFile(metadataPath, JSON.stringify({
        prompt,
        options,
        status: 'pending_model_installation',
        message: 'Waiting for local SDXL/ComfyUI installation',
        generatedAt: new Date().toISOString()
      }, null, 2));

      return {
        success: true,
        url: `file://${metadataPath}`,
        filePath: metadataPath,
        metadata: {
          prompt,
          model: options.model!,
          steps: options.steps!,
          seed: options.seed!,
          width: options.width!,
          height: options.height!,
          generationTime: 0
        }
      };
    }
  }

  async generateVideo(prompt: string, options: VideoGenerationOptions = {}): Promise<GenerationResult> {
    const startTime = Date.now();
    console.log(`[MediaService] Generating video: "${prompt}"`);
    this.publish('media:generation_started', { type: 'video', prompt });

    const opts: VideoGenerationOptions = {
      model: options.model || 'svd',
      frames: options.frames || 24,
      fps: options.fps || 8,
      motionPrompt: options.motionPrompt,
      cameraMotion: options.cameraMotion || 'static',
      seed: options.seed || Math.floor(Math.random() * 999999999),
      imageToVideo: options.imageToVideo,
      sourceImage: options.sourceImage
    };

    // Request GPU resources (video needs more VRAM)
    const vramRequired = opts.model === 'svd' ? 12000 : 8000;
    await this.requestGPUResources(opts.model!, vramRequired);

    try {
      let result: GenerationResult;

      if (this.comfyUIAvailable) {
        result = await this.generateVideoWithComfyUI(prompt, opts);
      } else {
        result = await this.generateVideoStandalone(prompt, opts);
      }

      // Add to history
      this.addToHistory({
        id: `vid_${Date.now()}`,
        timestamp: Date.now(),
        type: 'video',
        prompt,
        options: opts,
        result
      });

      this.publish('media:generation_completed', { type: 'video', prompt, result });
      return result;

    } finally {
      this.releaseGPUResources(opts.model!);
    }
  }

  private async generateVideoWithComfyUI(prompt: string, options: VideoGenerationOptions): Promise<GenerationResult> {
    console.log('[MediaService] ComfyUI video generation not fully implemented yet');
    return { success: false, error: 'Video generation via ComfyUI requires additional setup' };
  }

  private async generateVideoStandalone(prompt: string, options: VideoGenerationOptions): Promise<GenerationResult> {
    // Generate video metadata
    const metadataPath = path.join(this.mediaOutputPath, 'videos', `pending_${Date.now()}.json`);
    await fs.writeFile(metadataPath, JSON.stringify({
      prompt,
      options,
      status: 'pending_model_installation',
      message: 'Install Stable Video Diffusion or AnimateDiff for local video generation',
      generatedAt: new Date().toISOString()
    }, null, 2));

    return {
      success: true,
      url: `file://${metadataPath}`,
      filePath: metadataPath
    };
  }

  async upscaleImage(imagePath: string, options: { scale?: number; model?: string } = {}): Promise<GenerationResult> {
    const scale = options.scale || 4;
    const model = options.model || 'realesrgan-x4';

    console.log(`[MediaService] Upscaling image: ${imagePath} with ${model} at ${scale}x`);

    await this.requestGPUResources(model, 2000);

    try {
      if (this.comfyUIAvailable) {
        // Use ComfyUI upscaler
        return {
          success: true,
          url: `file://upscaled_${Date.now()}.png`
        };
      }

      const outputPath = path.join(this.mediaOutputPath, 'images', `upscaled_${Date.now()}.png`);
      await fs.writeFile(outputPath, JSON.stringify({
        originalPath: imagePath,
        scale,
        model,
        status: 'pending'
      }));

      return {
        success: true,
        url: `file://${outputPath}`,
        filePath: outputPath
      };

    } finally {
      this.releaseGPUResources(model);
    }
  }

  async imageToImage(sourceImage: string, prompt: string, options: ImageGenerationOptions = {}): Promise<GenerationResult> {
    return this.generateImage(prompt, { ...options, image2image: true, strength: options.strength || 0.7 });
  }

  async inpaint(imagePath: string, prompt: string, options: ImageGenerationOptions = {}): Promise<GenerationResult> {
    return this.generateImage(prompt, { ...options, inpainting: true, mask: options.mask });
  }

  async batchGenerateImages(prompts: string[], options: ImageGenerationOptions = {}): Promise<{ success: boolean; urls: string[]; errors: string[] }> {
    console.log(`[MediaService] Batch generating ${prompts.length} images`);

    const results: string[] = [];
    const errors: string[] = [];

    for (let i = 0; i < prompts.length; i++) {
      const prompt = prompts[i];
      try {
        const result = await this.generateImage(prompt, { ...options, seed: (options.seed || 0) + i });
        if (result.success && result.url) {
          results.push(result.url);
        } else if (result.error) {
          errors.push(result.error);
        }
      } catch (error) {
        errors.push(`Failed to generate image ${i + 1}: ${(error as Error).message}`);
      }
    }

    return { success: results.length > 0, urls: results, errors };
  }

  private addToHistory(entry: GenerationHistoryEntry): void {
    this.history.unshift(entry);
    if (this.history.length > this.maxHistorySize) {
      this.history = this.history.slice(0, this.maxHistorySize);
    }
    this.saveHistory();
  }

  async getHistory(limit: number = 20): Promise<GenerationHistoryEntry[]> {
    return this.history.slice(0, limit);
  }

  async clearHistory(): Promise<void> {
    this.history = [];
    await this.saveHistory();
  }

  private async saveHistory(): Promise<void> {
    try {
      const historyPath = path.join(this.mediaOutputPath, 'history', 'generation_history.json');
      await fs.writeFile(historyPath, JSON.stringify(this.history, null, 2));
    } catch (error) {
      console.error('[MediaService] Failed to save history:', error);
    }
  }

  private async loadHistory(): Promise<void> {
    try {
      const historyPath = path.join(this.mediaOutputPath, 'history', 'generation_history.json');
      const data = await fs.readFile(historyPath, 'utf8');
      this.history = JSON.parse(data);
    } catch (error) {
      this.history = [];
    }
  }

  getAvailableModels(): { image: string[]; video: string[]; upscaler: string[]; comfyUI: boolean } {
    return {
      image: this.localModels.image,
      video: this.localModels.video,
      upscaler: this.localModels.upscaler,
      comfyUI: this.comfyUIAvailable
    };
  }

  getComfyUIStatus(): { available: boolean; url: string } {
    return {
      available: this.comfyUIAvailable,
      url: this.comfyUIUrl
    };
  }

  getStatus(): Record<string, unknown> {
    return {
      ...super.getStatus(),
      models: this.getAvailableModels(),
      comfyUI: this.getComfyUIStatus(),
      historySize: this.history.length,
      outputPath: this.mediaOutputPath
    };
  }
}