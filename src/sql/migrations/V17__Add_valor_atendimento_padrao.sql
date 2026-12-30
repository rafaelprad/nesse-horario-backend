-- V17: Valor de atendimento padrão configurável por proprietário da agenda
ALTER TABLE proprietario_agenda
  ADD COLUMN IF NOT EXISTS valor_atendimento_padrao NUMERIC(10, 2) NOT NULL DEFAULT 100.00;

UPDATE proprietario_agenda p
SET valor_atendimento_padrao = COALESCE(
  (
    SELECT s.valor_individual
    FROM servico s
    WHERE s.id_proprietario = p.id
      AND s.ativo = TRUE
    ORDER BY s.created_at ASC
    LIMIT 1
  ),
  100.00
);
