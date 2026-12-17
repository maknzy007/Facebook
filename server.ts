import 'dotenv/config';
import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import express from 'express';
import cookieParser from 'cookie-parser';
import { createServer as createViteServer } from 'vite';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  deleteSessionToken,
  getRedirectUri,
  getSessionToken,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  saveSessionToken,
} from './server/oauthHelpers.ts';

const FB_GRAPH_VERSION = 'v21.0';
const FB_AUTHORIZE_URL = `https://www.facebook.com/${FB_GRAPH_VERSION}/dialog/oauth`;
const FB_TOKEN_URL = `https://graph.facebook.com/${FB_GRAPH_VERSION}/oauth/access_token`;
const FB_GRAPH_BASE = `https://graph.facebook.com/${FB_GRAPH_VERSION}`;
const FB_SCOPES = 'public_profile,user_posts,user_videos';

const ALLOWED_MEDIA_HOST_SUFFIXES = [
  '.fbcdn.net',
  'fbcdn.net',
  '.fbsbx.com',
  'fbsbx.com',
  '.facebook.com',
  'facebook.com',
  'graph.facebook.com',
];

function isAllowedFacebookMediaUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    const isAllowed = ALLOWED_MEDIA_HOST_SUFFIXES.some((suffix) =>
      suffix.startsWith('.') ? host.endsWith(suffix) : host === suffix,
    );
    return isAllowed ? parsed : null;
  } catch {
    return null;
  }
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json());
app.use(cookieParser());

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

app.get('/api/auth/url', (_req, res) => {
  const clientId = process.env['FACEBOOK_APP_ID'];
  if (!clientId) {
    res.status(400).json({
      error: 'FACEBOOK_APP_ID غير مضبوط بعد في Settings > Secrets.',
      missingConfig: true,
    });
    return;
  }

  const { state, nonce } = createOAuthState();
  res.cookie(STATE_COOKIE_NAME, nonce, {
    ...STATE_COOKIE_BASE,
    maxAge: 10 * 60 * 1000,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getRedirectUri('/auth/callback'),
    response_type: 'code',
    scope: FB_SCOPES,
    state,
  });
  res.json({ url: `${FB_AUTHORIZE_URL}?${params.toString()}` });
});

app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
  const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const errorDescription =
    typeof req.query['error_description'] === 'string'
      ? req.query['error_description']
      : undefined;
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

  res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);

  if (error || !code || !consumeOAuthState(state, stateNonce)) {
    res
      .status(400)
      .type('html')
      .send(renderOAuthCallbackHtml(false, errorDescription || error || 'Invalid OAuth state'));
    return;
  }

  try {
    const tokenParams = new URLSearchParams({
      client_id: process.env['FACEBOOK_APP_ID'] || '',
      client_secret: process.env['FACEBOOK_APP_SECRET'] || '',
      redirect_uri: getRedirectUri('/auth/callback'),
      code,
    });

    const tokenResp = await fetch(`${FB_TOKEN_URL}?${tokenParams.toString()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });

    const tokenData = (await tokenResp.json()) as {
      access_token?: string;
      error?: { message?: string };
    };
    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(tokenData.error?.message || 'Facebook token exchange failed');
    }

    const sessionId = crypto.randomBytes(32).toString('hex');
    saveSessionToken(sessionId, tokenData.access_token);
    res.cookie(SESSION_COOKIE_NAME, sessionId, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.type('html').send(renderOAuthCallbackHtml(true));
  } catch (err) {
    console.error('Facebook OAuth callback error:', err);
    res.status(500).type('html').send(renderOAuthCallbackHtml(false, 'Token exchange failed'));
  }
});

app.get('/api/auth/status', (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const configured = Boolean(
    process.env['FACEBOOK_APP_ID'] && process.env['FACEBOOK_APP_SECRET'],
  );
  res.json({
    connected: Boolean(getSessionToken(sid)),
    configured,
    redirectUri: getRedirectUri('/auth/callback'),
  });
});

app.post('/api/auth/logout', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  deleteSessionToken(sid);
  res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
  res.json({ ok: true });
});

interface FbPostAttachment {
  media_type?: string;
  url?: string;
  media?: {
    image?: { src?: string };
    source?: string;
  };
}

interface FbPostRaw {
  id: string;
  message?: string;
  story?: string;
  created_time?: string;
  full_picture?: string;
  permalink_url?: string;
  attachments?: { data?: FbPostAttachment[] };
}

interface FbVideoRaw {
  id: string;
  title?: string;
  description?: string;
  source?: string;
  picture?: string;
  length?: number;
  created_time?: string;
  permalink_url?: string;
}

app.get('/api/facebook/sync', async (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const token = getSessionToken(sid);
  if (!token) {
    res.status(401).json({ error: 'يجب ربط حساب فيسبوك أولاً.' });
    return;
  }

  try {
    const authHeaders = { Authorization: `Bearer ${token}` };

    const [meResp, postsResp, videosResp] = await Promise.all([
      fetch(`${FB_GRAPH_BASE}/me?fields=id,name,picture.type(large)`, { headers: authHeaders }),
      fetch(
        `${FB_GRAPH_BASE}/me/posts?fields=id,message,story,created_time,full_picture,permalink_url,attachments{media_type,media,url}&limit=25`,
        { headers: authHeaders },
      ),
      fetch(
        `${FB_GRAPH_BASE}/me/videos?fields=id,title,description,source,picture,length,created_time,permalink_url&limit=25`,
        { headers: authHeaders },
      ),
    ]);

    const meData = (await meResp.json()) as {
      id?: string;
      name?: string;
      picture?: { data?: { url?: string } };
      error?: { message?: string };
    };

    if (!meResp.ok || !meData.id) {
      res.status(401).json({
        error: meData.error?.message || 'انتهت صلاحية جلسة فيسبوك، يرجى إعادة الربط.',
      });
      return;
    }

    const postsJson = postsResp.ok
      ? ((await postsResp.json()) as { data?: FbPostRaw[] })
      : { data: [] };
    const videosJson = videosResp.ok
      ? ((await videosResp.json()) as { data?: FbVideoRaw[] })
      : { data: [] };

    const profile = {
      id: meData.id,
      name: meData.name || 'مستخدم فيسبوك',
      avatarUrl: meData.picture?.data?.url || '',
    };

    const posts = (postsJson.data || []).map((p) => {
      const firstAttachment = p.attachments?.data?.[0];
      const videoSource = firstAttachment?.media?.source;
      const imageUrl = firstAttachment?.media?.image?.src || p.full_picture || '';
      const isVideo = Boolean(videoSource || firstAttachment?.media_type === 'video');
      return {
        id: `fb_post_${p.id}`,
        kind: isVideo ? ('reel' as const) : ('post' as const),
        authorName: profile.name,
        authorAvatarUrl: profile.avatarUrl,
        caption: p.message || p.story || 'منشور من حسابك على فيسبوك',
        createdAt: p.created_time || new Date().toISOString(),
        mediaUrl: videoSource || imageUrl || '',
        thumbnailUrl: imageUrl || '',
        mediaType: videoSource ? ('video' as const) : imageUrl ? ('image' as const) : ('text' as const),
        permalinkUrl: p.permalink_url || '',
        source: 'facebook' as const,
      };
    });

    const reels = (videosJson.data || []).map((v) => ({
      id: `fb_video_${v.id}`,
      kind: 'reel' as const,
      authorName: profile.name,
      authorAvatarUrl: profile.avatarUrl,
      caption: v.description || v.title || 'مقطع ريلز من حسابك',
      createdAt: v.created_time || new Date().toISOString(),
      mediaUrl: v.source || '',
      thumbnailUrl: v.picture || '',
      mediaType: 'video' as const,
      durationSec: typeof v.length === 'number' ? Math.round(v.length) : undefined,
      permalinkUrl: v.permalink_url
        ? `https://www.facebook.com${v.permalink_url.startsWith('/') ? '' : '/'}${v.permalink_url}`
        : '',
      source: 'facebook' as const,
    }));

    res.json({ profile, items: [...reels, ...posts] });
  } catch (err) {
    console.error('Facebook sync error:', err);
    res.status(500).json({ error: 'تعذر جلب البيانات من فيسبوك حالياً.' });
  }
});

app.get('/api/facebook/proxy-media', async (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const token = getSessionToken(sid);
  if (!token) {
    res.status(401).json({ error: 'غير مصرح' });
    return;
  }

  const rawUrl = typeof req.query['url'] === 'string' ? req.query['url'] : '';
  const validUrl = isAllowedFacebookMediaUrl(rawUrl);
  if (!validUrl) {
    res.status(400).json({ error: 'رابط الوسائط غير صالح أو غير مسموح به.' });
    return;
  }

  try {
    const upstream = await fetch(validUrl.toString(), {
      headers: {
        'User-Agent': 'facebookoffline-pwa/1.0',
      },
    });
    if (!upstream.ok || !upstream.body) {
      res.status(upstream.status || 400).json({ error: 'تعذر تحميل الملف من فيسبوك.' });
      return;
    }

    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
    const contentLength = upstream.headers.get('content-length');
    res.setHeader('Content-Type', contentType);
    if (contentLength) {
      res.setHeader('Content-Length', contentLength);
    }
    res.setHeader('Cache-Control', 'private, max-age=86400');

    const nodeStream = Readable.fromWeb(upstream.body as unknown as NodeReadableStream);
    nodeStream.pipe(res);
  } catch (err) {
    console.error('Media proxy error:', err);
    res.status(500).json({ error: 'فشل تنزيل الوسائط.' });
  }
});

async function startServer() {
  const port = Number(process.env['PORT'] || 3000);
  const httpServer = http.createServer(app);

  if (process.env['NODE_ENV'] !== 'production') {
    const hmrEnabled = process.env['DISABLE_HMR'] !== 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrEnabled ? { server: httpServer } : false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve('dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`facebookoffline listening on http://0.0.0.0:${port}`);
  });
}

startServer();
