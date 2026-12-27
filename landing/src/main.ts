import '@fontsource-variable/hanken-grotesk';
import '@fontsource/big-shoulders-display/800.css';
import '@fontsource/big-shoulders-display/900.css';
import './style.css';

const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;
document.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
  const text = document.getElementById(b.dataset.copy!)!.textContent!.trim(), was = b.textContent;
  try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch { b.textContent = 'Select and copy'; }
  setTimeout(() => { b.textContent = was; }, 1800);
}));

// The walkthrough is an enhancement: the page reads fine without it.
const begin = async () => {
  try { await Promise.race([Promise.all(['900 40px "Big Shoulders Display"', '500 20px "Hanken Grotesk Variable"'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 2500))]); const { start } = await import('./walk.ts'); start($('#stage')); document.documentElement.classList.add('ready'); }
  catch (e) { console.warn('3D view unavailable', e); document.documentElement.classList.add('flat'); }
};
begin();
