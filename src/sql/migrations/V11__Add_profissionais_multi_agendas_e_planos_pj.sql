-- V11: Multi-Profissionais (Agendas Distintas por Profissional em Contas PJ) + Planos por Capacidade

ALTER TABLE tipo_assinatura
  ADD COLUMN IF NOT EXISTS limite_profissionais INT NOT NULL DEFAULT 1;

-- Atualiza capacidades dos planos existentes
UPDATE tipo_assinatura
SET limite_profissionais = 1
WHERE codigo = 'autonomo_pf';

UPDATE tipo_assinatura
SET
  nome = 'Negócio PJ (até 3 Profissionais)',
  descricao = 'Para clínicas, estúdios e empresas (CNPJ) com até 3 agendas distintas de profissionais.',
  limite_profissionais = 3,
  recursos_json = '[
    "Tudo do plano Autônomo (PF)",
    "Até 3 profissionais com agendas independentes",
    "Bloqueios por profissional ou para toda a empresa",
    "Relatório mensal consolidado e por profissional",
    "Pacotes ilimitados, retornos e atendimento online/presencial"
  ]'::jsonb
WHERE codigo = 'profissional_pj';

-- Novos planos PJ conforme capacidade de profissionais
INSERT INTO tipo_assinatura (codigo, nome, descricao, perfil_alvo, destaque, limite_profissionais, recursos_json)
VALUES
  (
    'clinica_pj_10',
    'Clínica / Estúdio PJ (até 10 Profissionais)',
    'Ideal para clínicas multidisciplinares, academias e estúdios com até 10 agendas simultâneas (menos de R$ 9/profissional).',
    'PJ',
    FALSE,
    10,
    '[
      "Até 10 profissionais com agendas e cores próprias",
      "Conflito de horário isolado por profissional",
      "Cliente escolhe o profissional na página pública",
      "Relatório mensal financeiro detalhado por profissional",
      "Suporte prioritário + PWA Offline-First ilimitado"
    ]'::jsonb
  ),
  (
    'rede_pj_ilimitado',
    'Rede / Centro PJ (Profissionais Ilimitados)',
    'Capacidade máxima para centros médicos, clubes, escolinhas esportivas e redes com equipe ampla.',
    'PJ',
    FALSE,
    999,
    '[
      "Profissionais e agendas ilimitadas na mesma conta PJ",
      "Gestão centralizada de pacotes, retornos e recorrências",
      "Faturamento estimado mensal por profissional, serviço e cliente",
      "WhatsApp manual anti-ban para toda a equipe",
      "Suporte VIP dedicado na implantação"
    ]'::jsonb
  )
ON CONFLICT (codigo) DO NOTHING;

-- Preços competitivos dos novos planos PJ (BRL e USD)
INSERT INTO valor_assinatura (id_tipo_assinatura, periodicidade, moeda, valor)
SELECT id, 'mensal', 'BRL', 89.90 FROM tipo_assinatura WHERE codigo = 'clinica_pj_10'
ON CONFLICT DO NOTHING;

INSERT INTO valor_assinatura (id_tipo_assinatura, periodicidade, moeda, valor)
SELECT id, 'anual', 'BRL', 809.00 FROM tipo_assinatura WHERE codigo = 'clinica_pj_10'
ON CONFLICT DO NOTHING;

INSERT INTO valor_assinatura (id_tipo_assinatura, periodicidade, moeda, valor)
SELECT id, 'mensal', 'USD', 24.90 FROM tipo_assinatura WHERE codigo = 'clinica_pj_10'
ON CONFLICT DO NOTHING;

INSERT INTO valor_assinatura (id_tipo_assinatura, periodicidade, moeda, valor)
SELECT id, 'anual', 'USD', 224.00 FROM tipo_assinatura WHERE codigo = 'clinica_pj_10'
ON CONFLICT DO NOTHING;

INSERT INTO valor_assinatura (id_tipo_assinatura, periodicidade, moeda, valor)
SELECT id, 'mensal', 'BRL', 159.90 FROM tipo_assinatura WHERE codigo = 'rede_pj_ilimitado'
ON CONFLICT DO NOTHING;

INSERT INTO valor_assinatura (id_tipo_assinatura, periodicidade, moeda, valor)
SELECT id, 'anual', 'BRL', 1439.00 FROM tipo_assinatura WHERE codigo = 'rede_pj_ilimitado'
ON CONFLICT DO NOTHING;

INSERT INTO valor_assinatura (id_tipo_assinatura, periodicidade, moeda, valor)
SELECT id, 'mensal', 'USD', 44.90 FROM tipo_assinatura WHERE codigo = 'rede_pj_ilimitado'
ON CONFLICT DO NOTHING;

INSERT INTO valor_assinatura (id_tipo_assinatura, periodicidade, moeda, valor)
SELECT id, 'anual', 'USD', 399.00 FROM tipo_assinatura WHERE codigo = 'rede_pj_ilimitado'
ON CONFLICT DO NOTHING;

-- Tabela de Profissionais / Agendas Distintas vinculadas ao Proprietário
CREATE TABLE IF NOT EXISTS profissional_agenda (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_proprietario UUID NOT NULL REFERENCES proprietario_agenda(id) ON DELETE CASCADE,
  nome VARCHAR(160) NOT NULL,
  especialidade VARCHAR(140),
  cor_hex VARCHAR(16) NOT NULL DEFAULT '#0F766E',
  whatsapp VARCHAR(30),
  bio TEXT,
  padrao BOOLEAN NOT NULL DEFAULT FALSE,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profissional_agenda_proprietario
  ON profissional_agenda (id_proprietario, ativo);

-- Vincula agendamentos e bloqueios à agenda de um profissional específico
ALTER TABLE agendamento
  ADD COLUMN IF NOT EXISTS id_profissional UUID REFERENCES profissional_agenda(id) ON DELETE SET NULL;

ALTER TABLE bloqueio_agenda
  ADD COLUMN IF NOT EXISTS id_profissional UUID REFERENCES profissional_agenda(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_agendamento_profissional
  ON agendamento (id_proprietario, id_profissional, data_hora_inicio);

CREATE INDEX IF NOT EXISTS idx_bloqueio_profissional
  ON bloqueio_agenda (id_proprietario, id_profissional, data_hora_inicio);

-- Backfill: garante 1 profissional padrão para cada proprietário já existente
INSERT INTO profissional_agenda (id_proprietario, nome, especialidade, cor_hex, whatsapp, padrao, ativo)
SELECT
  p.id,
  p.nome_negocio,
  p.categoria,
  '#0F766E',
  p.whatsapp,
  TRUE,
  TRUE
FROM proprietario_agenda p
WHERE NOT EXISTS (
  SELECT 1 FROM profissional_agenda pa WHERE pa.id_proprietario = p.id
);

-- Associa agendamentos já existentes ao profissional padrão do respectivo proprietário
UPDATE agendamento a
SET id_profissional = (
  SELECT pa.id FROM profissional_agenda pa
  WHERE pa.id_proprietario = a.id_proprietario
  ORDER BY pa.padrao DESC, pa.created_at ASC
  LIMIT 1
)
WHERE a.id_profissional IS NULL;
