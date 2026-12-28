-- V2: Tabelas de Serviços, Clientes da Agenda, Pacotes de Sessões e Agendamentos

CREATE TABLE IF NOT EXISTS servico (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_proprietario UUID NOT NULL REFERENCES proprietario_agenda(id) ON DELETE CASCADE,
  nome VARCHAR(140) NOT NULL,
  descricao TEXT,
  duracao_min INT NOT NULL DEFAULT 60,
  valor_individual NUMERIC(10, 2) NOT NULL DEFAULT 0,
  cor_hex VARCHAR(16) NOT NULL DEFAULT '#0F766E',
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_servico_proprietario
  ON servico (id_proprietario, ativo);

CREATE TABLE IF NOT EXISTS cliente_agenda (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_proprietario UUID NOT NULL REFERENCES proprietario_agenda(id) ON DELETE CASCADE,
  nome VARCHAR(160) NOT NULL,
  whatsapp VARCHAR(30) NOT NULL,
  email VARCHAR(180),
  observacoes TEXT,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cliente_agenda_proprietario
  ON cliente_agenda (id_proprietario, ativo);

CREATE TABLE IF NOT EXISTS pacote_cliente (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_proprietario UUID NOT NULL REFERENCES proprietario_agenda(id) ON DELETE CASCADE,
  id_cliente UUID NOT NULL REFERENCES cliente_agenda(id) ON DELETE CASCADE,
  id_servico UUID REFERENCES servico(id) ON DELETE SET NULL,
  titulo VARCHAR(160) NOT NULL,
  total_sessoes INT NOT NULL CHECK (total_sessoes > 0),
  sessoes_utilizadas INT NOT NULL DEFAULT 0 CHECK (sessoes_utilizadas >= 0),
  valor_total NUMERIC(10, 2) NOT NULL DEFAULT 0,
  pago BOOLEAN NOT NULL DEFAULT FALSE,
  status VARCHAR(24) NOT NULL DEFAULT 'ativo'
    CHECK (status IN ('ativo', 'concluido', 'expirado', 'cancelado')),
  data_validade DATE,
  observacoes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pacote_cliente_proprietario_status
  ON pacote_cliente (id_proprietario, status);

CREATE TABLE IF NOT EXISTS agendamento (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_proprietario UUID NOT NULL REFERENCES proprietario_agenda(id) ON DELETE CASCADE,
  id_cliente UUID NOT NULL REFERENCES cliente_agenda(id) ON DELETE CASCADE,
  id_servico UUID REFERENCES servico(id) ON DELETE SET NULL,
  id_pacote_cliente UUID REFERENCES pacote_cliente(id) ON DELETE SET NULL,
  tipo_atendimento VARCHAR(20) NOT NULL DEFAULT 'individual'
    CHECK (tipo_atendimento IN ('individual', 'pacote')),
  data_hora_inicio TIMESTAMPTZ NOT NULL,
  data_hora_fim TIMESTAMPTZ NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'confirmado'
    CHECK (status IN ('confirmado', 'concluido', 'cancelado_cliente', 'cancelado_proprietario', 'falta')),
  token_publico VARCHAR(64) NOT NULL UNIQUE,
  valor_cobrado NUMERIC(10, 2) NOT NULL DEFAULT 0,
  pago BOOLEAN NOT NULL DEFAULT FALSE,
  credito_pacote_consumido BOOLEAN NOT NULL DEFAULT FALSE,
  lembrete_enviado_em TIMESTAMPTZ,
  motivo_cancelamento TEXT,
  cancelado_em TIMESTAMPTZ,
  observacoes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agendamento_proprietario_inicio
  ON agendamento (id_proprietario, data_hora_inicio);

CREATE UNIQUE INDEX IF NOT EXISTS idx_agendamento_token_publico
  ON agendamento (token_publico);
