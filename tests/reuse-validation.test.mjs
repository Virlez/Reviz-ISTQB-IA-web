import test from 'node:test';
import assert from 'node:assert/strict';
import { makeVerification, verifiedRun } from '../scripts/reuse-validation.mjs';

const repository = 'Virlez/Reviz-ISTQB-IA-web';
const base = `repos/${repository}`;
const commit = 'a'.repeat(40);
const head = 'b'.repeat(40);
const tree = 'c'.repeat(40);

// Published commit can be a regular, squash or rebase merge; its SHA need not
// match the PR head, as long as GitHub associates it and the tested tree matches.
function scenario() {
  const branch = {ref: 'web/fiches', sha: head, repo: {full_name: repository}};
  const pull = {
    number: 6, merged_at: '2026-12-04T12:01:19Z', merge_commit_sha: commit,
    base: {...branch, ref: 'main'}, head: branch,
  };
  const run = {
    id: 170, run_attempt: 2, path: '.github/workflows/web.yml', event: 'pull_request',
    status: 'completed', conclusion: 'success', head_sha: head, head_branch: branch.ref,
    repository: branch.repo, head_repository: branch.repo,
    pull_requests: [], // GitHub may clear these after merge.
  };
  const artifact = {id: 630, name: 'verification-web-tree-2', expired: false, size_in_bytes: 420};
  const manifests = new Map([[artifact.id, makeVerification({pull: pull.number, head, tree, run: run.id, attempt: 2})]]);
  const pulls = [pull];
  const runs = [run];
  const artifacts = {170: [artifact]};
  const calls = [];
  const input = {
    repository, commit, tree,
    get(path) {
      calls.push(path);
      if (path === `${base}/commits/${commit}/pulls?per_page=20`) return pulls;
      if (path.startsWith(`${base}/actions/workflows/web.yml/runs?`)) {
        const query = new URLSearchParams(path.split('?')[1]);
        assert.equal(query.get('head_sha'), head);
        assert.equal(query.get('event'), 'pull_request');
        assert.equal(query.get('status'), 'success');
        return {workflow_runs: runs};
      }
      const [, id] = path.match(/\/actions\/runs\/([0-9]+)\/artifacts\?per_page=20$/) ?? [];
      if (id) return {artifacts: artifacts[id]};
      throw new Error('requête imprévue');
    },
    readManifest(receivedBase, id) {
      calls.push(`manifest-${id}`);
      assert.equal(receivedBase, base);
      return manifests.get(id);
    },
  };
  return {input, pull, run, artifact, artifacts, manifests, runs, calls};
}

test('la publication réutilise la validation réussie de l’arbre exact de la PR fusionnée', async () => {
  const {input, calls, run} = scenario();
  assert.equal(await verifiedRun(input), run.id);
  assert.ok(calls.includes('manifest-630'));
});

test('un push direct ou un arbre différent repasse toute la validation', async () => {
  const direct = scenario();
  direct.pull.merge_commit_sha = head;
  assert.equal(await verifiedRun(direct.input), null);
  assert.equal(direct.calls.length, 1);
  const changed = scenario();
  changed.input.tree = 'd'.repeat(40);
  assert.equal(await verifiedRun(changed.input), null);
});

test('un workflow différent, un autre head, un fork ou une validation non réussie ne compte pas', async () => {
  for (const change of [
    ({run}) => {run.path = '.github/workflows/other.yml';},
    ({run}) => {run.conclusion = 'failure';},
    ({run}) => {run.status = 'in_progress';},
    ({run}) => {run.head_sha = commit;},
    ({run}) => {run.head_branch = 'autre-branche';},
    ({run}) => {run.event = 'workflow_dispatch';},
    ({pull}) => {pull.head.repo = {full_name: 'fork/web'};},
    ({run}) => {run.head_repository = {full_name: 'fork/web'};},
  ]) {
    const sample = scenario();
    change(sample);
    assert.equal(await verifiedRun(sample.input), null);
    assert.equal(sample.calls.includes('manifest-630'), false);
  }
});

test('une preuve absente, expirée, trop grande, d’un autre essai ou au mauvais format ne compte pas', async () => {
  for (const change of [
    ({artifact}) => {artifact.expired = true;},
    ({artifact}) => {artifact.size_in_bytes = 9000;},
    ({artifact}) => {artifact.name = 'verification-web-tree-1';},
    ({manifests}) => {manifests.delete(630);},
    ({manifests}) => {manifests.get(630).attempt = 1;},
    ({manifests}) => {manifests.get(630).version = 2;},
    ({manifests}) => {manifests.get(630).head = commit;},
    ({manifests}) => {manifests.get(630).pull = 7;},
    ({manifests}) => {manifests.get(630).run = 171;},
    ({input}) => {input.get = () => {throw new Error('GitHub API temporairement indisponible');};},
  ]) {
    const sample = scenario();
    change(sample);
    assert.equal(await verifiedRun(sample.input), null);
  }
});

test('un artefact illisible ne bloque pas la recherche d’un run antérieur valide', async () => {
  const sample = scenario();
  sample.runs.unshift({...sample.run, id: 171, run_attempt: 1});
  sample.artifacts[171] = [{...sample.artifact, id: 631, name: 'verification-web-tree-1'}];
  const read = sample.input.readManifest;
  sample.input.readManifest = (scope, id) => {
    if (id === 631) throw new Error('archive corrompue');
    return read(scope, id);
  };
  assert.equal(await verifiedRun(sample.input), 170);
});

test('le manifeste refuse les identifiants invalides avant publication', () => {
  assert.throws(() => makeVerification({pull: 0, head, tree, run: 170, attempt: 2}), TypeError);
  assert.throws(() => makeVerification({pull: 6, head, tree: 'faux', run: 170, attempt: 2}), TypeError);
});
