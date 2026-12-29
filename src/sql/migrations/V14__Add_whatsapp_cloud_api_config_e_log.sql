-- V14: Infraestrutura Plug-and-Play para WhatsApp Cloud API Oficial (Meta / BR DID) com Cota Mensal + Modo Manual Grátis

ALTER TABLE tipo_assinatura
  ADD COLUMN IF NOT EXISTS cota_mensal_whatsapp_oficial INT NOT NULL DEFAULT 0;

-- Mantém custo R$ 0 nos planos de entrada (manual ilimitado) e inclui cota oficial nos planos maiores PJ
UPDATE tipo_assinatura SET cota_mensal_whatsapp_oficial = 0 WHERE codigo IN ('autonomo_pf', 'profissional_pj');
UPDATE tipo_assinatura SET cota_mensal_whatsapp_oficial = 150 WHERE codigo = 'clinica_pj_10';
UPDATE tipo_assinatura SET cota_mensal_whatsapp_oficial = 500 WHERE codigo = 'rede_pj_ilimitado';

ALTER TABLE proprietario_agenda
  ADD COLUMN IF NOT EXISTS whatsapp_modo_envio VARCHAR(20) NOT NULL DEFAULT 'manual'
    CHECK (whatsapp_modo_envio IN ('manual', 'oficial_meta')),
  ADD COLUMN IF NOT EXISTS whatsapp_envio_automatico_lembrete BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS whatsapp_antecedencia_lembrete_horas INT NOT NULL DEFAULT 24;

CREATE TABLE IF NOT EXISTS whatsapp_envio_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_proprietario UUID NOT NULL REFERENCES proprietario_agenda(id) ON DELETE CASCADE,
  id_agendamento UUID REFERENCES agendamento(id) ON DELETE SET NULL,
  canal VARCHAR(20) NOT NULL CHECK (canal IN ('manual', 'oficial_meta')),
  telefone_destino VARCHAR(30) NOT NULL,
  tipo_mensagem VARCHAR(30) NOT NULL DEFAULT 'lembrete',
  template_nome VARCHAR(120),
  status_envio VARCHAR(30) NOT NULL DEFAULT 'enviado',
  meta_message_id VARCHAR(180),
  erro_detalhe TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_envio_log_prop_canal_data
  ON whatsapp_envio_log (id_proprietario, canal, created_at DESC);
