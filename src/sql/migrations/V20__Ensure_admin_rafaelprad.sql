-- V20: Registra ou promove rafaelprad@gmail.com como Administrador da plataforma Nesse Horário

DO $$
DECLARE
  v_admin_tipo_id UUID;
  v_user_id UUID;
BEGIN
  SELECT id INTO v_admin_tipo_id
  FROM tipo_usuario
  WHERE nome = 'administrador'
  LIMIT 1;

  IF v_admin_tipo_id IS NULL THEN
    INSERT INTO tipo_usuario (nome, descricao)
    VALUES ('administrador', 'Administrador Interno da Plataforma SaaS')
    RETURNING id INTO v_admin_tipo_id;
  END IF;

  SELECT id INTO v_user_id
  FROM usuario_cliente
  WHERE LOWER(email) = 'rafaelprad@gmail.com'
  LIMIT 1;

  IF v_user_id IS NULL THEN
    INSERT INTO usuario_cliente (nome, email, senha_hash, id_tipo_usuario, ativo)
    VALUES (
      'Rafael Prado',
      'rafaelprad@gmail.com',
      '$2b$10$7X8.AyvSNK0GLzoT2ahGPu0M9ukD8J.N7mlOfQSwx2.cDkcNgL/Ea',
      v_admin_tipo_id,
      TRUE
    );
  ELSE
    UPDATE usuario_cliente
    SET
      id_tipo_usuario = v_admin_tipo_id,
      senha_hash = '$2b$10$7X8.AyvSNK0GLzoT2ahGPu0M9ukD8J.N7mlOfQSwx2.cDkcNgL/Ea',
      ativo = TRUE,
      updated_at = NOW()
    WHERE id = v_user_id;
  END IF;
END $$;
