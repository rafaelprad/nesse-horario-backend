import { Request, Response } from 'express';
import Stripe from 'stripe';
import { AuthenticatedRequest } from '../middlewares/AuthMiddleware';
import { AssinaturaRepository } from '../repositories/AssinaturaRepository';
import { MetodoPagamentoCheckout, StripeService } from '../services/StripeService';
import {
  isEmailElegivelPlanoExclusivoTeste,
  PLANO_EXCLUSIVO_TESTE_CODIGO
} from '../constants/AssinaturaConstants';

const assinaturaRepo = new AssinaturaRepository();

export class PagamentoController {
  public static async criarCheckout(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user?.id || !req.user?.email) {
        res.status(401).json({ sucesso: false, mensagem: 'Não autenticado.' });
        return;
      }

      const {
        codigoPlano,
        periodicidade = 'mensal',
        moeda = 'BRL',
        metodoPagamento = 'cartao'
      } = req.body || {};
      const codigoNorm = String(codigoPlano || '').trim();
      if (
        codigoNorm === PLANO_EXCLUSIVO_TESTE_CODIGO &&
        !isEmailElegivelPlanoExclusivoTeste(req.user.email)
      ) {
        res.status(403).json({
          sucesso: false,
          mensagem: 'Este plano exclusivo não está disponível para esta conta.'
        });
        return;
      }

      const periodicidadeNorm: 'mensal' | 'anual' =
        codigoNorm === PLANO_EXCLUSIVO_TESTE_CODIGO
          ? 'mensal'
          : periodicidade === 'anual'
          ? 'anual'
          : 'mensal';
      const metodoNorm: MetodoPagamentoCheckout = metodoPagamento === 'pix' ? 'pix' : 'cartao';
      const moedaNorm = metodoNorm === 'pix' ? 'BRL' : String(moeda || 'BRL').toUpperCase();

      const plano = await assinaturaRepo.buscarPlanoPorCodigo(codigoNorm);
      if (!plano) {
        res.status(404).json({ sucesso: false, mensagem: 'Plano selecionado não encontrado.' });
        return;
      }

      // Preço 100% server-side (nunca confiar no valor enviado pelo frontend)
      const valorObj = await assinaturaRepo.buscarValor(plano.id, periodicidadeNorm, moedaNorm);
      if (!valorObj) {
        res.status(404).json({ sucesso: false, mensagem: 'Valor do plano não encontrado para esta moeda.' });
        return;
      }

      const appUrl = (process.env.APP_URL || 'http://localhost:3400').replace(/\/+$/, '');
      const checkout = await StripeService.criarSessaoCheckout({
        idUsuario: req.user.id,
        emailUsuario: req.user.email,
        codigoPlano: plano.codigo,
        nomePlano: plano.nome,
        periodicidade: periodicidadeNorm,
        moeda: moedaNorm,
        valorDecimal: Number(valorObj.valor),
        stripePriceId: metodoNorm === 'cartao' ? valorObj.stripePriceId : null,
        appUrl,
        metodoPagamento: metodoNorm
      });

      res.json({
        sucesso: true,
        sessionId: checkout.sessionId,
        checkoutUrl: checkout.checkoutUrl,
        metodoPagamento: checkout.metodoPagamento
      });
    } catch (err) {
      console.error('❌ Erro ao iniciar checkout Stripe:', err);
      res.status(500).json({
        sucesso: false,
        mensagem:
          'Não foi possível iniciar o pagamento. Verifique se as chaves do Stripe (e o método PIX) estão configurados no servidor.'
      });
    }
  }

  public static async verificarSessao(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { sessionId } = req.params;
      const stripe = StripeService.getClient();
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      const meta = session.metadata || {};
      const ehPix = meta.metodoPagamento === 'pix';

      if (session.payment_status === 'paid') {
        const idUsuario = meta.idUsuario || req.user?.id;
        const codigoPlano = meta.codigoPlano || 'autonomo_pf';
        const periodicidade: 'mensal' | 'anual' = meta.periodicidade === 'anual' ? 'anual' : 'mensal';
        const moeda = (meta.moeda || 'BRL').toUpperCase();

        const plano = await assinaturaRepo.buscarPlanoPorCodigo(codigoPlano);
        if (idUsuario && plano) {
          const assinatura = await assinaturaRepo.ativarOuRenovarAssinatura({
            idUsuario,
            idTipoAssinatura: plano.id,
            periodicidade,
            moeda,
            stripeCustomerId: typeof session.customer === 'string' ? session.customer : null,
            stripeSubscriptionId: typeof session.subscription === 'string' ? session.subscription : null,
            stripeSessionId: session.id,
            valorPago: session.amount_total ? session.amount_total / 100 : undefined,
            eventoOrigem: ehPix ? 'checkout_verify_pix' : 'checkout_verify_cartao'
          });
          res.json({ sucesso: true, pago: true, metodoPagamento: ehPix ? 'pix' : 'cartao', assinatura });
          return;
        }
      }

      res.json({
        sucesso: true,
        pago: false,
        aguardandoPix: ehPix && session.payment_status !== 'paid',
        metodoPagamento: ehPix ? 'pix' : 'cartao'
      });
    } catch (err) {
      console.error('❌ Erro ao verificar sessão Stripe:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro ao confirmar sessão de pagamento.' });
    }
  }

  public static async abrirPortalCliente(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user?.id) {
        res.status(401).json({ sucesso: false, mensagem: 'Não autenticado.' });
        return;
      }

      const assinatura = await assinaturaRepo.buscarAssinaturaAtiva(req.user.id);
      if (!assinatura?.stripeCustomerId) {
        res.status(400).json({
          sucesso: false,
          mensagem:
            'O Portal do Cartão está disponível para assinaturas recorrentes pagas via Cartão de Crédito. Se você pagou via PIX ou está em período de teste, basta escolher um plano abaixo para renovar ou migrar.'
        });
        return;
      }

      const appUrl = (process.env.APP_URL || 'https://nessehorario.com.br').replace(/\/+$/, '');
      const portalUrl = await StripeService.criarSessaoPortalCliente(
        assinatura.stripeCustomerId,
        `${appUrl}/assinatura`
      );
      res.json({ sucesso: true, portalUrl });
    } catch (err: any) {
      console.error('❌ Erro ao abrir Portal do Cliente Stripe:', err);
      res.status(500).json({
        sucesso: false,
        mensagem:
          'Não foi possível abrir o Portal de Assinatura. Verifique se o Customer Portal está ativado no painel do Stripe (Configurações → Faturamento → Portal do cliente).'
      });
    }
  }

  public static async webhook(req: Request, res: Response): Promise<void> {
    try {
      const sig = req.headers['stripe-signature'];
      if (!sig || typeof sig !== 'string') {
        res.status(400).send('Assinatura Stripe ausente.');
        return;
      }

      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body));
      const event = StripeService.validarWebhook(rawBody, sig);

      if (
        event.type === 'checkout.session.completed' ||
        event.type === 'checkout.session.async_payment_succeeded'
      ) {
        const session = event.data.object as Stripe.Checkout.Session;
        // Para PIX, só ativa quando payment_status === 'paid' (ou no evento async_payment_succeeded)
        if (
          event.type === 'checkout.session.completed' &&
          session.payment_status !== 'paid'
        ) {
          res.json({ received: true, awaitingPayment: true });
          return;
        }

        const meta = session.metadata || {};
        if (meta.idUsuario && meta.codigoPlano) {
          const plano = await assinaturaRepo.buscarPlanoPorCodigo(meta.codigoPlano);
          if (plano) {
            const ehPix = meta.metodoPagamento === 'pix';
            await assinaturaRepo.ativarOuRenovarAssinatura({
              idUsuario: meta.idUsuario,
              idTipoAssinatura: plano.id,
              periodicidade: meta.periodicidade === 'anual' ? 'anual' : 'mensal',
              moeda: (meta.moeda || 'BRL').toUpperCase(),
              stripeCustomerId: typeof session.customer === 'string' ? session.customer : null,
              stripeSubscriptionId: typeof session.subscription === 'string' ? session.subscription : null,
              stripeSessionId: session.id,
              valorPago: session.amount_total ? session.amount_total / 100 : undefined,
              eventoOrigem: ehPix ? 'webhook_pix_pago' : 'webhook_checkout_completed'
            });
          }
        }
      } else if (event.type === 'invoice.payment_succeeded') {
        const invoice = event.data.object as Stripe.Invoice & {
          subscription?: string | { id?: string } | null;
          parent?: {
            subscription_details?: {
              subscription?: string | { id?: string } | null;
            } | null;
          } | null;
        };
        const subRaw =
          invoice.subscription ||
          invoice.parent?.subscription_details?.subscription ||
          null;
        const subId = typeof subRaw === 'string' ? subRaw : subRaw?.id || null;
        if (subId && invoice.billing_reason !== 'subscription_create') {
          await assinaturaRepo.renovarPorStripeSubscription({
            stripeSubscriptionId: subId,
            invoiceId: invoice.id,
            valorPago: typeof invoice.amount_paid === 'number' ? invoice.amount_paid / 100 : undefined,
            moeda: invoice.currency ? invoice.currency.toUpperCase() : 'BRL'
          });
        }
      } else if (event.type === 'customer.subscription.deleted') {
        const sub = event.data.object as Stripe.Subscription;
        await assinaturaRepo.cancelarPorStripeSubscription(sub.id);
      }

      res.json({ received: true });
    } catch (err) {
      console.error('❌ Erro no webhook Stripe:', err);
      res.status(400).send('Webhook inválido.');
    }
  }
}
