import type { Ficha } from './types';

const mapa = (s: string, A: number, a: number, d?: number) => [...s].map(ch => {
  const c = ch.codePointAt(0)!;
  if (c >= 65 && c <= 90) return String.fromCodePoint(A + c - 65);
  if (c >= 97 && c <= 122) return String.fromCodePoint(a + c - 97);
  if (d && c >= 48 && c <= 57) return String.fromCodePoint(d + c - 48);
  return ch;
}).join('');
const sans = (s: string) => mapa(s, 0x1D5A0, 0x1D5BA);
const bold = (s: string) => mapa(s, 0x1D5D4, 0x1D5EE, 0x1D7EC);
const bi = (s: string) => mapa(s, 0x1D468, 0x1D482);
const milhar = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const cita = (s: string) => (s ? s.split('\n').map(x => '> ' + x).join('\n') : '> —');
const sub = (s: string) => (s ? s.split('\n').map(x => '-# ' + x).join('\n') : '-# ');
const SEP = '━━━━━━ 🍃 ━━━━━━';

/** Escreve a ficha no modelo do Discord do Senda, pronta para colar. */
export function toDiscord(f: Ficha): string {
  const L: string[] = [`# 🍥 ${bi('Senda Shinobi')} ── ${bold('Ficha de Personagem')} 🍥`, ''];
  const cab: [string, string][] = [
    ['Nome', f.nome], ['Clã / Linhagem', f.cla], ['Vila / Patente', f.vila], ['Idade / Gênero', f.idade],
    ['Altura / Peso', f.altura || '— / —'], ['Nível / Rank', `${f.nivel} / ${f.rank || '—'}`],
    ['BR (Bônus de Rank)', String(f.br)], ['Ideal Herdado', f.ideal || '—'], ['Inspiração', `[ ${f.insp[0]} / ${f.insp[1]} ]`],
  ];
  for (const [r, v] of cab) L.push(`⟨ 忍 ⟩ ${sans(r)} : ${v}`);
  L.push('', SEP, `**巻 ${bold('Status Vitais')}**`, '',
    `— ${sans('PV (Pontos de Vida)')} : ${milhar(f.pv[0])} / ${milhar(f.pv[1])}`,
    `— ${sans('Chakra')} : ${milhar(f.ch[0])} / ${milhar(f.ch[1])}`,
    `— ${sans('RD (Redução de Dano)')} : ${f.rd}`,
    `— ${sans('PT (Pontos de Treino)')} : ${f.pt}`, '', `**巻 ${bold('Atributos')}**`, '');
  const ats = [['力', 'Força', 'FOR'], ['速', 'Agilidade', 'AGI'], ['体', 'Constituição', 'CON'],
    ['知', 'Inteligência', 'INT'], ['眼', 'Percepção', 'PER'], ['心', 'Espírito', 'ESP']] as const;
  for (const [k, n, a] of ats) L.push(`${k} ${sans(`${n} (${a})`)} : ${f.at[a]}`);
  L.push('', `**巻 ${bold('Databook')}**`, '');
  const dbs = [['忍', 'Ninjutsu'], ['拳', 'Taijutsu'], ['幻', 'Genjutsu'], ['封', 'Fuinjutsu'], ['刃', 'Bukijutsu'], ['医', 'Iryō-ninjutsu']];
  for (const [k, d] of dbs) L.push(`${k} ${sans(d)} : ${f.db[d] || '—'} / 5`);
  L.push('', `**巻 ${bold('Naturezas de Chakra')}**`, '',
    `☯ ${sans('Primária')} : ${f.nat[0] || '—'} (${sans('Maestria Elemental')} ${f.maest || '—'} / 5)`,
    `☯ ${sans('Secundária')} : ${f.nat[1] || '—'}`, `☯ ${sans('Terciária')} : ${f.nat[2] || '—'}`, '', SEP);
  const textos: [string, keyof Ficha['txt']][] = [['Nindō', 'nindo'], ['História & Aspectos', 'hist'],
    ['Personalidade & Traços', 'pers'], ['Ligações', 'lig'], ['Complicações', 'comp']];
  for (const [t, k] of textos) L.push(bi(t), sub(f.txt[k]), '');
  L.push(SEP);
  const mast = f.masters.map(m => m.n + (m.tipo ? ` (${m.tipo})` : '')).join(' · ');
  const secoes: [string, string][] = [
    ['Talentos', f.talentos], ['Kekkei Genkai & Doujutsu (Nível da trilha)', f.kekkei],
    ['Ninpō (Limite: 2)', f.ninpo], ['Estilos de Combate (Limite: 2)', f.estilos],
    ['Jutsus Masterizados (Limite: BR + 1)', mast ? `${f.masters.length} / ${f.br + 1} · ${mast}` : ''],
    ['Técnicas Aprendidas', f.tecs.map(x => x.m ?? x.n).join(' · ')],
    ['Invocações (Limite: 2 contratos)', f.invoc], ['Bijū (Vínculo / Modos)', f.biju],
    ['Armas & Equipamentos', f.armas], ['Ryō', '両 ' + f.ryo],
  ];
  for (const [t, v] of secoes) L.push(`**🌀 ${bold(t)}**`, cita(v), '');
  L.push(SEP, `**巻 ${bold('Missões Concluídas')}**`, '',
    (['D', 'C', 'B', 'A', 'S'] as const).map((r, i) => `${sans('Rank')} ${bold(r)} : [ ${f.missoes[i]} ]`).join(' ・ '),
    '', SEP, bi('Curiosidades'), sub(f.txt.cur));
  return L.join('\n');
}
