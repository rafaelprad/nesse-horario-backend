@echo off
setlocal enabledelayedexpansion

echo ======================================================
echo  Nesse Horario - Inicializacao do Banco Local (Podman)
echo ======================================================

set PROJECT_NAME=nesse-horario
set COMPOSE_FILE=compose.yaml
set POSTGRES_CONTAINER=nesse-horario-postgres
set DB_NAME=nessehorario
set DB_USER=nessehorario_user
set MAX_RETRIES=30

where podman >nul 2>nul
if %errorlevel% neq 0 (
    echo ERRO: Podman nao encontrado no PATH. Verifique a instalacao do Podman.
    exit /b 1
)

echo [1/3] Subindo PostgreSQL via Podman (porta 5434)...
podman compose -p %PROJECT_NAME% -f %COMPOSE_FILE% up -d postgres
if %errorlevel% neq 0 (
    echo ERRO: Falha ao iniciar container com podman compose. Verifique se a Podman Machine esta ativa (podman machine start).
    exit /b 1
)

echo [2/3] Aguardando PostgreSQL ficar pronto...
set /a count=0
:wait_postgres
set /a count+=1
podman exec %POSTGRES_CONTAINER% pg_isready -U %DB_USER% -d %DB_NAME% >nul 2>&1
if %errorlevel% equ 0 (
    echo PostgreSQL pronto!
    goto :run_migrations
)
if !count! gtr %MAX_RETRIES% (
    echo ERRO: PostgreSQL nao ficou pronto a tempo.
    exit /b 1
)
echo Aguardando PostgreSQL... (!count!/%MAX_RETRIES%)
timeout /t 2 /nobreak > nul
goto :wait_postgres

:run_migrations
echo [3/3] Aplicando migracoes SQL (scripts/migrate.js)...
node scripts/migrate.js
if %errorlevel% neq 0 (
    echo ERRO: Falha nas migracoes SQL.
    exit /b 1
)

echo.
echo Banco de dados Nesse Horario pronto em localhost:5434!
endlocal
