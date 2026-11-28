#!/usr/bin/env bash
# Roda as migrações e as asserções de RLS num Postgres local descartável.
set -euo pipefail
PSQL="psql -h ${PGHOST:-/tmp} -p ${PGPORT:-5433} -U postgres -v ON_ERROR_STOP=1 -q"
$PSQL -c "drop database if exists senda_test" -c "create database senda_test"
$PSQL -d senda_test -f supabase/tests/_mock_supabase.sql
for f in supabase/migrations/*.sql; do $PSQL -d senda_test -f "$f"; done
$PSQL -d senda_test -f supabase/tests/rls.sql
$PSQL -d senda_test -f supabase/tests/rls_fichas.sql
$PSQL -d senda_test -f supabase/tests/rls_rolagens.sql
$PSQL -d senda_test -f supabase/tests/rls_notas.sql
