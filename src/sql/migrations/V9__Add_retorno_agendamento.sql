-- V9: Suporte à modalidade 'retorno' (custo já incluso, R$ 0,00) e vínculo opcional ao agendamento de origem

ALTER TABLE agendamento
  ADD COLUMN IF NOT EXISTS id_agendamento_origem UUID REFERENCES agendamento(id) ON DELETE SET NULL;

DO $$
DECLARE
  constraint_name TEXT;
BEGIN
  SELECT conname INTO constraint_name
  FROM pg_constraint
  WHERE conrelid = 'agendamento'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%tipo_atendimento%';

  IF constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE agendamento DROP CONSTRAINT %I', constraint_name);
  END IF;
END $$;

ALTER TABLE agendamento
  ADD CONSTRAINT agendamento_tipo_atendimento_check
  CHECK (tipo_atendimento IN ('individual', 'pacote', 'retorno'));

CREATE INDEX IF NOT EXISTS idx_agendamento_origem
  ON agendamento (id_agendamento_origem);
