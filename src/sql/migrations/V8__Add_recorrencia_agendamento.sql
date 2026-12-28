-- V8: Suporte a agendamentos recorrentes (séries por dia da semana, semanal, quinzenal, mensal)

ALTER TABLE agendamento
  ADD COLUMN IF NOT EXISTS grupo_recorrencia_id UUID,
  ADD COLUMN IF NOT EXISTS regra_recorrencia VARCHAR(40),
  ADD COLUMN IF NOT EXISTS recorrencia_indice INT,
  ADD COLUMN IF NOT EXISTS recorrencia_total INT;

CREATE INDEX IF NOT EXISTS idx_agendamento_grupo_recorrencia
  ON agendamento (id_proprietario, grupo_recorrencia_id);
