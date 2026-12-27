import QRCode from 'qrcode';
import type { Booking, Settings } from '../../shared/types';
import { date, money, time } from './format';

/** Draws the ticket on a canvas (so titles in any script render correctly) and saves it as a PDF. */
export async function downloadTicket(b: Booking, s: Settings) {
  const { jsPDF } = await import('jspdf');
  const c = document.createElement('canvas'); c.width = 1200; c.height = 620;
  const g = c.getContext('2d')!;
  const F = '"Hanken Grotesk Variable", sans-serif', D = '"Big Shoulders Display", "Hanken Grotesk Variable", sans-serif';
  g.fillStyle = '#fff'; g.fillRect(0, 0, 1200, 620);
  g.fillStyle = '#12343b'; g.fillRect(0, 0, 1200, 110);
  g.fillStyle = '#fff'; g.font = `800 52px ${D}`; g.fillText(s.venue.name, 48, 74);
  g.fillStyle = '#12292e'; let fs = 92; do g.font = `900 ${fs}px ${D}`; while (g.measureText(b.show.movieTitle).width > 720 && (fs -= 4) > 30);
  g.fillText(b.show.movieTitle, 48, 222);
  const pair = (l: string, v: string, x: number, y: number, w = 340) => { g.fillStyle = '#5b6f70'; g.font = `400 24px ${F}`; g.fillText(l, x, y); g.fillStyle = '#12292e'; g.font = `700 34px ${F}`; g.fillText(v, x, y + 42, w); };
  pair('Date', date(b.show.startsAt, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }), 48, 290); pair('Time', `${time(b.show.startsAt)}, ${b.show.format}`, 420, 290);
  pair('Screen', b.show.screenName, 48, 390); pair('Seats', b.seats.map((x) => x.id).join(', '), 420, 390);
  pair('Total', `${money(b.grandTotal)}${b.payStatus === 'paid' ? ', paid' : ', payment due'}`, 48, 490); pair('Name', b.name, 420, 490);
  const qr = document.createElement('canvas'); await QRCode.toCanvas(qr, b.code, { width: 320, margin: 1 });
  g.drawImage(qr, 832, 170); g.fillStyle = '#12292e'; g.font = `800 48px ${D}`; g.textAlign = 'center'; g.fillText(b.code, 992, 545);
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [180, 93] });
  pdf.addImage(c.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, 180, 93);
  pdf.save(`ticket-${b.code}.pdf`);
}
