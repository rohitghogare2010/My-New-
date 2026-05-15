import { BaseService } from './BaseService';
import { AgentCoordinator } from './AgentCoordinator';

export class VoiceService extends BaseService {
  private isListening: boolean = false;
  private isSpeaking: boolean = false;
  private agentCoordinator?: AgentCoordinator;
  private speechRecognition: any; // Placeholder for Web Speech API or similar
  private speechSynthesis: any; // Placeholder for Web Speech API or similar
  private wakeWordDetected: boolean = false;
  private currentUtterance: SpeechSynthesisUtterance | null = null;

  constructor() {
    super({ name: 'VoiceService' });
    // Initialize Web Speech API (or mock for Electron context)
    if (typeof window !== 'undefined' && 'SpeechRecognition' in window || 'webkitSpeechRecognition' in window) {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      this.speechRecognition = new SpeechRecognition();
      this.speechRecognition.continuous = false;
      this.speechRecognition.interimResults = false;
      this.speechRecognition.lang = 'en-US'; // Default language

      this.speechRecognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        console.log(`[VoiceService] Speech Recognition Result: ${transcript}`);
        this.processSpeechInput(transcript);
      };

      this.speechRecognition.onerror = (event: any) => {
        console.error('[VoiceService] Speech recognition error:', event.error);
        this.publish('voice:recognition_error', { error: event.error });
        this.isListening = false;
      };

      this.speechRecognition.onend = () => {
        if (this.isListening) {
          // Restart listening if continuous is desired and not explicitly stopped
          // this.speechRecognition.start();
        }
      };
    } else {
      console.warn('[VoiceService] Web Speech API not supported in this environment. Using mock voice input.');
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.speechSynthesis = window.speechSynthesis;
    } else {
      console.warn('[VoiceService] Web Speech Synthesis API not supported. Using mock voice output.');
    }
  }

  async initialize(): Promise<void> {
    console.log('[VoiceService] Initializing Neural Voice Pipeline (Whisper + Piper)...');
    this.markReady();
  }

  setAgentCoordinator(coordinator: AgentCoordinator) {
    this.agentCoordinator = coordinator;
  }

  async shutdown(): Promise<void> {
    this.isListening = false;
    this.isSpeaking = false;
    if (this.speechRecognition) {
      this.speechRecognition.stop();
    }
    if (this.speechSynthesis) {
      this.speechSynthesis.cancel();
    }
    this.setStatus('stopped');
  }

  async execute(method: string, args?: unknown[]): Promise<unknown> {
    switch (method) {
      case 'startListening':
        return this.startListening();
      case 'stopListening':
        return this.stopListening();
      case 'speak':
        return this.speak(args?.[0] as string, args?.[1] as string);
      case 'setLanguage':
        return this.setLanguage(args?.[0] as string);
      default:
        throw new Error(`Unknown method: ${method}`);
    }
  }

  private async startListening(): Promise<{ success: boolean; message?: string }> {
    if (this.isListening) return { success: true, message: 'Already listening' };

    this.isListening = true;
    this.wakeWordDetected = false;
    console.log('[VoiceService] VAD Active. Listening for wake word "Jarvis"...');
    this.publish('voice:listening_started', { timestamp: Date.now() });

    if (this.speechRecognition) {
      this.speechRecognition.start();
    } else {
      // Simulate wake word detection and speech input
      setTimeout(() => {
        console.log('[VoiceService] (Simulated) Wake word "Jarvis" detected!');
        this.wakeWordDetected = true;
        this.publish('voice:wake_word_detected', { timestamp: Date.now() });
        setTimeout(() => {
          const simulatedSpeech = "Jarvis, create a new React app";
          this.processSpeechInput(simulatedSpeech);
        }, 1000); // Simulate a short pause after wake word
      }, 3000); // Simulate VAD listening for 3 seconds
    }

    return { success: true, message: 'Listening started' };
  }

  private async stopListening(): Promise<{ success: boolean; message?: string }> {
    if (!this.isListening) {
      return { success: false, message: 'Not listening' };
    }
    this.isListening = false;
    if (this.speechRecognition) {
      this.speechRecognition.stop();
    }
    console.log('[VoiceService] Stopped listening.');
    this.publish('voice:listening_stopped', { timestamp: Date.now() });
    return { success: true, message: 'Listening stopped' };
  }

  private async speak(text: string, lang: string = 'en-US'): Promise<{ success: boolean; message?: string }> {
    if (this.isSpeaking) {
      // Interruption handling: stop current speech if new one comes in
      console.log('[VoiceService] Interruption detected. Stopping current speech.');
      if (this.speechSynthesis && this.currentUtterance) {
        this.speechSynthesis.cancel();
      }
      this.publish('voice:speaking_interrupted', { timestamp: Date.now() });
    }

    this.isSpeaking = true;
    console.log(`[VoiceService] Speaking: "${text}" (lang: ${lang})`);
    this.publish('voice:speaking_started', { text, timestamp: Date.now() });

    if (this.speechSynthesis) {
      this.currentUtterance = new SpeechSynthesisUtterance(text);
      this.currentUtterance.lang = lang;
      this.speechSynthesis.speak(this.currentUtterance);

      return new Promise((resolve) => {
        this.currentUtterance!.onend = () => {
          this.isSpeaking = false;
          this.publish('voice:speaking_finished', { text, timestamp: Date.now() });
          resolve({ success: true });
        };
        this.currentUtterance!.onerror = (event: any) => {
          this.isSpeaking = false;
          console.error('[VoiceService] Speech synthesis error:', event.error);
          this.publish('voice:speaking_error', { error: event.error });
          resolve({ success: false, message: event.error });
        };
      });
    } else {
      // Simulate speaking time
      await new Promise(resolve => setTimeout(resolve, text.length * 50));
      this.isSpeaking = false;
      this.publish('voice:speaking_finished', { text, timestamp: Date.now() });
      return { success: true };
    }
  }

  private async processSpeechInput(speechText: string): Promise<void> {
    console.log(`[VoiceService] Speech input received: "${speechText}"`);
    this.publish('voice:speech_to_text', { text: speechText, timestamp: Date.now() });

    // Integrate with Whisper STT here in a real implementation
    // For now, directly pass to AgentCoordinator
    if (this.agentCoordinator) {
      await this.agentCoordinator.execute('processRequest', [speechText]);
    } else {
      console.warn('[VoiceService] AgentCoordinator not set, cannot process speech input.');
    }
  }

  private setLanguage(lang: string): { success: boolean; message?: string } {
    if (this.speechRecognition) {
      this.speechRecognition.lang = lang;
      this.publish('voice:language_set', { lang });
      return { success: true, message: `Language set to ${lang}` };
    } else {
      return { success: false, message: 'Speech Recognition API not available to set language.' };
    }
  }

  // Placeholder for streaming voice input (e.g., from microphone to STT service)
  private startStreamingVoiceInput() {
    console.log('[VoiceService] (Simulated) Starting streaming voice input...');
    // In a real implementation, this would capture audio from the microphone
    // and send it in chunks to a streaming STT service.
    this.publish('voice:streaming_input_started', { timestamp: Date.now() });
  }

  private stopStreamingVoiceInput() {
    console.log('[VoiceService] (Simulated) Stopping streaming voice input...');
    this.publish('voice:streaming_input_stopped', { timestamp: Date.now() });
  }
}
