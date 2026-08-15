import { mock } from 'vitest-mock-extended';
import type { GithubKeyvStoreService } from './github-keyv-store.service.js';
import type { GithubKeyvStoreOptions } from './github-keyv-store.types.js';

export const mockGithubKeyvStoreService = mock<GithubKeyvStoreService>();

export const mockGithubKeyvStoreOptions: GithubKeyvStoreOptions = {
  owner: 'octocat',
  repo: 'hello-world',
  branch: 'main',
};
