-- V22: Conformidade LGPD (Lei nº 13.709/2018) — Registro Auditável de Consentimento e Direitos do Titular

ALTER TABLE usuario_cliente
  ADD COLUMN IF NOT EXISTS lgpd_aceito_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS lgpd_versao_termos VARCHAR(20),
  ADD COLUMN IF NOT EXISTS lgpd_ip_hash VARCHAR(64);

CREATE TABLE IF NOT EXISTS lgpd_solicitacao_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_hash VARCHAR(64) NOT NULL,
  tipo_solicitacao VARCHAR(40) NOT NULL
    CHECK (tipo_solicitacao IN ('consentimento_cadastro', 'exportacao_dados', 'exclusao_conta')),
  versao_termos VARCHAR(20),
  ip_hash VARCHAR(64),
  detalhe VARCHAR(240),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lgpd_solicitacao_created
  ON lgpd_solicitacao_log (created_at DESC);

CREATE TABLE IF NOT EXISTS lgpd_chamado_dpo (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  protocolo VARCHAR(32) NOT NULL UNIQUE,
  nome_solicitante VARCHAR(160) NOT NULL,
  contato_retorno VARCHAR(160) NOT NULL,
  tipo_solicitacao VARCHAR(40) NOT NULL
    CHECK (tipo_solicitacao IN ('acesso_dados', 'correcao', 'eliminacao', 'revogacao_consentimento', 'duvida_geral')),
  mensagem TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'aberto'
    CHECK (status IN ('aberto', 'em_analise', 'atendido')),
  resposta_admin TEXT,
  atendido_em TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lgpd_chamado_dpo_status_created
  ON lgpd_chamado_dpo (status, created_at DESC);
