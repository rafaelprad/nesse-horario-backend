-- V16: Integração por assinatura iCalendar (.ics) para Google Agenda (Gmail), Microsoft Teams/Outlook e Apple Calendar
ALTER TABLE proprietario_agenda
  ADD COLUMN IF NOT EXISTS calendario_ical_ativo BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS calendario_ical_token VARCHAR(64),
  ADD COLUMN IF NOT EXISTS calendario_ical_incluir_bloqueios BOOLEAN NOT NULL DEFAULT TRUE;

CREATE UNIQUE INDEX IF NOT EXISTS idx_proprietario_calendario_ical_token
  ON proprietario_agenda (calendario_ical_token)
  WHERE calendario_ical_token IS NOT NULL;
