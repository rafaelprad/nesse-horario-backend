-- V15: Registro explícito de confirmação de presença pelo cliente via link /confirmacao/:slug/:token

ALTER TABLE agendamento
  ADD COLUMN IF NOT EXISTS confirmado_cliente_em TIMESTAMPTZ;
