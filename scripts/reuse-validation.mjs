import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workflow = 'web.yml';
const workflowPath = '.github/workflows/' + workflow;
const manifestFile = 'verification-web.json';
const shaPattern = /^[0-9a-f]{40}$/;
const repositoryPattern = /^[\w.-]+\/[\w.-]+$/;
const validId = value => Number.isSafeInteger(value) && value > 0;
const artifactName = attempt => `verification-web-tree-${attempt}`;
const sameRepo = (left, right) => typeof left === 'string' && left.toLowerCase() === right.toLowerCase();

export function makeVerification({pull, head, tree, run, attempt}) {
  if (![pull, run, attempt].every(validId) || !shaPattern.test(head) || !shaPattern.test(tree)) {
    throw new TypeError('Identifiants ou empreintes Git de validation invalides.');
  }
  return {version: 1, pull, head, tree, run, attempt};
}

/**
 * Returns a successful PR run ID, or null: lack of evidence must never skip tests.
 * PR runs report the head commit in the API, but GitHub checks out a synthetic
 * merge commit; the manifest records the tree checked out in that workflow.
 */
export async function verifiedRun({repository, commit, tree, get, readManifest}) {
  if (!repositoryPattern.test(repository) || !shaPattern.test(commit) || !shaPattern.test(tree)) return null;
  try {
    const base = `repos/${repository}`;
    const pulls = await get(`${base}/commits/${commit}/pulls?per_page=20`);
    const pull = pulls.find(item => validId(item.number) && item.merged_at && item.merge_commit_sha === commit &&
      item.base?.ref === 'main' && sameRepo(item.base?.repo?.full_name, repository) &&
      sameRepo(item.head?.repo?.full_name, repository) && shaPattern.test(item.head?.sha) && item.head?.ref);
    if (!pull) return null;

    const query = new URLSearchParams({event: 'pull_request', status: 'success', head_sha: pull.head.sha, per_page: '20'});
    const {workflow_runs: runs} = await get(`${base}/actions/workflows/${workflow}/runs?${query}`);
    for (const run of runs) {
      if (!validId(run.id) || !validId(run.run_attempt) || run.path !== workflowPath ||
          run.event !== 'pull_request' || run.status !== 'completed' || run.conclusion !== 'success' ||
          run.head_sha !== pull.head.sha || run.head_branch !== pull.head.ref ||
          !sameRepo(run.repository?.full_name, repository) || !sameRepo(run.head_repository?.full_name, repository)) continue;

      try {
        const {artifacts} = await get(`${base}/actions/runs/${run.id}/artifacts?per_page=20`);
        const artifact = artifacts.find(item => validId(item.id) && item.name === artifactName(run.run_attempt) &&
          item.expired === false && validId(item.size_in_bytes) && item.size_in_bytes <= 8192);
        if (!artifact) continue;
        const manifest = await readManifest(base, artifact.id);
        if (manifest?.version === 1 && manifest.pull === pull.number && manifest.head === pull.head.sha &&
            manifest.tree === tree && manifest.run === run.id && manifest.attempt === run.run_attempt) return run.id;
      } catch {
        // A missing or unreadable artifact is not evidence; try another run.
      }
    }
  } catch {
    // Includes permissions, API delay, download, size and parsing failures.
  }
  return null;
}

function readBoundedCommand(command, args, maxBuffer) {
  return execFileSync(command, args, {maxBuffer, timeout: 10_000, stdio: ['ignore', 'pipe', 'ignore']});
}

function gh(path, maxBuffer = 2 ** 22) {
  return readBoundedCommand('gh', ['api', '--method', 'GET', path], maxBuffer);
}

function downloadManifest(base, artifactId) {
  const dir = mkdtempSync(join(tmpdir(), 'reviz-verification-'));
  try {
    const archive = join(dir, 'manifest.zip');
    writeFileSync(archive, gh(`${base}/actions/artifacts/${artifactId}/zip`, 8192));
    // Read one text file with a strict size cap; never extract or run files.
    return JSON.parse(readBoundedCommand('unzip', ['-p', archive, manifestFile], 1024));
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
}

async function main(mode, target) {
  const tree = readBoundedCommand('git', ['rev-parse', 'HEAD^{tree}'], 1024).toString().trim();
  if (mode === 'record') {
    if (!target || basename(target) !== manifestFile) throw new TypeError('Nom du manifeste inattendu.');
    const {PR_NUMBER, PR_HEAD, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT} = process.env;
    const manifest = makeVerification({
      pull: Number(PR_NUMBER), head: PR_HEAD, tree, run: Number(GITHUB_RUN_ID), attempt: Number(GITHUB_RUN_ATTEMPT),
    });
    writeFileSync(target, JSON.stringify(manifest) + '\n');
    return;
  }
  if (mode !== 'reuse') throw new TypeError('Mode attendu : record ou reuse.');
  const {GITHUB_OUTPUT, GITHUB_REPOSITORY, GITHUB_SHA} = process.env;
  const id = await verifiedRun({
    repository: GITHUB_REPOSITORY, commit: GITHUB_SHA, tree,
    get: path => JSON.parse(gh(path)), readManifest: downloadManifest,
  });
  appendFileSync(GITHUB_OUTPUT, `verified=${Boolean(id)}\n`);
  if (id) console.log(`Arbre Git déjà validé par la PR (run ${id}).`);
  else console.log('Pas de validation réutilisable cette fois. La suite complète sera exécutée.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main(process.argv[2], process.argv[3]);
}
