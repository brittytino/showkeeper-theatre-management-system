// Runs the API (port 8080, restarts on change) and Vite (port 5173) together.
import { spawn } from 'node:child_process';
const kids = [
  spawn(process.execPath, ['--watch', 'server/index.ts'], { stdio: 'inherit' }),
  spawn(process.execPath, ['node_modules/vite/bin/vite.js'], { stdio: 'inherit' }),
];
const stop = () => { kids.forEach((k) => k.kill()); process.exit(); };
kids.forEach((k) => k.on('exit', stop));
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
