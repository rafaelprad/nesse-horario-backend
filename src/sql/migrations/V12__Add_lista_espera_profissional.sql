-- V12: Lista de Espera por Agenda de Profissional com Previsibilidade de Dias e Horários de Preferência

CREATE TABLE IF NOT EXISTS lista_espera (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_proprietario UUID NOT NULL REFERENCES proprietario_agenda(id) ON DELETE CASCADE,
  id_profissional UUID REFERENCES profissional_agenda(id) ON DELETE SET NULL,
  id_cliente UUID REFERENCES cliente_agenda(id) ON DELETE SET NULL,
  id_servico UUID REFERENCES servico(id) ON DELETE SET NULL,
  nome_cliente VARCHAR(160) NOT NULL,
  responsavel VARCHAR(160),
  whatsapp VARCHAR(30) NOT NULL,
  dias_preferencia JSONB NOT NULL DEFAULT '[]'::jsonb,
  periodo_preferencia VARCHAR(30) NOT NULL DEFAULT 'qualquer'
    CHECK (periodo_preferencia IN ('manha', 'tarde', 'noite', 'qualquer')),
  horario_preferencia_inicio VARCHAR(10),
  horario_preferencia_fim VARCHAR(10),
  data_desejada DATE,
  formato_preferencia VARCHAR(20) NOT NULL DEFAULT 'qualquer'
    CHECK (formato_preferencia IN ('presencial', 'online', 'qualquer')),
  status VARCHAR(24) NOT NULL DEFAULT 'aguardando'
    CHECK (status IN ('aguardando', 'contatado', 'agendado', 'desistiu')),
  prioridade INT NOT NULL DEFAULT 0,
  observacoes TEXT,
  contatado_em TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lista_espera_proprietario_prof_status
  ON lista_espera (id_proprietario, id_profissional, status, created_at ASC);
