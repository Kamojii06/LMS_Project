import { execFileSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import path from "node:path";

const SUBMODULE_PATH = "app/admin";
const SUBMODULE_REPO = "https://github.com/Kamojii06/LMS_Project_Admin.git";

function redactToken(message, token) {
  return token ? message.replaceAll(token, "***") : message;
}

function runGit(args, token) {
  try {
    return execFileSync("git", args, { stdio: "pipe", encoding: "utf8" });
  } catch (error) {
    const raw =
      error instanceof Error
        ? `${error.message}\n${"stderr" in error && error.stderr ? String(error.stderr) : ""}`
        : String(error);
    console.error(`[sync-submodule] Git command failed: ${redactToken(raw, token).trim()}`);
    process.exit(1);
  }
}

if (existsSync(path.join(SUBMODULE_PATH, "page.tsx"))) {
  console.log("[sync-submodule] app/admin is already present, skipping.");
  process.exit(0);
}

const token = process.env.GITHUB_SUBMODULE_TOKEN?.trim();
if (!token) {
  console.error(
    "[sync-submodule] Missing GITHUB_SUBMODULE_TOKEN environment variable to clone private submodule app/admin."
  );
  process.exit(1);
}

let pinnedSha = "";
try {
  const treeLine = execFileSync("git", ["ls-tree", "HEAD", SUBMODULE_PATH], {
    stdio: "pipe",
    encoding: "utf8",
  });
  const match = /\b([0-9a-f]{40})\b/.exec(treeLine);
  if (match) {
    pinnedSha = match[1];
  }
} catch {
  pinnedSha = "";
}

if (existsSync(SUBMODULE_PATH)) {
  rmSync(SUBMODULE_PATH, { recursive: true, force: true });
}

runGit(
  ["clone", `https://x-access-token:${token}@github.com/Kamojii06/LMS_Project_Admin.git`, SUBMODULE_PATH],
  token
);
runGit(["-C", SUBMODULE_PATH, "remote", "set-url", "origin", SUBMODULE_REPO], token);

if (pinnedSha) {
  runGit(["-C", SUBMODULE_PATH, "checkout", pinnedSha], token);
}

console.log(
  `[sync-submodule] Checked out app/admin${pinnedSha ? ` at ${pinnedSha.slice(0, 7)}` : ""}.`
);
