# Mesa Senda · Fase 3: dados, rolagem automática, roleta e anotações · Design curto

Complementa o [design da extensão](https://claude.ai/artifact/CZF4AUggEaQtzDyefzxNRE), seção "Dados, roleta, anotações". Aprovado com o mestre em 27/11/2026.

## Intenção

O combate não deve precisar de dado físico nem de bot do Discord. Rolagens, a roleta e as notas do mestre ficam na extensão. Nada do que for segredo do mestre pode chegar ao navegador dos jogadores.

## O que foi decidido com o mestre

- **Dados:**
  - Botões de d2, d4, d6, d8, d10, d12, d20 e d100, mais um campo de expressão livre (`2d6 + 4`, `1d20 + 3 - 1d4`).
  - Vantagem e Desvantagem: dois d20, fica com o maior ou com o menor (Livro de Regras, cap. 2).
  - 20 natural e 1 natural no d20 aparecem em destaque.
- **Quem sorteia é o banco.** A página manda a expressão já validada e o Supabase rola. Assim ninguém trapaceia mexendo no código, e a rolagem secreta nunca passa pelo navegador de quem não pode ver.
- **Modos de rolagem:**
  - **Pública:** todos veem.
  - **Só para o mestre:** quem rolou e o mestre veem o resultado; os outros veem "fulano rolou em segredo".
  - As rolagens do mestre saem "só para o mestre" por padrão.
  - O mestre pode revelar uma rolagem secreta depois.
- **Histórico ao vivo:**
  - Cada linha mostra nome, rótulo, expressão, os dados que saíram e o total.
  - Quando o painel está fechado, chega um aviso curto do Owlbear.
  - O mestre pode limpar o histórico.
- **Rolagem automática:**
  - Usa a ficha do jogador (ou a ficha aberta, no caso do mestre).
  - Lista Iniciativa, Esquiva, Bloqueio, os 6 testes de atributo e os TRs de AGI, CON e ESP (com BR).
  - Tem Vantagem, Desvantagem e um modificador extra.
  - Clicar num atributo na aba Combate da ficha também rola.
- **Roleta:**
  - O mestre escreve de 2 a 12 itens e gira; todos veem a mesma roleta girar e cair no mesmo item.
  - Os itens ficam salvos na sala.
  - Por padrão só o mestre gira, mas ele pode liberar jogador por jogador.
- **Anotações:**
  - Notas do mestre, guardadas no Supabase e invisíveis para os jogadores.
  - Cada nota tem "mostrar aos jogadores".
- **Fora desta fase:** "ver PV dos inimigos" e as demais permissões. Elas ficam para a fase 4, junto com as peças de mapa.

## Abordagens consideradas

| Abordagem | A favor | Contra | Decisão |
| --- | --- | --- | --- |
| Rolar no banco (função do Supabase) e espalhar por Realtime | Ninguém falsifica; segredo protegido por RLS | Uma ida ao banco por rolagem (~100–300 ms) | **Escolhida** |
| Rolar no navegador e mandar por broadcast do Owlbear | Instantâneo | Segredo chegaria a todos; jogador poderia forjar resultado | Descartada |
| Rolar no navegador e gravar no banco | Simples | Jogador poderia gravar qualquer resultado | Descartada |

**A roleta usa o broadcast do Owlbear.** Ela não tem segredo, e a animação precisa sair igual para todos ao mesmo tempo. O item sorteado vai junto da mensagem. Quem recebe confere se quem girou é o mestre ou um jogador liberado.

## O que fica a critério de quem constrói

- O formato das tabelas, desde que o resultado de uma rolagem secreta fique numa tabela que só o mestre e o autor leem.
- O visual da roleta e do histórico, dentro do protótipo aprovado.
- O limite do histórico guardado (sugestão: as últimas 200 rolagens).
