-- V19: Auditoria de Acessos e Origem de Divulgação (First-Party Analytics LGPD-Friendly)

CREATE TABLE IF NOT EXISTS auditoria_acesso (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  visitante_hash VARCHAR(64) NOT NULL,
  sessao_id VARCHAR(64),
  id_usuario UUID REFERENCES usuario_cliente(id) ON DELETE SET NULL,
  rota VARCHAR(255) NOT NULL,
  tipo_evento VARCHAR(40) NOT NULL DEFAULT 'pageview',
  slug_agenda VARCHAR(120),
  origem_canal VARCHAR(60) NOT NULL DEFAULT 'direto',
  utm_source VARCHAR(100),
  utm_medium VARCHAR(100),
  utm_campaign VARCHAR(120),
  utm_content VARCHAR(120),
  referrer_host VARCHAR(180),
  dispositivo VARCHAR(20) NOT NULL DEFAULT 'desktop'
    CHECK (dispositivo IN ('mobile', 'tablet', 'desktop', 'bot')),
  navegador VARCHAR(50),
  pais VARCHAR(8),
  cidade VARCHAR(120),
  is_bot BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_auditoria_acesso_created_at
  ON auditoria_acesso (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_auditoria_acesso_bot_created
  ON auditoria_acesso (is_bot, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_auditoria_acesso_rota_created
  ON auditoria_acesso (rota, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_auditoria_acesso_canal_created
  ON auditoria_acesso (origem_canal, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_auditoria_acesso_visitante_created
  ON auditoria_acesso (visitante_hash, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_auditoria_acesso_utm_campaign
  ON auditoria_acesso (utm_campaign, created_at DESC)
  WHERE utm_campaign IS NOT NULL;
