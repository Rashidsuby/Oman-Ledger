// Meta WhatsApp Cloud API webhook. Financial changes are always drafts first;
// the linked staff member must send CONFIRM before the protected database RPC runs.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { buildWhatsAppInvoicePdf } from './invoice-pdf.ts';

type Customer = { id: string; name: string; phone: string | null; balance: number | string | null };
type Product = { id: string; name: string; default_price: number | string | null; cost_price: number | string | null };
type IncomingMessage = { id: string; from: string; type: string; text?: { body?: string }; audio?: { id?: string; mime_type?: string } };
type Command = { intent: 'invoice' | 'payment' | 'expense' | 'balance' | 'unknown'; customer_id: string | null; items: { product_id: string | null; quantity: number | null; unit_price: number | null }[]; payment_type: 'cash' | 'credit' | null; amount: number | null; expense_name: string | null; transcript: string; clarification: string | null };

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const digits = (value: string) => value.replace(/\D/g, '');
const omr = (value: number) => `${Number(value).toFixed(3)} OMR`;

async function logWhatsAppNumberStatus(phoneNumberId: string, accessToken: string) {
  try {
    const response = await fetch(`https://graph.facebook.com/v26.0/${phoneNumberId}?fields=verified_name,name_status,new_display_name,new_name_status`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    console.error(`WhatsApp phone diagnostic for ${phoneNumberId}: ${response.status} ${(await response.text()).slice(0, 800)}`);
  } catch (error) {
    console.error(`WhatsApp phone diagnostic could not run for ${phoneNumberId}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function replyText(phoneNumberId: string, accessToken: string, to: string, body: string) {
  const response = await fetch(`https://graph.facebook.com/v26.0/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body } }),
  });
  if (!response.ok) {
    console.error(`WhatsApp reply rejected from phone ${phoneNumberId} (${response.status}): ${(await response.text()).slice(0, 800)}`);
    await logWhatsAppNumberStatus(phoneNumberId, accessToken);
  }
}

async function replyInvoicePdf(phoneNumberId: string, accessToken: string, to: string, file: Uint8Array, fileName: string, caption: string) {
  const form = new FormData();
  form.set('messaging_product', 'whatsapp');
  form.set('file', new Blob([file], { type: 'application/pdf' }), fileName);
  const upload = await fetch(`https://graph.facebook.com/v26.0/${phoneNumberId}/media`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` }, body: form });
  if (!upload.ok) {
    const detail = (await upload.text()).slice(0, 400);
    await logWhatsAppNumberStatus(phoneNumberId, accessToken);
    throw new Error(`WhatsApp PDF upload failed (${upload.status}): ${detail}`);
  }
  const media = await upload.json();
  const send = await fetch(`https://graph.facebook.com/v26.0/${phoneNumberId}/messages`, {
    method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'document', document: { id: media.id, filename: fileName, caption } }),
  });
  if (!send.ok) {
    const detail = (await send.text()).slice(0, 400);
    await logWhatsAppNumberStatus(phoneNumberId, accessToken);
    throw new Error(`WhatsApp PDF reply rejected (${send.status}): ${detail}`);
  }
}

async function sendConfirmedInvoicePdf(db: ReturnType<typeof createClient>, phoneNumberId: string, accessToken: string, to: string, invoiceId: string) {
  const [{ data: invoice, error: invoiceError }, { data: settings, error: settingsError }] = await Promise.all([
    db.from('invoices').select('invoice_number,customer_name,customer_phone,items,payment_type,total_amount,amount_paid,remaining_balance,date,created_by').eq('id', invoiceId).single(),
    db.from('settings').select('company_name,phone,address,tax_cr').eq('id', 1).maybeSingle(),
  ]);
  if (invoiceError || !invoice) throw new Error('Saved invoice PDF data could not be loaded.');
  if (settingsError) throw new Error('Business settings could not be loaded for the invoice PDF.');
  const pdf = await buildWhatsAppInvoicePdf(invoice, settings);
  const invoiceNumber = String(invoice.invoice_number).padStart(4, '0');
  await replyInvoicePdf(phoneNumberId, accessToken, to, pdf, `Invoice-${invoiceNumber}.pdf`, `Invoice #${invoiceNumber} - ${invoice.customer_name}`);
}

function isConfirm(text: string) { return /^(confirm|yes|ok|okay|تأكيد|اكد|أكّد)$/i.test(text.trim()); }
function isCancel(text: string) { return /^(cancel|no|stop|الغاء|إلغاء|لا)$/i.test(text.trim()); }
function parseJson(raw: string) {
  const clean = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const start = clean.indexOf('{'); const end = clean.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('Gemini did not return a command.');
  return JSON.parse(clean.slice(start, end + 1)) as Command;
}
function toBase64(bytes: Uint8Array) {
  let binary = ''; const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  return btoa(binary);
}

async function getAudio(token: string, mediaId: string) {
  const metadata = await fetch(`https://graph.facebook.com/v26.0/${mediaId}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!metadata.ok) throw new Error('WhatsApp could not download the voice note.');
  const info = await metadata.json();
  const media = await fetch(info.url, { headers: { Authorization: `Bearer ${token}` } });
  if (!media.ok) throw new Error('WhatsApp voice note download failed.');
  const bytes = new Uint8Array(await media.arrayBuffer());
  if (bytes.byteLength > 8 * 1024 * 1024) throw new Error('Please keep a voice note under one minute.');
  // WhatsApp voice messages are OGG/Opus; Gemini accepts the Opus audio codec.
  return { data: toBase64(bytes), mimeType: String(info.mime_type || 'audio/opus').includes('ogg') ? 'audio/opus' : String(info.mime_type || 'audio/opus') };
}

async function understandCommand(db: ReturnType<typeof createClient>, text: string, audio: { data: string; mimeType: string } | null) {
  const [{ data: customers, error: customerError }, { data: products, error: productError }] = await Promise.all([
    db.from('customers').select('id,name,phone,balance').order('name').limit(500),
    db.from('products').select('id,name,default_price,cost_price').order('name').limit(500),
  ]);
  if (customerError || productError) throw new Error('Could not load customers or products.');
  const customerList = (customers || []).map((row: Customer) => ({ id: row.id, name: row.name }));
  const productList = (products || []).map((row: Product) => ({ id: row.id, name: row.name, price: Number(row.default_price) || 0 }));
  const instructions = `Extract ONE LAHB AL SHAHBA accounting command. The staff member may use Arabic, English, or both. Return ONLY JSON. Never invent a customer, product, amount, quantity, price, or payment method. Use an exact customer_id/product_id only from the provided lists. If unclear, return null and a short clarification. Cash and credit must be explicit. For an invoice use product price only if staff did not state a price. For payment use customer_id and amount. For balance use customer_id. For expense use expense_name and amount. JSON={"intent":"invoice|payment|expense|balance|unknown","customer_id":"uuid|null","items":[{"product_id":"uuid|null","quantity":number|null,"unit_price":number|null}],"payment_type":"cash|credit|null","amount":number|null,"expense_name":"string|null","transcript":"string","clarification":"string|null"}. CUSTOMERS=${JSON.stringify(customerList)} PRODUCTS=${JSON.stringify(productList)}`;
  const parts = text ? [{ text: `${instructions}\nSTAFF COMMAND=${text}` }] : [{ text: instructions }, { inlineData: { data: audio!.data, mimeType: audio!.mimeType } }];
  const key = Deno.env.get('GEMINI_API_KEY');
  if (!key) throw new Error('Gemini is not configured yet.');
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent', {
    method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ role: 'user', parts }] }),
  });
  if (!response.ok) throw new Error(`Gemini could not understand the command (${response.status}).`);
  const data = await response.json();
  const raw = data.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text || '').join('').trim();
  if (!raw) throw new Error('Gemini returned no command.');
  const command = parseJson(raw);
  const validCustomers = new Set(customerList.map((customer) => customer.id));
  const productMap = new Map((products || []).map((product: Product) => [product.id, product]));
  if (!command.customer_id || !validCustomers.has(command.customer_id)) command.customer_id = null;
  command.items = Array.isArray(command.items) ? command.items.filter((item) => item.product_id && productMap.has(item.product_id) && Number(item.quantity) > 0 && Number(item.unit_price) >= 0) : [];
  if (!['invoice', 'payment', 'expense', 'balance'].includes(command.intent)) command.intent = 'unknown';
  return { command, customers: new Map((customers || []).map((customer: Customer) => [customer.id, customer])), productMap };
}

function createDraft(command: Command, customers: Map<string, Customer>, productMap: Map<string, Product>) {
  if (command.intent === 'balance') {
    const customer = command.customer_id ? customers.get(command.customer_id) : null;
    if (!customer) return { payload: null, message: command.clarification || 'Please tell me the customer name for the balance.' };
    return { payload: null, message: `${customer.name} has an outstanding balance of ${omr(Number(customer.balance) || 0)}.` };
  }
  if (command.intent === 'invoice') {
    if (!command.customer_id || !command.items.length || !command.payment_type) return { payload: null, message: command.clarification || 'Please say the customer, product, quantity, and cash or credit.' };
    const items = command.items.map((item) => {
      const product = productMap.get(item.product_id!); const quantity = Number(item.quantity); const price = Number(item.unit_price);
      return { productId: product!.id, productName: product!.name, quantity, sellingPrice: price, costPrice: Number(product!.cost_price) || 0, total: Number((quantity * price).toFixed(3)) };
    });
    const total = Number(items.reduce((sum, item) => sum + item.total, 0).toFixed(3));
    const customer = customers.get(command.customer_id)!;
    const payload = { customerId: customer.id, items, paymentType: command.payment_type, totalAmount: total, amountPaid: command.payment_type === 'cash' ? total : 0 };
    const lines = items.map((item) => `• ${item.quantity} × ${item.productName} = ${omr(item.total)}`).join('\n');
    return { payload, message: `Invoice draft\nCustomer: ${customer.name}\n${lines}\nTotal: ${omr(total)}\nPayment: ${command.payment_type.toUpperCase()}\n\nReply CONFIRM to save, or CANCEL.` };
  }
  if (command.intent === 'payment') {
    const customer = command.customer_id ? customers.get(command.customer_id) : null;
    if (!customer || !(Number(command.amount) > 0)) return { payload: null, message: command.clarification || 'Please say the customer name and payment amount.' };
    return { payload: { customerId: customer.id, amount: Number(command.amount) }, message: `Payment draft\nCustomer: ${customer.name}\nReceived: ${omr(Number(command.amount))}\n\nReply CONFIRM to save, or CANCEL.` };
  }
  if (command.intent === 'expense') {
    if (!command.expense_name || !(Number(command.amount) > 0)) return { payload: null, message: command.clarification || 'Please say the expense name and amount.' };
    return { payload: { name: command.expense_name, amount: Number(command.amount) }, message: `Expense draft\n${command.expense_name}\nAmount: ${omr(Number(command.amount))}\n\nReply CONFIRM to save, or CANCEL.` };
  }
  return { payload: null, message: command.clarification || 'I could not understand that. Try: Create invoice for Ahmed, 2 water, cash.' };
}

Deno.serve(async (request) => {
  const verifyToken = Deno.env.get('WHATSAPP_VERIFY_TOKEN');
  if (request.method === 'GET') {
    const url = new URL(request.url);
    return url.searchParams.get('hub.mode') === 'subscribe' && url.searchParams.get('hub.verify_token') === verifyToken
      ? new Response(url.searchParams.get('hub.challenge') || '', { status: 200 })
      : new Response('Verification failed', { status: 403 });
  }
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const payload = await request.json();
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'); const url = Deno.env.get('SUPABASE_URL');
    const token = Deno.env.get('WHATSAPP_ACCESS_TOKEN'); const phoneNumberId = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID');
    if (!serviceKey || !url || !token || !phoneNumberId) throw new Error('WhatsApp service secrets are not configured');
    const db = createClient(url, serviceKey, { auth: { persistSession: false } });
    const changes = payload.entry?.flatMap((entry: { changes?: unknown[] }) => entry.changes || []) || [];
    for (const change of changes as { value?: { messages?: IncomingMessage[]; metadata?: { phone_number_id?: string } } }[]) for (const message of change.value?.messages || []) {
      // A WABA can have more than one number. Always reply from the same number
      // that received the command, rather than accidentally replying from another line.
      const replyPhoneNumberId = change.value?.metadata?.phone_number_id || phoneNumberId;
      const from = digits(message.from || ''); if (!from) continue;
      const { data: link } = await db.from('whatsapp_staff_links').select('staff_id,is_active').eq('phone_e164', from).maybeSingle();
      if (!link?.is_active) { await replyText(replyPhoneNumberId, token, from, 'This WhatsApp number is not approved for LAHB AL SHAHBA Ledger. Please contact your manager.'); continue; }
      const text = message.type === 'text' ? (message.text?.body || '').trim() : '';
      // A database error used to leave a confirmed draft retriable. Permit an
      // explicit second CONFIRM for that safe, still-unexecuted draft; executed
      // drafts are never selected, so a successful invoice cannot be duplicated.
      const { data: active } = await db.from('whatsapp_command_sessions').select('id').eq('sender_phone_e164', from).in('status', ['draft', 'confirmed']).gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (text && active && isConfirm(text)) {
        const { data: session } = await db.from('whatsapp_command_sessions').update({ status: 'confirmed', confirmed_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', active.id).select('id').single();
        const { data: result, error } = await db.rpc('execute_confirmed_whatsapp_command', { p_session_id: session?.id });
        if (result?.type === 'failed') console.error(`WhatsApp confirmation failed: ${String(result.context || result.message || 'Unknown database error')}`);
        const saved = error ? `Not saved: ${error.message}` : result?.type === 'failed' ? `Not saved: ${String(result.message || 'The confirmation could not be completed.')}` : result?.type === 'invoice' ? `Invoice #${result.invoiceNumber} saved successfully. Total: ${omr(Number(result.total))}. Your invoice PDF is being sent now.` : result?.type === 'payment' ? `Payment saved. New customer balance: ${omr(Number(result.newBalance))}.` : 'Expense saved successfully.';
        await replyText(replyPhoneNumberId, token, from, saved);
        if (!error && result?.type === 'invoice' && result.id) {
          try { await sendConfirmedInvoicePdf(db, replyPhoneNumberId, token, from, String(result.id)); }
          catch (pdfError) { console.error(pdfError); await replyText(replyPhoneNumberId, token, from, 'Invoice saved, but the PDF could not be sent. Please download it from Oman Ledger.'); }
        }
        continue;
      }
      if (text && active && isCancel(text)) { await db.from('whatsapp_command_sessions').update({ status: 'cancelled', updated_at: new Date().toISOString() }).eq('id', active.id); await replyText(replyPhoneNumberId, token, from, 'Cancelled. Nothing was saved.'); continue; }
      const { data: created, error: insertError } = await db.from('whatsapp_command_sessions').insert({ whatsapp_message_id: message.id, sender_phone_e164: from, staff_id: link.staff_id, transcript: text || null, status: 'received' }).select('id').single();
      if (insertError) { if (insertError.code !== '23505') console.error(insertError); continue; }
      try {
        const audio = message.type === 'audio' && message.audio?.id ? await getAudio(token, message.audio.id) : null;
        if (!text && !audio) throw new Error('Send a short text or voice note.');
        const { command, customers, productMap } = await understandCommand(db, text, audio);
        const draft = createDraft(command, customers, productMap);
        if (draft.payload) await db.from('whatsapp_command_sessions').update({ status: 'draft', transcript: command.transcript || text, intent: command.intent, command: { payload: draft.payload }, updated_at: new Date().toISOString() }).eq('id', created!.id);
        else await db.from('whatsapp_command_sessions').update({ status: 'failed', transcript: command.transcript || text, intent: command.intent, failure_reason: draft.message, updated_at: new Date().toISOString() }).eq('id', created!.id);
        await db.from('voice_command_log').insert({ actor_id: link.staff_id, transcript: command.transcript || text || 'WhatsApp voice note', intent: command.intent, result: command });
        await replyText(replyPhoneNumberId, token, from, draft.message);
      } catch (error) {
        const messageText = error instanceof Error ? error.message : 'Could not understand the command.';
        console.error(messageText); await db.from('whatsapp_command_sessions').update({ status: 'failed', failure_reason: messageText, updated_at: new Date().toISOString() }).eq('id', created!.id);
        await replyText(replyPhoneNumberId, token, from, `Nothing was saved. ${messageText}`);
      }
    }
    return json({ received: true });
  } catch (error) { console.error(error); return json({ received: true }); }
});
