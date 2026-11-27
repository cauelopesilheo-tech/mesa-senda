# Mesa Senda · Fase 2: fichas · Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ficha completa do Senda dentro da extensão, guardada no Supabase: importar do Discord, copiar de volta, máximos calculados, PV e Chakra com contas, e barra de PV no token.

**Architecture:** A lógica pura (tipos, cálculo, leitura e escrita do texto do Discord, busca de técnicas) fica em `src/ficha/*.ts`, sem depender do Supabase nem do Owlbear, e é testada com `node:test`. As fichas ficam na tabela `fichas` do Supabase, protegida por RLS. Mudanças de PV e Chakra passam por uma função no banco, que aplica a RD e evita que duas pessoas sobrescrevam o valor uma da outra. A interface lê as fichas e escuta mudanças em tempo real.

**Tech Stack:** o mesmo da fase 1: TypeScript, esbuild, `node:test`, `@owlbear-rodeo/sdk`, `@supabase/supabase-js` (com Realtime), Postgres e RLS.

**Spec:** [Mesa Senda 3.0 · Design da extensão Owlbear](https://claude.ai/artifact/CZF4AUggEaQtzDyefzxNRE), seções "Ficha" e "Importar do Discord".

## Global Constraints

- Tudo da fase 1 continua valendo: custo zero, repositório público, segredos nunca em metadata da sala ou do item, nem em broadcast, e interface em pt-BR que funciona em 360 px.
- **Acesso:**
  - Cada ficha tem um dono (jogador) ou é NPC (`is_npc`).
  - Dono e mestre editam a ficha.
  - Jogadores leem as fichas uns dos outros, só para ler.
  - Ficha de NPC: só o mestre lê e edita.
  - Nome e ficha de NPC oculto ficam só no Supabase, até o resultado do teste do jogador (fase 1, Task 5) dizer o contrário.
- **PV máximo:** `(15 + CON + (5 + ⌊CON/2⌋) × (N − 1)) × 10`.
- **Chakra máximo:** `(12 + ESP + (4 + ⌊ESP/2⌋) × (N − 1) + faixa × N) × 10`.
  - Faixa de chakra do clã: Reduzido −1, Comum 0, Elevado +1, Alto +2, Colossal +3.
  - Reserva Ampla soma +20 de chakra por nível. Corpo de Ferro soma +20 de PV por nível.
  - Tem um campo "outros bônus" para PV e outro para Chakra.
  - Conferência com o Itachi (nível 18, CON 8, ESP 14, clã Alto, Reserva Ampla): PV 1.760 e Chakra 2.850.
- **Dano e cura:**
  - O campo aceita `+N` e `−N` (`-300`, `+120`) e também números com ponto de milhar (`-1.200`).
  - A RD é descontada do dano de PV por padrão, com uma caixa para desligar.
  - O valor fica limitado entre 0 e o máximo.
- Abas da ficha, nesta ordem: Combate, Jutsus, Shinobi, História, Hip-Pouch.
- "Copiar para o Discord" gera o modelo do servidor com a fonte estilizada: rótulos em sans-serif matemático, títulos em negrito e cabeçalhos em itálico negrito.
- Técnicas: a lista vem dos livros 3.0, com 550 entradas no formato `[nome, livro T|N|I|B, rank, alcance]`.

## Review Focus

- Texto colado com HTML ou script no nome, na história ou nas técnicas: a ficha mostra o texto literal e nada executa. (Task 7)
- Ficha do Discord faltando seções ou com "—" no lugar de números: importa o que existe, deixa o resto vazio ou 0, sem erro. (Task 3)
- Mestre e jogador aplicando dano ao mesmo tempo: os dois descontos valem, nenhum sobrescreve o outro. (Task 5)
- Jogador tentando editar a ficha de outro jogador ou ler uma ficha de NPC pelo console: o banco recusa. (Task 5)
- Dano maior que o PV atual, ou cura passando do máximo: o PV para em 0 ou no máximo. (Task 1, Task 5)

---

## Mapa de arquivos

| Arquivo | Responsabilidade |
| --- | --- |
| `src/ficha/types.ts` | Tipo `Ficha` e `emptyFicha()` |
| `src/ficha/calc.ts` | `maxes`, `parseDelta` |
| `src/ficha/tecnicas.ts` | `loadTecnicas`, `matchTec` |
| `public/tecnicas.json` | Lista dos livros (gerada na remontagem) |
| `src/ficha/parse.ts` | `parseFichaDiscord` |
| `src/ficha/discord.ts` | `toDiscord` |
| `supabase/migrations/0002_fichas.sql` | Tabela `fichas`, RLS, função `apply_vital` |
| `supabase/tests/rls_fichas.sql` | Asserções de acesso e de concorrência |
| `src/ficha/store.ts` | Ler, salvar e escutar fichas no Supabase |
| `src/ficha/view.ts` | Painel da ficha (5 abas) |
| `src/ficha/import-view.ts` | Importar e conferir técnicas |
| `src/ficha/token.ts` | Ligar token ↔ ficha e desenhar a barra de PV local |
| `tests/fixtures/itachi.txt` | Ficha do Itachi do Discord, como o mestre mandou |

---

### Task 1: Tipos e cálculo

**Files:**
- Create: `src/ficha/types.ts`, `src/ficha/calc.ts`
- Test: `tests/calc.test.ts`

**Interfaces:**
- Produces:
  - `type Faixa = 'Reduzido' | 'Comum' | 'Elevado' | 'Alto' | 'Colossal'`
  - `type Ficha = { nome; cla; vila; idade; altura; nivel: number; rank; br: number; ideal; insp: [number, number]; pv: [number, number]; ch: [number, number]; rd: number; pt: number; faixa: Faixa; bonusPv: number; bonusCh: number; at: Record<'FOR'|'AGI'|'CON'|'INT'|'PER'|'ESP', number>; db: Record<string, number>; nat: [string, string, string]; maest: number; talentos; kekkei; ninpo; estilos; masters: {n: string; tipo: string}[]; tecs: {n: string; m: string | null; c: string[]}[]; invoc; biju; armas; ryo: number; missoes: [number, number, number, number, number]; txt: {nindo; hist; pers; lig; comp; cur}; pouch: [string, number, number][] }`. Os campos sem tipo são `string`.
  - `emptyFicha(): Ficha`
  - `maxes(f: Ficha): { pv: number; ch: number; basePv: number; baseCh: number; cla: number; extras: {label: string; valor: number; alvo: 'pv' | 'ch'}[] }`
  - `parseDelta(input: string): number | null`

- [ ] **Step 1: Write the failing tests** (`tests/calc.test.ts`):
  - `maxes(itachi)`, com nível 18, CON 8, ESP 14, faixa Alto e talentos `'Selos de Mão · Reserva Ampla'`, dá `pv = 1760` e `ch = 2850`.
  - `maxes` de nível 12, CON 7, faixa Comum, sem talentos, dá `pv = 1100`.
  - `talentos` com `'Corpo de Ferro'` soma `20 × nível` ao PV.
  - `bonusCh = 50` soma 50 ao chakra.
  - `parseDelta('-300') === -300`.
  - `parseDelta('+1.200') === 1200`.
  - `parseDelta(' - 5 ') === -5`.
  - `parseDelta('300') === null`, `parseDelta('abc') === null` e `parseDelta('') === null`.
- [ ] **Step 2: Run `npm test` — Expected: FAIL (módulo não existe)**
- [ ] **Step 3: Implement.** O talento é reconhecido no texto normalizado (sem acento, minúsculo).
- [ ] **Step 4: Run `npm test` — Expected: PASS**
- [ ] **Step 5: Commit** `feat(ficha): tipos e cálculo de PV e Chakra`

### Task 2: Lista de técnicas e busca

**Files:**
- Create: `public/tecnicas.json` (copiar de `/home/claude/vtt/tec.json`), `src/ficha/tecnicas.ts`
- Test: `tests/tecnicas.test.ts`

**Interfaces:**
- Produces:
  - `type Tec = [nome: string, livro: 'T' | 'N' | 'I' | 'B', rank: string, alcance: string]`
  - `matchTec(raw: string, lista: Tec[]): { ok: true; tec: Tec } | { ok: false; candidatas: string[] }`, com até 6 candidatas
  - `loadTecnicas(): Promise<Tec[]>`, que faz `fetch('./tecnicas.json')` uma vez e guarda em memória

- [ ] **Step 1: Write the failing tests**, lendo `public/tecnicas.json`:
  - `matchTec('Amaterasu')` dá ok.
  - `matchTec('Grande Bola de Fogo (Potente)')` dá ok, ignorando o parêntese.
  - `matchTec('Katon: Grande Bola de Fogo')` dá ok, tirando o prefixo.
  - `matchTec('Fundamentos')` dá `ok: false`.
  - `matchTec('')` dá `ok: false` com zero candidatas.
- [ ] **Step 2: Run — Expected: FAIL**
- [ ] **Step 3: Implement.** A comparação normaliza o texto (NFKD, sem acento, minúsculo, só letras, números e espaço). Ordem de tentativa:
  1. nome exato;
  2. o texto sem o prefixo `Algo:`;
  3. um único nome que termina ou começa com o texto.

  As candidatas vêm por palavras em comum (com mais de 2 letras).
- [ ] **Step 4: Run — Expected: PASS**
- [ ] **Step 5: Commit** `feat(ficha): lista de técnicas dos livros e busca`

### Task 3: Ler a ficha do Discord

**Files:**
- Create: `src/ficha/parse.ts`, `tests/fixtures/itachi.txt` (cópia de `/mnt/user-data/uploads/819ffa7d-attachment.txt`)
- Test: `tests/parse.test.ts`

**Interfaces:**
- Consumes: `Ficha`, `emptyFicha` (Task 1); `matchTec`, `Tec` (Task 2)
- Produces: `parseFichaDiscord(raw: string, lista: Tec[]): Ficha`

- [ ] **Step 1: Write the failing tests** com o fixture do Itachi:
  - `nome === 'Itachi Uchiha'`, `nivel === 18`, `rank === 'S'` e `br === 5`.
  - `pv` igual a `[1760, 1760]` e `ch` igual a `[2850, 2850]`.
  - `at` igual a `{FOR:4, AGI:12, CON:8, INT:11, PER:12, ESP:14}`.
  - `db.Genjutsu === 5`.
  - `nat[0] === 'Katon'`, `nat[1] === 'Suiton'` e `maest === 2`.
  - `faixa === 'Alto'`, porque Uchiha vem da tabela de clãs.
  - `masters.length === 6`, com `masters[0]` igual a `{n:'Tsukuyomi', tipo:'Preciso'}`.
  - Pelo menos 13 técnicas com `m` preenchido, de 15.
  - `txt.lig` contém `'Kisame Hoshigaki'`.
  - Fichas incompletas: o modelo vazio do Discord (com "—" e 0) dá `nivel === 1`, `at.FOR === 0` e nenhuma exceção. Uma string sem nenhum campo dá `emptyFicha()` com `nome === ''`.
- [ ] **Step 2: Run — Expected: FAIL**
- [ ] **Step 3: Implement**, portando a leitura do protótipo (`/home/claude/vtt/template.html`, função `parseFicha`).
  - Começa com `raw.normalize('NFKC')`.
  - Os campos saem do padrão `Rótulo : valor`.
  - As seções começam com `🌀` ou `巻`, e as listas usam linhas com `>` e itens separados por `·`.
  - Os números perdem o ponto de milhar.
  - Tabela de clãs para a faixa: Uchiha e Senju Alto; Uzumaki e Hoshigaki Colossal; Sarutobi, Shimura e Namikaze Elevado; Aburame, Lee e Mitashi Reduzido; o resto Comum.
- [ ] **Step 4: Run — Expected: PASS**
- [ ] **Step 5: Commit** `feat(ficha): importar a ficha do Discord`

### Task 4: Escrever a ficha no modelo do Discord

**Files:**
- Create: `src/ficha/discord.ts`
- Test: `tests/discord.test.ts`

**Interfaces:**
- Consumes: `Ficha` (Task 1), `parseFichaDiscord` (Task 3)
- Produces: `toDiscord(f: Ficha): string`

- [ ] **Step 1: Write the failing tests:**
  - A primeira linha é exatamente `# 🍥 𝑺𝒆𝒏𝒅𝒂 𝑺𝒉𝒊𝒏𝒐𝒃𝒊 ── 𝗙𝗶𝗰𝗵𝗮 𝗱𝗲 𝗣𝗲𝗿𝘀𝗼𝗻𝗮𝗴𝗲𝗺 🍥`.
  - Ida e volta: aplicar `parseFichaDiscord(toDiscord(itachi))` mantém `nome`, `nivel`, `pv`, `ch`, `at`, `db`, `nat`, `masters` e os nomes das técnicas.
  - Acentos continuam legíveis: `'Clã'` sai como `𝖢𝗅ã`.
- [ ] **Step 2: Run — Expected: FAIL**
- [ ] **Step 3: Implement**, portando `toDiscord` do protótipo.
  - Sans-serif matemático: A-Z em U+1D5A0, a-z em U+1D5BA.
  - Negrito: A-Z em U+1D5D4, a-z em U+1D5EE e dígitos em U+1D7EC.
  - Itálico negrito: A-Z em U+1D468, a-z em U+1D482.
  - O resto dos caracteres fica igual.
- [ ] **Step 4: Run — Expected: PASS**
- [ ] **Step 5: Commit** `feat(ficha): copiar a ficha no modelo do Discord`

### Task 5: Banco de fichas

**Files:**
- Create: `supabase/migrations/0002_fichas.sql`, `supabase/tests/rls_fichas.sql`
- Modify: `scripts/test-db.sh` (roda também `rls_fichas.sql`)

**Interfaces:**
- Produces:
  - Tabela `fichas(id uuid pk default gen_random_uuid(), owner uuid null references auth.users on delete set null, is_npc boolean not null default false, token_id text null, data jsonb not null, updated_at timestamptz not null default now())`.
  - Função `apply_vital(p_id uuid, p_kind text, p_delta int, p_use_rd boolean) returns jsonb`. Ela devolve `{atual, max, aplicado}`, recusa `p_kind` fora de `pv`/`ch` e trava a linha com `select … for update`.
  - Realtime ligado na tabela (`alter publication supabase_realtime add table public.fichas`, dentro de um `do` que ignora a publicação ausente no teste local).

- [ ] **Step 1: Write `rls_fichas.sql`**, no mesmo estilo do `rls.sql`, com três contas (mestre, jogador A e jogador B), sempre com `rollback` no fim. Asserções:
  - A cria a própria ficha com `owner = A` e `is_npc = false`.
  - A não cria ficha com `owner = B` nem com `is_npc = true`.
  - B lê a ficha de A, mas não altera `data` nem chama `apply_vital` nela.
  - A não lê ficha de NPC criada pelo mestre: `count = 0`.
  - O mestre lê e altera tudo.
  - Jogador não muda `owner` nem `is_npc` da própria ficha.
  - `apply_vital` com PV 100/100 e RD 20: dano de −50 com RD dá 70; −50 sem RD dá 50.
  - `apply_vital` com +1000 limita no máximo; com −5000, limita em 0.
  - Dois `apply_vital` de −10 em sequência dão −20 no total.
- [ ] **Step 2: Run `npm run test:db` — Expected: FAIL (tabela não existe)**
- [ ] **Step 3: Write `0002_fichas.sql`.**
  - **select:** `is_gm() or (not is_npc and auth.uid() is not null)`.
  - **insert:** `is_gm() or (owner = auth.uid() and not is_npc)`.
  - **update:** `is_gm() or owner = auth.uid()`, com `grant update (data, token_id)` para `authenticated`. Mudar `owner` e `is_npc` só pela função `set_ficha_owner` do mestre: `security definer` que checa `is_gm()`.
  - **delete:** só `is_gm()`.
  - **apply_vital:** `security definer`. Confere se quem chama pode editar a ficha (dono ou mestre). Lê `data->'pv'` (ou `ch`) e `data->>'rd'`, aplica, grava com `jsonb_set` e `updated_at = now()`.
- [ ] **Step 4: Run `npm run test:db` — Expected: `RLS OK` nos dois arquivos**
- [ ] **Step 5: [Executor no navegador do mestre]** rodar `0002_fichas.sql` e `rls_fichas.sql` no SQL Editor do Supabase. Expected: `RLS OK` e o banco sem linhas de teste.
- [ ] **Step 6: Commit** `feat(db): tabela de fichas, RLS e apply_vital`

### Task 6: Leitura e gravação no Supabase

**Files:**
- Create: `src/ficha/store.ts`
- Test: `tests/store.test.ts`

**Interfaces:**
- Consumes: tabela `fichas` e `apply_vital` (Task 5)
- Produces:
  - `type Row = { id: string; owner: string | null; is_npc: boolean; token_id: string | null; data: Ficha }`
  - `createStore(db: DbLike)`, que devolve `{ list(): Promise<Row[]>; save(row: Omit<Row,'id'> & {id?: string}): Promise<Row>; vital(id: string, kind: 'pv'|'ch', delta: number, useRd: boolean): Promise<{atual: number; max: number; aplicado: number}>; subscribe(onChange: (r: Row) => void): () => void }`
  - `DbLike` é o recorte mínimo de `SupabaseClient` que o store usa: `from`, `rpc` e `channel`. O cliente real entra em `main.ts`.

- [ ] **Step 1: Write the failing tests** com um `DbLike` falso que registra as chamadas:
  - `save` sem `id` chama `insert`. Com `id`, chama `update` só com `data` e `token_id`.
  - `vital` chama `rpc('apply_vital', {p_id, p_kind, p_delta, p_use_rd})`.
  - Um erro do banco vira exceção com a mensagem dele.
  - `subscribe` assina `postgres_changes` em `public.fichas`, e a função devolvida cancela a assinatura.
- [ ] **Step 2: Run — Expected: FAIL**
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run — Expected: PASS**
- [ ] **Step 5: Commit** `feat(ficha): store no Supabase com tempo real`

### Task 7: Painel da ficha

**Files:**
- Create: `src/ficha/view.ts`, `src/ui/esc.ts`
- Modify: `src/main.ts` (painel `fichas`), `src/ui/theme.css`
- Test: `tests/view.test.ts`

**Interfaces:**
- Consumes: `maxes` e `parseDelta` (Task 1); `toDiscord` (Task 4); `createStore` (Task 6)
- Produces:
  - `esc(s: unknown): string`
  - `sheetHtml(f: Ficha, opts: { aba: 'c'|'j'|'s'|'h'|'p'; podeEditar: boolean; avisoMax: { pv?: number; ch?: number } }): string`, pura e testável
  - `mountFichas(el: HTMLElement, ctx: { role: 'gm'|'player'; userId: string; store })`, para a lista de fichas e a ficha aberta

- [ ] **Step 1: Write the failing tests** de `sheetHtml`:
  - Um nome `<img src=x onerror=alert(1)>` aparece escapado e nenhum `<img` sai no HTML.
  - Com `podeEditar: false`, não há `<input` nem botão "Aplicar".
  - As abas aparecem na ordem Combate, Jutsus, Shinobi, História, Hip-Pouch.
  - `avisoMax.pv = 1100` mostra "Fórmula dá 1.100".
  - A aba `c` mostra `Deslocamento` com `8 q · 12 m`.
- [ ] **Step 2: Run — Expected: FAIL**
- [ ] **Step 3: Implement.** O visual e as abas seguem o protótipo aprovado (`/home/claude/vtt/template.html`, `renderSheet`).
  - Texto livre vai em `textarea`, e números em `input type=number`.
  - "Aplicar" chama `store.vital`, e a tela se atualiza pelo `subscribe`.
  - A lista do painel mostra: as fichas do próprio jogador e as dos outros jogadores (só leitura) para quem é jogador; tudo, com NPCs marcados, para o mestre.
  - "Copiar para o Discord" usa `navigator.clipboard.writeText` e, se falhar, mostra o texto selecionado num `textarea`.
- [ ] **Step 4: Run — Expected: PASS. `EXTERNAL=1 npm run build` gera o `dist/`**
- [ ] **Step 5: Commit** `feat(ficha): painel com as cinco abas`

### Task 8: Importar com conferência

**Files:**
- Create: `src/ficha/import-view.ts`
- Test: `tests/import.test.ts`

**Interfaces:**
- Consumes: `parseFichaDiscord` (Task 3); `loadTecnicas` (Task 2); `store.save` (Task 6)
- Produces:
  - `resolveTec(f: Ficha, nomeOriginal: string, escolha: string | '__ignorar'): Ficha`, pura
  - `mountImport(el, ctx)`

- [ ] **Step 1: Write the failing tests:**
  - `resolveTec` com uma candidata grava `m`.
  - Com `'__ignorar'`, tira a técnica da lista.
  - Um nome que não está na ficha não muda nada.
- [ ] **Step 2: Run — Expected: FAIL**
- [ ] **Step 3: Implement.** O fluxo é: colar → Importar → conferência (técnicas não achadas em laranja, com `select` de candidatas) → Salvar.
  - O dono é o usuário logado. Se for o mestre, uma caixa "é NPC" grava `is_npc`.
  - Texto vazio ou sem o campo "Nome" mostra "Não achei o campo Nome. Cole a ficha inteira do Discord." e não importa.
- [ ] **Step 4: Run — Expected: PASS**
- [ ] **Step 5: Commit** `feat(ficha): importar com conferência das técnicas`

### Task 9: Token ligado à ficha e barra de PV

**Files:**
- Create: `src/ficha/token.ts`
- Modify: `src/main.ts`
- Test: `tests/token.test.ts`

**Interfaces:**
- Consumes: `store.list`, `store.save` e `store.subscribe` (Task 6)
- Produces:
  - `barGeometry(pv: [number, number], tokenWidth: number): { width: number; fill: number; color: string }`, pura
  - `mountTokenLink(ctx)`: registra o menu de contexto "Ligar à ficha", só para o mestre, e desenha as barras como itens **locais** (`OBR.scene.local`), atualizando quando a ficha muda

- [ ] **Step 1: Write the failing tests:**
  - `barGeometry([500, 1000], 100)` dá `fill === 50`.
  - `[0, 1000]` dá `fill === 0`.
  - `[1200, 1000]` dá `fill === 100`.
  - `[10, 0]` dá `fill === 0`, sem dividir por zero.
  - A cor é `#b9411f`.
- [ ] **Step 2: Run — Expected: FAIL**
- [ ] **Step 3: Implement.**
  - O vínculo fica em `fichas.token_id`, no Supabase, e nunca em metadata do item.
  - Cada navegador desenha só as barras das fichas que consegue ler, então jogador não vê barra de NPC.
- [ ] **Step 4: Run — Expected: PASS**
- [ ] **Step 5: [Executor no navegador do mestre]** publicar, ligar o token do Itachi à ficha importada e aplicar `-300`. Expected: a barra encolhe em menos de 2 s.
- [ ] **Step 6: Commit** `feat(ficha): token ligado à ficha e barra de PV`
