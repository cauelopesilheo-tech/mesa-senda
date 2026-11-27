// Painel Diagnóstico: só existe na fase 1, para os testes de vazamento.
import { OBR } from '../obr';
import { supabase } from '../supabase';
import { hiddenItemsSeen } from './leak';

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export function renderDiag(el: HTMLElement, role: 'gm' | 'player'): void {
  el.innerHTML = `<h2>Diagnóstico</h2>
    <p class="mu">Você está como <b>${role === 'gm' ? 'mestre' : 'jogador'}</b>. Rode como jogador, com um token oculto na cena.</p>
    <button class="btn" id="d-items" style="width:100%">Itens ocultos que eu recebo</button>
    <button class="btn" id="d-read" style="width:100%;margin-top:6px">Ler segredos</button>
    ${role === 'gm' ? '<button class="btn pr" id="d-write" style="width:100%;margin-top:6px">Gravar segredo</button>' : ''}
    <div id="d-out" class="card" style="margin-top:10px" role="status">—</div>`;
  const out = el.querySelector<HTMLElement>('#d-out')!;
  el.querySelector<HTMLButtonElement>('#d-items')!.onclick = async () => {
    const seen = hiddenItemsSeen(await OBR.scene.items.getItems());
    out.innerHTML = seen.length
      ? `<b>${seen.length}</b> item(ns) oculto(s) chegaram a este navegador: ${esc(seen.join(', '))}`
      : 'Nenhum item oculto chegou a este navegador.';
  };
  el.querySelector<HTMLButtonElement>('#d-read')!.onclick = async () => {
    const { data, error } = await supabase.from('secret_probe').select('id');
    out.textContent = error ? 'Erro ao ler: ' + error.message : `Segredos lidos: ${data.length}`;
  };
  const w = el.querySelector<HTMLButtonElement>('#d-write');
  if (w) w.onclick = async () => {
    const { error } = await supabase.from('secret_probe').insert({ body: 'Haku fica escondido até o segundo turno' });
    out.textContent = error ? 'Erro ao gravar: ' + error.message : 'Segredo gravado.';
  };
}
