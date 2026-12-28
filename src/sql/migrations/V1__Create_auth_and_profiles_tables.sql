-- V1: Tabelas de Autenticação, Perfis RBAC (administrador, proprietario) e Perfil da Agenda (PF / PJ)

CREATE TABLE IF NOT EXISTS tipo_usuario (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome VARCHAR(50) NOT NULL UNIQUE,
  descricao VARCHAR(200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS usuario_cliente (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome VARCHAR(160) NOT NULL,
  email VARCHAR(180) NOT NULL UNIQUE,
  senha_hash VARCHAR(255) NOT NULL,
  telefone VARCHAR(30),
  id_tipo_usuario UUID NOT NULL REFERENCES tipo_usuario(id),
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  ultimo_acesso TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_usuario_cliente_email_lower
  ON usuario_cliente (LOWER(email));

CREATE TABLE IF NOT EXISTS proprietario_agenda (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_usuario UUID NOT NULL UNIQUE REFERENCES usuario_cliente(id) ON DELETE CASCADE,
  tipo_pessoa VARCHAR(2) NOT NULL DEFAULT 'PF' CHECK (tipo_pessoa IN ('PF', 'PJ')),
  documento VARCHAR(20),
  nome_negocio VARCHAR(160) NOT NULL,
  categoria VARCHAR(100) DEFAULT 'Atendimento com Hora Marcada',
  slug_publico VARCHAR(100) NOT NULL UNIQUE,
  whatsapp VARCHAR(30) NOT NULL,
  endereco VARCHAR(255),
  fuso_horario VARCHAR(60) NOT NULL DEFAULT 'America/Sao_Paulo',
  duracao_padrao_min INT NOT NULL DEFAULT 60,
  intervalo_entre_sessoes_min INT NOT NULL DEFAULT 0,
  antecedencia_cancelamento_horas INT NOT NULL DEFAULT 2,
  horario_funcionamento JSONB NOT NULL DEFAULT '{
    "seg": {"ativo": true, "inicio": "08:00", "fim": "19:00"},
    "ter": {"ativo": true, "inicio": "08:00", "fim": "19:00"},
    "qua": {"ativo": true, "inicio": "08:00", "fim": "19:00"},
    "qui": {"ativo": true, "inicio": "08:00", "fim": "19:00"},
    "sex": {"ativo": true, "inicio": "08:00", "fim": "19:00"},
    "sab": {"ativo": true, "inicio": "08:00", "fim": "13:00"},
    "dom": {"ativo": false, "inicio": "08:00", "fim": "12:00"}
  }'::jsonb,
  mensagem_personalizada TEXT,
  permitir_agendamento_publico BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_proprietario_slug_lower
  ON proprietario_agenda (LOWER(slug_publico));

CREATE TABLE IF NOT EXISTS usuario_token (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_usuario UUID NOT NULL REFERENCES usuario_cliente(id) ON DELETE CASCADE,
  token TEXT NOT NULL,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  data_expiracao TIMESTAMPTZ NOT NULL,
  ip_origem VARCHAR(80),
  user_agent VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_usuario_token_usuario_ativo
  ON usuario_token (id_usuario, ativo);
