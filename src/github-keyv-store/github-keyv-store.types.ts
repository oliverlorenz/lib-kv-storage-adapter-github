export type GithubKeyvStoreOptions = {
  owner: string;
  repo: string;
  branch: string;
  directory?: string;
  commitMessage?: (key: string) => string;
};
