// 問い合わせチャット。秘密鍵は Supabase の環境変数 AI_API_KEY と AI_API_URL だけに置く。
// ログイン済みユーザーだけが呼べる。anon キーや未認証の呼び出しでは、有料APIを呼ばない。

function jwtPayload(token) {
  try {
    const part = token.split('.')[1] || '';
    const padded = part.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((part.length + 3) % 4);
    return JSON.parse(atob(padded));
  } catch (_e) {
    return null;
  }
}

Deno.serve(async (req) => {
  const cors = { 'content-type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type' };
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return new Response('method', { status: 405, headers: cors });
  const auth = req.headers.get('Authorization') || '';
  const token = auth.replace(/^Bearer\s+/i, '');
  const payload = jwtPayload(token);
  if (!payload || payload.role !== 'authenticated' || !payload.sub) {
    return new Response(JSON.stringify({ error: 'login required' }), { status: 401, headers: cors });
  }
  const key = Deno.env.get('AI_API_KEY') || '';
  const url = Deno.env.get('AI_API_URL') || '';
  if (!key || !url) return new Response(JSON.stringify({ error: 'not configured' }), { status: 503, headers: cors });
  let question = '';
  try {
    const body = await req.json();
    question = String(body && body.question || '').slice(0, 500);
  } catch (_e) {
    return new Response(JSON.stringify({ error: 'bad json' }), { status: 400, headers: cors });
  }
  if (!question) return new Response(JSON.stringify({ error: 'empty' }), { status: 400, headers: cors });
  const upstream = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
    body: JSON.stringify({
      messages: [
        { role: 'system', content: 'Delivenue Keeperの問い合わせに、日本語で短く答える。個人の記録や秘密は求めない。' },
        { role: 'user', content: question }
      ]
    })
  });
  if (!upstream.ok) return new Response(JSON.stringify({ error: 'upstream' }), { status: 502, headers: cors });
  const data = await upstream.json();
  const answer = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
  return new Response(JSON.stringify({ answer: String(answer || '') }), { headers: cors });
});
