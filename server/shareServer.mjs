import http from 'node:http';
import crypto from 'node:crypto';

const PORT = Number(process.env.PORT || 8787);
const sessions = new Map();
const duets = new Map();

function sweepExpired() {
  const now = Date.now();
  for (const [id, rec] of sessions) {
    if (rec.expiresAt < now) sessions.delete(id);
  }
  for (const [id, rec] of duets) {
    if (rec.expiresAt < now) duets.delete(id);
  }
}
setInterval(sweepExpired, 60_000).unref();

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, X-Delete-Token',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  });
  res.end(JSON.stringify(data));
}

function readBody(req, maxBytes = 35 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, X-Delete-Token',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    });
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://localhost:${PORT}`);
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const proto = forwardedProto || url.protocol.replace(':', '');
  const origin = `${proto}://${req.headers.host || `localhost:${PORT}`}`;

  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/health')) {
    return sendJson(res, 200, { ok: true, service: 'photobooth-share-server' });
  }

  // POST /api/sessions
  if (req.method === 'POST' && url.pathname === '/api/sessions') {
    const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
    const id = crypto.randomBytes(9).toString('base64url');
    const deleteToken = crypto.randomBytes(12).toString('base64url');
    const ttlHours = Math.max(1, Math.min(168, Number(body.ttlHours) || 24));
    const expiresAt = Date.now() + ttlHours * 60 * 60 * 1000;

    sessions.set(id, {
      id,
      deleteToken,
      expiresAt,
      eventTitle: body.eventTitle || 'Trendy Photobooth',
      sheet: null,
      video: null,
    });

    sendJson(res, 201, {
      id,
      deleteToken,
      expiresAt,
      uploadUrls: {
        sheet: `${origin}/api/sessions/${id}/sheet`,
        video: body.hasVideo ? `${origin}/api/sessions/${id}/video` : undefined,
      },
    });
    return;
  }

  // PUT /api/sessions/:id/sheet | /video
  const uploadMatch = url.pathname.match(/^\/api\/sessions\/([^/]+)\/(sheet|video)$/);
  if (req.method === 'PUT' && uploadMatch) {
    const [, id, kind] = uploadMatch;
    const rec = sessions.get(id);
    if (!rec) return sendJson(res, 404, { error: 'Not found' });
    const ct = req.headers['content-type'] || 'application/octet-stream';
    const allowed = ['image/png', 'image/jpeg', 'video/mp4', 'video/webm'];
    if (!allowed.some((a) => ct.startsWith(a))) {
      return sendJson(res, 415, { error: 'Unsupported content-type' });
    }
    const buf = await readBody(req);
    rec[kind] = { buf, contentType: ct };
    return sendJson(res, 200, { ok: true });
  }

  // GET /api/sessions/:id/sheet | /video
  if (req.method === 'GET' && uploadMatch) {
    const [, id, kind] = uploadMatch;
    const rec = sessions.get(id);
    if (!rec || !rec[kind]) return sendJson(res, 404, { error: 'Not found' });
    res.writeHead(200, {
      'Content-Type': rec[kind].contentType,
      'Access-Control-Allow-Origin': '*',
    });
    res.end(rec[kind].buf);
    return;
  }

  // GET /api/sessions/:id
  const sessionMatch = url.pathname.match(/^\/api\/sessions\/([^/]+)$/);
  if (req.method === 'GET' && sessionMatch) {
    const rec = sessions.get(sessionMatch[1]);
    if (!rec || rec.expiresAt < Date.now()) return sendJson(res, 404, { error: 'Expired' });
    return sendJson(res, 200, {
      id: rec.id,
      expiresAt: rec.expiresAt,
      eventTitle: rec.eventTitle,
      sheetUrl: `${origin}/api/sessions/${rec.id}/sheet`,
      videoUrl: rec.video ? `${origin}/api/sessions/${rec.id}/video` : undefined,
    });
  }

  // DELETE /api/sessions/:id
  if (req.method === 'DELETE' && sessionMatch) {
    sessions.delete(sessionMatch[1]);
    return sendJson(res, 200, { deleted: true });
  }

  // POST /api/duet
  if (req.method === 'POST' && url.pathname === '/api/duet') {
    const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
    const inviteId = body.inviteId || crypto.randomBytes(9).toString('base64url');
    const rawTtl = Number(body.ttlHours);
    const ttlHours = Number.isFinite(rawTtl) ? Math.max(0.5, Math.min(720, rawTtl)) : 24;
    const expiresAt = Date.now() + ttlHours * 60 * 60 * 1000;
    duets.set(inviteId, {
      inviteId,
      presetId: body.presetId || 'duet-split',
      seamStyle: body.seamStyle || 'clean',
      filterId: body.filterId || 'none',
      slotAspect: typeof body.slotAspect === 'number' ? body.slotAspect : undefined,
      lyricCues: Array.isArray(body.lyricCues) ? body.lyricCues : [],
      hostShotUrls: Array.isArray(body.hostShots) ? body.hostShots : [],
      mergedShotUrls: [],
      submissions: [],
      completed: false,
      expiresAt,
    });
    return sendJson(res, 201, { inviteId, expiresAt });
  }

  // POST /api/duet/:inviteId/complete
  const duetCompleteMatch = url.pathname.match(/^\/api\/duet\/([^/]+)\/complete$/);
  if (req.method === 'POST' && duetCompleteMatch) {
    const rec = duets.get(duetCompleteMatch[1]);
    if (!rec || rec.expiresAt < Date.now()) return sendJson(res, 404, { error: 'Invite expired' });
    const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
    const urls = Array.isArray(body.mergedShots) ? body.mergedShots : [];
    const submissionId =
      typeof body.submissionId === 'string' && body.submissionId
        ? body.submissionId
        : crypto.randomBytes(6).toString('base64url');
    const entry = {
      submissionId,
      completedAt: Date.now(),
      mergedShotUrls: urls,
    };
    const existingIdx = rec.submissions.findIndex((s) => s.submissionId === submissionId);
    if (existingIdx >= 0) {
      rec.submissions[existingIdx] = entry;
    } else {
      rec.submissions.push(entry);
    }
    rec.mergedShotUrls = urls;
    rec.completed = true;
    return sendJson(res, 200, { ok: true, submissionId, count: rec.submissions.length });
  }

  // GET /api/duet/:inviteId/status
  const duetStatusMatch = url.pathname.match(/^\/api\/duet\/([^/]+)\/status$/);
  if (req.method === 'GET' && duetStatusMatch) {
    const rec = duets.get(duetStatusMatch[1]);
    if (!rec || rec.expiresAt < Date.now()) return sendJson(res, 404, { error: 'Invite expired' });
    return sendJson(res, 200, {
      completed: rec.completed,
      expiresAt: rec.expiresAt,
      mergedShotUrls: rec.mergedShotUrls,
      submissions: rec.submissions,
    });
  }

  // GET /api/duet/:inviteId
  const duetGetMatch = url.pathname.match(/^\/api\/duet\/([^/]+)$/);
  if (req.method === 'GET' && duetGetMatch) {
    const rec = duets.get(duetGetMatch[1]);
    if (!rec || rec.expiresAt < Date.now()) return sendJson(res, 404, { error: 'Invite expired' });
    return sendJson(res, 200, {
      inviteId: rec.inviteId,
      presetId: rec.presetId,
      seamStyle: rec.seamStyle,
      filterId: rec.filterId,
      slotAspect: rec.slotAspect,
      lyricCues: rec.lyricCues,
      hostShotUrls: rec.hostShotUrls,
      completed: rec.completed,
      expiresAt: rec.expiresAt,
    });
  }

  sendJson(res, 404, { error: 'Route not found' });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Photobooth share server listening on http://0.0.0.0:${PORT}`);
});
