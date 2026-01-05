import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createFileWriter } from '../../../src/utils/fileWriter.js';
import { EventEmitter } from 'events';

// Mock logger
vi.mock('../../../src/utils/logger.js', () => ({
  error: vi.fn()
}));

// Mock fs.createWriteStream and fs.statSync
const mockWriteStreams = new Map();
const mockFileSizes = new Map();
vi.mock('fs', () => {
  const EventEmitter = require('events');
  
  class MockWriteStream extends EventEmitter {
    constructor(path, options = {}) {
      super();
      this.path = path;
      this.buffer = options.flags === 'a' && mockFileSizes.has(path) 
        ? mockFileSizes.get(path).content || ''
        : '';
      this.writable = true;
      this.options = options;
      mockWriteStreams.set(path, this);
    }
    
    write(chunk) {
      this.buffer += chunk;
      return true;
    }
    
    end(callback) {
      this.writable = false;
      // Save content for append mode simulation
      mockFileSizes.set(this.path, { content: this.buffer, size: Buffer.byteLength(this.buffer, 'utf8') });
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
      createWriteStream(path, options) {
        return new MockWriteStream(path, options);
      },
      existsSync(path) {
        return mockFileSizes.has(path);
      },
      statSync(path) {
        if (mockFileSizes.has(path)) {
          return {
            size: mockFileSizes.get(path).size || 0
          };
        }
        return { size: 0 };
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

  describe('append mode', () => {
    it('should append to existing file when append is true', async () => {
      // Create initial file content
      const initialContent = 'line1\nline2\n';
      mockFileSizes.set('/test/output.csv', {
        content: initialContent,
        size: Buffer.byteLength(initialContent, 'utf8')
      });

      const writer = createFileWriter('/test/output.csv', { append: true });
      writer.writeLine('line3');
      await writer.close();

      const stream = mockWriteStreams.get('/test/output.csv');
      expect(stream.getContent()).toBe('line1\nline2\nline3\n');
    });

    it('should overwrite file when append is false', async () => {
      // Create initial file content
      const initialContent = 'old1\nold2\n';
      mockFileSizes.set('/test/output.csv', {
        content: initialContent,
        size: Buffer.byteLength(initialContent, 'utf8')
      });

      const writer = createFileWriter('/test/output.csv', { append: false });
      writer.writeLine('new1');
      await writer.close();

      const stream = mockWriteStreams.get('/test/output.csv');
      expect(stream.getContent()).toBe('new1\n');
    });

    it('should create new file when append is true but file does not exist', async () => {
      const writer = createFileWriter('/test/newfile.csv', { append: true });
      writer.writeLine('line1');
      await writer.close();

      const stream = mockWriteStreams.get('/test/newfile.csv');
      expect(stream.getContent()).toBe('line1\n');
    });
  });

  describe('byte tracking', () => {
    it('should not have getBytesWritten when trackBytes is false', () => {
      const writer = createFileWriter('/test/output.csv');
      
      expect(writer.getBytesWritten).toBeUndefined();
    });

    it('should have getBytesWritten when trackBytes is true', () => {
      const writer = createFileWriter('/test/output.csv', { trackBytes: true });
      
      expect(writer.getBytesWritten).toBeDefined();
      expect(typeof writer.getBytesWritten).toBe('function');
    });

    it('should track bytes written when trackBytes is enabled', async () => {
      const writer = createFileWriter('/test/output.csv', { trackBytes: true });
      
      expect(writer.getBytesWritten()).toBe(0);
      
      writer.writeLine('line1');
      const bytesAfterFirst = writer.getBytesWritten();
      expect(bytesAfterFirst).toBeGreaterThan(0);
      
      writer.writeLine('line2');
      const bytesAfterSecond = writer.getBytesWritten();
      expect(bytesAfterSecond).toBeGreaterThan(bytesAfterFirst);
      
      await writer.close();
    });

    it('should account for existing file size when append and trackBytes are both true', async () => {
      const initialContent = 'line1\n';
      const initialSize = Buffer.byteLength(initialContent, 'utf8');
      mockFileSizes.set('/test/output.csv', {
        content: initialContent,
        size: initialSize
      });

      const writer = createFileWriter('/test/output.csv', { append: true, trackBytes: true });
      
      // Should start with initial file size
      expect(writer.getBytesWritten()).toBe(initialSize);
      
      writer.writeLine('line2');
      const bytesAfterWrite = writer.getBytesWritten();
      expect(bytesAfterWrite).toBeGreaterThan(initialSize);
      
      await writer.close();
    });

    it('should start from 0 when append is false and trackBytes is true', async () => {
      const initialContent = 'old1\n';
      mockFileSizes.set('/test/output.csv', {
        content: initialContent,
        size: Buffer.byteLength(initialContent, 'utf8')
      });

      const writer = createFileWriter('/test/output.csv', { append: false, trackBytes: true });
      
      // Should start from 0 even if file exists (overwrite mode)
      expect(writer.getBytesWritten()).toBe(0);
      
      writer.writeLine('new1');
      expect(writer.getBytesWritten()).toBeGreaterThan(0);
      
      await writer.close();
    });
  });
});
