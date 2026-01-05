import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createFileWriter } from '../../../src/utils/fileWriter.js';
import { EventEmitter } from 'events';

// Mock logger
vi.mock('../../../src/utils/logger.js', () => ({
  error: vi.fn()
}));

// Mock fs.createWriteStream
const mockWriteStreams = new Map();
vi.mock('fs', () => {
  const EventEmitter = require('events');
  
  class MockWriteStream extends EventEmitter {
    constructor(path) {
      super();
      this.path = path;
      this.buffer = '';
      this.writable = true;
      mockWriteStreams.set(path, this);
    }
    
    write(chunk) {
      this.buffer += chunk;
      return true;
    }
    
    end(callback) {
      this.writable = false;
      if (callback) {
        process.nextTick(() => callback(null));
      }
      this.emit('close');
      return this;
    }
    
    getContent() {
      return this.buffer;
    }
  }
  
  return {
    default: {
      createWriteStream(path) {
        return new MockWriteStream(path);
      }
    }
  };
});

describe('FileWriter', () => {
  beforeEach(() => {
    mockWriteStreams.clear();
  });

  describe('createFileWriter', () => {
    it('should create a writer instance', () => {
      const writer = createFileWriter('/test/output.csv');
      
      expect(writer).toBeDefined();
      expect(typeof writer.writeLine).toBe('function');
      expect(typeof writer.close).toBe('function');
    });
  });

  describe('writeLine', () => {
    it('should write line to file', async () => {
      const writer = createFileWriter('/test/output.csv');
      writer.writeLine('2025-12-31T10:00:00Z,Banco1,Transfer');
      await writer.close();

      const stream = mockWriteStreams.get('/test/output.csv');
      expect(stream).toBeDefined();
      expect(stream.getContent()).toBe('2025-12-31T10:00:00Z,Banco1,Transfer\n');
    });

    it('should add newline automatically', async () => {
      const writer = createFileWriter('/test/output.csv');
      writer.writeLine('line1');
      writer.writeLine('line2');
      await writer.close();

      const stream = mockWriteStreams.get('/test/output.csv');
      expect(stream.getContent()).toBe('line1\nline2\n');
    });

    it('should write multiple lines sequentially', async () => {
      const writer = createFileWriter('/test/output.csv');
      writer.writeLine('line1');
      writer.writeLine('line2');
      writer.writeLine('line3');
      await writer.close();

      const stream = mockWriteStreams.get('/test/output.csv');
      const content = stream.getContent();
      const lines = content.trim().split('\n');
      expect(lines).toHaveLength(3);
      expect(lines[0]).toBe('line1');
      expect(lines[1]).toBe('line2');
      expect(lines[2]).toBe('line3');
    });

    it('should handle empty lines', async () => {
      const writer = createFileWriter('/test/output.csv');
      writer.writeLine('');
      await writer.close();

      const stream = mockWriteStreams.get('/test/output.csv');
      expect(stream.getContent()).toBe('\n');
    });
  });

  describe('close', () => {
    it('should close the writer and finalize file', async () => {
      const writer = createFileWriter('/test/output.csv');
      writer.writeLine('line1');
      
      await writer.close();

      const stream = mockWriteStreams.get('/test/output.csv');
      expect(stream).toBeDefined();
      expect(stream.writable).toBe(false);
      expect(stream.getContent()).toBe('line1\n');
    });

    it('should resolve promise on successful close', async () => {
      const writer = createFileWriter('/test/output.csv');
      writer.writeLine('line1');
      
      await expect(writer.close()).resolves.toBeUndefined();
    });

    it('should reject promise on close error', async () => {
      const writer = createFileWriter('/test/output.csv');
      writer.writeLine('line1');
      
      // Get the stream and modify its end method to error
      const stream = mockWriteStreams.get('/test/output.csv');
      const originalEnd = stream.end.bind(stream);
      stream.end = function(callback) {
        if (callback) {
          process.nextTick(() => callback(new Error('Close failed')));
        }
        return this;
      };
      
      // Should reject with error
      await expect(writer.close()).rejects.toThrow('Close failed');
      
      // Restore
      stream.end = originalEnd;
    });
  });
});
