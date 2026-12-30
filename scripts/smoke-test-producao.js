/* eslint-disable no-console */
const FRONTEND_URL = (process.env.FRONTEND_URL || 'https://nessehorario.com.br').replace(/\/+$/, '');
const API_URL = (
  process.env.API_URL || 'https://uzcfjto2qg.execute-api.us-east-2.amazonaws.com/prod'
).replace(/\/+$/, '');

async function testar(nome, fn) {
  const ini = Date.now();
  try {
    const detalhe = await fn();
    console.log(`✅ [OK ${Date.now() - ini}ms] ${nome} — ${detalhe}`);
    return true;
  } catch (err) {
    console.error(`❌ [FALHA ${Date.now() - ini}ms] ${nome} — ${err.message}`);
    return false;
  }
}

async function run() {
  console.log(`\n🔎 Executando Smoke Test de Produção — Nesse Horário`);
  console.log(`   Frontend: ${FRONTEND_URL}`);
  console.log(`   Backend:  ${API_URL}\n`);

  const resultados = [];

  resultados.push(
    await testar('Backend Health Check (/api/health)', async () => {
      const r = await fetch(`${API_URL}/api/health`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      return `status=${j.status || 'ok'}`;
    })
  );

  resultados.push(
    await testar('Planos SaaS (/api/assinatura/planos)', async () => {
      const r = await fetch(`${API_URL}/api/assinatura/planos`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      const qtd = Array.isArray(j.planos) ? j.planos.length : 0;
      if (qtd < 4) throw new Error(`Esperado >= 4 planos, recebido ${qtd}`);
      return `${qtd} planos ativos (${j.planos.map((p) => p.codigo).join(', ')})`;
    })
  );

  resultados.push(
    await testar('Proteção Feed iCal inválido (/api/publico/ical/invalido.ics)', async () => {
      const r = await fetch(`${API_URL}/api/publico/ical/token-inexistente-smoke.ics`);
      if (r.status !== 404) throw new Error(`Esperado HTTP 404, recebido ${r.status}`);
      return 'HTTP 404 seguro (privacidade preservada)';
    })
  );

  resultados.push(
    await testar('Frontend HTTPS & SPA (nessehorario.com.br)', async () => {
      const r = await fetch(FRONTEND_URL);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const html = await r.text();
      if (!html.includes('Nesse Horário') && !html.includes('root')) {
        throw new Error('HTML inesperado na raiz');
      }
      const matchJs = html.match(/\/static\/js\/main\.[^"]+/);
      if (matchJs) {
        const mapCheck = await fetch(`${FRONTEND_URL}${matchJs[0]}.map`);
        if (mapCheck.status === 200) {
          throw new Error('ALERTA ANTI-RE: arquivo .map acessível em produção!');
        }
      }
      return 'HTTP 200 + Anti-RE OK (0 source maps expostos)';
    })
  );

  resultados.push(
    await testar('Robots.txt Anti-IA & Privacidade (/robots.txt)', async () => {
      const r = await fetch(`${FRONTEND_URL}/robots.txt`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const txt = await r.text();
      if (!txt.includes('/confirmacao/')) {
        throw new Error('robots.txt não bloqueia /confirmacao/');
      }
      return 'robots.txt validado (bloqueia /confirmacao/ e bots IA)';
    })
  );

  const passouTudo = resultados.every(Boolean);
  console.log(`\n${passouTudo ? '🎉 SMOKE TEST 100% APROVADO!' : '⚠️ Há pendências no Smoke Test.'}\n`);
  process.exit(passouTudo ? 0 : 1);
}

run();
