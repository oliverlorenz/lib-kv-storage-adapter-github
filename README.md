# lib-kv-storage-adapter-github

A [`keyv`](https://github.com/jaredwray/keyv) storage adapter that persists each key as a JSON
file in a GitHub repository, built on top of [`@oliverlorenz/lib-github`](https://github.com/oliverlorenz/lib-github).

## Installation

To install lib-kv-storage-adapter-github, use npm:

```bash
npm install @oliverlorenz/lib-kv-storage-adapter-github keyv @oliverlorenz/lib-github @octokit/rest
```

## Usage

This package is ESM-only. Use `import`, not `require`.

`GithubKeyvStoreService` implements Keyv's `KeyvStoreAdapter` interface, so it can be passed
directly as the `store` for a `Keyv` instance. Each key is stored as one JSON file at
`<directory>/<encoded key>.json` in the configured repository and branch; `directory` defaults
to `kv-store`.

```typescript
import { Octokit } from '@octokit/rest';
import { GitHubService } from '@oliverlorenz/lib-github';
import { GithubKeyvStoreService } from '@oliverlorenz/lib-kv-storage-adapter-github';
import Keyv from 'keyv';

const githubService = new GitHubService(new Octokit({ auth: process.env.GITHUB_TOKEN }));
const store = GithubKeyvStoreService.createInstance(githubService, {
  owner: 'my-org',
  repo: 'my-data-repo',
  branch: 'main',
  directory: 'kv-store', // optional, defaults to "kv-store"
});

const keyv = new Keyv({ store });

await keyv.set('user:1', 'Alice');
await keyv.get('user:1'); // 'Alice'
await keyv.delete('user:1');
```

### With `@oliverlorenz/lib-kv-storage`

Because `GithubKeyvStoreService` is a regular `KeyvStoreAdapter`, it works as the store behind
`@oliverlorenz/lib-kv-storage`'s `KvStorageService` too:

```typescript
import { KvStorageService, PromiseQueueService } from '@oliverlorenz/lib-kv-storage';

const keyv = new Keyv({ store });
const promiseQueue = PromiseQueueService.createInstance();
const storage = KvStorageService.createInstance(keyv, promiseQueue);

await storage.set('user:1', 'Alice');
await storage.getOrFail('user:1'); // 'Alice'
```

### TTL

GitHub file storage has no native expiry. `Keyv` still enforces TTLs client-side: it stores
`{ value, expires }` as the file content and discards the value on read once `expires` has
passed, deleting the file lazily on the next access.

### Notes

- `clear()` deletes every file under `directory` one commit at a time and can be slow for large
  stores.
- `iterator`, `getMany`, `setMany`, `deleteMany`, and `hasMany` are not implemented; only the
  core `get`/`set`/`delete`/`has`/`clear` operations are supported.
