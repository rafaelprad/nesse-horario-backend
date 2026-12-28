-- V13: Tipo de comunicador para atendimentos online (Google Meet, Microsoft Teams, Zoom, WhatsApp Vídeo, Outro)

ALTER TABLE proprietario_agenda
  ADD COLUMN IF NOT EXISTS tipo_comunicador_padrao VARCHAR(40) DEFAULT 'google_meet';

ALTER TABLE agendamento
  ADD COLUMN IF NOT EXISTS tipo_comunicador VARCHAR(40);
