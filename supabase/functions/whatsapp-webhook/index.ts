// Meta WhatsApp Cloud API webhook — Phase 7 foundation.
// Secrets required only when we deploy: WHATSAPP_VERIFY_TOKEN, WHATSAPP_ACCESS_TOKEN,
// WHATSAPP_PHONE_NUMBER_ID, and SUPABASE_SERVICE_ROLE_KEY.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const digits = (value: string) => value.replace(/\D/g, '');

function replyText(phoneNumberId: string, accessToken: string, to: string, body: string) {
  return fetch(`https://graph.facebook.com/v25.0/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body } }),
  });
}

function isConfirm(text: string) {
  return /^(confirm|yes|ok|okay|تأكيد|اكد|أكّد)$/i.test(text.trim());
}
function isCancel(text: string) {
  return /^(cancel|no|stop|الغاء|إلغاء|لا)$/i.test(text.trim());
}

Deno.serve(async (request) => {
  const verifyToken = Deno.env.get('WHATSAPP_VERIFY_TOKEN');
  if (request.method === 'GET') {
    const url = new URL(request.url);
    if (url.searchParams.get('hub.mode') === 'subscribe' && url.searchParams.get('hub.verify_token') === verifyToken) {
      return new Response(url.searchParams.get('hub.challenge') || '', { status: 200 });
    }
    return new Response('Verification failed', { status: 403 });
  }
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  // Meta expects an immediate successful response. Processing starts after validation.
  try {
    const payload = await request.json();
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const url = Deno.env.get('SUPABASE_URL');
    const token = Deno.env.get('WHATSAPP_ACCESS_TOKEN');
    const phoneNumberId = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID');
    if (!serviceKey || !url || !token || !phoneNumberId) throw new Error('WhatsApp service secrets are not configured');
    const db = createClient(url, serviceKey, { auth: { persistSession: false } });
    const changes = payload.entry?.flatMap((entry: { changes?: unknown[] }) => entry.changes || []) || [];
    for (const change of changes as { value?: { messages?: { id: string; from: string; type: string; text?: { body?: string } }[] } }[]) {
      for (const message of change.value?.messages || []) {
        const from = digits(message.from || '');
        if (!from) continue;
        const { data: link } = await db.from('whatsapp_staff_links').select('staff_id,is_active').eq('phone_e164', from).maybeSingle();
        if (!link?.is_active) {
          await replyText(phoneNumberId, token, from, 'This WhatsApp number is not approved for LAHB AL SHAHBA Ledger. Please contact your manager.');
          continue;
        }
        const text = message.type === 'text' ? (message.text?.body || '').trim() : '';
        const { data: active } = await db.from('whatsapp_command_sessions').select('id,status').eq('sender_phone_e164', from).in('status', ['draft', 'received']).gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false }).limit(1).maybeSingle();
        if (text && active && isConfirm(text)) {
          const { data: session } = await db.from('whatsapp_command_sessions').update({ status: 'confirmed', confirmed_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', active.id).select('id').single();
          const { data: result, error } = await db.rpc('execute_confirmed_whatsapp_command', { p_session_id: session?.id });
          await replyText(phoneNumberId, token, from, error ? `Not saved: ${error.message}.` : `Confirmed and saved. ${JSON.stringify(result)}`);
          continue;
        }
        if (text && active && isCancel(text)) {
          await db.from('whatsapp_command_sessions').update({ status: 'cancelled', updated_at: new Date().toISOString() }).eq('id', active.id);
          await replyText(phoneNumberId, token, from, 'Cancelled. Nothing was saved.');
          continue;
        }
        await db.from('whatsapp_command_sessions').insert({ whatsapp_message_id: message.id, sender_phone_e164: from, staff_id: link.staff_id, transcript: text || null, status: 'received' });
        const help = message.type === 'audio'
          ? 'Voice note received safely. Voice understanding will be enabled in the next step; nothing has been saved.'
          : 'Message received safely. AI draft understanding will be enabled in the next step; nothing has been saved.';
        await replyText(phoneNumberId, token, from, help);
      }
    }
    return json({ received: true });
  } catch (error) {
    console.error(error);
    return json({ received: true }); // Never leak server details to Meta or a chat sender.
  }
});
