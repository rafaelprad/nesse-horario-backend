-- V7: Campo 'responsavel' no cliente e mini página de apresentação ('Sobre') do profissional

ALTER TABLE cliente_agenda
  ADD COLUMN IF NOT EXISTS responsavel VARCHAR(160);

ALTER TABLE proprietario_agenda
  ADD COLUMN IF NOT EXISTS sobre_titulo VARCHAR(180),
  ADD COLUMN IF NOT EXISTS sobre_bio TEXT,
  ADD COLUMN IF NOT EXISTS sobre_especialidades TEXT,
  ADD COLUMN IF NOT EXISTS sobre_foto_url VARCHAR(500),
  ADD COLUMN IF NOT EXISTS sobre_instagram VARCHAR(120),
  ADD COLUMN IF NOT EXISTS sobre_site VARCHAR(255);
