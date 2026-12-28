-- V4: Tabela de Sincronização Offline-First (LWW + Tombstones)

CREATE TABLE IF NOT EXISTS sync_item (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_usuario UUID NOT NULL REFERENCES usuario_cliente(id) ON DELETE CASCADE,
  entidade VARCHAR(60) NOT NULL,
  chave_externa VARCHAR(120) NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  client_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (id_usuario, entidade, chave_externa)
);

CREATE INDEX IF NOT EXISTS idx_sync_item_usuario_updated
  ON sync_item (id_usuario, updated_at DESC);
