require('dotenv').config();
const express = require('express');
const fetch = require('node-fetch');
const cheerio = require('cheerio');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

// ---------------------------------------------------------------------------
// 1) LUCRO — Mercado Pago
// Agrega pagamentos aprovados por pagador (cliente) e calcula:
//   receita bruta, taxas do Mercado Pago e lucro líquido estimado.
// A access token SÓ é usada aqui, no servidor. Nunca é enviada ao navegador.
// ---------------------------------------------------------------------------
app.get('/api/profit', async (req, res) => {
  const token = process.env.MP_ACCESS_TOKEN;
  if (!token) {
    return res.status(500).json({ error: 'MP_ACCESS_TOKEN não configurado no servidor (.env)' });
  }

  try {
    const range = req.query.days ? parseInt(req.query.days, 10) : 30;
    const since = new Date(Date.now() - range * 24 * 60 * 60 * 1000).toISOString();

    let offset = 0;
    const limit = 50;
    let allPayments = [];
    let total = Infinity;

    while (offset < total) {
      const url = `https://api.mercadopago.com/v1/payments/search?sort=date_created&criteria=desc&range=date_created&begin_date=${encodeURIComponent(since)}&end_date=${encodeURIComponent(new Date().toISOString())}&offset=${offset}&limit=${limit}`;
      const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      if (!r.ok) {
        const errBody = await r.text();
        return res.status(r.status).json({ error: 'Erro na API do Mercado Pago', details: errBody });
      }
      const data = await r.json();
      total = data.paging?.total ?? 0;
      allPayments = allPayments.concat(data.results || []);
      offset += limit;
      if ((data.results || []).length === 0) break;
    }

    const approved = allPayments.filter(p => p.status === 'approved');

    const clientsMap = {};
    let grossRevenue = 0;
    let totalFees = 0;

    for (const p of approved) {
      const clientId = p.payer?.email || p.payer?.id || 'desconhecido';
      const amount = p.transaction_amount || 0;
      const fees = (p.fee_details || []).reduce((s, f) => s + (f.amount || 0), 0);

      grossRevenue += amount;
      totalFees += fees;

      if (!clientsMap[clientId]) {
        clientsMap[clientId] = { client: clientId, payments: 0, gross: 0, fees: 0, net: 0 };
      }
      clientsMap[clientId].payments += 1;
      clientsMap[clientId].gross += amount;
      clientsMap[clientId].fees += fees;
      clientsMap[clientId].net += (amount - fees);
    }

    const clients = Object.values(clientsMap).sort((a, b) => b.net - a.net);

    res.json({
      range_days: range,
      total_payments: approved.length,
      gross_revenue: Number(grossRevenue.toFixed(2)),
      total_fees: Number(totalFees.toFixed(2)),
      net_profit: Number((grossRevenue - totalFees).toFixed(2)),
      clients
    });
  } catch (err) {
    res.status(500).json({ error: 'Falha ao processar dados do Mercado Pago', details: err.message });
  }
});

// ---------------------------------------------------------------------------
// 2) SEO — auditoria on-page de uma URL (feito no servidor pra evitar CORS)
// ---------------------------------------------------------------------------
app.get('/api/seo', async (req, res) => {
  const target = req.query.url || process.env.TARGET_SITE;
  if (!target) return res.status(400).json({ error: 'Informe ?url=' });

  try {
    const r = await fetch(target, { headers: { 'User-Agent': 'Mozilla/5.0 (SEO-Auditor)' } });
    const html = await r.text();
    const $ = cheerio.load(html);

    const title = $('title').first().text().trim();
    const metaDescription = $('meta[name="description"]').attr('content') || '';
    const canonical = $('link[rel="canonical"]').attr('href') || '';
    const robotsMeta = $('meta[name="robots"]').attr('content') || '';
    const h1s = $('h1').map((i, el) => $(el).text().trim()).get();
    const h2s = $('h2').map((i, el) => $(el).text().trim()).get();
    const imgs = $('img');
    const imgsWithoutAlt = imgs.filter((i, el) => !$(el).attr('alt')).length;
    const wordCount = $('body').text().trim().split(/\s+/).filter(Boolean).length;
    const ogTitle = $('meta[property="og:title"]').attr('content') || '';
    const ogDescription = $('meta[property="og:description"]').attr('content') || '';
    const ogImage = $('meta[property="og:image"]').attr('content') || '';
    const viewport = $('meta[name="viewport"]').attr('content') || '';
    const hasHttps = target.startsWith('https://');
    const links = $('a[href]').length;

    const issues = [];
    if (!title) issues.push('Faltando <title>');
    else if (title.length > 60) issues.push(`Title com ${title.length} caracteres (ideal até ~60)`);
    if (!metaDescription) issues.push('Faltando meta description');
    else if (metaDescription.length > 160) issues.push(`Meta description com ${metaDescription.length} caracteres (ideal até ~160)`);
    if (h1s.length === 0) issues.push('Nenhum H1 encontrado');
    if (h1s.length > 1) issues.push(`Múltiplos H1 encontrados (${h1s.length})`);
    if (imgsWithoutAlt > 0) issues.push(`${imgsWithoutAlt} imagem(ns) sem atributo alt`);
    if (!canonical) issues.push('Faltando link canonical');
    if (!ogTitle || !ogDescription || !ogImage) issues.push('Open Graph incompleto (título, descrição ou imagem)');
    if (!viewport) issues.push('Faltando meta viewport (mobile)');
    if (!hasHttps) issues.push('Site não usa HTTPS');

    res.json({
      url: target,
      title, title_length: title.length,
      meta_description: metaDescription, meta_description_length: metaDescription.length,
      canonical, robots_meta: robotsMeta,
      h1: h1s, h2_count: h2s.length,
      images_total: imgs.length, images_without_alt: imgsWithoutAlt,
      word_count: wordCount, links_total: links,
      og_title: ogTitle, og_description: ogDescription, og_image: ogImage,
      viewport, https: hasHttps,
      issues,
      score: Math.max(0, 100 - issues.length * 10)
    });
  } catch (err) {
    res.status(500).json({ error: 'Falha ao analisar a URL', details: err.message });
  }
});

// ---------------------------------------------------------------------------
// 3) TRÁFEGO — Vercel Web Analytics API (só token, sem OAuth)
// Docs: https://vercel.com/docs/analytics/web-analytics-api
// ---------------------------------------------------------------------------
async function vercelAnalytics(path, params) {
  const url = new URL(`https://api.vercel.com/v1/query/web-analytics/${path}`);
  for (const [k, v] of Object.entries(params)) if (v) url.searchParams.set(k, v);
  const r = await fetch(url, { headers: { Authorization: `Bearer ${process.env.VERCEL_TOKEN}` } });
  if (!r.ok) {
    const body = await r.text();
    throw new Error(`Vercel API ${r.status}: ${body}`);
  }
  return r.json();
}

app.get('/api/traffic', async (req, res) => {
  const configured = !!(process.env.VERCEL_TOKEN && process.env.VERCEL_PROJECT_ID);

  if (!configured) {
    return res.json({
      configured: false,
      note: 'Configure VERCEL_TOKEN e VERCEL_PROJECT_ID no .env (e opcionalmente VERCEL_TEAM_ID).',
      simulated: true,
      clicks_30d: 0, impressions_30d: 0, ctr: 0, avg_position: 0,
      top_queries: []
    });
  }

  try {
    const base = {
      projectId: process.env.VERCEL_PROJECT_ID,
      teamId: process.env.VERCEL_TEAM_ID || undefined
    };
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const until = new Date().toISOString().split('T')[0];

    // Total de páginas vistas / visitantes nos últimos 30 dias
    const totals = await vercelAnalytics('visits/count', { ...base });

    // Rotas mais acessadas no período (usado aqui como "principais páginas")
    const byRoute = await vercelAnalytics('visits/aggregate', {
      ...base, since, until, by: 'route', limit: 10
    });

    // Principais referrers (de onde vem o tráfego)
    const byReferrer = await vercelAnalytics('visits/aggregate', {
      ...base, since, until, by: 'referrerHostname', limit: 10
    });

    res.json({
      configured: true,
      simulated: false,
      clicks_30d: totals.data?.pageviews ?? 0,
      impressions_30d: totals.data?.visitors ?? 0,
      ctr: 0,
      avg_position: 0,
      top_queries: (byRoute.data || []).map(r => ({
        query: r.route, clicks: r.pageviews, impressions: r.visitors, position: '—'
      })),
      top_referrers: (byReferrer.data || []).map(r => ({
        referrer: r.referrerHostname || '(direto)', pageviews: r.pageviews
      }))
    });
  } catch (err) {
    res.status(500).json({ error: 'Falha ao buscar dados da Vercel', details: err.message });
  }
});

app.listen(PORT, () => console.log(`Dashboard rodando em http://localhost:${PORT}`));
