import { BaseService } from './BaseService';
import fs from 'fs/promises';
import path from 'path';

export enum LogLevel {
  DEBUG = 'DEBUG',
  INFO = 'INFO',
  WARN = 'WARN',
  ERROR = 'ERROR',
  CRITICAL = 'CRITICAL',
}

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  source: string;
  message: string;
  metadata?: Record<string, any>;
  traceId?: string;
  spanId?: string;
}

export class Logger extends BaseService {
  private logFilePath: string;
  private performanceMetrics: { [key: string]: { count: number; totalTime: number; minTime: number; maxTime: number } } = {};
  private crashReports: any[] = [];

  constructor() {
    super({ name: 'Logger' });
    this.logFilePath = path.join(process.env.APPDATA || process.env.HOME || '.', 'jarvis-ai-os', 'system.log');
  }

  async initialize(): Promise<void> {
    try {
      await fs.mkdir(path.dirname(this.logFilePath), { recursive: true });
      await this.log(LogLevel.INFO, 'SYSTEM', 'Logger initialized. Secure logging active.');
    } catch (error) {
      console.error('Failed to initialize logger file:', error);
    }
    
    // Global listener for all events via EventBus for tracing and analytics
    this.subscribe('*', (event) => {
      // Basic event tracing
      this.log(LogLevel.DEBUG, event.source, `[${event.type}] ${JSON.stringify(event.payload)}`, { eventType: event.type, payload: event.payload });

      // Performance metrics for specific events (e.g., agent step completion)
      if (event.type === 'agent:step_started') {
        const stepId = event.payload.stepId;
        if (stepId) {
          this.performanceMetrics[`step_exec_${stepId}`] = { count: 0, totalTime: 0, minTime: Infinity, maxTime: 0 };
          (this.performanceMetrics[`step_exec_${stepId}`] as any).startTime = Date.now();
        }
      } else if (event.type === 'agent:step_completed' || event.type === 'agent:step_failed') {
        const stepId = event.payload.stepId;
        if (stepId && (this.performanceMetrics[`step_exec_${stepId}`] as any)?.startTime) {
          const duration = Date.now() - (this.performanceMetrics[`step_exec_${stepId}`] as any).startTime;
          const metrics = this.performanceMetrics[`step_exec_${stepId}`];
          metrics.count++;
          metrics.totalTime += duration;
          metrics.minTime = Math.min(metrics.minTime, duration);
          metrics.maxTime = Math.max(metrics.maxTime, duration);
          this.log(LogLevel.INFO, 'PERF', `Step ${stepId} completed in ${duration}ms`, { stepId, duration, status: event.type });
        }
      }
    });

    // Catch unhandled promise rejections and uncaught exceptions
    process.on('unhandledRejection', (reason, promise) => {
      this.log(LogLevel.CRITICAL, 'UNHANDLED_REJECTION', 'Unhandled Promise Rejection', { reason, promise });
      this.captureCrashReport('Unhandled Promise Rejection', { reason, promise });
    });

    process.on('uncaughtException', (error, origin) => {
      this.log(LogLevel.CRITICAL, 'UNCAUGHT_EXCEPTION', 'Uncaught Exception', { error: error.message, stack: error.stack, origin });
      this.captureCrashReport('Uncaught Exception', { error: error.message, stack: error.stack, origin });
      // Optionally, exit the process after logging for uncaught exceptions
      // process.exit(1);
    });

    this.markReady();
  }

  async shutdown(): Promise<void> {
    await this.log(LogLevel.INFO, 'SYSTEM', 'Logger shutting down.');
    this.setStatus('stopped');
  }

  async execute(method: string, args?: unknown[]): Promise<unknown> {
    switch (method) {
      case 'log':
        return this.log(args?.[0] as LogLevel, args?.[1] as string, args?.[2] as string, args?.[3] as Record<string, any>);
      case 'getPerformanceMetrics':
        return this.getPerformanceMetrics();
      case 'getCrashReports':
        return this.getCrashReports();
      case 'clearCrashReports':
        return this.clearCrashReports();
      default:
        throw new Error(`Unknown method: ${method}`);
    }
  }

  public async log(level: LogLevel, source: string, message: string, metadata?: Record<string, any>, traceId?: string, spanId?: string) {
    const timestamp = new Date().toISOString();
    const logEntry: LogEntry = {
      timestamp,
      level,
      source,
      message,
      metadata,
      traceId,
      spanId,
    };

    const logString = JSON.stringify(logEntry);
    console.log(`[${level}] [${source}] ${message}`); // Always log to console

    try {
      await fs.appendFile(this.logFilePath, logString + '\n');
    } catch (error) {
      console.error('Failed to write to log file:', error);
    }
    this.publish('log:new_entry', logEntry);
  }

  private getPerformanceMetrics() {
    // Calculate averages and reset if needed
    const metricsSummary: Record<string, any> = {};
    for (const key in this.performanceMetrics) {
      const metrics = this.performanceMetrics[key];
      metricsSummary[key] = {
        ...metrics,
        averageTime: metrics.count > 0 ? metrics.totalTime / metrics.count : 0,
      };
    }
    return metricsSummary;
  }

  private captureCrashReport(type: string, details: any) {
    const report = {
      id: `crash-${Date.now()}`,
      timestamp: new Date().toISOString(),
      type,
      details,
      systemInfo: {
        platform: process.platform,
        arch: process.arch,
        nodeVersion: process.version,
        uptime: process.uptime(),
        memoryUsage: process.memoryUsage(),
      },
    };
    this.crashReports.push(report);
    this.publish('logger:crash_report', report);
    // In a real system, this would send the report to a crash reporting service
    console.error('CRASH REPORT CAPTURED:', report);
  }

  private getCrashReports() {
    return this.crashReports;
  }

  private clearCrashReports() {
    this.crashReports = [];
    return { success: true };
  }
}
