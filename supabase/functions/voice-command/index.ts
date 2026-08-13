// Supabase Edge Function. The Gemini key is stored as an Edge Function secret,
// never in Vercel or the browser.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

type Customer = { id: string; name: string; phone: string | null; balance: number | string | null };
type Product = { id: string; name: string; default_price: number | string | null; cost_price: number | string | null };

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

function parseModelJson(raw: string) {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const start = cleaned.indexOf('{'); const end = cleaned.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('Gemini did not return a JSON command.');
  return JSON.parse(cleaned.slice(start, end + 1));
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);
  try {
    const auth = request.headers.get('Authorization');
    if (!auth) return reply({ error: 'Please sign in first.' }, 401);
    const url = Deno.env.get('SUPABASE_URL')!;
    const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
    const client = createClient(url, anon, { global: { headers: { Authorization: auth } } });
    const { data: userData, error: userError } = await client.auth.getUser();
    if (userError || !userData.user) return reply({ error: 'Your sign-in has expired. Please sign in again.' }, 401);
    const commandLimit = Number(Deno.env.get('VOICE_MONTHLY_COMMAND_LIMIT') || '300');
    const monthStart = new Date(); monthStart.setUTCDate(1); monthStart.setUTCHours(0, 0, 0, 0);
    const { count: commandCount } = await client.from('voice_command_log').select('id', { count: 'exact', head: true }).gte('created_at', monthStart.toISOString());
    if (Number.isFinite(commandLimit) && (commandCount || 0) >= commandLimit) return reply({ error: 'The monthly voice-command limit has been reached. Ask the owner to increase it.' }, 429);
    const body = await request.json();
    const transcript = typeof body.transcript === 'string' ? body.transcript.trim() : '';
    const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64 : '';
    if (!transcript && !audioBase64) return reply({ error: 'No command was received. Please speak again.' }, 400);
    if (audioBase64.length > 11 * 1024 * 1024) return reply({ error: 'Voice recording is too large. Please keep it under one minute.' }, 413);
    if (transcript.length > 1200) return reply({ error: 'Command is too long. Please make one short request at a time.' }, 400);

    const [{ data: customers, error: customerError }, { data: products, error: productError }, { data: aliases }] = await Promise.all([
      client.from('customers').select('id,name,phone,balance').order('name').limit(500),
      client.from('products').select('id,name,default_price,cost_price').order('name').limit(500),
      client.from('voice_aliases').select('entity_type,entity_id,alias'),
    ]);
    if (customerError || productError) return reply({ error: 'Could not load the customer and product list.' }, 500);
    const aliasMap = new Map<string, string[]>();
    for (const alias of aliases || []) aliasMap.set(`${alias.entity_type}:${alias.entity_id}`, [...(aliasMap.get(`${alias.entity_type}:${alias.entity_id}`) || []), alias.alias]);
    const customerList = (customers || []).map((x: Customer) => ({ id: x.id, name: x.name, aliases: aliasMap.get(`customer:${x.id}`) || [] }));
    const productList = (products || []).map((x: Product) => ({ id: x.id, name: x.name, price: Number(x.default_price) || 0, aliases: aliasMap.get(`product:${x.id}`) || [] }));

    const schema = {
      type: 'object', additionalProperties: false,
      properties: {
        intent: { type: 'string', enum: ['invoice', 'payment', 'expense', 'balance', 'unknown'] },
        customer_id: { type: ['string', 'null'] },
        items: { type: 'array', items: { type: 'object', additionalProperties: false, properties: { product_id: { type: ['string', 'null'] }, quantity: { type: ['number', 'null'] }, unit_price: { type: ['number', 'null'] } }, required: ['product_id', 'quantity', 'unit_price'] } },
        payment_type: { type: ['string', 'null'], enum: ['cash', 'credit', null] },
        amount: { type: ['number', 'null'] },
        expense_name: { type: ['string', 'null'] },
        transcript: { type: 'string' },
        confidence: { type: 'number', minimum: 0, maximum: 1 },
        clarification: { type: ['string', 'null'] }
      },
      required: ['intent', 'customer_id', 'items', 'payment_type', 'amount', 'expense_name', 'transcript', 'confidence', 'clarification']
    };
    const instructions = `You extract ONE Oman Ledger spoken command. The user may mix Arabic and English. First transcribe the spoken command faithfully into the transcript field. Never invent a customer, product, amount, quantity, or price. Use an exact ID only from the lists. If a name is unclear or has more than one reasonable match, use null and explain in clarification. For invoices, use the supplied product price when the person did not clearly say a price. Cash and credit must be explicit; otherwise clarification. For payment use amount and customer_id. For balance use customer_id. For expense use expense_name and amount. Return ONLY one JSON object; no markdown or explanation.\nJSON_SCHEMA=${JSON.stringify(schema)}\nCUSTOMERS=${JSON.stringify(customerList)}\nPRODUCTS=${JSON.stringify(productList)}`;
    const geminiKey = Deno.env.get('GEMINI_API_KEY');
    if (!geminiKey) return reply({ error: 'Gemini is not connected yet. Ask the owner to add the GEMINI_API_KEY secret.' });
    const parts = transcript
      ? [{ text: `${instructions}\nUSER COMMAND=${transcript}` }]
      : [{ text: instructions }, { inlineData: { data: audioBase64, mimeType: body.mimeType || 'audio/wav' } }];
    const ai = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent', {
      method: 'POST', headers: { 'x-goog-api-key': geminiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ role: 'user', parts }] })
    });
    if (!ai.ok) {
      const providerError = await ai.text();
      console.error('Gemini command error', ai.status, providerError);
      return reply({ error: `Gemini configuration error (${ai.status}): ${providerError.slice(0, 420)}` });
    }
    const aiData = await ai.json();
    const raw = aiData.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text || '').join('').trim();
    if (!raw) return reply({ error: 'Gemini returned no command. Please use a shorter recording and try again.' });
    const result = parseModelJson(raw);
    const validCustomerIds = new Set(customerList.map(x => x.id));
    const productById = new Map(productList.map(x => [x.id, x]));
    if (result.customer_id && !validCustomerIds.has(result.customer_id)) result.customer_id = null;
    result.items = result.items.filter((item: { product_id: string | null; quantity: number | null; unit_price: number | null }) => item.product_id && productById.has(item.product_id) && Number(item.quantity) > 0 && Number(item.unit_price) >= 0);
    if (result.intent === 'invoice' && (!result.customer_id || !result.items.length || !result.payment_type)) result.clarification ||= 'Please confirm the customer, item, quantity, and whether this is cash or credit.';
    if ((result.intent === 'payment' || result.intent === 'balance') && !result.customer_id) result.clarification ||= 'Please choose the customer.';
    if ((result.intent === 'payment' || result.intent === 'expense') && !(Number(result.amount) > 0)) result.clarification ||= 'Please say an amount greater than zero.';
    const finalTranscript = String(result.transcript || transcript).trim();
    await client.from('voice_command_log').insert({ actor_id: userData.user.id, transcript: finalTranscript, intent: result.intent, confidence: result.confidence, result });
    return reply({ transcript: finalTranscript, command: result });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown server error';
    console.error(error); return reply({ error: `Voice service setup error: ${message.slice(0, 360)}` });
  }
});
