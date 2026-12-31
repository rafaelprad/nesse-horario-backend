-- V21: Exclusão de Acessos Internos (por IP/Estrutura e Navegador Admin) na Auditoria de Tráfego

ALTER TABLE auditoria_acesso
  ADD COLUMN IF NOT EXISTS ip_hash VARCHAR(64),
  ADD COLUMN IF NOT EXISTS is_interno BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_auditoria_acesso_ip_hash
  ON auditoria_acesso (ip_hash)
  WHERE ip_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_auditoria_acesso_limpo_created
  ON auditoria_acesso (is_bot, is_interno, created_at DESC);

CREATE TABLE IF NOT EXISTS auditoria_exclusao_ip (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ip_hash VARCHAR(64) NOT NULL UNIQUE,
  ip_mascarado VARCHAR(64) NOT NULL,
  rotulo VARCHAR(120) NOT NULL DEFAULT 'Minha estrutura / escritório',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
