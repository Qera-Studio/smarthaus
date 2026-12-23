// Environment for every child process the gate tests spawn.
//
// Inside a git hook, git exports GIT_DIR (and in a linked worktree, more), and
// GIT_DIR overrides `git -C <dir>`: run from pre-push, the gate tests' throwaway
// repos wrote fixture commits into the real repository and set core.bare=true,
// breaking every checkout. Nothing a fixture spawns may see a GIT_ variable.
export function isolatedEnv(): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")),
  ) as NodeJS.ProcessEnv;
}
