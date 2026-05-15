import { BaseService } from './BaseService';
import crypto from 'crypto';
import { app } from 'electron';
import path from 'path';
import fs from 'fs/promises';

export class SecurityService extends BaseService {
  private encryptionKey: Buffer; // Key for symmetric encryption
  private credentialVaultPath: string;

  constructor() {
    super({ name: 'SecurityService' });
    // In a real app, this key would be securely managed (e.g., KMS, user input, hardware module)
    // For demonstration, we derive it from a simple string.
    this.encryptionKey = crypto.scryptSync('super-secret-jarvis-key', 'salt', 32); // 32 bytes for AES-256
    const userDataPath = app?.getPath('userData') || '.';
    this.credentialVaultPath = path.join(userDataPath, 'jarvis-ai-os', 'credentials.json.enc');
  }

  async initialize(): Promise<void> {
    console.log('[SecurityService] Initializing Secure Core...');
    await fs.mkdir(path.dirname(this.credentialVaultPath), { recursive: true });
    this.markReady();
  }

  async shutdown(): Promise<void> {
    this.setStatus('stopped');
  }

  async execute(method: string, args?: unknown[]): Promise<unknown> {
    switch (method) {
      case 'encrypt':
        return this.encrypt(args?.[0] as string);
      case 'decrypt':
        return this.decrypt(args?.[0] as string);
      case 'storeCredential':
        return this.storeCredential(args?.[0] as string, args?.[1] as string);
      case 'retrieveCredential':
        return this.retrieveCredential(args?.[0] as string);
      case 'validateIPC':
        return this.validateIPC(args?.[0] as string, args?.[1] as any);
      case 'checkPermission':
        return this.checkPermission(args?.[0] as string, args?.[1] as string);
      default:
        throw new Error(`Unknown method: ${method}`);
    }
  }

  private encrypt(text: string): string {
    const iv = crypto.randomBytes(16); // Initialization vector
    const cipher = crypto.createCipheriv('aes-256-cbc', this.encryptionKey, iv);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    return iv.toString('hex') + ':' + encrypted;
  }

  private decrypt(encryptedText: string): string {
    const textParts = encryptedText.split(':');
    const iv = Buffer.from(textParts.shift()!, 'hex');
    const encryptedData = Buffer.from(textParts.join(':'), 'hex');
    const decipher = crypto.createDecipheriv('aes-256-cbc', this.encryptionKey, iv);
    let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  }

  private async storeCredential(key: string, value: string): Promise<boolean> {
    try {
      const encryptedValue = this.encrypt(value);
      let vault: Record<string, string> = {};
      if (await this.fileExists(this.credentialVaultPath)) {
        const encryptedVault = await fs.readFile(this.credentialVaultPath, 'utf-8');
        vault = JSON.parse(this.decrypt(encryptedVault));
      }
      vault[key] = encryptedValue;
      await fs.writeFile(this.credentialVaultPath, this.encrypt(JSON.stringify(vault)), 'utf-8');
      this.publish('security:credential_stored', { key });
      return true;
    } catch (error) {
      console.error('[SecurityService] Failed to store credential:', error);
      return false;
    }
  }

  private async retrieveCredential(key: string): Promise<string | null> {
    try {
      if (await this.fileExists(this.credentialVaultPath)) {
        const encryptedVault = await fs.readFile(this.credentialVaultPath, 'utf-8');
        const vault: Record<string, string> = JSON.parse(this.decrypt(encryptedVault));
        const encryptedValue = vault[key];
        if (encryptedValue) {
          this.publish('security:credential_retrieved', { key });
          return this.decrypt(encryptedValue);
        }
      }
      return null;
    } catch (error) {
      console.error('[SecurityService] Failed to retrieve credential:', error);
      return null;
    }
  }

  private async fileExists(path: string): Promise<boolean> {
    try {
      await fs.access(path);
      return true;
    } catch {
      return false;
    }
  }

  private validateIPC(channel: string, data: any): boolean {
    // Implement robust IPC validation logic here
    // For example, check if the channel is allowed, sanitize data, etc.
    console.log(`[SecurityService] Validating IPC channel: ${channel}, data: ${JSON.stringify(data)}`);
    // Placeholder: always return true for now, but in production, this would be strict.
    return true;
  }

  private checkPermission(pluginId: string, permission: string): boolean {
    // Implement a granular permission system for plugins
    // This would typically involve a manifest where plugins declare permissions
    // and a user-facing prompt for approval.
    console.log(`[SecurityService] Checking permission '${permission}' for plugin '${pluginId}'`);
    // Placeholder: always return true for now
    return true;
  }
}
