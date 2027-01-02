-- V23: Catálogo de Serviços — Autorização de Exposição Pública (Serviços e Valores) e Janela de Tempo por Serviço

ALTER TABLE proprietario_agenda
  ADD COLUMN IF NOT EXISTS exibir_servicos_no_publico BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS exibir_valores_servicos_no_publico BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE servico
  ADD COLUMN IF NOT EXISTS exibir_no_publico BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS janela_restrita_ativa BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS janela_dias_semana JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS janela_hora_inicio VARCHAR(5),
  ADD COLUMN IF NOT EXISTS janela_hora_fim VARCHAR(5);
