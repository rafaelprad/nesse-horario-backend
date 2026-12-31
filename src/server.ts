import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { DatabaseClient } from './config/DatabaseClient';
import { SecurityHeadersMiddleware } from './middlewares/SecurityHeadersMiddleware';
import { InputValidationMiddleware } from './middlewares/InputValidationMiddleware';
import { createRateLimiter } from './middlewares/RateLimitMiddleware';
import { AuthMiddleware } from './middlewares/AuthMiddleware';
import { AssinaturaMiddleware } from './middlewares/AssinaturaMiddleware';
import { AutenticacaoController } from './controllers/AutenticacaoController';
import { ProprietarioController } from './controllers/ProprietarioController';
import { AgendaController } from './controllers/AgendaController';
import { PublicoAgendamentoController } from './controllers/PublicoAgendamentoController';
import { AssinaturaController } from './controllers/AssinaturaController';
import { PagamentoController } from './controllers/PagamentoController';
import { SyncController } from './controllers/SyncController';
import { AdminController } from './controllers/AdminController';
import { AuditoriaController } from './controllers/AuditoriaController';
import { LgpdController } from './controllers/LgpdController';

const app = express();

// 1. Webhook Stripe precisa de raw body ANTES de express.json()
app.post(
  '/api/pagamento/webhook',
  express.raw({ type: 'application/json' }),
  PagamentoController.webhook
);

// 2. Middlewares globais de segurança
app.use(SecurityHeadersMiddleware);
const allowedOrigins = (process.env.CORS_ORIGIN || '*')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins.includes('*') ? true : allowedOrigins,
    credentials: true
  })
);
app.use(express.json({ limit: '2mb' }));
app.use(InputValidationMiddleware);

const authLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, maxRequests: 40, prefix: 'auth' });
const publicLimiter = createRateLimiter({ windowMs: 10 * 60 * 1000, maxRequests: 60, prefix: 'pub' });
const analyticsLimiter = createRateLimiter({ windowMs: 10 * 60 * 1000, maxRequests: 120, prefix: 'audit' });

// 3. Health Check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    sucesso: true,
    servico: 'nesse-horario-backend',
    status: 'online',
    database: DatabaseClient.isInitialized() ? 'connected' : 'pending',
    timestamp: new Date().toISOString()
  });
});

// 4. Autenticação (Pública + Protegida)
app.post('/api/autenticacao/cadastrar', authLimiter, AutenticacaoController.cadastrar);
app.post('/api/autenticacao/login', authLimiter, AutenticacaoController.login);
app.post('/api/autenticacao/recuperar-senha', authLimiter, AutenticacaoController.recuperarSenha);
app.post('/api/autenticacao/redefinir-senha', authLimiter, AutenticacaoController.redefinirSenha);
app.post('/api/autenticacao/logout', AuthMiddleware.authenticate, AutenticacaoController.logout);
app.post('/api/autenticacao/logout-all', AuthMiddleware.authenticate, AutenticacaoController.logoutAll);
app.get('/api/autenticacao/perfil', AuthMiddleware.authenticate, AutenticacaoController.perfil);

// 4.1 Direitos do Titular LGPD (Art. 18 — acessíveis mesmo fora de assinatura ativa)
app.get('/api/lgpd/exportar-dados', AuthMiddleware.authenticate, LgpdController.exportarMeusDados);
app.post('/api/lgpd/excluir-conta', AuthMiddleware.authenticate, LgpdController.excluirMinhaConta);

// 5. Assinatura & Pagamentos Stripe (Acessíveis antes do paywall)
app.get('/api/assinatura/planos', AuthMiddleware.authenticateOptional, AssinaturaController.listarPlanos);
app.get('/api/assinatura/minha', AuthMiddleware.authenticate, AssinaturaController.minhaAssinatura);
app.post('/api/assinatura/iniciar-trial', AuthMiddleware.authenticate, AssinaturaController.iniciarTrial);
app.post('/api/assinatura/cancelar', AuthMiddleware.authenticate, AssinaturaController.cancelarMinhaAssinatura);
app.post('/api/pagamento/checkout', AuthMiddleware.authenticate, PagamentoController.criarCheckout);
app.post('/api/pagamento/portal', AuthMiddleware.authenticate, PagamentoController.abrirPortalCliente);
app.get(
  '/api/pagamento/verificar-sessao/:sessionId',
  AuthMiddleware.authenticate,
  PagamentoController.verificarSessao
);

// 6. Rotas Públicas do Cliente Final (Reserva e Desmarcação sem Login — Motor PLG)
app.post(
  '/api/publico/auditoria/acesso',
  analyticsLimiter,
  AuthMiddleware.authenticateOptional,
  AuditoriaController.registrarAcesso
);
app.post('/api/publico/lgpd/solicitacao', publicLimiter, LgpdController.criarSolicitacaoDpo);
app.get('/api/whatsapp/webhook', AgendaController.verificarWebhookMeta);
app.post('/api/whatsapp/webhook', AgendaController.receberWebhookMeta);
app.get('/api/publico/agenda/:slug', publicLimiter, PublicoAgendamentoController.obterAgendaPublica);
app.post('/api/publico/agendar/:slug', publicLimiter, PublicoAgendamentoController.agendarPublico);
app.get('/api/publico/reserva/:token', publicLimiter, PublicoAgendamentoController.obterReservaPorToken);
app.get('/api/publico/reserva/:token/evento.ics', publicLimiter, PublicoAgendamentoController.baixarEventoReservaIcal);
app.get('/api/publico/ical/:token', publicLimiter, PublicoAgendamentoController.obterFeedIcal);
app.post(
  '/api/publico/reserva/:token/confirmar',
  publicLimiter,
  PublicoAgendamentoController.confirmarPresencaPorToken
);
app.post(
  '/api/publico/reserva/:token/cancelar',
  publicLimiter,
  PublicoAgendamentoController.cancelarReservaPorToken
);
app.post(
  '/api/publico/lista-espera/:slug',
  publicLimiter,
  PublicoAgendamentoController.entrarListaEsperaPublica
);

// 7. Rotas Protegidas do Proprietário da Agenda (Auth + RBAC + Paywall Rigoroso HTTP 402)
const propGuard = [
  AuthMiddleware.authenticate,
  AuthMiddleware.requireRole('proprietario', 'administrador'),
  AssinaturaMiddleware.requireActiveSubscription
];

app.get('/api/proprietario/configuracao', ...propGuard, ProprietarioController.obterConfiguracao);
app.put('/api/proprietario/configuracao', ...propGuard, ProprietarioController.atualizarConfiguracao);
app.post(
  '/api/proprietario/calendario-ical/regenerar-token',
  ...propGuard,
  ProprietarioController.regenerarTokenCalendarioIcal
);

app.get('/api/profissionais', ...propGuard, ProprietarioController.listarProfissionais);
app.post('/api/profissionais', ...propGuard, ProprietarioController.criarProfissional);
app.put('/api/profissionais/:id', ...propGuard, ProprietarioController.atualizarProfissional);

app.get('/api/servicos', ...propGuard, ProprietarioController.listarServicos);
app.post('/api/servicos', ...propGuard, ProprietarioController.criarServico);
app.put('/api/servicos/:id', ...propGuard, ProprietarioController.atualizarServico);

app.get('/api/clientes', ...propGuard, ProprietarioController.listarClientes);
app.post('/api/clientes', ...propGuard, ProprietarioController.criarCliente);

app.get('/api/pacotes', ...propGuard, ProprietarioController.listarPacotes);
app.post('/api/pacotes', ...propGuard, ProprietarioController.criarPacote);
app.put('/api/pacotes/:id', ...propGuard, ProprietarioController.atualizarPacote);

app.get('/api/agendamentos', ...propGuard, AgendaController.listarAgendamentos);
app.post('/api/agendamentos', ...propGuard, AgendaController.criarAgendamento);
app.put('/api/agendamentos/:id', ...propGuard, AgendaController.reagendarOuEditar);
app.patch('/api/agendamentos/:id/status', ...propGuard, AgendaController.atualizarStatus);
app.delete('/api/agendamentos/recorrencia/:grupoId', ...propGuard, AgendaController.cancelarSerieRecorrente);
app.post('/api/agendamentos/:id/whatsapp', ...propGuard, AgendaController.gerarLinkWhatsapp);
app.get('/api/whatsapp/status', ...propGuard, AgendaController.statusWhatsapp);
app.get('/api/bloqueios', ...propGuard, AgendaController.listarBloqueios);
app.post('/api/bloqueios', ...propGuard, AgendaController.criarBloqueio);
app.delete('/api/bloqueios/:id', ...propGuard, AgendaController.removerBloqueio);
app.get('/api/lista-espera', ...propGuard, AgendaController.listarListaEspera);
app.post('/api/lista-espera', ...propGuard, AgendaController.criarListaEspera);
app.patch('/api/lista-espera/:id', ...propGuard, AgendaController.atualizarListaEspera);
app.delete('/api/lista-espera/:id', ...propGuard, AgendaController.removerListaEspera);
app.get('/api/dashboard/resumo', ...propGuard, AgendaController.resumoDashboard);
app.get('/api/dashboard/relatorio-mensal', ...propGuard, AgendaController.relatorioMensal);

// 8. Sincronização Offline-First Bidirecional (Auth + Paywall)
app.get('/api/sync/pull', ...propGuard, SyncController.pull);
app.post('/api/sync/push', ...propGuard, SyncController.push);

// 9. Governança SaaS (Exclusivo Administrador)
const adminGuard = [AuthMiddleware.authenticate, AuthMiddleware.requireRole('administrador')];
app.get('/api/admin/metricas', ...adminGuard, AdminController.metricas);
app.get('/api/admin/auditoria-acessos', ...adminGuard, AuditoriaController.obterAuditoriaAdmin);
app.get('/api/admin/auditoria-exclusoes', ...adminGuard, AuditoriaController.listarExclusoesIp);
app.post('/api/admin/auditoria-exclusoes/ip', ...adminGuard, AuditoriaController.adicionarExclusaoIp);
app.delete('/api/admin/auditoria-exclusoes/:id', ...adminGuard, AuditoriaController.removerExclusaoIp);
app.get('/api/admin/lgpd-chamados', ...adminGuard, LgpdController.listarChamadosDpo);
app.patch('/api/admin/lgpd-chamados/:id', ...adminGuard, LgpdController.atualizarChamadoDpo);
app.post('/api/admin/testar-email', ...adminGuard, AdminController.testarEmail);
app.post('/api/admin/alterar-senha', ...adminGuard, AdminController.alterarSenhaAdmin);

// 10. Error Handler Sanitizado (nunca vaza stack trace em produção)
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('❌ Erro não tratado:', err);
  const isProd = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'prod';
  res.status(500).json({
    sucesso: false,
    mensagem: isProd ? 'Erro interno do servidor.' : err.message || 'Erro interno do servidor.'
  });
});

if (require.main === module) {
  const PORT = parseInt(process.env.PORT || '4100', 10);
  DatabaseClient.initialize()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`🚀 Nesse Horário Backend rodando em http://localhost:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('💥 Falha ao conectar ao banco na inicialização:', err);
      process.exit(1);
    });
}

export default app;
