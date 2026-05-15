import { EventEmitter } from 'events';

export interface JarvisEvent {
  type: string;
  source: string;
  payload: any;
  timestamp: number;
}

export class EventBus extends EventEmitter {
  private static instance: EventBus;

  private constructor() {
    super();
    // Increase max listeners for large number of services
    this.setMaxListeners(100);
  }

  public static getInstance(): EventBus {
    if (!EventBus.instance) {
      EventBus.instance = new EventBus();
    }
    return EventBus.instance;
  }

  public publish(type: string, source: string, payload: any): void {
    const event: JarvisEvent = {
      type,
      source,
      payload,
      timestamp: Date.now(),
    };
    
    console.log(`[EventBus] ${source} -> ${type}`);
    this.emit(type, event);
    this.emit('*', event); // Global listener
  }

  public subscribe(type: string, listener: (event: JarvisEvent) => void): void {
    this.on(type, listener);
  }

  public unsubscribe(type: string, listener: (event: JarvisEvent) => void): void {
    this.removeListener(type, listener);
  }
}
