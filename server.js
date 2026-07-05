const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const os = require('os');

const app = express();
const PORT = process.env.PORT || 5000;
const DB_FILE = path.join(__dirname, 'db.json');

// Middleware
app.use(cors());
app.use(express.json({ limit: '32kb' }));
app.use(express.static(path.join(__dirname, 'public')));

// In-Memory Cache for DB to make it extremely fast and lightweight
let dbCache = { urls: [], clicks: [] };

// Initialize/Read Database
function initDb() {
  try {
    if (!fs.existsSync(DB_FILE)) {
      const initialData = { urls: [], clicks: [] };
      fs.writeFileSync(DB_FILE, JSON.stringify(initialData, null, 2), 'utf-8');
      dbCache = initialData;
    } else {
      const data = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(data);
      dbCache = {
        urls: Array.isArray(parsed.urls) ? parsed.urls : [],
        clicks: Array.isArray(parsed.clicks) ? parsed.clicks : []
      };
    }
  } catch (error) {
    console.error('⚠️ DB Initialization Error:', error);
    dbCache = { urls: [], clicks: [] };
  }
}

// Atomic Write to DB to prevent file corruption
function saveDb() {
  const tempFile = DB_FILE + '.tmp';
  fs.writeFileSync(tempFile, JSON.stringify(dbCache, null, 2), 'utf-8');
  fs.renameSync(tempFile, DB_FILE);
}

function sendError(res, status, message) {
  return res.status(status).json({ error: message });
}

function buildShortUrl(req, shortCode) {
  return `${req.protocol}://${req.get('host')}/${shortCode}`;
}

function getUrlsWithClicks(req) {
  return dbCache.urls.map(url => {
    const urlClicks = dbCache.clicks.filter(c => c.urlId === url.id);
    const expiresAt = url.expiresAt || null;

    return {
      ...url,
      shortUrl: buildShortUrl(req, url.shortCode),
      clicks: urlClicks.length,
      lastClickedAt: urlClicks.length ? urlClicks[urlClicks.length - 1].clickedAt : null,
      expiresAt,
      active: !expiresAt || new Date(expiresAt) > new Date(),
      expired: Boolean(expiresAt && new Date(expiresAt) <= new Date())
    };
  });
}

function getStats(req) {
  const urls = getUrlsWithClicks(req);
  const totalClicks = dbCache.clicks.length;
  const today = new Date().toISOString().slice(0, 10);
  const todaysClicks = dbCache.clicks.filter(click => click.clickedAt && click.clickedAt.slice(0, 10) === today).length;
  const topLink = urls.reduce((best, url) => (!best || url.clicks > best.clicks ? url : best), null);

  return {
    totalUrls: urls.length,
    totalClicks,
    todaysClicks,
    averageClicks: urls.length ? Number((totalClicks / urls.length).toFixed(1)) : 0,
    topLink: topLink ? {
      id: topLink.id,
      title: topLink.title,
      shortCode: topLink.shortCode,
      shortUrl: topLink.shortUrl,
      clicks: topLink.clicks
    } : null
  };
}

// Helper: Generate a unique short code
function generateShortCode(length = 6) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  while (true) {
    let code = '';
    for (let i = 0; i < length; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    const exists = dbCache.urls.some(u => u.shortCode === code);
    if (!exists) return code;
  }
}

// Helper: Detect LAN IP Address
function getLocalIp() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      // Ignore loopback and non-IPv4 addresses
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return '127.0.0.1';
}

// Helper: Extract browser and platform from user agent
function parseUserAgent(uaString) {
  if (!uaString) return { browser: 'Direct/Unknown', platform: 'Unknown' };
  const ua = uaString.toLowerCase();
  
  let browser = 'Other';
  if (ua.includes('firefox')) browser = 'Firefox';
  else if (ua.includes('opr/') || ua.includes('opera')) browser = 'Opera';
  else if (ua.includes('edg/')) browser = 'Edge';
  else if (ua.includes('chrome') && !ua.includes('chromium')) browser = 'Chrome';
  else if (ua.includes('safari') && !ua.includes('chrome')) browser = 'Safari';
  else if (ua.includes('bot') || ua.includes('spider')) browser = 'Web Bot';

  let platform = 'Unknown';
  if (ua.includes('windows')) platform = 'Windows';
  else if (ua.includes('macintosh') || ua.includes('mac os')) platform = 'macOS';
  else if (ua.includes('android')) platform = 'Android';
  else if (ua.includes('iphone') || ua.includes('ipad') || ua.includes('ipod')) platform = 'iOS';
  else if (ua.includes('linux')) platform = 'Linux';

  return { browser, platform };
}

// Initialize DB on Startup
initDb();

// --- API ENDPOINTS ---

// GET /api/system-status: Get phone/server memory, CPU load, and uptime
app.get('/api/system-status', (req, res) => {
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;
  
  res.json({
    uptime: process.uptime(),
    memory: {
      total: totalMem,
      used: usedMem,
      free: freeMem,
      percentage: ((usedMem / totalMem) * 100).toFixed(1)
    },
    cpuLoad: os.loadavg(), // Returns [1, 5, 15] minutes load average
    platform: os.platform(),
    arch: os.arch()
  });
});

// POST /api/shorten: Create a new shortened URL
app.post('/api/shorten', (req, res) => {
  const { longUrl, customCode, title } = req.body;

  if (!longUrl || longUrl.trim() === '') {
    return sendError(res, 400, 'Original URL is required.');
  }

  let formattedUrl = longUrl.trim();
  // Basic validation & prefix protocol if missing
  if (!/^https?:\/\//i.test(formattedUrl)) {
    formattedUrl = 'http://' + formattedUrl;
  }

  try {
    const parsedUrl = new URL(formattedUrl);
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      return sendError(res, 400, 'Only http and https URLs are supported.');
    }
    formattedUrl = parsedUrl.toString();
  } catch (error) {
    return sendError(res, 400, 'Please provide a valid destination URL.');
  }

  let shortCode;
  if (customCode && customCode.trim() !== '') {
    const code = customCode.trim();
    if (!/^[a-zA-Z0-9_-]{3,48}$/.test(code)) {
      return sendError(res, 400, 'Custom alias must be 3-48 characters and can only contain letters, numbers, hyphens, and underscores.');
    }
    const exists = dbCache.urls.some(u => u.shortCode === code);
    if (exists) {
      return sendError(res, 409, 'This custom alias is already in use.');
    }
    shortCode = code;
  } else {
    shortCode = generateShortCode();
  }

  // Fallback title generator
  let urlTitle = title ? title.trim() : '';
  if (!urlTitle) {
    try {
      urlTitle = new URL(formattedUrl).hostname || formattedUrl;
    } catch (e) {
      urlTitle = formattedUrl;
    }
  }

  const newUrl = {
    id: Date.now().toString(36) + Math.random().toString(36).substring(2, 7),
    shortCode,
    longUrl: formattedUrl,
    title: urlTitle,
    createdAt: new Date().toISOString()
  };

  try {
    dbCache.urls.push(newUrl);
    saveDb();
  } catch (error) {
    console.error('DB Write Error:', error);
    dbCache.urls = dbCache.urls.filter(url => url.id !== newUrl.id);
    return sendError(res, 500, 'Could not save the shortened URL. Please try again.');
  }

  res.status(201).json({
    ...newUrl,
    shortUrl: buildShortUrl(req, shortCode),
    clicks: 0,
    active: true,
    expired: false,
    expiresAt: null
  });
});

// GET /api/urls: Fetch all URLs with total click count
app.get('/api/urls', (req, res) => {
  const urlsWithClicks = getUrlsWithClicks(req);

  // Sort by created date descending
  urlsWithClicks.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json(urlsWithClicks);
});

// GET /api/stats: High-level analytics for dashboard cards
app.get('/api/stats', (req, res) => {
  res.json(getStats(req));
});

// DELETE /api/urls/:id: Remove a URL and all associated clicks
app.delete('/api/urls/:id', (req, res) => {
  const urlId = req.params.id;
  const urlIndex = dbCache.urls.findIndex(u => u.id === urlId);

  if (urlIndex === -1) {
    return sendError(res, 404, 'URL not found.');
  }

  const previousUrls = dbCache.urls;
  const previousClicks = dbCache.clicks;
  const deletedUrl = dbCache.urls[urlIndex];

  dbCache.urls = dbCache.urls.filter(u => u.id !== urlId);
  dbCache.clicks = dbCache.clicks.filter(c => c.urlId !== urlId);

  try {
    saveDb();
  } catch (error) {
    console.error('DB Write Error:', error);
    dbCache.urls = previousUrls;
    dbCache.clicks = previousClicks;
    return sendError(res, 500, 'Could not delete the URL. Please try again.');
  }

  res.json({ message: 'URL successfully deleted.', deletedId: urlId, deletedShortCode: deletedUrl.shortCode });
});

// GET /api/urls/:id/analytics: Retrieve rich analytics for a specific URL
app.get('/api/urls/:id/analytics', (req, res) => {
  const urlId = req.params.id;
  const url = dbCache.urls.find(u => u.id === urlId);

  if (!url) {
    return sendError(res, 404, 'URL not found.');
  }

  const clicks = dbCache.clicks.filter(c => c.urlId === urlId);

  // Group clicks by date (last 7 days)
  const clickTimeline = {};
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const date = new Date(now);
    date.setDate(now.getDate() - i);
    const dateStr = date.toISOString().split('T')[0];
    clickTimeline[dateStr] = 0;
  }

  clicks.forEach(c => {
    const dateStr = c.clickedAt.split('T')[0];
    if (clickTimeline[dateStr] !== undefined) {
      clickTimeline[dateStr]++;
    }
  });

  const timelineData = Object.keys(clickTimeline).map(date => ({
    date,
    count: clickTimeline[date]
  }));

  // Referrer Breakdown
  const referrersMap = {};
  clicks.forEach(c => {
    const ref = c.referrer || 'Direct / Email';
    let cleanRef = ref;
    try {
      if (ref !== 'Direct / Email') {
        cleanRef = new URL(ref).hostname || ref;
      }
    } catch (e) {}
    referrersMap[cleanRef] = (referrersMap[cleanRef] || 0) + 1;
  });

  const referrers = Object.keys(referrersMap)
    .map(name => ({ label: name, count: referrersMap[name] }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  // Browser Breakdown
  const browsersMap = {};
  clicks.forEach(c => {
    const browser = c.browser || 'Unknown';
    browsersMap[browser] = (browsersMap[browser] || 0) + 1;
  });

  const browsers = Object.keys(browsersMap)
    .map(name => ({ label: name, count: browsersMap[name] }))
    .sort((a, b) => b.count - a.count);

  // Platform Breakdown
  const platformsMap = {};
  clicks.forEach(c => {
    const platform = c.platform || 'Unknown';
    platformsMap[platform] = (platformsMap[platform] || 0) + 1;
  });

  const platforms = Object.keys(platformsMap)
    .map(name => ({ label: name, count: platformsMap[name] }))
    .sort((a, b) => b.count - a.count);

  res.json({
    totalClicks: clicks.length,
    timeline: timelineData,
    referrers,
    browsers,
    platforms
  });
});

// REDIRECT ROUTE: Handle short code mapping
app.get('/:shortCode', (req, res, next) => {
  const shortCode = req.params.shortCode;

  // Pass static assets and API routes along
  if (shortCode === 'api' || shortCode === 'static' || shortCode === 'favicon.ico') {
    return next();
  }

  const url = dbCache.urls.find(u => u.shortCode === shortCode);
  if (url) {
    const uaInfo = parseUserAgent(req.get('User-Agent'));
    const click = {
      id: Date.now().toString(36) + Math.random().toString(36).substring(2, 7),
      urlId: url.id,
      clickedAt: new Date().toISOString(),
      userAgent: req.get('User-Agent') || null,
      referrer: req.get('Referer') || req.get('Referrer') || null,
      browser: uaInfo.browser,
      platform: uaInfo.platform,
      ipAddress: req.ip
    };

    dbCache.clicks.push(click);
    saveDb();

    return res.redirect(url.longUrl);
  }

  // If short URL does not exist, send back to home page with notice
  res.redirect('/?error=' + encodeURIComponent(shortCode));
});

// Fallback: serve dashboard index for all undefined page routes
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start Server
app.listen(PORT, '0.0.0.0', () => {
  const localIp = getLocalIp();
  console.log('\n' + '='.repeat(50));
  console.log('🚀 AEROLINK V2 URL SHORTENER STARTED');
  console.log('='.repeat(50));
  console.log(`Local Access:  http://localhost:${PORT}`);
  console.log(`LAN Network:   http://${localIp}:${PORT}`);
  console.log(`DB File:       ${DB_FILE}`);
  console.log('='.repeat(50));
  console.log('👉 Open LAN Network URL on your phone or computer to start!');
  console.log('='.repeat(50) + '\n');
});
