import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';

if (existsSync('.env')) process.loadEnvFile('.env');

const projectId = process.env['CLARITY_PROJECT_ID']?.trim() ?? '';
if (projectId && !/^[a-zA-Z0-9]+$/.test(projectId)) {
  throw new Error('CLARITY_PROJECT_ID must contain only letters and numbers.');
}
if (!projectId) console.warn('CLARITY_PROJECT_ID is not set; Clarity will be disabled.');

const child = spawn(
  process.execPath,
  [
    'node_modules/@angular/cli/bin/ng.js',
    ...process.argv.slice(2),
    `--define=__CLARITY_PROJECT_ID__=${JSON.stringify(projectId)}`,
  ],
  { stdio: 'inherit' },
);
child.on('error', (error) => {
  console.error('Could not start Angular CLI:', error);
  process.exitCode = 1;
});
child.on('exit', (code) => {
  process.exitCode = code ?? 1;
});
