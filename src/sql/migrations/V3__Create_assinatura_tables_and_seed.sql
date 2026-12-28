-- V3: Assinaturas Stripe, Planos Competitivos (Autônomo PF e Negócio PJ) e Seeds Iniciais

CREATE TABLE IF NOT EXISTS tipo_assinatura (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo VARCHAR(50) NOT NULL UNIQUE,
  nome VARCHAR(120) NOT NULL,
  descricao TEXT,
  perfil_alvo VARCHAR(20) NOT NULL DEFAULT 'PF',
  destaque BOOLEAN NOT NULL DEFAULT FALSE,
  recursos_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS valor_assinatura (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_tipo_assinatura UUID NOT NULL REFERENCES tipo_assinatura(id) ON DELETE CASCADE,
  periodicidade VARCHAR(20) NOT NULL CHECK (periodicidade IN ('mensal', 'anual')),
  moeda VARCHAR(10) NOT NULL DEFAULT 'BRL',
  valor NUMERIC(10, 2) NOT NULL,
  stripe_price_id VARCHAR(120),
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (id_tipo_assinatura, periodicidade, moeda)
);

CREATE TABLE IF NOT EXISTS usuario_assinatura (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_usuario UUID NOT NULL REFERENCES usuario_cliente(id) ON DELETE CASCADE,
  id_tipo_assinatura UUID NOT NULL REFERENCES tipo_assinatura(id),
  status VARCHAR(30) NOT NULL DEFAULT 'pendente'
    CHECK (status IN ('ativa', 'pendente', 'cancelada', 'expirada')),
  periodicidade VARCHAR(20) NOT NULL DEFAULT 'mensal',
  moeda VARCHAR(10) NOT NULL DEFAULT 'BRL',
  stripe_customer_id VARCHAR(120),
  stripe_subscription_id VARCHAR(120),
  data_inicio TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  data_fim TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_usuario_assinatura_usuario_status
  ON usuario_assinatura (id_usuario, status, data_fim);

CREATE TABLE IF NOT EXISTS usuario_vigencia_assinatura (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_usuario_assinatura UUID NOT NULL REFERENCES usuario_assinatura(id) ON DELETE CASCADE,
  stripe_session_id VARCHAR(150) UNIQUE,
  evento_origem VARCHAR(80) NOT NULL,
  valor_pago NUMERIC(10, 2),
  moeda VARCHAR(10) DEFAULT 'BRL',
  data_inicio TIMESTAMPTZ NOT NULL,
  data_fim TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed Perfis RBAC
INSERT INTO tipo_usuario (nome, descricao)
VALUES
  ('administrador', 'Administrador Interno da Plataforma SaaS'),
  ('proprietario', 'Proprietário da Agenda (Pessoa Física ou Jurídica)')
ON CONFLICT (nome) DO NOTHING;

-- Seed Planos Agressivos Competitivos
INSERT INTO tipo_assinatura (codigo, nome, descricao, perfil_alvo, destaque, recursos_json)
VALUES
  (
    'autonomo_pf',
    'Autônomo (PF)',
    'Ideal para profissionais liberais e MEIs (CPF) que atendem com hora marcada e vendem sessões avulsas ou pacotes.',
    'PF',
    FALSE,
    '[
      "Agenda online ilimitada + link público de reserva",
      "Atendimento individual e controle automático de pacotes",
      "Link de desmarcação em 1 clique para o cliente",
      "Envio manual no WhatsApp (0% risco de bloqueio)",
      "App PWA Offline-First com sincronia automática"
    ]'::jsonb
  ),
  (
    'profissional_pj',
    'Profissional / Negócio (PJ)',
    'Completo para clínicas, estúdios e empresas (CNPJ) com múltiplos serviços, gestão de pacotes e alertas de renovação.',
    'PJ',
    TRUE,
    '[
      "Tudo do plano Autônomo (PF)",
      "Cadastro empresarial CNPJ com página personalizada",
      "Serviços, clientes e pacotes ilimitados",
      "Alertas inteligentes de pacotes próximos do fim",
      "Resumo financeiro de avulsos vs. pacotes e suporte prioritário"
    ]'::jsonb
  )
ON CONFLICT (codigo) DO NOTHING;

-- Seed Matriz de Preços (BRL / USD / EUR)
INSERT INTO valor_assinatura (id_tipo_assinatura, periodicidade, moeda, valor)
SELECT id, 'mensal', 'BRL', 19.90 FROM tipo_assinatura WHERE codigo = 'autonomo_pf'
ON CONFLICT DO NOTHING;

INSERT INTO valor_assinatura (id_tipo_assinatura, periodicidade, moeda, valor)
SELECT id, 'anual', 'BRL', 179.00 FROM tipo_assinatura WHERE codigo = 'autonomo_pf'
ON CONFLICT DO NOTHING;

INSERT INTO valor_assinatura (id_tipo_assinatura, periodicidade, moeda, valor)
SELECT id, 'mensal', 'USD', 5.90 FROM tipo_assinatura WHERE codigo = 'autonomo_pf'
ON CONFLICT DO NOTHING;

INSERT INTO valor_assinatura (id_tipo_assinatura, periodicidade, moeda, valor)
SELECT id, 'anual', 'USD', 54.00 FROM tipo_assinatura WHERE codigo = 'autonomo_pf'
ON CONFLICT DO NOTHING;

INSERT INTO valor_assinatura (id_tipo_assinatura, periodicidade, moeda, valor)
SELECT id, 'mensal', 'BRL', 39.90 FROM tipo_assinatura WHERE codigo = 'profissional_pj'
ON CONFLICT DO NOTHING;

INSERT INTO valor_assinatura (id_tipo_assinatura, periodicidade, moeda, valor)
SELECT id, 'anual', 'BRL', 359.00 FROM tipo_assinatura WHERE codigo = 'profissional_pj'
ON CONFLICT DO NOTHING;

INSERT INTO valor_assinatura (id_tipo_assinatura, periodicidade, moeda, valor)
SELECT id, 'mensal', 'USD', 11.90 FROM tipo_assinatura WHERE codigo = 'profissional_pj'
ON CONFLICT DO NOTHING;

INSERT INTO valor_assinatura (id_tipo_assinatura, periodicidade, moeda, valor)
SELECT id, 'anual', 'USD', 108.00 FROM tipo_assinatura WHERE codigo = 'profissional_pj'
ON CONFLICT DO NOTHING;

-- Seed Conta Administrador Padrão (Senha inicial: AdminNesseHorario#2026* -> trocar em produção)
INSERT INTO usuario_cliente (nome, email, senha_hash, telefone, id_tipo_usuario)
SELECT
  'Administrador Nesse Horário',
  'admin@nessehorario.com.br',
  '$2a$10$m8W6fY7o0pZ9sD2x6K8w3e7R4vB5tL2nQ9yU1wX3cV5bN7mK8jL9i',
  '11999999999',
  id
FROM tipo_usuario
WHERE nome = 'administrador'
ON CONFLICT (email) DO NOTHING;
