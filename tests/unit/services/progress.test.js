import { describe, it, expect, beforeEach, vi } from 'vitest';
import { 
  initializeProgress, 
  updateProgress, 
  getProgress, 
  resetProgress 
} from '../../../src/services/progress.js';
import fs from 'fs';
import { vol } from 'memfs';

// Mock fs module
vi.mock('fs', () => {
  const { fs } = require('memfs');
  return { default: fs };
});

vi.mock('node:fs', () => {
  const { fs } = require('memfs');
  return fs;
});

describe('Progress Service', () => {
  beforeEach(() => {
    // Reset progress state before each test
    resetProgress();
    // Reset memfs volume
    vol.reset();
  });

  describe('initializeProgress', () => {
    it('should calculate total bytes from multiple files', async () => {
      // Create mock files in memfs
      vol.fromJSON({
        '/test/file1.csv': 'line1\nline2\nline3',
        '/test/file2.csv': 'line1\nline2'
      });

      await initializeProgress(['/test/file1.csv', '/test/file2.csv']);

      const progress = getProgress();
      // file1: ~15 bytes, file2: ~10 bytes = ~25 bytes total
      expect(progress.percentage).toBe(0);
      expect(progress.recordsWritten).toBe(0);
    });

    it('should handle non-existent files gracefully', async () => {
      await initializeProgress(['/nonexistent/file1.csv', '/nonexistent/file2.csv']);

      const progress = getProgress();
      // Should not crash, totalBytes should be 0
      expect(progress.percentage).toBe(0);
    });

    it('should reset writtenBytes and recordsWritten on initialization', async () => {
      // Set some progress first
      updateProgress(100, 5);
      
      vol.fromJSON({
        '/test/file1.csv': 'content'
      });

      await initializeProgress(['/test/file1.csv']);

      const progress = getProgress();
      expect(progress.recordsWritten).toBe(0);
      expect(progress.percentage).toBe(0);
    });
  });

  describe('updateProgress', () => {
    beforeEach(async () => {
      vol.fromJSON({
        '/test/file1.csv': 'line1\nline2\nline3'
      });
      await initializeProgress(['/test/file1.csv']);
    });

    it('should update bytes and records written', () => {
      updateProgress(50, 1);
      
      const progress = getProgress();
      expect(progress.recordsWritten).toBe(1);
    });

    it('should accumulate progress incrementally', () => {
      updateProgress(10, 1);
      updateProgress(20, 1);
      updateProgress(30, 1);

      const progress = getProgress();
      expect(progress.recordsWritten).toBe(3);
    });

    it('should default records to 1 if not specified', () => {
      updateProgress(50);
      
      const progress = getProgress();
      expect(progress.recordsWritten).toBe(1);
    });
  });

  describe('getProgress', () => {
    beforeEach(async () => {
      vol.fromJSON({
        '/test/file1.csv': 'x'.repeat(100) // 100 bytes
      });
      await initializeProgress(['/test/file1.csv']);
    });

    it('should return 0% when no progress made', () => {
      const progress = getProgress();
      expect(progress.percentage).toBe(0);
      expect(progress.recordsWritten).toBe(0);
    });

    it('should calculate 50% correctly', () => {
      updateProgress(50, 1);
      
      const progress = getProgress();
      expect(progress.percentage).toBe(50);
      expect(progress.recordsWritten).toBe(1);
    });

    it('should calculate 100% correctly', () => {
      updateProgress(100, 1);
      
      const progress = getProgress();
      expect(progress.percentage).toBe(100);
    });

    it('should cap percentage at 100%', () => {
      updateProgress(150, 1); // More than total
      
      const progress = getProgress();
      expect(progress.percentage).toBe(100);
    });

    it('should handle division by zero gracefully', async () => {
      resetProgress();
      // Initialize with no files (totalBytes = 0)
      await initializeProgress([]);
      
      updateProgress(50, 1);
      
      const progress = getProgress();
      expect(progress.percentage).toBe(0);
    });
  });

  describe('resetProgress', () => {
    beforeEach(async () => {
      vol.fromJSON({
        '/test/file1.csv': 'content'
      });
      await initializeProgress(['/test/file1.csv']);
      updateProgress(50, 5);
    });

    it('should reset all progress values to zero', () => {
      resetProgress();
      
      const progress = getProgress();
      expect(progress.percentage).toBe(0);
      expect(progress.recordsWritten).toBe(0);
    });
  });
});
