# Painel OctoCookie — Lucro, Tráfego e SEO

Dashboard com 3 áreas:
- **Lucro**: pagamentos aprovados no Mercado Pago, agrupados por cliente, com taxas e líquido calculados.
- **Tráfego**: dados do Google Search Console (cliques, impressões, CTR, posição média, buscas).
- **SEO**: auditoria técnica on-page de qualquer URL (title, meta description, H1, alt de imagens, Open Graph, canonical, HTTPS, viewport).

## ⚠️ Segurança — leia antes de tudo

Sua `MP_ACCESS_TOKEN` do Mercado Pago **nunca** deve aparecer em código de frontend (HTML/JS que roda no navegador do usuário) nem em repositórios públicos. Neste projeto ela fica só no arquivo `.env`, lido pelo `server.js` (backend). O dashboard (`public/`) nunca vê essa chave — ele só conversa com o seu próprio backend.

A chave que você me passou (`TEST-...`) é uma credencial de **teste** do Mercado Pago, então serve pra desenvolver sem risco. Quando for para produção, troque pela chave de produção da sua conta e mantenha o mesmo cuidado.

## 1. Instalar

```bash
npm install
cp .env.example .env
```

Edite o `.env` e cole seu `MP_ACCESS_TOKEN` real (ou deixe a de teste enquanto testa).

## 2. Rodar localmente

```bash
npm start
```

Acesse `http://localhost:3000`.

## 3. Conectar a Vercel Web Analytics (tráfego real)

O tráfego usa a [API pública de Web Analytics da Vercel](https://vercel.com/docs/analytics/web-analytics-api) — só precisa de um token, sem fluxo OAuth. Passo a passo:

1. No projeto que roda em `octo-cookie.vercel.app`, confirme que o **Web Analytics está habilitado** (aba "Analytics" no painel do projeto na Vercel; se pedir, instale o pacote `@vercel/analytics` no código do site conforme as instruções da própria Vercel).
2. Gere um token em **Vercel → Settings (da sua conta) → Tokens → Create Token**.
3. Pegue o `projectId` em **Settings do projeto** (formato `prj_...`).
4. Se o projeto pertence a um time (não conta pessoal), pegue também o `teamId` em Settings do time (`team_...`).
5. Preencha no `.env`:
   ```
   VERCEL_TOKEN=seu_token_aqui
   VERCEL_PROJECT_ID=prj_xxxxxxxx
   VERCEL_TEAM_ID=team_xxxxxxxx   # deixe vazio se for conta pessoal
   ```
6. Reinicie o servidor (`npm start`) e abra a aba "Tráfego" — os dados (page views, visitantes, páginas mais acessadas, principais origens de tráfego) vêm direto da Vercel.

Sem isso configurado, a aba mostra tudo zerado com um aviso — não é dado inventado, apenas ainda não conectado.

> Nota: a Vercel Web Analytics não mostra "termo de busca no Google" (isso só o Search Console tem, via OAuth). O que você ganha aqui é page views, visitantes únicos, páginas mais acessadas e de onde vem o tráfego (referrers) — geralmente o suficiente pro dia a dia.

## 4. Publicar (deploy)

Qualquer serviço que rode Node.js funciona (Render, Railway, Fly.io, VPS própria). Pontos importantes:
- Configure as mesmas variáveis do `.env` como variáveis de ambiente do serviço de hospedagem (não suba o `.env` no Git).
- Atualize `GOOGLE_REDIRECT_URI` para a URL pública (ex.: `https://seudominio.com/api/traffic/oauth/callback`) e registre essa URI também no Google Cloud Console.
- Sirva com HTTPS (a maioria desses serviços já faz isso automaticamente).

## Estrutura

```
seo-dashboard/
├── server.js          # backend: rotas /api/profit, /api/traffic, /api/seo
├── package.json
├── .env.example
└── public/
    ├── index.html      # dashboard
    ├── style.css
    └── app.js
```
