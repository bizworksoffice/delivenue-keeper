// 問い合わせチャットのサーバー側接続口。GitHub Pages では動きません。
// 秘密鍵は環境変数 AI_API_KEY にだけ置き、ブラウザには渡しません。
// 必要なもの: この処理を動かすサーバー、AI_API_KEY、AI_API_URL（互換のチャットAPI）。
// 課金はしていません。鍵が無いときは 503 を返します。

async function handleAiChat(req, env) {
  if (req.method !== 'POST') return new Response('method', { status: 405 });
  const key = env && env.AI_API_KEY;
  const url = env && env.AI_API_URL;
  if (!key || !url) return new Response(JSON.stringify({ error: 'not configured' }), { status: 503, headers: { 'content-type': 'application/json' } });
  const body = await req.json();
  const question = String(body && body.question || '').slice(0, 500);
  if (!question) return new Response(JSON.stringify({ error: 'empty' }), { status: 400, headers: { 'content-type': 'application/json' } });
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
  if (!upstream.ok) return new Response(JSON.stringify({ error: 'upstream' }), { status: 502, headers: { 'content-type': 'application/json' } });
  const data = await upstream.json();
  const answer = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
  return new Response(JSON.stringify({ answer: String(answer || '') }), { headers: { 'content-type': 'application/json' } });
}

module.exports = { handleAiChat };
