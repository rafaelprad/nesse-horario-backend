-- V10: Suporte a atendimento Presencial vs. Online (link de reunião padrão e por agendamento)

ALTER TABLE proprietario_agenda
  ADD COLUMN IF NOT EXISTS link_reuniao_padrao VARCHAR(500);

ALTER TABLE servico
  ADD COLUMN IF NOT EXISTS formato_padrao VARCHAR(20) NOT NULL DEFAULT 'presencial'
    CHECK (formato_padrao IN ('presencial', 'online', 'ambos'));

ALTER TABLE agendamento
  ADD COLUMN IF NOT EXISTS formato_atendimento VARCHAR(20) NOT NULL DEFAULT 'presencial'
    CHECK (formato_atendimento IN ('presencial', 'online')),
  ADD COLUMN IF NOT EXISTS link_reuniao VARCHAR(500);
