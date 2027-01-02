-- V25: Limpa valores textuais corrompidos ('null', 'undefined' ou vazios) em proprietario_agenda

UPDATE proprietario_agenda
SET
  endereco = CASE WHEN LOWER(TRIM(COALESCE(endereco, ''))) IN ('', 'null', 'undefined') THEN NULL ELSE TRIM(endereco) END,
  categoria = CASE WHEN LOWER(TRIM(COALESCE(categoria, ''))) IN ('', 'null', 'undefined') THEN NULL ELSE TRIM(categoria) END,
  documento = CASE WHEN LOWER(TRIM(COALESCE(documento, ''))) IN ('', 'null', 'undefined') THEN NULL ELSE TRIM(documento) END,
  sobre_titulo = CASE WHEN LOWER(TRIM(COALESCE(sobre_titulo, ''))) IN ('', 'null', 'undefined') THEN NULL ELSE TRIM(sobre_titulo) END,
  sobre_bio = CASE WHEN LOWER(TRIM(COALESCE(sobre_bio, ''))) IN ('', 'null', 'undefined') THEN NULL ELSE TRIM(sobre_bio) END,
  sobre_especialidades = CASE WHEN LOWER(TRIM(COALESCE(sobre_especialidades, ''))) IN ('', 'null', 'undefined') THEN NULL ELSE TRIM(sobre_especialidades) END,
  sobre_foto_url = CASE WHEN LOWER(TRIM(COALESCE(sobre_foto_url, ''))) IN ('', 'null', 'undefined') THEN NULL ELSE TRIM(sobre_foto_url) END,
  sobre_instagram = CASE WHEN LOWER(TRIM(COALESCE(sobre_instagram, ''))) IN ('', 'null', 'undefined') THEN NULL ELSE TRIM(sobre_instagram) END,
  sobre_site = CASE WHEN LOWER(TRIM(COALESCE(sobre_site, ''))) IN ('', 'null', 'undefined') THEN NULL ELSE TRIM(sobre_site) END
WHERE
  LOWER(TRIM(COALESCE(endereco, ''))) IN ('null', 'undefined')
  OR LOWER(TRIM(COALESCE(categoria, ''))) IN ('null', 'undefined')
  OR LOWER(TRIM(COALESCE(documento, ''))) IN ('null', 'undefined')
  OR LOWER(TRIM(COALESCE(sobre_titulo, ''))) IN ('null', 'undefined')
  OR LOWER(TRIM(COALESCE(sobre_bio, ''))) IN ('null', 'undefined')
  OR LOWER(TRIM(COALESCE(sobre_especialidades, ''))) IN ('null', 'undefined')
  OR LOWER(TRIM(COALESCE(sobre_foto_url, ''))) IN ('null', 'undefined')
  OR LOWER(TRIM(COALESCE(sobre_instagram, ''))) IN ('null', 'undefined')
  OR LOWER(TRIM(COALESCE(sobre_site, ''))) IN ('null', 'undefined');
