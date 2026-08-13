import { useEffect, useMemo, useRef, useState } from 'react';
import { formatOMR, storage, type Customer, type Product } from '../lib/storage';
import { examples, parseVoiceCommand, type VoiceCommand, type VoiceInvoiceDraft } from '../lib/voice';
import { useLanguage } from '../lib/language';

type RecognitionEvent = { results: { [index: number]: { [index: number]: { transcript: string } } }; resultIndex: number };
type Recognition = { lang: string; continuous: boolean; interimResults: boolean; start: () => void; stop: () => void; onresult: ((event: RecognitionEvent) => void) | null; onerror: ((event: { error: string }) => void) | null; onend: (() => void) | null };
type RecognitionConstructor = new () => Recognition;

function getRecognition(): RecognitionConstructor | undefined {
  return (window as unknown as { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor }).SpeechRecognition
    || (window as unknown as { webkitSpeechRecognition?: RecognitionConstructor }).webkitSpeechRecognition;
}

export default function VoiceAssistant({ onInvoiceDraft }: { onInvoiceDraft: (draft: VoiceInvoiceDraft) => void }) {
  const { language } = useLanguage();
  const [open, setOpen] = useState(false); const [listening, setListening] = useState(false); const [loading, setLoading] = useState(false);
  const [customers, setCustomers] = useState<Customer[]>([]); const [products, setProducts] = useState<Product[]>([]);
  const [transcript, setTranscript] = useState(''); const [command, setCommand] = useState<VoiceCommand | null>(null); const [message, setMessage] = useState('');
  const recognition = useRef<Recognition | null>(null);
  const supported = useMemo(() => Boolean(getRecognition()), []);

  useEffect(() => () => recognition.current?.stop(), []);
  async function openAssistant() {
    setOpen(true); setCommand(null); setMessage(''); setTranscript(''); setLoading(true);
    try { const [c, p] = await Promise.all([storage.getCustomers(), storage.getProducts()]); setCustomers(c); setProducts(p); }
    catch { setMessage(language === 'ar' ? 'تعذر تحميل العملاء والمنتجات.' : 'Could not load customers and products.'); }
    finally { setLoading(false); }
  }
  function listen() {
    if (!supported) { setMessage(language === 'ar' ? 'التعرف على الصوت غير مدعوم في هذا المتصفح. استخدم Chrome.' : 'Voice recognition is not supported in this browser. Please use Chrome.'); return; }
    const Engine = getRecognition(); if (!Engine) return;
    recognition.current?.stop(); const instance = new Engine(); recognition.current = instance;
    instance.lang = language === 'ar' ? 'ar-OM' : 'en-US'; instance.continuous = false; instance.interimResults = false;
    instance.onresult = (event) => { const spoken = event.results[event.resultIndex][0].transcript.trim(); setTranscript(spoken); setCommand(parseVoiceCommand(spoken, customers, products)); };
    instance.onerror = (event) => { setListening(false); setMessage(event.error === 'not-allowed' ? (language === 'ar' ? 'يرجى السماح باستخدام الميكروفون.' : 'Please allow microphone access.') : `Voice error: ${event.error}`); };
    instance.onend = () => setListening(false); setListening(true); setMessage(''); instance.start();
  }
  function parseTyped() { if (transcript.trim()) setCommand(parseVoiceCommand(transcript, customers, products)); }
  async function confirm() {
    if (!command || command.kind === 'error') return;
    if (command.kind === 'balance') { setMessage(`${command.customer.name}: ${formatOMR(command.customer.balance)} ${language === 'ar' ? 'آجل مستحق' : 'outstanding credit'}`); return; }
    setLoading(true);
    try {
      if (command.kind === 'payment') {
        const duplicate = await storage.findPossibleDuplicatePayment(command.customer.id, command.amount);
        if (duplicate && !window.confirm(language === 'ar' ? 'تم تسجيل دفعة مطابقة خلال آخر 15 دقيقة. هل تريد المتابعة؟' : 'A matching payment was recorded within the last 15 minutes. Continue?')) { setLoading(false); return; }
        const balance = await storage.recordPayment(command.customer.id, command.amount); setMessage(`${formatOMR(command.amount)} ${language === 'ar' ? 'تم تسجيلها. الرصيد الجديد:' : 'recorded. New balance:'} ${formatOMR(balance)}`);
      }
      if (command.kind === 'expense') { await storage.addExpense(command.name, command.amount, 'Voice assistant'); setMessage(`${language === 'ar' ? 'تم تسجيل المصروف:' : 'Expense recorded:'} ${formatOMR(command.amount)}`); }
      if (command.kind === 'invoice') { onInvoiceDraft(command.draft); setOpen(false); }
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not save this command.'); }
    finally { setLoading(false); }
  }
  const summary = command?.kind === 'payment' ? `${language === 'ar' ? 'تسجيل دفعة من' : 'Record payment from'} ${command.customer.name}: ${formatOMR(command.amount)}`
    : command?.kind === 'expense' ? `${language === 'ar' ? 'تسجيل مصروف' : 'Record expense'}: ${command.name} — ${formatOMR(command.amount)}`
    : command?.kind === 'balance' ? `${language === 'ar' ? 'عرض رصيد' : 'Show balance for'} ${command.customer.name}: ${formatOMR(command.customer.balance)}`
    : command?.kind === 'invoice' ? `${language === 'ar' ? 'إنشاء مسودة فاتورة' : 'Create invoice draft'}: ${command.draft.customer.name} · ${command.draft.item.quantity} × ${command.draft.item.productName} · ${formatOMR(command.draft.item.total)} · ${command.draft.paymentType}` : '';
  return <>
    <button className="voice-fab" onClick={openAssistant} aria-label="Voice assistant"><span>⌁</span>{language === 'ar' ? 'مساعد صوتي' : 'Voice assistant'}</button>
    {open && <div className="voice-overlay" onClick={() => setOpen(false)}><section className="voice-panel" onClick={e => e.stopPropagation()} dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <button className="voice-close" onClick={() => setOpen(false)} aria-label="Close">×</button><span className="voice-kicker">{language === 'ar' ? 'مساعد عمان ليدجر' : 'Oman Ledger assistant'}</span><h2>{language === 'ar' ? 'قل ما تريد تسجيله' : 'Tell me what you want to record'}</h2>
      <p>{language === 'ar' ? 'سأعرض النتيجة أولاً. لا يتم حفظ أي عملية مالية دون تأكيدك.' : 'I will show the result first. No financial action is saved without your confirmation.'}</p>
      <button className={`listen-button ${listening ? 'listening' : ''}`} onClick={listen} disabled={loading}>{listening ? (language === 'ar' ? 'أستمع الآن… اضغط للإيقاف' : 'Listening… tap to stop') : (language === 'ar' ? 'اضغط وتحدث' : 'Tap and speak')}</button>
      <label className="voice-transcript"><span>{language === 'ar' ? 'أو اكتب الأمر' : 'Or type a command'}</span><textarea value={transcript} onChange={e => setTranscript(e.target.value)} placeholder={language === 'ar' ? 'مثال: استلمنا 20 من أحمد' : 'Example: received 20 from Ahmed'} /><button onClick={parseTyped} disabled={loading || !transcript.trim()}>{language === 'ar' ? 'فهم الأمر' : 'Understand command'}</button></label>
      {loading && <div className="voice-notice">{language === 'ar' ? 'جارٍ التحميل…' : 'Working…'}</div>}
      {command?.kind === 'error' && <div className="voice-notice error"><b>{language === 'ar' ? 'لم يتم التنفيذ' : 'Not executed'}</b><br />{command.message}</div>}
      {summary && <div className="command-preview"><span>{language === 'ar' ? 'مراجعة الأمر' : 'Command preview'}</span><strong>{summary}</strong><small>{command?.kind === 'invoice' ? (language === 'ar' ? 'سيتم فتح شاشة الفاتورة لمراجعة PDF ثم تأكيده.' : 'This opens the invoice screen, where you review the PDF and confirm it.') : (language === 'ar' ? 'راجع التفاصيل ثم اضغط تأكيد.' : 'Review the details, then press confirm.')}</small><button className="confirm-voice" onClick={confirm} disabled={loading}>{command?.kind === 'balance' ? (language === 'ar' ? 'عرض الرصيد' : 'Show balance') : command?.kind === 'invoice' ? (language === 'ar' ? 'فتح مسودة الفاتورة' : 'Open invoice draft') : (language === 'ar' ? 'تأكيد وتسجيل' : 'Confirm and record')}</button></div>}
      {message && <div className="voice-notice success">{message}</div>}<details><summary>{language === 'ar' ? 'أمثلة للأوامر' : 'Command examples'}</summary>{examples.map(example => <p className="voice-example" key={example}>{example}</p>)}</details>
    </section></div>}
  </>;
}
