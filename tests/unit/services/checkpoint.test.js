import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  saveCheckpoint,
  loadLatestCheckpoint,
  deleteAllCheckpointsForOutput,
  getCheckpointPath
} from '../../../src/services/checkpoint.js';

// Mock logger
vi.mock('../../../src/utils/logger.js', () => ({
  info: vi.fn(),
  error: vi.fn(),
  warn: vi.fn()
}));

// Mock config
vi.mock('../../../src/config/constants.js', () => ({
  config: {
    CHECKPOINT_DIR: 'checkpoints'
  }
}));

describe('Checkpoint Service', () => {
  const testCheckpointDir = 'checkpoints';
  const testOutputFile = 'output/test.csv';

  beforeEach(() => {
    // Clean up test checkpoint directory
    if (fs.existsSync(testCheckpointDir)) {
      const files = fs.readdirSync(testCheckpointDir);
      files.forEach(file => {
        fs.unlinkSync(path.join(testCheckpointDir, file));
      });
    } else {
      fs.mkdirSync(testCheckpointDir, { recursive: true });
    }
  });

  afterEach(() => {
    // Clean up after tests
    if (fs.existsSync(testCheckpointDir)) {
      const files = fs.readdirSync(testCheckpointDir);
      files.forEach(file => {
        fs.unlinkSync(path.join(testCheckpointDir, file));
      });
    }
  });

  describe('saveCheckpoint', () => {
    it('should save checkpoint to file', async () => {
      const checkpointData = {
        outputFile: testOutputFile,
        inputFiles: [
          { filePath: 'data/file1.csv', bytesRead: 1000, completed: false }
        ],
        bytesWritten: 5000,
        recordsWritten: 100
      };

      const checkpointPath = await saveCheckpoint(checkpointData);

      expect(checkpointPath).toBeTruthy();
      expect(fs.existsSync(checkpointPath)).toBe(true);

      const savedData = JSON.parse(fs.readFileSync(checkpointPath, 'utf8'));
      expect(savedData.outputFile).toBe(testOutputFile);
      expect(savedData.recordsWritten).toBe(100);
      expect(savedData.bytesWritten).toBe(5000);
      expect(savedData.inputFiles).toHaveLength(1);
      expect(savedData.timestamp).toBeDefined();
    });

    it('should create checkpoint directory if it does not exist', async () => {
      // Remove directory
      if (fs.existsSync(testCheckpointDir)) {
        fs.rmSync(testCheckpointDir, { recursive: true });
      }

      const checkpointData = {
        outputFile: testOutputFile,
        inputFiles: [],
        bytesWritten: 0,
        recordsWritten: 0
      };

      const checkpointPath = await saveCheckpoint(checkpointData);

      expect(checkpointPath).toBeTruthy();
      expect(fs.existsSync(testCheckpointDir)).toBe(true);
    });

    it('should handle save errors gracefully', async () => {
      // Mock fs.promises.writeFile to throw error
      const originalWriteFile = fs.promises.writeFile;
      fs.promises.writeFile = vi.fn().mockRejectedValue(new Error('Write failed'));

      const checkpointData = {
        outputFile: testOutputFile,
        inputFiles: [],
        bytesWritten: 0,
        recordsWritten: 0
      };

      const checkpointPath = await saveCheckpoint(checkpointData);

      expect(checkpointPath).toBeNull();

      // Restore
      fs.promises.writeFile = originalWriteFile;
    });
  });

  describe('loadLatestCheckpoint', () => {
    it('should load checkpoint for current day', async () => {
      // Save checkpoint (will overwrite if exists)
      const checkpointData = {
        outputFile: testOutputFile,
        inputFiles: [],
        bytesWritten: 2000,
        recordsWritten: 100
      };

      await saveCheckpoint(checkpointData);

      const loaded = await loadLatestCheckpoint(testOutputFile);

      expect(loaded).toBeTruthy();
      expect(loaded.recordsWritten).toBe(100);
      expect(loaded.outputFile).toBe(testOutputFile);
    });

    it('should overwrite previous checkpoint when saving again', async () => {
      // Save first checkpoint
      await saveCheckpoint({
        outputFile: testOutputFile,
        inputFiles: [],
        bytesWritten: 1000,
        recordsWritten: 50
      });

      // Save second checkpoint (should overwrite first)
      await saveCheckpoint({
        outputFile: testOutputFile,
        inputFiles: [],
        bytesWritten: 2000,
        recordsWritten: 100
      });

      const loaded = await loadLatestCheckpoint(testOutputFile);

      expect(loaded).toBeTruthy();
      expect(loaded.recordsWritten).toBe(100); // Should be the latest (overwritten)
    });

    it('should return null if no checkpoint exists', async () => {
      const loaded = await loadLatestCheckpoint('output/nonexistent.csv');
      expect(loaded).toBeNull();
    });

    it('should return null if checkpoint directory does not exist', async () => {
      if (fs.existsSync(testCheckpointDir)) {
        fs.rmSync(testCheckpointDir, { recursive: true });
      }

      const loaded = await loadLatestCheckpoint(testOutputFile);
      expect(loaded).toBeNull();
    });

    it('should load checkpoint for specific output file', async () => {
      // Create checkpoint for different output file
      await saveCheckpoint({
        outputFile: 'output/other.csv',
        inputFiles: [],
        bytesWritten: 1000,
        recordsWritten: 50
      });

      // Create checkpoint for test output file
      await saveCheckpoint({
        outputFile: testOutputFile,
        inputFiles: [],
        bytesWritten: 2000,
        recordsWritten: 100
      });

      // Should load checkpoint for testOutputFile
      const loaded = await loadLatestCheckpoint(testOutputFile);

      expect(loaded).toBeTruthy();
      expect(loaded.outputFile).toBe(testOutputFile);
      expect(loaded.recordsWritten).toBe(100);

      // Should load different checkpoint for other file
      const otherLoaded = await loadLatestCheckpoint('output/other.csv');
      expect(otherLoaded).toBeTruthy();
      expect(otherLoaded.outputFile).toBe('output/other.csv');
      expect(otherLoaded.recordsWritten).toBe(50);
    });
  });

  describe('deleteAllCheckpointsForOutput', () => {
    it('should delete checkpoint for output file', async () => {
      // Create checkpoint
      await saveCheckpoint({
        outputFile: testOutputFile,
        inputFiles: [],
        bytesWritten: 2000,
        recordsWritten: 100
      });

      // Verify checkpoint exists
      const beforeDelete = await loadLatestCheckpoint(testOutputFile);
      expect(beforeDelete).toBeTruthy();

      // Delete checkpoint
      const deletedCount = await deleteAllCheckpointsForOutput(testOutputFile);

      expect(deletedCount).toBe(1);

      // Verify checkpoint no longer exists
      const afterDelete = await loadLatestCheckpoint(testOutputFile);
      expect(afterDelete).toBeNull();
    });

    it('should not delete checkpoint for different output file', async () => {
      // Create checkpoint for test output file
      await saveCheckpoint({
        outputFile: testOutputFile,
        inputFiles: [],
        bytesWritten: 1000,
        recordsWritten: 50
      });

      // Create checkpoint for different output file
      await saveCheckpoint({
        outputFile: 'output/other.csv',
        inputFiles: [],
        bytesWritten: 3000,
        recordsWritten: 150
      });

      // Delete checkpoint for testOutputFile
      const deletedCount = await deleteAllCheckpointsForOutput(testOutputFile);

      expect(deletedCount).toBe(1);

      // Verify other checkpoint still exists
      const otherCheckpoint = await loadLatestCheckpoint('output/other.csv');
      expect(otherCheckpoint).toBeTruthy();
      expect(otherCheckpoint.recordsWritten).toBe(150);
    });

    it('should return 0 if no checkpoints exist', async () => {
      const deletedCount = await deleteAllCheckpointsForOutput('output/nonexistent.csv');
      expect(deletedCount).toBe(0);
    });
  });

  describe('getCheckpointPath', () => {
    it('should generate checkpoint path', () => {
      const checkpointPath = getCheckpointPath(testOutputFile);
      
      expect(checkpointPath).toContain('checkpoints');
      expect(checkpointPath).toContain('test');
      expect(checkpointPath).toMatch(/\.json$/);
    });

    it('should include date in filename', () => {
      const checkpointPath = getCheckpointPath(testOutputFile);
      const fileName = path.basename(checkpointPath);
      
      // Should have format: test-YYYY-MM-DD.checkpoint.json
      const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
      expect(fileName).toBe(`test-${today}.checkpoint.json`);
    });

    it('should use same filename for same day', () => {
      const path1 = getCheckpointPath(testOutputFile);
      const path2 = getCheckpointPath(testOutputFile);
      
      // Should be the same path (same day)
      expect(path1).toBe(path2);
    });
  });
});
