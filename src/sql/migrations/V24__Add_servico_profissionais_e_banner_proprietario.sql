-- V24: Associação de Serviços por Profissional (Multi-Agendas) + Banner e Cor da Marca (Visual de App Próprio)

ALTER TABLE servico
  ADD COLUMN IF NOT EXISTS ids_profissionais JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE proprietario_agenda
  ADD COLUMN IF NOT EXISTS banner_url TEXT,
  ADD COLUMN IF NOT EXISTS cor_primaria VARCHAR(16);
