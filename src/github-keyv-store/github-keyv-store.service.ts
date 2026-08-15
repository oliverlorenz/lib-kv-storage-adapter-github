import { EventEmitter } from 'node:events';
import { RequestError } from '@octokit/request-error';
import type { GitHubService } from '@oliverlorenz/lib-github';
import type { FileContent } from '@oliverlorenz/lib-github';
import type { KeyvStoreAdapter, StoredData } from 'keyv';
import type { GithubKeyvStoreOptions } from './github-keyv-store.types.js';

const DEFAULT_DIRECTORY = 'kv-store';

export class GithubKeyvStoreService extends EventEmitter implements KeyvStoreAdapter {
  public static createInstance(
    githubService: GitHubService,
    options: GithubKeyvStoreOptions,
  ): GithubKeyvStoreService {
    return new GithubKeyvStoreService(githubService, options);
  }

  constructor(
    private readonly githubService: GitHubService,
    options: GithubKeyvStoreOptions,
  ) {
    super();
    this.opts = options;
  }

  public opts: GithubKeyvStoreOptions;
  public namespace: string | undefined;

  public async get<Value>(key: string): Promise<StoredData<Value> | undefined> {
    const file = await this.findFile(key);
    return file?.content as StoredData<Value> | undefined;
  }

  public async set(key: string, value: string): Promise<void> {
    const path = this.filePath(key);
    const existing = await this.findFile(key);
    const message = this.commitMessage(key);

    if (existing === undefined) {
      await this.githubService.createFile(
        this.opts.owner,
        this.opts.repo,
        path,
        value,
        message,
        this.opts.branch,
      );
      return;
    }

    await this.githubService.updateFile(
      this.opts.owner,
      this.opts.repo,
      path,
      value,
      message,
      existing.sha,
      this.opts.branch,
    );
  }

  public async delete(key: string): Promise<boolean> {
    const existing = await this.findFile(key);
    if (existing === undefined) {
      return false;
    }

    await this.githubService.deleteFile(
      this.opts.owner,
      this.opts.repo,
      this.filePath(key),
      this.commitMessage(key),
      existing.sha,
      this.opts.branch,
    );
    return true;
  }

  public async has(key: string): Promise<boolean> {
    const existing = await this.findFile(key);
    return existing !== undefined;
  }

  public async clear(): Promise<void> {
    const directoryPrefix = `${this.directory()}/`;
    const { baseTreeSha } = await this.githubService.getShas(
      this.opts.owner,
      this.opts.repo,
      this.opts.branch,
    );
    const tree = await this.githubService.getFullTree(this.opts.owner, this.opts.repo, baseTreeSha);
    const pathsToDelete = tree
      .filter((entry) => entry.type === 'blob' && entry.path?.startsWith(directoryPrefix) === true)
      .map((entry) => entry.path)
      .filter((path): path is string => path !== undefined);

    for (const path of pathsToDelete) {
      const file = await this.githubService.getFile(
        this.opts.owner,
        this.opts.repo,
        path,
        this.opts.branch,
      );
      await this.githubService.deleteFile(
        this.opts.owner,
        this.opts.repo,
        path,
        this.commitMessage(path),
        file.sha,
        this.opts.branch,
      );
    }
  }

  private async findFile(key: string): Promise<FileContent | undefined> {
    try {
      return await this.githubService.getFile(
        this.opts.owner,
        this.opts.repo,
        this.filePath(key),
        this.opts.branch,
      );
    } catch (error) {
      if (error instanceof RequestError && error.status === 404) {
        return undefined;
      }
      throw error;
    }
  }

  private filePath(key: string): string {
    return `${this.directory()}/${encodeURIComponent(key)}.json`;
  }

  private directory(): string {
    return this.opts.directory ?? DEFAULT_DIRECTORY;
  }

  private commitMessage(key: string): string {
    return this.opts.commitMessage?.(key) ?? `chore(kv-store): update key "${key}"`;
  }
}
