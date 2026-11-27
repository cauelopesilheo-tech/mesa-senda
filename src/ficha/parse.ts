import { emptyFicha, DATABOOK, type Faixa, type Ficha } from './types';
import { matchTec, type Tec } from './tecnicas';

const FAIXA_CLA: Record<string, Faixa> = {
  uchiha: 'Alto', senju: 'Alto', uzumaki: 'Colossal', hoshigaki: 'Colossal',
  sarutobi: 'Elevado', shimura: 'Elevado', namikaze: 'Elevado',
  aburame: 'Reduzido', lee: 'Reduzido', mitashi: 'Reduzido',
};
const semAcento = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const num = (s: string | undefined) => { const m = String(s ?? '').replace(/\./g, '').match(/-?\d+/); return m ? Number(m[0]) : 0; };
const limpa = (s: string) => (s.trim() === '—' ? '' : s.trim());

/** Lê a ficha no modelo do Discord do Senda. Campos ausentes ficam com o valor da ficha vazia. */
export function parseFichaDiscord(raw: string, lista: Tec[]): Ficha {
  const t = (raw || '').normalize('NFKC');
  const L = t.split(/\r?\n/);
  const f = emptyFicha();

  const campo = (rotulo: string): string | null => {
    const m = t.match(new RegExp('^[^\\n]*?' + rotulo + '[^:\\n]*:[ \\t]*(.*)$', 'm'));
    return m ? m[1].trim() : null;
  };
  const par = (v: string | null) => (v ?? '').split('/').map(x => x.trim());
  const secao = (nome: string) => {
    const i = L.findIndex(l => l.includes(nome) && /[🌀巻]/.test(l));
    if (i < 0) return '';
    const out: string[] = [];
    for (let j = i + 1; j < L.length; j++) {
      const l = L[j].trim();
      if (l.startsWith('**') || l.startsWith('#') || l.includes('━')) break;
      if (l.startsWith('>')) { const v = l.replace(/^>\s?/, '').trim(); if (v && v !== '—') out.push(v); }
    }
    return out.join('\n');
  };
  const texto = (nome: string) => {
    const i = L.findIndex(l => l.trim().startsWith(nome));
    if (i < 0) return '';
    const out: string[] = [];
    for (let j = i + 1; j < L.length; j++) {
      const l = L[j].trim();
      if (!l.startsWith('-#')) break;
      const v = l.slice(2).trim();
      if (v) out.push(v);
    }
    return out.join('\n');
  };

  const nome = campo('Nome');
  if (nome !== null) f.nome = limpa(nome);
  const cla = campo('Clã \\/ Linhagem'); if (cla !== null) f.cla = limpa(cla);
  const vila = campo('Vila \\/ Patente'); if (vila !== null) f.vila = limpa(vila);
  const idade = campo('Idade \\/ Gênero'); if (idade !== null) f.idade = limpa(idade);
  const alt = campo('Altura \\/ Peso'); if (alt !== null) f.altura = limpa(alt);
  const nr = par(campo('Nível \\/ Rank'));
  f.nivel = Math.max(1, num(nr[0]));
  f.rank = limpa(nr[1] ?? '');
  f.br = num(campo('BR \\(') ?? '');
  const ideal = campo('Ideal Herdado'); if (ideal !== null) f.ideal = limpa(ideal);
  const ins = (campo('Inspiração') ?? '').match(/(\d+)\s*\/\s*(\d+)/);
  if (ins) f.insp = [Number(ins[1]), Number(ins[2])];

  const vital = (rotulo: string): [number, number] => { const [a, b] = par(campo(rotulo)); const x = num(a); return [x, b ? num(b) : x]; };
  if (campo('PV \\(') !== null) f.pv = vital('PV \\(');
  if (campo('— Chakra') !== null) f.ch = vital('— Chakra');
  f.rd = num(campo('RD \\(') ?? '');
  f.pt = num(campo('PT \\(') ?? '');

  for (const a of ['FOR', 'AGI', 'CON', 'INT', 'PER', 'ESP'] as const) {
    const m = t.match(new RegExp('\\(' + a + '\\)\\s*:\\s*([^\\n]*)'));
    if (m) f.at[a] = num(m[1]);
  }
  for (const d of DATABOOK) {
    const v = campo(esc(d)); if (v !== null) f.db[d] = num(v.split('/')[0]);
  }
  const prim = campo('Primária');
  if (prim !== null) {
    f.nat[0] = limpa(prim.replace(/\(.*$/, ''));
    const ma = prim.match(/Maestria Elemental\s*([^/)]*)\//);
    f.maest = ma ? num(ma[1]) : 0;
  }
  const sec = campo('Secundária'); if (sec !== null) f.nat[1] = limpa(sec);
  const ter = campo('Terciária'); if (ter !== null) f.nat[2] = limpa(ter);
  const chaveCla = semAcento(f.cla.split(/[\/\s]/)[0] || '');
  if (FAIXA_CLA[chaveCla]) f.faixa = FAIXA_CLA[chaveCla];

  f.talentos = secao('Talentos');
  f.kekkei = secao('Kekkei Genkai');
  f.ninpo = secao('Ninpō');
  f.estilos = secao('Estilos de Combate');
  f.invoc = secao('Invocações');
  f.biju = secao('Bijū');
  f.armas = secao('Armas & Equipamentos');
  f.ryo = num(secao('Ryō'));

  f.masters = secao('Jutsus Masterizados').replace(/^\d+\s*\/\s*\d+\s*·\s*/, '')
    .split(/·|\n/).map(x => x.trim()).filter(Boolean).map(x => {
      const m = x.match(/^(.*?)\s*\(([^)]+)\)$/);
      return { n: (m ? m[1] : x).trim(), tipo: m ? m[2].trim() : '' };
    });
  f.tecs = secao('Técnicas Aprendidas').split('\n').flatMap(l => l.split('·')).map(x => x.trim())
    .filter(x => x && x !== '—').map(n => {
      const r = matchTec(n, lista);
      return r.ok ? { n, m: r.tec[0], c: [] } : { n, m: null, c: r.candidatas };
    });

  f.txt = {
    nindo: texto('Nindō'), hist: texto('História'), pers: texto('Personalidade'),
    lig: texto('Ligações'), comp: texto('Complicações'), cur: texto('Curiosidades'),
  };
  f.missoes = (['D', 'C', 'B', 'A', 'S'] as const).map(r => {
    const m = t.match(new RegExp('Rank ' + r + '\\s*:\\s*\\[\\s*(\\d+)'));
    return m ? Number(m[1]) : 0;
  }) as Ficha['missoes'];

  let noPouch = false;
  for (const l of L) {
    if (/Hip-Pouch/i.test(l)) noPouch = true;
    if (!noPouch) continue;
    const m = l.match(/^\S+\s+(.+?)\s*:\s*\[\s*([\d.]+)\s*(?:m|usos)?\s*(?:\/\s*([\d.]+))?/);
    if (m && !/Ryō atual/.test(m[1])) f.pouch.push([m[1].trim(), num(m[2]), m[3] ? num(m[3]) : num(m[2])]);
  }
  return f;
}
