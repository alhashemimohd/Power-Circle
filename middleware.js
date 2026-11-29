// روابط دائرة القوة: تحويل لواتساب منيب + تسجيل كل فتحة في PostHog
export const config = { matcher: ['/', '/s', '/h', '/m', '/i/:path*'] };

const PHONE = '96890990409';
const PH_KEY = 'phc_rZhcfmdqAntDBLdDR2egt3p9o2WWPuEiR2HPBPiyDqfL';
const PH_URL = 'https://eu.i.posthog.com/i/v0/e/';
const FORM = '';
// أسماء المؤثرين بالعربية للعرض فقط، والرابط يبقى بحروف إنجليزية.
// المؤثر غير الموجود هنا يظهر اسمه بالإنجليزية من المسار نفسه.
const INFLUENCER_NAMES = {
  'alisri': 'عبدالله العيسري',
  'abdullah-alisri': 'عبدالله العيسري',
};

const LINKS = {
  '/s': ['MST', 'مرحبًا، وصلني عن دائرة القوة من مصطفى (MST)، وأريد أن أعرف أكثر عن دائرة القوة'],
  '/h': ['HSH', 'مرحبًا، الهاشمي كلمني عن دائرة القوة وأبغى أعرف أكثر (HSH)'],
  '/m': ['MNB', 'مرحبًا، أريد أن أعرف أكثر عن دائرة القوة (MNB)'],
  '/': ['WEB', 'مرحبًا، أبغى أعرف أكثر عن دائرة القوة (WEB)'],
};

function appOf(ua) {
  if (/Instagram/i.test(ua)) return 'instagram';
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return 'facebook';
  if (/Snapchat/i.test(ua)) return 'snapchat';
  if (/TikTok|musical_ly|Bytedance/i.test(ua)) return 'tiktok';
  if (/LinkedInApp/i.test(ua)) return 'linkedin';
  return 'browser';
}

export default async function middleware(request, context) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  let code, msg;
  if (path.startsWith('/i/')) {
    let name = path.slice(3);
    try { name = decodeURIComponent(name); } catch (e) {}
    name = name.replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 40) || 'unknown';
    code = 'INF-' + name;
    // الاسم الظاهر: من الجدول إن وُجد، وإلا من المسار (الشرطة تصبح مسافة)
    const shown = INFLUENCER_NAMES[name.toLowerCase()] || name.replace(/[-_]+/g, ' ').trim();
    msg = 'مرحبًا، وصلني عن دائرة القوة من ' + shown + ' (' + code + ')، وأريد أن أعرف أكثر عن دائرة القوة';
  } else {
    [code, msg] = LINKS[path] || LINKS['/'];
  }
  const dest = 'https://api.whatsapp.com/send/?phone=' + PHONE + '&text=' + encodeURIComponent(msg + FORM);

  const h = request.headers;
  const ua = h.get('user-agent') || '';
  // روبوتات معاينة الروابط (واتساب، فيسبوك، تيليجرام...) تنحسب بس تتعلّم كـ bot
  const bot = /WhatsApp\/|facebookexternalhit|facebookcatalog|TelegramBot|Twitterbot|Slackbot|Discordbot|LinkedInBot|Googlebot|bingbot|bot|crawler|spider|preview/i.test(ua);
  let city = h.get('x-vercel-ip-city') || '';
  try { city = decodeURIComponent(city); } catch (e) {}
  const event = {
    api_key: PH_KEY,
    event: 'link_open',
    distinct_id: crypto.randomUUID(),
    properties: {
      source: code,
      link_path: path,
      is_bot: bot,
      app: appOf(ua),
      os: /iPhone|iPad|iOS/i.test(ua) ? 'iOS' : /Android/i.test(ua) ? 'Android' : /Windows|Macintosh|Linux/i.test(ua) ? 'desktop' : 'other',
      country: h.get('x-vercel-ip-country') || '',
      city: city,
      referrer: h.get('referer') || '',
      $user_agent: ua,
      $process_person_profile: false,
    },
  };
  const send = fetch(PH_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(event),
  }).then((r) => console.log('ph_status', r.status, code)).catch((e) => console.log('ph_error', String(e), code));
  // ننتظر التسجيل (بحد أقصى 1.5 ثانية) عشان ما تضيع أي فتحة
  await Promise.race([send, new Promise((r) => setTimeout(r, 1500))]);

  return Response.redirect(dest, 307);
}
