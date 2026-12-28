/**
 * Script de migração para Neon / PostgreSQL Serverless - Nesse Horário
 * Compatível com flyway_schema_history (zero necessidade de Java/Podman no CI/CD).
 */
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

try {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
} catch (_) {}

const isCI = process.env.CI === 'true' || !!process.env.GITHUB_ACTIONS;
if (isCI && (!process.env.DATABASE_URL || process.env.DATABASE_URL.trim() === '')) {
  console.error('❌ ERRO CRÍTICO: DATABASE_URL está vazia no ambiente de CI/CD!');
  process.exit(1);
}

const isRemoteOrSsl =
  process.env.DB_SSL === 'true' ||
  process.env.NODE_ENV === 'production' ||
  (process.env.DATABASE_URL && process.env.DATABASE_URL.includes('neon.tech')) ||
  (process.env.DATABASE_URL && process.env.DATABASE_URL.includes('sslmode=require'));

const clientConfig = process.env.DATABASE_URL
  ? {
      connectionString: process.env.DATABASE_URL,
      ssl: isRemoteOrSsl ? { rejectUnauthorized: false } : false,
    }
  : {
      host: process.env.DB_HOST || '127.0.0.1',
      port: parseInt(process.env.DB_PORT || '5434', 10),
      database: process.env.DB_NAME || 'nessehorario',
      user: process.env.DB_USERNAME || 'nessehorario_user',
      password: process.env.DB_PASSWORD || 'nessehorario_password',
      connectionTimeoutMillis: 10000,
      ssl: isRemoteOrSsl ? { rejectUnauthorized: false } : false,
    };

async function runMigrations() {
  console.log('🚀 Iniciando migrações SQL - Nesse Horário...');
  const client = new Client(clientConfig);

  try {
    await client.connect();

    await client.query(`
      CREATE TABLE IF NOT EXISTS "flyway_schema_history" (
        "installed_rank" INT NOT NULL,
        "version" VARCHAR(50),
        "description" VARCHAR(200) NOT NULL,
        "type" VARCHAR(20) NOT NULL,
        "script" VARCHAR(1000) NOT NULL,
        "checksum" INT,
        "installed_by" VARCHAR(100) NOT NULL,
        "installed_on" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "execution_time" INT NOT NULL,
        "success" BOOLEAN NOT NULL,
        CONSTRAINT "flyway_schema_history_pk" PRIMARY KEY ("installed_rank")
      );
    `);

    const historyRes = await client.query(
      'SELECT version, installed_rank FROM flyway_schema_history WHERE success = true ORDER BY installed_rank ASC;'
    );
    const installedVersions = new Set(historyRes.rows.map((r) => r.version));
    let nextRank =
      historyRes.rows.length > 0
        ? Math.max(...historyRes.rows.map((r) => r.installed_rank)) + 1
        : 1;

    const migrationsDir = path.join(__dirname, '..', 'src', 'sql', 'migrations');
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => /^V(\d+)__(.+)\.sql$/i.test(f))
      .map((filename) => {
        const match = filename.match(/^V(\d+)__(.+)\.sql$/i);
        return {
          filename,
          version: match[1],
          description: match[2].replace(/_/g, ' '),
          path: path.join(migrationsDir, filename),
        };
      })
      .sort((a, b) => parseInt(a.version, 10) - parseInt(b.version, 10));

    let appliedCount = 0;
    for (const file of files) {
      if (installedVersions.has(file.version)) {
        console.log(`  ⏭️  V${file.version} (${file.description}) já aplicada.`);
        continue;
      }

      console.log(`  ▶️  Aplicando V${file.version}__${file.description}...`);
      let sqlContent = fs.readFileSync(file.path, 'utf8');
      if (sqlContent.charCodeAt(0) === 0xfeff || sqlContent.startsWith('\uFEFF')) {
        sqlContent = sqlContent.slice(1);
      }

      const startTime = Date.now();
      await client.query('BEGIN');
      try {
        await client.query(sqlContent);
        const executionTime = Date.now() - startTime;
        await client.query(
          `INSERT INTO "flyway_schema_history"
            ("installed_rank", "version", "description", "type", "script", "checksum", "installed_by", "execution_time", "success")
           VALUES ($1, $2, $3, 'SQL', $4, NULL, $5, $6, true)`,
          [
            nextRank++,
            file.version,
            file.description,
            file.filename,
            process.env.DB_USERNAME || 'nessehorario_admin',
            executionTime,
          ]
        );
        await client.query('COMMIT');
        console.log(`  ✅ V${file.version} aplicada em ${executionTime}ms!`);
        appliedCount++;
      } catch (err) {
        await client.query('ROLLBACK');
        console.error(`  ❌ Erro na migração V${file.version}:`, err.message);
        throw err;
      }
    }

    console.log(`🎉 Migrações finalizadas. Total aplicadas: ${appliedCount}`);
    return { sucesso: true, aplicadas: appliedCount };
  } finally {
    try {
      await client.end();
    } catch (_) {}
  }
}

module.exports = { runMigrations };

if (require.main === module) {
  runMigrations().catch((err) => {
    console.error('💥 Falha na migração:', err.message || err);
    process.exit(1);
  });
}
