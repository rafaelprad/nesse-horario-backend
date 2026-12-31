import Stripe from 'stripe';

export type MetodoPagamentoCheckout = 'cartao' | 'pix';

export class StripeService {
  private static client: Stripe | null = null;

  public static getClient(): Stripe {
    const key = (process.env.STRIPE_SECRET_KEY || '').trim();
    if (!key) {
      throw new Error('STRIPE_SECRET_KEY não configurada no servidor.');
    }
    if (!this.client) {
      this.client = new Stripe(key);
    }
    return this.client;
  }

  public static async criarSessaoCheckout(params: {
    idUsuario: string;
    emailUsuario: string;
    codigoPlano: string;
    nomePlano: string;
    periodicidade: 'mensal' | 'anual';
    moeda: string;
    valorDecimal: number;
    stripePriceId?: string | null;
    appUrl: string;
    metodoPagamento?: MetodoPagamentoCheckout;
  }): Promise<{ sessionId: string; checkoutUrl: string; metodoPagamento: MetodoPagamentoCheckout }> {
    const stripe = this.getClient();
    const metodo: MetodoPagamentoCheckout = params.metodoPagamento === 'pix' ? 'pix' : 'cartao';

    // PIX no Stripe Brasil exige mode: 'payment' e moeda BRL (assinatura pré-paga por 31 ou 365 dias)
    if (metodo === 'pix') {
      const periodoLabel = params.periodicidade === 'anual' ? 'Anual (12 meses via PIX)' : 'Mensal (30 dias via PIX)';
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        payment_method_types: ['pix'],
        payment_method_options: {
          pix: {
            expires_after_seconds: 86400
          }
        },
        customer_email: params.emailUsuario,
        allow_promotion_codes: true,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: 'brl',
              unit_amount: Math.round(params.valorDecimal * 100),
              product_data: {
                name: `Nesse Horário — ${params.nomePlano} (${periodoLabel})`,
                description:
                  'Acesso completo à agenda online, pacotes, retornos, lista de espera e WhatsApp manual anti-ban.'
              }
            }
          }
        ],
        success_url: `${params.appUrl}/assinatura/sucesso?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${params.appUrl}/assinatura?cancelado=true`,
        metadata: {
          idUsuario: params.idUsuario,
          codigoPlano: params.codigoPlano,
          periodicidade: params.periodicidade,
          moeda: 'BRL',
          metodoPagamento: 'pix'
        }
      });

      if (!session.url) {
        throw new Error('Stripe não retornou URL de checkout PIX.');
      }

      return { sessionId: session.id, checkoutUrl: session.url, metodoPagamento: 'pix' };
    }

    // Cartão de crédito: assinatura recorrente automática
    const moedaLower = params.moeda.toLowerCase();
    const interval = params.periodicidade === 'anual' ? 'year' : 'month';

    const lineItem: Stripe.Checkout.SessionCreateParams.LineItem = params.stripePriceId
      ? { price: params.stripePriceId, quantity: 1 }
      : {
          quantity: 1,
          price_data: {
            currency: moedaLower,
            unit_amount: Math.round(params.valorDecimal * 100),
            recurring: { interval },
            product_data: {
              name: `Nesse Horário — ${params.nomePlano} (${params.periodicidade === 'anual' ? 'Anual' : 'Mensal'})`,
              description:
                'Agenda online, controle de pacotes, retornos, lista de espera e WhatsApp manual anti-ban.'
            }
          }
        };

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      payment_method_types: ['card'],
      customer_email: params.emailUsuario,
      line_items: [lineItem],
      allow_promotion_codes: true,
      success_url: `${params.appUrl}/assinatura/sucesso?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${params.appUrl}/assinatura?cancelado=true`,
      metadata: {
        idUsuario: params.idUsuario,
        codigoPlano: params.codigoPlano,
        periodicidade: params.periodicidade,
        moeda: params.moeda.toUpperCase(),
        metodoPagamento: 'cartao'
      }
    });

    if (!session.url) {
      throw new Error('Stripe não retornou URL de checkout.');
    }

    return { sessionId: session.id, checkoutUrl: session.url, metodoPagamento: 'cartao' };
  }

  public static async criarSessaoPortalCliente(
    stripeCustomerId: string,
    returnUrl: string
  ): Promise<string> {
    const stripe = this.getClient();
    const session = await stripe.billingPortal.sessions.create({
      customer: stripeCustomerId,
      return_url: returnUrl
    });
    return session.url;
  }

  public static async cancelarAssinaturaStripe(
    stripeSubscriptionId: string,
    cancelarAoFimDoPeriodo = true
  ): Promise<{ canceladaNoStripe: boolean; imediata: boolean }> {
    const stripe = this.getClient();
    try {
      if (cancelarAoFimDoPeriodo) {
        await stripe.subscriptions.update(stripeSubscriptionId, {
          cancel_at_period_end: true
        });
        return { canceladaNoStripe: true, imediata: false };
      }
      await stripe.subscriptions.cancel(stripeSubscriptionId);
      return { canceladaNoStripe: true, imediata: true };
    } catch (err: any) {
      // Se já foi cancelada anteriormente no Stripe, não impede atualização local justa
      if (err?.code === 'resource_missing' || err?.statusCode === 404) {
        return { canceladaNoStripe: true, imediata: !cancelarAoFimDoPeriodo };
      }
      throw err;
    }
  }

  public static validarWebhook(rawBody: Buffer, signature: string): Stripe.Event {
    const stripe = this.getClient();
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!webhookSecret) {
      throw new Error('STRIPE_WEBHOOK_SECRET não configurada.');
    }
    return stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  }
}
