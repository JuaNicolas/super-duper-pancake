import { readFile, appendFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

const required = (name) => {
  const value = process.env[name];
  if (!value) throw new Error(`Missing deployment setting: ${name}.`);
  return value;
};
const token = required('NETLIFY_AUTH_TOKEN');
const site = required('NETLIFY_SITE_ID');
const sha = required('DEPLOY_SHA');
if (!/^[a-zA-Z0-9-]+$/.test(site)) throw new Error('NETLIFY_SITE_ID must be a project ID.');
if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('DEPLOY_SHA must be a full commit SHA.');

async function request(path, { timeoutMs = 30_000, ...options } = {}) {
  const response = await fetch(`https://api.netlify.com/api/v1/${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, ...options.headers },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`Netlify API failed with HTTP ${response.status}.`);
  return response.json();
}

const archive = await readFile(required('DEPLOY_ARCHIVE'));
const created = await request(`sites/${site}/deploys?title=${encodeURIComponent(`CI ${sha}`)}`, {
  method: 'POST',
  timeoutMs: 120_000,
  headers: { 'Content-Type': 'application/zip' },
  body: archive,
});
if (!/^[a-zA-Z0-9-]+$/.test(created.id ?? ''))
  throw new Error('Netlify did not return a valid deploy ID.');
let ready = false;
const deadline = Date.now() + 180_000;
while (Date.now() < deadline) {
  const deploy = await request(`deploys/${created.id}`, {
    timeoutMs: Math.min(30_000, deadline - Date.now()),
  });
  if (deploy.state === 'error')
    throw new Error(`Netlify deployment ${created.id} entered the error state.`);
  if (deploy.state === 'ready') {
    const url = new URL(deploy.ssl_url);
    if (url.protocol !== 'https:')
      throw new Error('Netlify did not return an HTTPS production URL.');
    for (const pathname of ['/', '/rules']) {
      const response = await fetch(new URL(pathname, url), { signal: AbortSignal.timeout(30_000) });
      if (!response.ok || !(await response.text()).includes('<app-root>')) {
        throw new Error(`Post-deployment SPA smoke check failed for ${pathname}.`);
      }
    }
    const summary = `## Production deployed\n\nCommit: \`${sha}\`\n\n[Open application](${url.href})\n\nNetlify deploy: \`${created.id}\`\n`;
    console.log(summary);
    if (process.env['GITHUB_STEP_SUMMARY'])
      await appendFile(process.env['GITHUB_STEP_SUMMARY'], summary);
    if (process.env['GITHUB_OUTPUT'])
      await appendFile(process.env['GITHUB_OUTPUT'], `url=${url.href}\n`);
    ready = true;
    break;
  }
  await delay(5000);
}
if (!ready)
  throw new Error(`Netlify deployment ${created.id} did not become ready within three minutes.`);
