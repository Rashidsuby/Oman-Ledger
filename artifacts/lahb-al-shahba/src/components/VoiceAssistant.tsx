import { useEffect, useState } from 'react';
import { formatOMR, storage, type Customer, type Product } from '../lib/storage';
import { supabase } from '../lib/supabase';
import { examples, type VoiceCommand, type VoiceInvoiceDraft } from '../lib/voice';
import { useLanguage } from '../lib/language';

type AiResponse = { transcript?: string; error?: string; command?: { intent: string; customer_id: string | null; items: { product_id: string | null; quantity: number | null; unit_price: number | null }[]; payment_type: 'cash' | 'credit' | null; amount: number | null; expense_name: string | null; confidence: number; clarification: string | null } };

function fileToBase64(file: Blob) {
  return new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1] || ''); reader.onerror = reject; reader.readAsDataURL(file); });
}

function audioBufferToWav(buffer: AudioBuffer) {
  const sampleRate = 16000;
  const samples = buffer.length;
  const output = new ArrayBuffer(44 + samples * 2);
  const view = new DataView(output);
  const writeText = (offset: number, text: string) => [...text].forEach((character, index) => view.setUint8(offset + index, character.charCodeAt(0)));
  writeText(0, 'RIFF'); view.setUint32(4, 36 + samples * 2, true); writeText(8, 'WAVE'); writeText(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true); writeText(36, 'data'); view.setUint32(40, samples * 2, true);
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, index) => buffer.getChannelData(index));
  for (let index = 0; index < samples; index++) {
    const mixed = channels.reduce((sum, channel) => sum + channel[index], 0) / channels.length;
    view.setInt16(44 + index * 2, Math.max(-1, Math.min(1, mixed)) * 0x7fff, true);
  }
  return new Blob([output], { type: 'audio/wav' });
}

async function convertRecordingToWav(recording: Blob) {
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(await recording.arrayBuffer());
    const offline = new OfflineAudioContext(1, Math.ceil(decoded.duration * 16000), 16000);
    const source = offline.createBufferSource(); source.buffer = decoded; source.connect(offline.destination); source.start();
    return audioBufferToWav(await offline.startRendering());
  }
  finally { await context.close(); }
}

export default function VoiceAssistant({ onInvoiceDraft }: { onInvoiceDraft: (draft: VoiceInvoiceDraft) => void }) {
  const { language } = useLanguage();
  const [open, setOpen] = useState(false); const [recording, setRecording] = useState(false); const [loading, setLoading] = useState(false);
  const [customers, setCustomers] = useState<Customer[]>([]); const [products, setProducts] = useState<Product[]>([]);
  const [transcript, setTranscript] = useState(''); const [command, setCommand] = useState<VoiceCommand | null>(null); const [message, setMessage] = useState('');
  const [recorder, setRecorder] = useState<MediaRecorder | null>(null);
  useEffect(() => () => recorder?.stream.getTracks().forEach(track => track.stop()), [recorder]);
  async function openAssistant() {
    setOpen(true); setCommand(null); setMessage(''); setTranscript(''); setLoading(true);
    try { const [c, p] = await Promise.all([storage.getCustomers(), storage.getProducts()]); setCustomers(c); setProducts(p); }
    catch { setMessage('Could not load customers and products.'); } finally { setLoading(false); }
  }
  function mapResponse(response: AiResponse) {
    const result = response.command; const spoken = response.transcript || transcript;
    if (!result) { setCommand({ kind: 'error', message: response.error || 'Could not understand this command.', transcript: spoken }); return; }
    setTranscript(spoken);
    if (result.clarification) { setCommand({ kind: 'needs_clarification', intent: result.intent, message: result.clarification, transcript: spoken }); return; }
    const customer = customers.find(c => c.id === result.customer_id);
    if (result.intent === 'invoice' && customer && result.payment_type) {
      const items = result.items.map(item => { const product = products.find(p => p.id === item.product_id); const quantity = Number(item.quantity); const price = Number(item.unit_price); return product && quantity > 0 && price >= 0 ? { productId: product.id, productName: product.name, quantity, sellingPrice: price, costPrice: product.costPrice, total: quantity * price } : null; }).filter(Boolean) as VoiceInvoiceDraft['items'];
      if (items.length) setCommand({ kind: 'invoice', draft: { customer, items, paymentType: result.payment_type, transcript: spoken }, confidence: result.confidence }); else setCommand({ kind: 'needs_clarification', intent: 'invoice', message: 'Please choose a product and quantity.', transcript: spoken });
    } else if (result.intent === 'payment' && customer && Number(result.amount) > 0) setCommand({ kind: 'payment', customer, amount: Number(result.amount), transcript: spoken, confidence: result.confidence });
    else if (result.intent === 'expense' && result.expense_name && Number(result.amount) > 0) setCommand({ kind: 'expense', name: result.expense_name, amount: Number(result.amount), transcript: spoken, confidence: result.confidence });
    else if (result.intent === 'balance' && customer) setCommand({ kind: 'balance', customer, transcript: spoken, confidence: result.confidence });
    else setCommand({ kind: 'needs_clarification', intent: result.intent, message: 'Please choose the missing customer, product, quantity, or payment type and try again.', transcript: spoken });
  }
  async function understand(input: { transcript?: string; audio?: Blob }) {
    setLoading(true); setMessage(''); setCommand(null);
    try {
      const payload: Record<string, string> = input.transcript ? { transcript: input.transcript } : { audioBase64: await fileToBase64(input.audio!), mimeType: input.audio!.type || 'audio/webm' };
      const { data, error } = await supabase.functions.invoke<AiResponse>('voice-command', { body: payload });
      if (error) throw new Error(error.message);
      mapResponse(data || { error: 'No response from voice service.' });
    } catch (error) { setCommand({ kind: 'error', message: error instanceof Error ? error.message : 'Voice service is unavailable.', transcript }); }
    finally { setLoading(false); }
  }
  async function toggleRecording() {
    if (recording && recorder) { recorder.stop(); setRecording(false); return; }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { setMessage('Voice recording is not supported in this browser. You can type the command below.'); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); const chunks: Blob[] = [];
      const next = new MediaRecorder(stream); next.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      next.onstop = () => {
        stream.getTracks().forEach(track => track.stop());
        void (async () => {
          try { await understand({ audio: await convertRecordingToWav(new Blob(chunks, { type: next.mimeType || 'audio/webm' })) }); }
          catch { setMessage('Could not prepare this voice recording. Please use a short recording or type the command.'); }
        })();
      };
      next.start(); setRecorder(next); setRecording(true);
    } catch { setMessage('Please allow microphone access, then try again.'); }
  }
  async function confirm() {
    if (!command || command.kind === 'error' || command.kind === 'needs_clarification') return;
    if (command.kind === 'invoice') { onInvoiceDraft(command.draft); setOpen(false); return; }
    if (command.kind === 'balance') { setMessage(`${command.customer.name}: ${formatOMR(command.customer.balance)} outstanding credit`); return; }
    setLoading(true); try {
      if (command.kind === 'payment') { const balance = await storage.recordPayment(command.customer.id, command.amount); setMessage(`${formatOMR(command.amount)} recorded. New balance: ${formatOMR(balance)}`); }
      if (command.kind === 'expense') { await storage.addExpense(command.name, command.amount, 'Voice assistant'); setMessage(`Expense recorded: ${formatOMR(command.amount)}`); }
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not save this command.'); } finally { setLoading(false); }
  }
  const summary = command?.kind === 'invoice' ? `Invoice draft: ${command.draft.customer.name} · ${command.draft.items.map(i => `${i.quantity} × ${i.productName}`).join(', ')} · ${formatOMR(command.draft.items.reduce((sum, item) => sum + item.total, 0))} · ${command.draft.paymentType}`
    : command?.kind === 'payment' ? `Record payment from ${command.customer.name}: ${formatOMR(command.amount)}`
    : command?.kind === 'expense' ? `Record expense: ${command.name} — ${formatOMR(command.amount)}`
    : command?.kind === 'balance' ? `Show balance for ${command.customer.name}: ${formatOMR(command.customer.balance)}` : '';
  return <>
    <button className="voice-fab" onClick={openAssistant} aria-label="Voice assistant"><span>🎙</span>{language === 'ar' ? 'مساعد صوتي' : 'Voice assistant'}</button>
    {open && <div className="voice-overlay" onClick={() => !loading && setOpen(false)}><section className="voice-panel" onClick={e => e.stopPropagation()} dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <button className="voice-close" onClick={() => setOpen(false)} aria-label="Close">×</button><span className="voice-kicker">AI-powered Oman Ledger</span><h2>{language === 'ar' ? 'تحدث لإنشاء مسودة آمنة' : 'Speak to create a safe draft'}</h2>
      <p>{language === 'ar' ? 'لن يتم حفظ أي فاتورة أو دفعة أو مصروف قبل تأكيدك.' : 'Nothing is saved until you review and confirm it.'}</p>
      <button className={`listen-button ${recording ? 'listening' : ''}`} onClick={toggleRecording} disabled={loading}>{recording ? 'Listening… tap to finish' : loading ? 'Understanding…' : language === 'ar' ? 'اضغط وتحدث' : 'Tap and speak'}</button>
      <label className="voice-transcript"><span>{language === 'ar' ? 'أو اكتب الأمر' : 'Or type a command'}</span><textarea value={transcript} onChange={e => setTranscript(e.target.value)} placeholder="Create invoice for Ahmed, 2 water, cash" /><button onClick={() => void understand({ transcript })} disabled={loading || !transcript.trim()}>Understand with AI</button></label>
      {command?.kind === 'needs_clarification' && <div className="voice-notice error"><b>More detail needed</b><br />{command.message}<br /><small>Try again with the exact customer, item, quantity and cash/credit.</small></div>}
      {command?.kind === 'error' && <div className="voice-notice error"><b>Not executed</b><br />{command.message}</div>}
      {summary && <div className="command-preview"><span>AI command preview</span><strong>{summary}</strong><small>{command?.kind === 'invoice' ? 'The invoice screen opens next. Review its PDF and press Confirm there to save it.' : 'Review the details, then press confirm.'}</small><button className="confirm-voice" onClick={() => void confirm()} disabled={loading}>{command?.kind === 'invoice' ? 'Open invoice draft' : command?.kind === 'balance' ? 'Show balance' : 'Confirm and record'}</button></div>}
      {message && <div className="voice-notice success">{message}</div>}<details><summary>Command examples</summary>{examples.map(example => <p className="voice-example" key={example}>“{example}”</p>)}</details>
    </section></div>}
  </>;
}
