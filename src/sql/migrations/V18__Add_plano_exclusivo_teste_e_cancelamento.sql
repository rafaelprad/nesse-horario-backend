-- V18: Plano Exclusivo de Teste Real (R$ 1,00/mês — visível apenas para e-mails autorizados) + Cancelamento Transparente pelo Usuário

ALTER TABLE usuario_assinatura
  ADD COLUMN IF NOT EXISTS cancelar_ao_fim_periodo BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS cancelada_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS motivo_cancelamento TEXT;

INSERT INTO tipo_assinatura (
  codigo,
  nome,
  descricao,
  perfil_alvo,
  destaque,
  limite_profissionais,
  cota_mensal_whatsapp_oficial,
  recursos_json,
  ativo
)
VALUES (
  'teste_exclusivo_1_real',
  'Plano Exclusivo Teste (R$ 1,00/mês)',
  'Condição exclusiva de validação real para conta autorizada — acesso completo com cancelamento a qualquer momento.',
  'PF',
  TRUE,
  3,
  50,
  '[
    "Valor exclusivo de validação: R$ 1,00/mês (Cartão ou PIX)",
    "Acesso completo à agenda, pacotes, retornos e recorrência",
    "Integração Google Agenda / Teams (.ics) e WhatsApp",
    "Cancelamento direto no aplicativo em 1 clique a qualquer momento"
  ]'::jsonb,
  TRUE
)
ON CONFLICT (codigo) DO NOTHING;

INSERT INTO valor_assinatura (id_tipo_assinatura, periodicidade, moeda, valor, ativo)
SELECT id, 'mensal', 'BRL', 1.00, TRUE
FROM tipo_assinatura
WHERE codigo = 'teste_exclusivo_1_real'
ON CONFLICT DO NOTHING;
