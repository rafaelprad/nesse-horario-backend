-- V5: Suporte nativo ao Período de Avaliação Gratuita (Trial de 7 dias) e backfill para proprietários já cadastrados

ALTER TABLE usuario_cliente
  ADD COLUMN IF NOT EXISTS trial_utilizado BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE usuario_assinatura
  ADD COLUMN IF NOT EXISTS is_trial BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
DECLARE
  constraint_name TEXT;
BEGIN
  SELECT conname INTO constraint_name
  FROM pg_constraint
  WHERE conrelid = 'usuario_assinatura'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%status%';

  IF constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE usuario_assinatura DROP CONSTRAINT %I', constraint_name);
  END IF;
END $$;

ALTER TABLE usuario_assinatura
  ADD CONSTRAINT usuario_assinatura_status_check
  CHECK (status IN ('ativa', 'trial', 'pendente', 'cancelada', 'expirada'));

-- Concede avaliação gratuita de 7 dias para proprietários já cadastrados que ainda não possuem assinatura ativa
INSERT INTO usuario_assinatura (
  id_usuario,
  id_tipo_assinatura,
  status,
  is_trial,
  periodicidade,
  moeda,
  data_inicio,
  data_fim
)
SELECT
  u.id,
  COALESCE(
    (SELECT id FROM tipo_assinatura WHERE codigo = CASE WHEN pa.tipo_pessoa = 'PJ' THEN 'profissional_pj' ELSE 'autonomo_pf' END LIMIT 1),
    (SELECT id FROM tipo_assinatura WHERE ativo = TRUE LIMIT 1)
  ),
  'trial',
  TRUE,
  'mensal',
  'BRL',
  NOW(),
  NOW() + INTERVAL '7 days'
FROM usuario_cliente u
JOIN tipo_usuario tu ON tu.id = u.id_tipo_usuario AND tu.nome = 'proprietario'
LEFT JOIN proprietario_agenda pa ON pa.id_usuario = u.id
WHERE u.trial_utilizado = FALSE
  AND NOT EXISTS (
    SELECT 1 FROM usuario_assinatura ua
    WHERE ua.id_usuario = u.id AND ua.status IN ('ativa', 'trial')
  );

-- Marca trial_utilizado = true para os usuários que receberam o trial no backfill
UPDATE usuario_cliente u
SET trial_utilizado = TRUE
WHERE EXISTS (
  SELECT 1 FROM usuario_assinatura ua
  WHERE ua.id_usuario = u.id AND ua.is_trial = TRUE
);
