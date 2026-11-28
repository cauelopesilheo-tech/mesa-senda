# Como instalar a fase 1

São cinco etapas. Só você pode fazê-las, porque usam as suas contas. Leva cerca de 40 minutos.

## 1. GitHub
1. Crie um repositório **público** chamado `mesa-senda` e envie este código para ele (branch `main`).
2. Em Settings → Pages, escolha **Source: GitHub Actions**.
3. Em Actions, confira que "Publicar no GitHub Pages" ficou verde.
4. Abra `https://cauelopesilheo-tech.github.io/mesa-senda/manifest.json`. Tem que aparecer o JSON com `"name": "Mesa Senda"`.

## 2. Supabase
1. Crie uma conta em supabase.com (plano Free, sem cartão) e um projeto na região **South America (São Paulo)**.
2. Em SQL Editor, cole e rode `supabase/migrations/0001_base.sql`.
3. Ainda no SQL Editor, cole e rode `supabase/tests/rls.sql`. O resultado tem que ser **RLS OK**, e qualquer "FALHOU" deve ser anotado.
4. Em Settings → API, copie a **Project URL** e a **anon public key** para `src/config.ts` e envie de novo para o GitHub. A anon key pode ficar pública. A `service_role` nunca.

## 3. Discord
1. Em discord.com/developers, crie uma aplicação. Em OAuth2, copie o **Client ID** e o **Client Secret**.
2. Em OAuth2 → Redirects, adicione a URL de callback que o Supabase mostra em Authentication → Providers → Discord.
3. Nesse mesmo lugar do Supabase, ligue o Discord e cole o Client ID e o Client Secret.
4. Em Authentication → URL Configuration, adicione em Redirect URLs: `https://cauelopesilheo-tech.github.io/mesa-senda/auth-callback.html`.

## 4. Owlbear
1. Em Profile → Extensions → Add Custom Extension, cole `https://cauelopesilheo-tech.github.io/mesa-senda/manifest.json`.
2. Ative a extensão numa sala e clique no ícone 忍. Entre com o Discord.
3. Você entra como jogador. Para virar mestre, rode no SQL Editor:
   `update public.members set role = 'gm' where user_id = (select id from auth.users where email = 'SEU-EMAIL');`
   Depois feche e abra o painel da extensão de novo.

## 5. Os testes
1. **Segredos:**
   1. Numa janela anônima (ou outro navegador), entre na sala como jogador com outra conta.
   2. Como mestre, crie um token chamado **Haku** e esconda-o (Hide).
   3. Como jogador, abra Diagnóstico e clique em **Itens ocultos que eu recebo**.
   4. Como mestre, clique em **Gravar segredo**. Como jogador, clique em **Ler segredos**: tem que dar 0.
2. **Celular:** repita o login pelo Discord e o código por e-mail no celular.
3. **Supabase acordado:** em Settings → Secrets → Actions do GitHub, crie `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_DB_URL`. A última fica em Supabase → Connect → Session pooler. Rode "Sinal de vida e backup do Supabase" em Actions → Run workflow → ambos.
4. Anote tudo em `docs/fase-1-resultados.md`, ou só me mande os resultados.

## 6. Banco: migrações da fase 2 e da fase 3
No SQL Editor do Supabase, rode na ordem os arquivos de `supabase/migrations/` que ainda não rodaram (0002 a 0006). Depois de cada um, rode o teste correspondente de `supabase/tests/` (`rls_fichas.sql`, `rls_rolagens.sql`, `rls_notas.sql`): o resultado tem que ser `RLS OK`, e nada de teste fica no banco.

## 7. Teste da fase 3 (dados, roleta e notas)
1. Como mestre, role `1d20` no painel Dados. Numa janela anônima, entre como jogador: ele vê "Mestre rolou em segredo". Clique em **Revelar**: o jogador vê o resultado.
2. Como jogador, role `2d6 + 4` com "só para o mestre" ligado: você vê o resultado, os outros jogadores não.
3. Gire a roleta: as duas janelas mostram o mesmo item. Libere o jogador em "Quem pode girar" e gire pela janela dele.
4. Crie uma nota e marque **mostrar aos jogadores**: ela aparece para o jogador.
