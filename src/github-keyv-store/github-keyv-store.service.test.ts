import { beforeEach, describe, expect, test } from 'vitest';
import { mock, mockReset } from 'vitest-mock-extended';
import { RequestError } from '@octokit/request-error';
import type { GitHubService } from '@oliverlorenz/lib-github';
import type { FileContent } from '@oliverlorenz/lib-github';
import { GithubKeyvStoreService } from './github-keyv-store.service.js';
import { mockGithubKeyvStoreOptions } from './github-keyv-store.mocks.js';

function notFoundError(): RequestError {
  return new RequestError('Not Found', 404, {
    request: { method: 'GET', url: 'https://api.github.com', headers: {} },
  });
}

function fileContent(overrides: Partial<FileContent> = {}): FileContent {
  return {
    path: 'kv-store/key.json',
    content: 'stored-value',
    sha: 'sha-1',
    size: 12,
    ...overrides,
  };
}

describe('GithubKeyvStoreService', () => {
  const githubService = mock<GitHubService>();
  let service: GithubKeyvStoreService;

  beforeEach(() => {
    mockReset(githubService);
    service = GithubKeyvStoreService.createInstance(githubService, mockGithubKeyvStoreOptions);
  });

  describe('get', () => {
    test('returns the stored file content when the key exists', async () => {
      githubService.getFile.mockResolvedValue(fileContent());

      const result = await service.get('key');

      expect(result).toBe('stored-value');
      expect(githubService.getFile).toHaveBeenCalledWith(
        'octocat',
        'hello-world',
        'kv-store/key.json',
        'main',
      );
    });

    test('returns undefined when the file does not exist', async () => {
      githubService.getFile.mockRejectedValue(notFoundError());

      const result = await service.get('key');

      expect(result).toBeUndefined();
    });

    test('rethrows non-404 errors', async () => {
      githubService.getFile.mockRejectedValue(new Error('boom'));

      await expect(service.get('key')).rejects.toThrow('boom');
    });

    test('encodes keys that contain path separators into the file name', async () => {
      githubService.getFile.mockResolvedValue(fileContent());

      await service.get('a/b:c');

      expect(githubService.getFile).toHaveBeenCalledWith(
        'octocat',
        'hello-world',
        'kv-store/a%2Fb%3Ac.json',
        'main',
      );
    });
  });

  describe('set', () => {
    test('creates a new file when the key does not exist yet', async () => {
      githubService.getFile.mockRejectedValue(notFoundError());

      await service.set('key', 'value');

      expect(githubService.createFile).toHaveBeenCalledWith(
        'octocat',
        'hello-world',
        'kv-store/key.json',
        'value',
        expect.any(String),
        'main',
      );
      expect(githubService.updateFile).not.toHaveBeenCalled();
    });

    test('updates the existing file when the key already exists', async () => {
      githubService.getFile.mockResolvedValue(fileContent({ sha: 'existing-sha' }));

      await service.set('key', 'value');

      expect(githubService.updateFile).toHaveBeenCalledWith(
        'octocat',
        'hello-world',
        'kv-store/key.json',
        'value',
        expect.any(String),
        'existing-sha',
        'main',
      );
      expect(githubService.createFile).not.toHaveBeenCalled();
    });
  });

  describe('delete', () => {
    test('deletes the file and returns true when the key exists', async () => {
      githubService.getFile.mockResolvedValue(fileContent({ sha: 'existing-sha' }));

      const result = await service.delete('key');

      expect(result).toBe(true);
      expect(githubService.deleteFile).toHaveBeenCalledWith(
        'octocat',
        'hello-world',
        'kv-store/key.json',
        expect.any(String),
        'existing-sha',
        'main',
      );
    });

    test('returns false without deleting when the key does not exist', async () => {
      githubService.getFile.mockRejectedValue(notFoundError());

      const result = await service.delete('key');

      expect(result).toBe(false);
      expect(githubService.deleteFile).not.toHaveBeenCalled();
    });
  });

  describe('has', () => {
    test('returns true when the key exists', async () => {
      githubService.getFile.mockResolvedValue(fileContent());

      await expect(service.has('key')).resolves.toBe(true);
    });

    test('returns false when the key does not exist', async () => {
      githubService.getFile.mockRejectedValue(notFoundError());

      await expect(service.has('key')).resolves.toBe(false);
    });
  });

  describe('clear', () => {
    test('deletes every file under the store directory', async () => {
      githubService.getShas.mockResolvedValue({
        latestCommitSha: 'commit-1',
        baseTreeSha: 'tree-1',
      });
      githubService.getFullTree.mockResolvedValue([
        { path: 'kv-store/a.json', type: 'blob', sha: 'blob-a' },
        { path: 'kv-store/b.json', type: 'blob', sha: 'blob-b' },
        { path: 'other/c.json', type: 'blob', sha: 'blob-c' },
        { path: 'kv-store/nested', type: 'tree', sha: 'tree-nested' },
      ]);
      githubService.getFile.mockImplementation(async (_owner, _repo, path) =>
        fileContent({ path, sha: `sha-for-${path}` }),
      );

      await service.clear();

      expect(githubService.deleteFile).toHaveBeenCalledTimes(2);
      expect(githubService.deleteFile).toHaveBeenCalledWith(
        'octocat',
        'hello-world',
        'kv-store/a.json',
        expect.any(String),
        'sha-for-kv-store/a.json',
        'main',
      );
      expect(githubService.deleteFile).toHaveBeenCalledWith(
        'octocat',
        'hello-world',
        'kv-store/b.json',
        expect.any(String),
        'sha-for-kv-store/b.json',
        'main',
      );
    });

    test('does nothing when the store directory is empty', async () => {
      githubService.getShas.mockResolvedValue({
        latestCommitSha: 'commit-1',
        baseTreeSha: 'tree-1',
      });
      githubService.getFullTree.mockResolvedValue([]);

      await service.clear();

      expect(githubService.deleteFile).not.toHaveBeenCalled();
    });
  });

  describe('namespace and opts', () => {
    test('exposes opts and an assignable namespace, as required by KeyvStoreAdapter', () => {
      expect(service.opts).toBe(mockGithubKeyvStoreOptions);

      service.namespace = 'my-namespace';

      expect(service.namespace).toBe('my-namespace');
    });
  });
});
