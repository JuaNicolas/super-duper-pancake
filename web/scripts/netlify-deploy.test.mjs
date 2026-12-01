import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

function run(mock, overrides = {}) {
  return spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `
    const calls = [];
    globalThis.fetch = async (url, options) => {
      calls.push(String(url));
      ${mock}
    };
    await import(${JSON.stringify(new URL('./netlify-deploy.mjs', import.meta.url).href)});
    console.log(JSON.stringify(calls));
  `,
    ],
    {
      encoding: 'utf8',
      timeout: 5000,
      env: {
        ...process.env,
        NETLIFY_AUTH_TOKEN: 'fixture',
        NETLIFY_SITE_ID: 'fixture-site',
        DEPLOY_SHA: 'a'.repeat(40),
        DEPLOY_ARCHIVE: fileURLToPath(import.meta.url),
        GITHUB_OUTPUT: '',
        GITHUB_STEP_SUMMARY: '',
        ...overrides,
      },
    },
  );
}

test('requires deployment credentials before making any network request', () => {
  const result = run("throw new Error('Unexpected request');", { NETLIFY_AUTH_TOKEN: '' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Missing deployment setting: NETLIFY_AUTH_TOKEN/);
});

test('does not announce success when the Netlify API rejects publication', () => {
  const result = run("return new Response('denied', { status: 403 });");
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /HTTP 403/);
  assert.doesNotMatch(result.stdout, /Production deployed/);
});

test('announces success only after readiness and both production SPA smoke checks', () => {
  const result = run(`
    if (options?.method === 'POST') return Response.json({ id: 'fixture-deploy' });
    if (String(url).includes('api.netlify.com')) {
      return Response.json({ state: 'ready', ssl_url: 'https://fixture.netlify.app' });
    }
    return new Response('<app-root></app-root>');
  `);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Production deployed/);
  const calls = JSON.parse(result.stdout.trim().split('\n').at(-1));
  assert.equal(calls.length, 4);
  assert.deepEqual(calls.slice(-2), [
    'https://fixture.netlify.app/',
    'https://fixture.netlify.app/rules',
  ]);
});

test('reports broken deep-link routing after deployment instead of returning success', () => {
  const result = run(`
    if (options?.method === 'POST') return Response.json({ id: 'fixture-deploy' });
    if (String(url).includes('api.netlify.com')) {
      return Response.json({ state: 'ready', ssl_url: 'https://fixture.netlify.app' });
    }
    return new Response(String(url).endsWith('/rules') ? 'not found' : '<app-root>');
  `);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /SPA smoke check failed for \/rules/);
  assert.doesNotMatch(result.stdout, /Production deployed/);
});
