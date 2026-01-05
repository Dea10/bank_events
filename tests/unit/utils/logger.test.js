import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { info, error, warn } from '../../../src/utils/logger.js';
import path from 'path';
import { vol, fs as memfs } from 'memfs';

// Mock fs module using memfs
vi.mock('fs', async () => {
  const { fs } = await import('memfs');
  return {
    default: fs,
    ...fs
  };
});

// Import fs after mocking
import fs from 'fs';

describe('Logger', () => {
  const logsDir = 'logs';

  beforeEach(() => {
    vol.reset();
    // Clear any existing log files
    if (vol.existsSync(logsDir)) {
      vol.rmSync(logsDir, { recursive: true });
    }
  });

  afterEach(() => {
    vol.reset();
  });

  describe('info', () => {
    it('should write info log to file', () => {
      info('TEST', 'Test message', { key: 'value' });

      const logFiles = vol.readdirSync(logsDir);
      expect(logFiles.length).toBeGreaterThan(0);
      
      const logFile = path.join(logsDir, logFiles[0]);
      const content = vol.readFileSync(logFile, 'utf8');
      
      expect(content).toContain('[INFO]');
      expect(content).toContain('[TEST]');
      expect(content).toContain('Test message');
    });

    it('should format timestamp correctly', () => {
      info('TEST', 'Test message');

      const logFiles = vol.readdirSync(logsDir);
      const logFile = path.join(logsDir, logFiles[0]);
      const content = vol.readFileSync(logFile, 'utf8');
      
      // Check timestamp format: YYYY-MM-DD HH:mm:ss
      const timestampMatch = content.match(/\[(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})\]/);
      expect(timestampMatch).toBeTruthy();
    });

    it('should include metadata in log', () => {
      info('TEST', 'Test message', { file: 'test.csv', count: 5 });

      const logFiles = vol.readdirSync(logsDir);
      const logFile = path.join(logsDir, logFiles[0]);
      const content = vol.readFileSync(logFile, 'utf8');
      
      expect(content).toContain('file:');
      expect(content).toContain('count:');
    });

    it('should create logs directory if it does not exist', () => {
      expect(vol.existsSync(logsDir)).toBe(false);
      
      info('TEST', 'Test message');
      
      expect(vol.existsSync(logsDir)).toBe(true);
    });
  });

  describe('error', () => {
    it('should write error log to file', () => {
      const testError = new Error('Test error');
      error('TEST', 'Error occurred', testError, { file: 'test.csv' });

      const logFiles = vol.readdirSync(logsDir);
      const logFile = path.join(logsDir, logFiles[0]);
      const content = vol.readFileSync(logFile, 'utf8');
      
      expect(content).toContain('[ERROR]');
      expect(content).toContain('[TEST]');
      expect(content).toContain('Error occurred');
      expect(content).toContain('Test error');
    });

    it('should handle Error objects', () => {
      const testError = new Error('Test error message');
      error('TEST', 'Error occurred', testError);

      const logFiles = vol.readdirSync(logsDir);
      const logFile = path.join(logsDir, logFiles[0]);
      const content = vol.readFileSync(logFile, 'utf8');
      
      expect(content).toContain('Error: Test error message');
    });

    it('should handle string errors', () => {
      error('TEST', 'Error occurred', 'String error message');

      const logFiles = vol.readdirSync(logsDir);
      const logFile = path.join(logsDir, logFiles[0]);
      const content = vol.readFileSync(logFile, 'utf8');
      
      expect(content).toContain('Error: String error message');
    });

    it('should handle null error gracefully', () => {
      error('TEST', 'Error occurred', null);

      const logFiles = vol.readdirSync(logsDir);
      const logFile = path.join(logsDir, logFiles[0]);
      const content = vol.readFileSync(logFile, 'utf8');
      
      expect(content).toContain('[ERROR]');
      expect(content).toContain('Error occurred');
    });
  });

  describe('warn', () => {
    it('should write warning log to file', () => {
      warn('TEST', 'Warning message', { key: 'value' });

      const logFiles = vol.readdirSync(logsDir);
      const logFile = path.join(logsDir, logFiles[0]);
      const content = vol.readFileSync(logFile, 'utf8');
      
      expect(content).toContain('[WARN]');
      expect(content).toContain('[TEST]');
      expect(content).toContain('Warning message');
    });
  });

  describe('daily rotation', () => {
    it('should create log file with date in filename', () => {
      info('TEST', 'Test message');

      const logFiles = vol.readdirSync(logsDir);
      const logFile = logFiles[0];
      
      // Should match pattern: merge-YYYY-MM-DD.log
      expect(logFile).toMatch(/^merge-\d{4}-\d{2}-\d{2}\.log$/);
    });

    it('should append to same file on same day', () => {
      info('TEST', 'Message 1');
      info('TEST', 'Message 2');

      const logFiles = vol.readdirSync(logsDir);
      expect(logFiles.length).toBe(1);
      
      const logFile = path.join(logsDir, logFiles[0]);
      const content = vol.readFileSync(logFile, 'utf8');
      
      expect(content.split('\n').filter(l => l.trim()).length).toBe(2);
    });
  });

  describe('error handling', () => {
    it('should not throw errors when logging fails', () => {
      // Use vi.spyOn to mock appendFileSync to throw error
      const appendFileSyncSpy = vi.spyOn(fs, 'appendFileSync').mockImplementation(() => {
        throw new Error('Write failed');
      });

      // Should not throw, should fallback to console
      expect(() => {
        info('TEST', 'Test message');
      }).not.toThrow();

      // Restore
      appendFileSyncSpy.mockRestore();
    });

    it('should not throw errors when directory creation fails', () => {
      // Use vi.spyOn to mock mkdirSync to throw error
      const mkdirSyncSpy = vi.spyOn(fs, 'mkdirSync').mockImplementation(() => {
        throw new Error('Permission denied');
      });

      // Should not throw, should fallback to console
      expect(() => {
        info('TEST', 'Test message');
      }).not.toThrow();

      // Restore
      mkdirSyncSpy.mockRestore();
    });
  });
});
