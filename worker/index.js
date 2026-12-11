// روابط دائرة القوة على Cloudflare Workers: تحويل لواتساب منيب + تسجيل كل فتحة في PostHog
// ملف واحد بلا استيرادات، يصلح للنسخ مباشرة في محرر Worker من لوحة Cloudflare.

const PHONE = '96890990409';
const PH_KEY = 'phc_rZhcfmdqAntDBLdDR2egt3p9o2WWPuEiR2HPBPiyDqfL';
const PH_URL = 'https://eu.i.posthog.com/i/v0/e/';
const FORM = '';

// أسماء المؤثرين بالعربية للعرض فقط، والرابط يبقى بحروف إنجليزية.
const INFLUENCER_NAMES = {
  'alisri': 'عبدالله العيسري',
  'abdullah-alisri': 'عبدالله العيسري',
  'ok': 'عمر الكندي',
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

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    let code, msg;

    // رابط المؤثر: /<slug> مباشرة، ويبقى /i/<slug> يعمل للروابط القديمة
    let slug = null;
    if (path.startsWith('/i/')) {
      slug = path.slice(3);
    } else if (path !== '/' && !LINKS[path] && path.indexOf('/', 1) === -1) {
      slug = path.slice(1);
    }
    if (slug !== null) {
      try { slug = decodeURIComponent(slug); } catch (e) {}
      if (/^[A-Za-z0-9_.-]{1,40}$/.test(slug)) {
        code = 'INF-' + slug;
        const shown = INFLUENCER_NAMES[slug.toLowerCase()] || slug.replace(/[-_]+/g, ' ').trim();
        msg = 'مرحبًا، وصلني عن دائرة القوة من ' + shown + ' (' + code + ')، وأريد أن أعرف أكثر عن دائرة القوة';
      }
    }
    if (!msg) {
      [code, msg] = LINKS[path] || LINKS['/'];
    }

    const dest = 'https://api.whatsapp.com/send/?phone=' + PHONE + '&text=' + encodeURIComponent(msg + FORM);

    const h = request.headers;
    const ua = h.get('user-agent') || '';
    // روبوتات معاينة الروابط تُسجَّل كـ bot ولا تُحسب كفتحات بشرية
    const bot = /WhatsApp\/|facebookexternalhit|facebookcatalog|TelegramBot|Twitterbot|Slackbot|Discordbot|LinkedInBot|Googlebot|bingbot|bot|crawler|spider|preview/i.test(ua);
    const cf = request.cf || {};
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
        country: cf.country || '',
        city: cf.city || '',
        referrer: h.get('referer') || '',
        $user_agent: ua,
        $process_person_profile: false,
      },
    };

    // التسجيل يتم في الخلفية حتى لا يتأخر التحويل، ولا يوقفه فشل الإرسال
    ctx.waitUntil(
      fetch(PH_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(event),
      }).catch(() => {})
    );

    return Response.redirect(dest, 307);
  },
};
