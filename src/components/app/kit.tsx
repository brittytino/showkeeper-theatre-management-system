import { cloneElement, isValidElement, useEffect, useId, useRef, useState, type ReactElement, type ReactNode, type SelectHTMLAttributes } from 'react';
import { ImagePlus, Loader2, Minus, Plus, X, type LucideIcon } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { upload } from '@/lib/api';
import { fromMinor, symbol, toMinor } from '@/lib/format';
import { toast } from 'sonner';
import type { Media, PayStatus } from '../../../shared/types';

export function Field({ label, hint, children, className = '' }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  const id = useId();
  return (
    <div className={`block space-y-1.5 ${className}`}>
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      {isValidElement(children) ? cloneElement(children as ReactElement<{ id?: string }>, { id }) : children}
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
    </div>
  );
}
export const Select = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={`field appearance-auto ${p.className ?? ''}`} />;

/** Price input that shows major units and stores minor units. */
export function MoneyInput({ value, onChange, id, className = '', label }: { value: number; onChange: (n: number) => void; id?: string; className?: string; label?: string }) {
  const [t, setT] = useState(String(fromMinor(value)));
  useEffect(() => { setT((c) => (toMinor(c) === value ? c : String(fromMinor(value)))); }, [value]);
  return <div className={`relative ${className}`}><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">{symbol()}</span><input id={id} aria-label={label} className="field pl-9" inputMode="decimal" value={t} onChange={(e) => { const v = e.target.value.replace(/[^\d.]/g, ''); setT(v); onChange(toMinor(v) || 0); }} /></div>;
}
export const NumInput = ({ value, onChange, id, min = 0, max }: { value: number; onChange: (n: number) => void; id?: string; min?: number; max?: number }) =>
  <input id={id} type="number" className="field" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} />;

export function Toggle({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex w-full items-center justify-between gap-4 py-2 text-left">
      <span><span className="block font-medium">{label}</span>{hint && <span className="block text-sm text-muted-foreground">{hint}</span>}</span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? 'bg-primary' : 'bg-input'}`}><span className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-background transition-transform ${on ? 'translate-x-5' : ''}`} /></span>
    </button>
  );
}
export function Tabs<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: [T, string][]; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex max-w-full gap-1 overflow-x-auto rounded-full bg-muted p-1">
      {items.map(([k, n]) => <button key={k} type="button" aria-pressed={k === value} onClick={() => onChange(k)} className={`h-9 shrink-0 rounded-full px-4 text-sm font-medium transition-colors ${k === value ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'}`}>{n}</button>)}
    </div>
  );
}
export function Modal({ open, onClose, title, hint, children, wide }: { open: boolean; onClose: () => void; title: string; hint?: string; children: ReactNode; wide?: boolean }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={`max-h-[92dvh] overflow-y-auto bg-card ${wide ? 'max-w-4xl' : 'max-w-lg'}`}>
        <DialogHeader><DialogTitle className="pr-6 text-2xl">{title}</DialogTitle><DialogDescription className={hint ? '' : 'sr-only'}>{hint ?? title}</DialogDescription></DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
/** Button that asks once more before doing something hard to undo. */
export function Confirm({ children, onConfirm, title, body, action, variant = 'outline', size, className }: { children: ReactNode; onConfirm: () => unknown; title: string; body: string; action: string; variant?: 'outline' | 'ghost' | 'destructive'; size?: 'sm' | 'icon' | 'default'; className?: string }) {
  const [open, setOpen] = useState(false);
  return <>
    <Button type="button" variant={variant} size={size} className={className} onClick={() => setOpen(true)}>{children}</Button>
    <Modal open={open} onClose={() => setOpen(false)} title={title}><p className="text-muted-foreground">{body}</p><div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setOpen(false)}>Keep it</Button><Button variant="destructive" onClick={async () => { setOpen(false); await onConfirm(); }}>{action}</Button></div></Modal>
  </>;
}
export function Submit({ busy, children, className = '', disabled }: { busy?: boolean; children: ReactNode; className?: string; disabled?: boolean }) {
  return <Button type="submit" size="lg" disabled={busy || disabled} className={className}>{busy && <Loader2 className="animate-spin" />}{children}</Button>;
}
export const Empty = ({ icon: I, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) => (
  <div className="flex flex-col items-center gap-2 px-6 py-14 text-center"><I className="h-8 w-8 text-muted-foreground" strokeWidth={1.5} /><p className="text-lg font-semibold">{title}</p>{children && <div className="max-w-sm text-muted-foreground">{children}</div>}</div>
);
export const Loading = () => <div className="grid place-items-center py-24" role="status" aria-label="Loading"><Loader2 className="h-7 w-7 animate-spin text-muted-foreground" /></div>;
export const Oops = ({ error }: { error: Error }) => <div className="grid place-items-center px-6 py-24 text-center"><div><h1 className="text-4xl">That didn’t load</h1><p className="mt-2 text-muted-foreground">{error.message}</p><Button className="mt-5" onClick={() => location.reload()}>Try again</Button></div></div>;

export function Stepper({ qty, onChange, name, max = 50 }: { qty: number; onChange: (n: number) => void; name: string; max?: number }) {
  if (!qty) return <Button type="button" variant="outline" size="sm" className="h-10 px-4" onClick={() => onChange(1)} aria-label={`Add ${name}`}>Add</Button>;
  return (
    <div className="flex h-10 shrink-0 items-center rounded-full bg-primary text-primary-foreground">
      <button type="button" className="grid h-10 w-10 place-items-center" onClick={() => onChange(qty - 1)} aria-label={`One less ${name}`}><Minus className="h-4 w-4" /></button>
      <span className="min-w-5 text-center font-semibold" aria-live="polite">{qty}</span>
      <button type="button" className="grid h-10 w-10 place-items-center disabled:opacity-40" disabled={qty >= max} onClick={() => onChange(qty + 1)} aria-label={`One more ${name}`}><Plus className="h-4 w-4" /></button>
    </div>
  );
}
export function ImageInput({ value, onChange, label, tall, video }: { value: string; onChange: (url: string) => void; label: string; tall?: boolean; video?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const [p, setP] = useState<number | null>(null);
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium">{label}</p>
      <div className={`relative overflow-hidden rounded-md border border-dashed border-input bg-background ${tall ? 'aspect-[2/3]' : 'aspect-video'}`}>
        {value ? <>{video ? <video src={value} className="h-full w-full object-cover" muted controls /> : <img src={value} alt="" className="h-full w-full object-cover" />}<Button type="button" size="icon" variant="secondary" className="absolute right-2 top-2 h-9 w-9" onClick={() => onChange('')} aria-label={`Remove ${label}`}><X /></Button></>
          : <button type="button" onClick={() => ref.current?.click()} className="flex h-full w-full flex-col items-center justify-center gap-2 p-3 text-center text-sm text-muted-foreground hover:text-foreground"><ImagePlus className="h-6 w-6" strokeWidth={1.5} />{p === null ? 'Choose a file' : `Uploading ${Math.round(p * 100)}%`}</button>}
        <input ref={ref} type="file" hidden accept={video ? 'video/mp4,video/webm' : 'image/*'} aria-label={label} onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setP(0); try { onChange((await upload<Media>(f, setP)).url); } catch (x) { toast.error((x as Error).message); } setP(null); }} />
      </div>
    </div>
  );
}
const PAY: Record<PayStatus, [string, string]> = { paid: ['Paid', 'bg-success-light text-success'], pending: ['Payment due', 'bg-secondary-light text-warning'], refund_due: ['Refund due', 'bg-primary-light text-primary'], refunded: ['Refunded', 'bg-muted text-muted-foreground'], void: ['Not charged', 'bg-muted text-muted-foreground'] };
export const PayChip = ({ s }: { s: PayStatus }) => <span className={`chip ${PAY[s][1]}`}>{PAY[s][0]}</span>;
export const METHOD: Record<string, string> = { counter: 'At the counter', upi: 'UPI', cash: 'Cash', card: 'Card', web: 'Online', seat: 'To seat' };
export function useNow(every = 1000) { const [n, set] = useState(Date.now); useEffect(() => { const t = setInterval(() => set(Date.now()), every); return () => clearInterval(t); }, [every]); return n; }
export function useStored<T>(key: string, initial: T): [T, (v: T) => void] {
  const [v, set] = useState<T>(() => { try { return JSON.parse(sessionStorage.getItem(key) ?? '') as T; } catch { return initial; } });
  return [v, (n) => { set(n); try { sessionStorage.setItem(key, JSON.stringify(n)); } catch { /* storage blocked */ } }];
}
