import { useState } from 'react';
import { Building2, Plus, Trash2, Warehouse } from 'lucide-react';
import { act, api, client } from '@/lib/api';
import { Field, Select, Submit, Toggle } from '@/components/app/kit';
import { Button } from '@/components/ui/button';
import { Mark } from '@/components/app/Shell';
import { PRESETS, type PresetId } from '../../shared/layout';

const zone = (() => { const z = Intl.DateTimeFormat().resolvedOptions().timeZone; return z === 'Asia/Calcutta' ? 'Asia/Kolkata' : z || 'Asia/Kolkata'; })();
export default function Setup() {
  const [step, setStep] = useState(0), [busy, setBusy] = useState(false);
  const [v, setV] = useState({ name: '', type: 'single' as 'single' | 'multi', address: '', phone: '', timezone: zone, currency: 'INR', locale: 'en-IN' });
  const [screens, setScreens] = useState<{ name: string; preset: PresetId }[]>([{ name: 'Main hall', preset: 'grand' }]);
  const [a, setA] = useState({ name: '', email: '', password: '' }), [demo, setDemo] = useState(true);
  const type = (t: 'single' | 'multi') => { setV({ ...v, type: t }); setScreens(t === 'single' ? [{ name: 'Main hall', preset: 'grand' }] : [1, 2, 3].map((n) => ({ name: `Screen ${n}`, preset: 'standard' as const }))); };
  const next = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step < 2) return setStep(step + 1);
    setBusy(true);
    if (await act(() => api('/setup', 'POST', { venue: v, screens, admin: a, demo }), 'Your theatre is ready')) { history.replaceState(null, '', '/admin'); await client.resetQueries(); location.assign('/admin'); }
    setBusy(false);
  };
  return (
    <div className="grid min-h-dvh lg:grid-cols-[2fr_3fr]">
      <aside className="flex flex-col justify-between gap-8 bg-[#a5d6ad] p-8 text-[#12292e] lg:p-12"><div className="flex items-center gap-3"><Mark onGreen /><span className="font-display text-2xl font-extrabold">Showkeeper</span></div><h1 className="text-6xl font-black lg:text-8xl">{['Let’s open your theatre', 'How is it laid out?', 'Who holds the keys?'][step]}</h1><p className="text-lg">Step {step + 1} of 3. Everything stays on this computer.</p></aside>
      <form onSubmit={next} className="mx-auto flex w-full max-w-xl flex-col justify-center gap-5 p-6 py-12">
        {step === 0 && <>
          <Field label="Theatre name"><input className="field" required autoFocus maxLength={80} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder="Divine Cinemas" /></Field>
          <button type="button" className="-mt-3 w-fit text-left text-sm text-primary underline underline-offset-4" onClick={() => { type('multi'); setV((x) => ({ ...x, name: 'Divine Cinemas', address: '12 Lake Road' })); setDemo(true); }}>Just looking around? Use the sample theatre, Divine Cinemas</button>
          <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Theatre type">{([['single', 'Single screen', 'One hall, one programme', Warehouse], ['multi', 'Multi-screen', 'Two or more screens', Building2]] as const).map(([k, n, h, I]) => <button key={k} type="button" role="radio" aria-checked={v.type === k} onClick={() => type(k)} className={`rounded-lg border p-5 text-left ${v.type === k ? 'border-primary bg-primary-light' : 'bg-card'}`}><I className="mb-3 h-7 w-7" strokeWidth={1.5} /><strong className="block text-lg">{n}</strong><span className="text-muted-foreground">{h}</span></button>)}</div>
          <Field label="Address"><input className="field" value={v.address} onChange={(e) => setV({ ...v, address: e.target.value })} /></Field>
          <div className="grid gap-4 sm:grid-cols-3"><Field label="Phone"><input className="field" type="tel" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} /></Field><Field label="Currency"><input className="field uppercase" required pattern="[A-Za-z]{3}" value={v.currency} onChange={(e) => setV({ ...v, currency: e.target.value.toUpperCase() })} /></Field><Field label="Time zone"><input className="field" required value={v.timezone} onChange={(e) => setV({ ...v, timezone: e.target.value })} /></Field></div>
        </>}
        {step === 1 && <>
          <p className="text-muted-foreground">Start from the closest shape. You can redraw every seat later.</p>
          {screens.map((s, i) => <div key={i} className="flex items-end gap-2"><Field label="Name" className="flex-1"><input className="field" required value={s.name} onChange={(e) => setScreens(screens.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} /></Field><Field label="Shape" className="flex-[1.6]"><Select value={s.preset} onChange={(e) => setScreens(screens.map((x, j) => (j === i ? { ...x, preset: e.target.value as PresetId } : x)))}>{Object.entries(PRESETS).map(([k, p]) => <option key={k} value={k}>{p.name}: {p.hint}</option>)}</Select></Field>{v.type === 'multi' && screens.length > 1 && <Button type="button" variant="ghost" size="icon" className="h-11" aria-label={`Remove ${s.name}`} onClick={() => setScreens(screens.filter((_, j) => j !== i))}><Trash2 /></Button>}</div>)}
          {v.type === 'multi' && screens.length < 30 && <Button type="button" variant="outline" className="w-fit" onClick={() => setScreens([...screens, { name: `Screen ${screens.length + 1}`, preset: 'standard' }])}><Plus />Add screen</Button>}
        </>}
        {step === 2 && <>
          <Field label="Your name"><input className="field" required autoFocus autoComplete="name" value={a.name} onChange={(e) => setA({ ...a, name: e.target.value })} /></Field>
          <Field label="Email"><input className="field" type="email" required autoComplete="email" value={a.email} onChange={(e) => setA({ ...a, email: e.target.value })} /></Field>
          <Field label="Password" hint="At least 8 characters"><input className="field" type="password" required minLength={8} autoComplete="new-password" value={a.password} onChange={(e) => setA({ ...a, password: e.target.value })} /></Field>
          <Toggle on={demo} onChange={setDemo} label="Fill it with sample films, shows and snacks" hint="A quick way to look around. Edit or remove them later." />
        </>}
        <div className="mt-3 flex gap-2">{step > 0 && <Button type="button" size="lg" variant="ghost" onClick={() => setStep(step - 1)}>Back</Button>}<Submit busy={busy} className="flex-1">{step < 2 ? 'Continue' : 'Open the theatre'}</Submit></div>
      </form>
    </div>
  );
}
