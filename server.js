import express from 'express';
import { chromium } from 'playwright';

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3000;
const AUTH_SECRET = process.env.WORKER_SECRET || '';

// Optional security check if WORKER_SECRET is set
app.use((req, res, next) => {
  if (AUTH_SECRET) {
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (token !== AUTH_SECRET) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
  }
  next();
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// Endpoint to visit a webpage, get its text, and take a screenshot
app.post('/browse', async (req, res) => {
  const { url, takeScreenshot = true } = req.body;

  if (!url) {
    return res.status(400).json({ error: 'Missing url parameter' });
  }

  let browser = null;
  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });

    const title = await page.title();
    const content = await page.evaluate(() => {
      // Clean script and style tags to get clean readable text
      const scripts = document.querySelectorAll('script, style, noscript');
      scripts.forEach(s => s.remove());
      return document.body ? document.body.innerText.slice(0, 8000) : '';
    });

    let screenshotBase64 = null;
    if (takeScreenshot) {
      const buffer = await page.screenshot({ type: 'jpeg', quality: 70 });
      screenshotBase64 = buffer.toString('base64');
    }

    await browser.close();

    return res.json({
      success: true,
      url,
      title,
      text: content,
      screenshot: screenshotBase64 ? `data:image/jpeg;base64,${screenshotBase64}` : null,
    });
  } catch (err) {
    if (browser) await browser.close();
    return res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`OTUA Playwright worker running on port ${PORT}`);
});
      
