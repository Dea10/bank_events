import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createFileReader } from '../../../src/utils/fileReader.js';
import fs from 'fs';
import readline from 'readline';
import { vol } from 'memfs';

// Mock logger
vi.mock('../../../src/utils/logger.js', () => ({
  error: vi.fn()
}));

// Mock fs
vi.mock('fs', () => {
  const { fs } = require('memfs');
  return { default: fs };
});

describe('FileReader', () => {
  beforeEach(() => {
    vol.reset();
  });

  describe('createFileReader', () => {
    it('should create a reader instance', () => {
      vol.fromJSON({
        '/test/file.csv': 'TIMESTAMP,BANK,EVENT\n2025-12-31T10:00:00Z,Banco1,Transfer'
      });

      const reader = createFileReader('/test/file.csv');
      
      expect(reader).toBeDefined();
      expect(typeof reader.readLine).toBe('function');
      expect(typeof reader.close).toBe('function');
    });
  });

  describe('readLine', () => {
    it('should skip header and read first data line', async () => {
      vol.fromJSON({
        '/test/file.csv': 'TIMESTAMP,BANK,EVENT\n2025-12-31T10:00:00Z,Banco1,Transfer'
      });

      const reader = createFileReader('/test/file.csv');
      const line = await reader.readLine();
      
      expect(line).toBe('2025-12-31T10:00:00Z,Banco1,Transfer');
      reader.close();
    });

    it('should read multiple lines sequentially', async () => {
      vol.fromJSON({
        '/test/file.csv': 'TIMESTAMP,BANK,EVENT\n2025-12-31T10:00:00Z,Banco1,Transfer\n2025-12-31T10:05:00Z,Banco1,Cash'
      });

      const reader = createFileReader('/test/file.csv');
      
      const line1 = await reader.readLine();
      expect(line1).toBe('2025-12-31T10:00:00Z,Banco1,Transfer');
      
      const line2 = await reader.readLine();
      expect(line2).toBe('2025-12-31T10:05:00Z,Banco1,Cash');
      
      const line3 = await reader.readLine();
      expect(line3).toBe(null);
      
      reader.close();
    });

    it('should return null when file ends', async () => {
      vol.fromJSON({
        '/test/file.csv': 'TIMESTAMP,BANK,EVENT\n2025-12-31T10:00:00Z,Banco1,Transfer'
      });

      const reader = createFileReader('/test/file.csv');
      
      await reader.readLine(); // Skip header and read data
      const line = await reader.readLine(); // Should be null
      
      expect(line).toBe(null);
      reader.close();
    });

    it('should handle empty file (only header)', async () => {
      vol.fromJSON({
        '/test/file.csv': 'TIMESTAMP,BANK,EVENT'
      });

      const reader = createFileReader('/test/file.csv');
      const line = await reader.readLine();
      
      expect(line).toBe(null);
      reader.close();
    });

    it('should handle file with only header and empty line', async () => {
      vol.fromJSON({
        '/test/file.csv': 'TIMESTAMP,BANK,EVENT\n'
      });

      const reader = createFileReader('/test/file.csv');
      const line = await reader.readLine();
      
      // Should return empty string or null depending on implementation
      expect(line === null || line === '').toBe(true);
      reader.close();
    });
  });

  describe('close', () => {
    it('should close the reader', () => {
      vol.fromJSON({
        '/test/file.csv': 'TIMESTAMP,BANK,EVENT\n2025-12-31T10:00:00Z,Banco1,Transfer'
      });

      const reader = createFileReader('/test/file.csv');
      
      // Should not throw
      expect(() => {
        reader.close();
      }).not.toThrow();
    });

    it('should allow reading after close (graceful)', async () => {
      vol.fromJSON({
        '/test/file.csv': 'TIMESTAMP,BANK,EVENT\n2025-12-31T10:00:00Z,Banco1,Transfer'
      });

      const reader = createFileReader('/test/file.csv');
      reader.close();
      
      // Reading after close may return null or throw, both are acceptable
      const line = await reader.readLine();
      expect(line === null || line === undefined).toBe(true);
    });
  });
});
