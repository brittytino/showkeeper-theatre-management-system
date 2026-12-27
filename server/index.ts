process.removeAllListeners('warning');
const { app } = await import('./app.ts');
const { closeDb, DATA_DIR, isInstalled } = await import('./db.ts');
const { sweep } = await import('./sales.ts');

const port = Number(process.env.PORT || 8080);
const server = app.listen(port, process.env.HOST || '0.0.0.0', () => {
  console.log(`Showkeeper is running on http://localhost:${port}`);
  console.log(`Data folder: ${DATA_DIR}`);
  if (!isInstalled()) console.log('First run: open the address above to set up your theatre. Do this before exposing it to the internet.');
});
server.on('error', (e) => { console.error(e.message); process.exit(1); });
server.requestTimeout = 0; // long uploads and live event streams

const tick = () => { try { sweep(); } catch (e) { console.error('Sweep failed', e); } };
tick();
setInterval(tick, 30_000).unref();
const stop = () => { server.close(() => { closeDb(); process.exit(0); }); server.closeAllConnections(); };
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
export {};
