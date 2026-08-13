const fmtBRL = n => (n ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// --- Navegação por abas ---
document.querySelectorAll('.nav-item').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
  });
});

// --- Ticker ---
function renderTicker(profit, traffic) {
  const items = [
    `LUCRO 30D <span class="up">${fmtBRL(profit?.net_profit)}</span>`,
    `RECEITA <span>${fmtBRL(profit?.gross_revenue)}</span>`,
    `PAGAMENTOS <span>${profit?.total_payments ?? 0}</span>`,
    `PAGE VIEWS 30D <span>${traffic?.clicks_30d ?? 0}</span>`,
    `VISITANTES <span>${traffic?.impressions_30d ?? 0}</span>`
  ];
  const track = document.getElementById('tickerTrack');
  track.innerHTML = items.concat(items).map(i => `<span>${i}</span>`).join('');
}

// --- Lucro ---
async function loadProfit(days = 30) {
  const tbody = document.querySelector('#clientsTable tbody');
  tbody.innerHTML = '<tr><td colspan="5" class="empty">Carregando…</td></tr>';
  try {
    const r = await fetch(`/api/profit?days=${days}`);
    const data = await r.json();
    if (data.error) throw new Error(data.error);

    document.getElementById('statGross').textContent = fmtBRL(data.gross_revenue);
    document.getElementById('statFees').textContent = fmtBRL(data.total_fees);
    document.getElementById('statNet').textContent = fmtBRL(data.net_profit);
    document.getElementById('statCount').textContent = data.total_payments;

    if (!data.clients.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="empty">Nenhum pagamento aprovado no período.</td></tr>';
    } else {
      tbody.innerHTML = data.clients.map(c => `
        <tr>
          <td>${c.client}</td>
          <td>${c.payments}</td>
          <td class="mono">${fmtBRL(c.gross)}</td>
          <td class="mono">${fmtBRL(c.fees)}</td>
          <td class="mono">${fmtBRL(c.net)}</td>
        </tr>`).join('');
    }
    return data;
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="5" class="empty">Erro: ${err.message}</td></tr>`;
    return null;
  }
}

// --- Tráfego ---
async function loadTraffic() {
  const tbody = document.querySelector('#queriesTable tbody');
  const refBody = document.querySelector('#referrersTable tbody');
  const notice = document.getElementById('trafficNotice');
  tbody.innerHTML = '<tr><td colspan="3" class="empty">Carregando…</td></tr>';
  try {
    const r = await fetch('/api/traffic');
    const data = await r.json();

    if (data.simulated) {
      notice.style.display = 'block';
      notice.textContent = data.note;
    } else {
      notice.style.display = 'none';
    }

    document.getElementById('statClicks').textContent = data.clicks_30d;
    document.getElementById('statImpr').textContent = data.impressions_30d;

    if (!data.top_queries?.length) {
      tbody.innerHTML = '<tr><td colspan="3" class="empty">Sem dados ainda — conecte a Vercel.</td></tr>';
    } else {
      tbody.innerHTML = data.top_queries.map(q => `
        <tr><td>${q.query}</td><td>${q.clicks}</td><td>${q.impressions}</td></tr>
      `).join('');
    }

    if (refBody) {
      if (!data.top_referrers?.length) {
        refBody.innerHTML = '<tr><td colspan="2" class="empty">Sem dados ainda.</td></tr>';
      } else {
        refBody.innerHTML = data.top_referrers.map(r => `
          <tr><td>${r.referrer}</td><td>${r.pageviews}</td></tr>
        `).join('');
      }
    }
    return data;
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="3" class="empty">Erro: ${err.message}</td></tr>`;
    return null;
  }
}

// --- SEO ---
async function loadSeo(url) {
  const issuesBox = document.getElementById('seoIssues');
  const detailsBox = document.getElementById('seoDetails');
  issuesBox.innerHTML = 'Analisando…';
  detailsBox.innerHTML = '';
  try {
    const r = await fetch(`/api/seo?url=${encodeURIComponent(url)}`);
    const data = await r.json();
    if (data.error) throw new Error(data.error);

    document.getElementById('scoreValue').textContent = data.score;
    document.getElementById('scoreRing').style.borderColor =
      data.score >= 80 ? '#3ED9C4' : data.score >= 50 ? '#D4A94A' : '#E8735C';

    issuesBox.innerHTML = data.issues.length
      ? data.issues.map(i => `<div class="issue">✕ ${i}</div>`).join('')
      : '<div class="ok">✓ Nenhum problema técnico encontrado</div>';

    const kv = [
      ['Title', `${data.title || '(vazio)'} (${data.title_length} car.)`],
      ['Meta description', `${data.meta_description || '(vazio)'} (${data.meta_description_length} car.)`],
      ['H1', data.h1.join(', ') || '(nenhum)'],
      ['H2 encontrados', data.h2_count],
      ['Canonical', data.canonical || '(não definido)'],
      ['Imagens sem alt', `${data.images_without_alt} de ${data.images_total}`],
      ['Palavras no corpo', data.word_count],
      ['Links na página', data.links_total],
      ['Open Graph title', data.og_title || '(vazio)'],
      ['Open Graph image', data.og_image || '(vazio)'],
      ['Viewport mobile', data.viewport || '(vazio)'],
      ['HTTPS', data.https ? 'Sim' : 'Não']
    ];
    detailsBox.innerHTML = kv.map(([k, v]) => `<div class="kv"><b>${k}</b>${v}</div>`).join('');
  } catch (err) {
    issuesBox.innerHTML = `<div class="issue">Erro: ${err.message}</div>`;
  }
}

// --- Eventos ---
document.getElementById('rangeSelect').addEventListener('change', e => loadProfit(e.target.value));
document.getElementById('seoAnalyzeBtn').addEventListener('click', () => {
  loadSeo(document.getElementById('seoUrlInput').value.trim());
});

// --- Boot ---
(async function init() {
  const [profit, traffic] = await Promise.all([loadProfit(30), loadTraffic()]);
  renderTicker(profit, traffic);
  loadSeo('https://nibinbot55.live');
})();

