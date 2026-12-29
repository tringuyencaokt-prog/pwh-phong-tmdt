'use strict';
const BRAND = require('../config/brand');
// Dịch thuật cho Pet's Warehouse: chữ, giọng nói (đã chuyển thành chữ ở trình duyệt) và ảnh nhãn sản phẩm.
// Gọi Claude API bằng ANTHROPIC_API_KEY trên máy chủ nên người dùng không cần tài khoản Claude.

const TASK = {
  auto: 'Detect the source language. If it is Vietnamese, translate it into English. Otherwise translate it into Vietnamese.',
  vi: 'Translate the text from whatever language it is in into Vietnamese. If it is already Vietnamese, return it unchanged.',
  en: 'Translate the Vietnamese text into English. If it is not Vietnamese, translate it into English anyway.',
  zh: 'Translate the text into Simplified Chinese.',
};
const IMG_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const model = () => process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5';

function prompt(text, mode, target, hasImg, ui) {
  const ln = ui === 'en' ? 'English' : 'Vietnamese';
  return `You are the in-house translator for ${BRAND.name} (${BRAND.website}), a Vietnamese store (${BRAND.industry}).
Task: ${target || TASK[mode] || TASK.auto}
${hasImg ? 'The text to translate is in the attached image' + (text ? ' and also in the text below' : '') + '. Read all visible text in the image and translate it.' : ''}
Rules:
- First line must be exactly: LANG: <source language name in ${ln}> -> <target language name in ${ln}>
- Then a newline, then ONLY the translation. No notes, no quotes, no explanations.
- Keep line breaks, lists, numbers, units, prices, product names, brand names, emoji and URLs as in the source.
- Sound natural and fluent, as a native speaker would write it. Pet-industry terms should use the words Vietnamese pet shops use.

Text:
"""
${text}
"""`;
}

function parse(t) {
  const m = t.match(/^\s*LANG:\s*([^\n]*?)\s*(?:->|→)\s*([^\n]*?)\s*\n([\s\S]*)$/);
  if (m) return { from: m[1], to: m[2], text: m[3].replace(/^\n+/, '').trim() };
  return { from: '', to: '', text: t.trim() };
}

async function translate(body) {
  const text = String(body.text || '').slice(0, 6000);
  if (body.pair && !body.mode) body.mode = 'auto';
  const mode = TASK[body.mode] ? body.mode : 'auto';
  // hội thoại song ngữ: 2 người, mỗi người một ngôn ngữ; dịch câu vừa nói sang ngôn ngữ của người kia
  let conv = null;
  if (body.pair && body.pair.a && body.pair.b) {
    const nm = (x) => String(x || '').replace(/[\n"]/g, ' ').slice(0, 30);
    const A = { name: nm(body.pair.a.name) || 'A', lang: nm(body.pair.a.lang) || 'Vietnamese' }, B = { name: nm(body.pair.b.name) || 'B', lang: nm(body.pair.b.lang) || 'English' };
    const who = body.speaker === 'a' ? A : body.speaker === 'b' ? B : null;
    const ctx = (Array.isArray(body.context) ? body.context : []).slice(-6).map((c) => `${c.who === 'b' ? B.name : A.name}: ${String(c.text || '').replace(/\n/g, ' ').slice(0, 300)}`).join('\n');
    conv = `This is a live spoken conversation at work between "${A.name}" (speaks ${A.lang}) and "${B.name}" (speaks ${B.lang}). ${who ? `"${who.name}" just said the text below in ${who.lang} (speech-to-text, may lack punctuation or have small recognition errors: fix them silently). Translate it into ${who === A ? B.lang : A.lang} for "${who === A ? B.name : A.name}".` : `Detect whether the text below is in ${A.lang} or ${B.lang}, then translate it into the other one of these two languages.`}
Translate as natural spoken language, short and polite, the way a real interpreter would say it out loud. Keep the meaning exact; keep names, numbers, prices and product names. The speaker may mix languages (for example Hinglish = Hindi + English, or Vietnamese with English words): understand all of it and translate the whole meaning. When translating into Hindi, write in Devanagari script. In Vietnamese use natural, polite workplace forms of address that fit who is speaking to whom.${ctx ? `\nRecent conversation for context only (do not translate it):\n${ctx}` : ''}`;
  }
  const target = conv || (body.target ? `Translate the text into ${String(body.target).slice(0, 40)}. This is part of a longer document whose source language is ${String(body.source || 'unknown').slice(0, 40)}; translate only this part, continuing naturally.` : null);
  let img = null;
  if (body.image && body.image.data) {
    if (!IMG_TYPES.includes(body.image.type)) return { error: 'Định dạng ảnh không hỗ trợ (chỉ PNG, JPG, WEBP, GIF).' };
    img = { type: 'image', source: { type: 'base64', media_type: body.image.type, data: String(body.image.data) } };
  }
  if (!text.trim() && !img) return { error: 'Chưa có nội dung để dịch.' };
  if (!process.env.ANTHROPIC_API_KEY) return { error: 'Chưa gắn ANTHROPIC_API_KEY trên máy chủ nên chưa dịch được.' };
  const content = [...(img ? [img] : []), { type: 'text', text: prompt(text, mode, target, !!img, body.ui) }];
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: model(), max_tokens: 4096, messages: [{ role: 'user', content }] }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = String(j.error?.message || `lỗi ${res.status}`);
    if (/credit balance|billing|purchase credits/i.test(msg)) return { error: 'Tài khoản Claude API đã hết tiền, nạp thêm tại platform.claude.com để dịch tiếp.' };
    if (res.status === 401) return { error: 'API key Claude không hợp lệ.' };
    if (res.status === 429) return { error: 'Đang dịch hơi nhiều, đợi một chút rồi thử lại nhé.' };
    return { error: 'Không dịch được lúc này: ' + msg };
  }
  const out = parse((j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n'));
  return { ...out, truncated: j.stop_reason === 'max_tokens' };
}

module.exports = { translate };
