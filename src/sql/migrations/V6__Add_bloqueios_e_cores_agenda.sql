-- V6: Suporte a cores personalizadas por agendamento e bloqueios de agenda (dia inteiro ou faixa horária)

ALTER TABLE agendamento
  ADD COLUMN IF NOT EXISTS cor_hex VARCHAR(16);

CREATE TABLE IF NOT EXISTS bloqueio_agenda (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_proprietario UUID NOT NULL REFERENCES proprietario_agenda(id) ON DELETE CASCADE,
  titulo VARCHAR(160) NOT NULL DEFAULT 'Horário Bloqueado',
  dia_inteiro BOOLEAN NOT NULL DEFAULT FALSE,
  data_hora_inicio TIMESTAMPTZ NOT NULL,
  data_hora_fim TIMESTAMPTZ NOT NULL,
  cor_hex VARCHAR(16) NOT NULL DEFAULT '#64748B',
  observacoes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bloqueio_agenda_proprietario_periodo
  ON bloqueio_agenda (id_proprietario, data_hora_inicio, data_hora_fim);
