import { Lead } from './types';
import { termoDoNicho } from './demanda-busca';

const REMETENTE = 'Douglas';
const AGENCIA = 'Eixo Digital';

export type EtapaPlaybookId =
  | 'abordagem'
  | 'diagnostico_link'
  | 'proposta_valor'
  | 'reativacao_1'
  | 'reativacao_2'
  | 'reativacao_3'
  | 'objecao_financeira'
  | 'link_cadastro';

export interface EtapaPlaybookInfo {
  id: EtapaPlaybookId;
  curto: string;
  titulo: string;
  descricao: string;
  corBadge: string;
  tagHistorico: string;
}

export const ETAPAS_PLAYBOOK: EtapaPlaybookInfo[] = [
  {
    id: 'abordagem',
    curto: '1. Abordagem',
    titulo: '1. Abordagem Inicial',
    descricao: 'Primeiro contato oferecendo o raio-X gratuito no Google.',
    corBadge: 'bg-purple-950/80 text-purple-300 border-purple-700/60',
    tagHistorico: '[ETAPA: Abordagem Inicial]',
  },
  {
    id: 'diagnostico_link',
    curto: '2. Link Diagnóstico',
    titulo: '2. Entrega do Link do Diagnóstico',
    descricao: 'Envia o link oficial do laudo técnico da empresa.',
    corBadge: 'bg-sky-950/80 text-sky-300 border-sky-700/60',
    tagHistorico: '[ETAPA: Diagnóstico Enviado]',
  },
  {
    id: 'proposta_valor',
    curto: '3. Proposta R$697',
    titulo: '3. Explicação + Valor (R$697/mês)',
    descricao: 'Mensagem logo após o link explicando escopo, mensalidade e entrada de R$350.',
    corBadge: 'bg-emerald-950/80 text-emerald-300 border-emerald-700/60',
    tagHistorico: '[ETAPA: Proposta R$697 Enviada]',
  },
  {
    id: 'reativacao_1',
    curto: '🔄 Reativação 1 (24h)',
    titulo: '4. Reativação 1 — Conseguiu ver o diagnóstico?',
    descricao: 'Para quem recebeu o link/valor ontem e parou de responder.',
    corBadge: 'bg-amber-950/80 text-amber-300 border-amber-700/60',
    tagHistorico: '[ETAPA: Reativação 1]',
  },
  {
    id: 'reativacao_2',
    curto: '🔥 Reativação 2 (Concorrência)',
    titulo: '5. Reativação 2 — Concorrentes pegando os chamados',
    descricao: 'Toca na ferida mostrando que 1 ou 2 consertos já pagam o projeto.',
    corBadge: 'bg-orange-950/80 text-orange-300 border-orange-700/60',
    tagHistorico: '[ETAPA: Reativação 2]',
  },
  {
    id: 'reativacao_3',
    curto: '⏳ Reativação 3 (Última Chamada)',
    titulo: '6. Reativação 3 — Liberação da Vaga na Cidade',
    descricao: 'Gatilho de escassez antes de encerrar ou passar a vaga para concorrente.',
    corBadge: 'bg-rose-950/80 text-rose-300 border-rose-700/60',
    tagHistorico: '[ETAPA: Reativação 3]',
  },
  {
    id: 'objecao_financeira',
    curto: '🛡️ Sem Dinheiro / Caro',
    titulo: '7. Quebra de Objeção — "Estou sem dinheiro agora"',
    descricao: 'Mostra a matemática do conserto e facilita o agendamento da entrada de R$350.',
    corBadge: 'bg-yellow-950/80 text-yellow-300 border-yellow-700/60',
    tagHistorico: '[ETAPA: Objeção Financeira]',
  },
  {
    id: 'link_cadastro',
    curto: '🚀 Link de Cadastro',
    titulo: '8. Fechamento — Link da Plataforma Oficial',
    descricao: 'Envia o link oficial de cadastro para iniciar a implantação.',
    corBadge: 'bg-cyan-950/80 text-cyan-300 border-cyan-700/60',
    tagHistorico: '[ETAPA: Link de Cadastro Enviado]',
  },
];

/**
 * "Valinhos/SP" vira "Valinhos": a sigla do estado soa formal demais numa
 * conversa de WhatsApp com um negócio da própria cidade.
 */
function nomeCidade(lead: Partial<Lead>, cidadeParam?: string): string {
  return (lead.cidade || cidadeParam || lead.buscas?.cidade || '')
    .split('/')[0]
    .trim();
}

/**
 * Primeira mensagem de abordagem, enviada a frio ou no primeiro contato no WhatsApp.
 */
export function gerarMensagemPadrao(lead: Partial<Lead>, nichoParam?: string, cidadeParam?: string): string {
  const nomeEmpresa = lead.nome || 'sua empresa';
  const nicho = termoDoNicho(lead.nicho || nichoParam || lead.buscas?.nicho) ?? '';
  const cidade = nomeCidade(lead, cidadeParam);
  const posicao = lead.posicao_maps;
  const nota = typeof lead.gmb_nota === 'number' ? lead.gmb_nota : null;

  const abertura = `Olá, tudo bem? Aqui é o ${REMETENTE}, da ${AGENCIA}.`;

  const levantamento = nicho && cidade
    ? `Estava vendo as empresas de ${nicho} em ${cidade} no Google Maps`
    : cidade
      ? `Estava vendo as empresas do seu segmento em ${cidade} no Google Maps`
      : 'Estava vendo as empresas do seu segmento no Google Maps';

  const comNota = nota !== null ? `, com nota ${nota.toFixed(1)}` : '';

  let observacao: string;
  let convite: string;

  if (posicao === 1) {
    observacao = `${levantamento} e a ${nomeEmpresa} aparece em 1º lugar${comNota} — parabéns, é a posição que recebe a maior parte dos contatos.`;
    convite = 'Montei um comparativo gratuito com quem vem logo atrás, mostrando onde eles estão mais fortes que vocês hoje. Posso te mandar o link aqui?';
  } else if (posicao && posicao <= 3) {
    const quemEstaNaFrente = posicao === 2 ? 'a que está à frente' : 'as duas que estão à frente';
    observacao = `${levantamento} e a ${nomeEmpresa} aparece na ${posicao}ª posição${comNota} — bem posicionada, dentro do bloco que recebe a maior parte dos contatos.`;
    convite = `Montei um comparativo gratuito com ${quemEstaNaFrente} mostrando o que separa vocês do primeiro lugar. Posso te mandar o link aqui?`;
  } else if (posicao) {
    observacao = nota !== null && nota >= 4
      ? `${levantamento} e a ${nomeEmpresa} me chamou atenção: nota ${nota.toFixed(1)}, bem avaliada pelos clientes, mas aparecendo na ${posicao}ª posição — enquanto as três primeiras colocadas ficam com a maior parte dos contatos.`
      : `${levantamento} e vi que a ${nomeEmpresa} aparece na ${posicao}ª posição — enquanto as três primeiras colocadas ficam com a maior parte dos contatos.`;
    convite = 'Montei um comparativo gratuito com as primeiras colocadas mostrando o que está fazendo essa diferença. Posso te mandar o link aqui?';
  } else {
    observacao = `${levantamento} e a ${nomeEmpresa} apareceu no levantamento.`;
    convite = 'Montei um comparativo gratuito com as primeiras colocadas da região. Posso te mandar o link aqui?';
  }

  return `${abertura}\n\n${observacao}\n\n${convite}`;
}

/**
 * Segunda mensagem: entrega o link do relatório.
 */
export function gerarMensagemDiagnostico(
  lead: Partial<Lead>,
  url: string,
  cidadeParam?: string
): string {
  const nomeEmpresa = lead.nome || 'sua empresa';
  const _cidade = nomeCidade(lead, cidadeParam);
  void _cidade;

  return [
    `Aqui está o diagnóstico da *${nomeEmpresa}*:`,
    `👉 ${url}`,
    'Dá uma olhada na sua posição e em quantos clientes você pode começar a receber por dia.',
  ].join('\n\n');
}

/**
 * Terceira mensagem: explicação da estrutura + valor R$697/mês (R$350 + R$350).
 */
export function gerarMensagemPropostaValor(): string {
  return `Acabei de te enviar o link 👆
Lá você vai encontrar o raio-X da sua assistência no Google.

O que vamos estruturar:

✅ Google Ads — criação e gestão das campanhas
✅ Google Meu Negócio — configuração e otimização
✅ Site — criação ou ajustes, se necessário
✅ Integração — conectamos tudo para facilitar a captação dos contatos
✅ Acompanhamento — análise e otimização contínua

Investimento: R$697/mês

Para começar: R$350 na entrada + R$350 após a implantação.

A verba dos anúncios é separada.

Dá uma olhada no diagnóstico e me fala o que achou.`;
}

/**
 * Gera qualquer mensagem do Playbook comercial com os dados reais do lead.
 */
export function gerarMensagemPorEtapa(
  etapa: EtapaPlaybookId,
  lead: Partial<Lead>,
  diagnosticoUrl: string,
  nichoParam?: string,
  cidadeParam?: string
): string {
  const nomeEmpresa = lead.nome || 'sua assistência';
  const cidade = nomeCidade(lead, cidadeParam) || 'sua cidade';

  switch (etapa) {
    case 'abordagem':
      return gerarMensagemPadrao(lead, nichoParam, cidadeParam);

    case 'diagnostico_link':
      return gerarMensagemDiagnostico(lead, diagnosticoUrl, cidadeParam);

    case 'proposta_valor':
      return gerarMensagemPropostaValor();

    case 'reativacao_1':
      return `Olá! Tudo bem?

Conseguiu dar uma olhada no diagnóstico da *${nomeEmpresa}* que te enviei acima?

Lá mostra exatamente como estão as buscas por conserto em *${cidade}* hoje e o que precisamos ajustar para colocar sua assistência recebendo chamados todos os dias.

Ficou alguma dúvida sobre como funciona a implantação ou sobre a forma de pagamento (R$350 na entrada + R$350 após pronto)?`;

    case 'reativacao_2':
      return `Fala pessoal da *${nomeEmpresa}*, tudo bem?

Passando rápido porque estava revisando as buscas de assistência técnica em *${cidade}* hoje.

Enquanto sua empresa não aparece nos anúncios do topo do Google, os clientes com máquina ou geladeira parada estão ligando direto para os concorrentes que já estão anunciando.

Lembrando que com apenas 1 ou 2 consertos fechados no mês você já paga todo o investimento (R$697) e o resto da demanda vira lucro no caixa.

Quer aproveitar essa semana para a gente já subir a sua estrutura?`;

    case 'reativacao_3':
      return `Olá, tudo bem? Aqui é o ${REMETENTE} da ${AGENCIA}.

Como nós limitamos o número de assistências técnicas que atendemos em *${cidade}* para não gerar concorrência interna entre nossos próprios clientes, preciso confirmar se você ainda pretende avançar com a *${nomeEmpresa}* agora ou se posso liberar a vaga da sua região para outra assistência.

Me dá só um alô por aqui para eu organizar nossa fila de implantação!`;

    case 'objecao_financeira':
      return `Te entendo perfeitamente! Sei como é a correria do caixa no dia a dia da assistência.

Justamente por isso nós não cobramos os R$697 de uma vez na largada: você começa com apenas *R$350 na entrada* e os outros *R$350 só depois que a estrutura já estiver pronta e rodando*.

Hoje, 1 único conserto de lava e seca ou geladeira que chega pelo Google já coloca de R$350 a R$600 no seu bolso e paga essa entrada logo nos primeiros dias.

Se a gente programar o seu início para a próxima semana (ou começo do mês), fica mais tranquilo para você encaixar esses R$350 iniciais?`;

    case 'link_cadastro':
      return `Show de bola! Vamos colocar a *${nomeEmpresa}* no topo das buscas em *${cidade}*.

Para reservar a vaga da sua região e nossa equipe já iniciar a montagem da sua estrutura, o primeiro passo é preencher os dados da sua assistência na nossa plataforma oficial:

👉 https://painel.eixodigitalbr.com.br/cadastro/5b9be67b88c144f889ecd98021ec19072c002f80c12f4f52aed7280190c79d1c

Assim que finalizar o preenchimento me avisa por aqui!`;
  }
}

/**
 * Identifica quais etapas do Playbook já foram enviadas para o lead olhando o histórico de notas.
 */
export function obterEtapasConcluidas(notas?: string | null, statusFunil?: string): EtapaPlaybookId[] {
  const concluidas = new Set<EtapaPlaybookId>();
  const texto = notas || '';

  if (
    texto.includes('[ETAPA: Abordagem Inicial]') ||
    texto.includes('Mensagem de Abordagem enviada') ||
    statusFunil === 'Contatado'
  ) {
    concluidas.add('abordagem');
  }

  if (
    texto.includes('[ETAPA: Diagnóstico Enviado]') ||
    texto.includes('Link do Diagnóstico') ||
    statusFunil === 'Diagnóstico Enviado' ||
    statusFunil === 'Aceitou Diagnóstico'
  ) {
    concluidas.add('diagnostico_link');
  }

  if (texto.includes('[ETAPA: Proposta R$697 Enviada]')) {
    concluidas.add('proposta_valor');
  }

  if (texto.includes('[ETAPA: Reativação 1]')) {
    concluidas.add('reativacao_1');
  }

  if (texto.includes('[ETAPA: Reativação 2]')) {
    concluidas.add('reativacao_2');
  }

  if (texto.includes('[ETAPA: Reativação 3]')) {
    concluidas.add('reativacao_3');
  }

  if (texto.includes('[ETAPA: Objeção Financeira]')) {
    concluidas.add('objecao_financeira');
  }

  if (texto.includes('[ETAPA: Link de Cadastro Enviado]') || statusFunil === 'Cliente') {
    concluidas.add('link_cadastro');
  }

  return Array.from(concluidas);
}

/**
 * Retorna a última sub-etapa registrada nas notas para exibir na listagem geral do CRM.
 */
export function obterUltimaEtapaPlaybook(lead: Partial<Lead>): EtapaPlaybookInfo | null {
  const notas = lead.notas || '';
  if (!notas) return null;

  // Como novas notas são inseridas no topo (linha mais recente primeiro),
  // procuramos qual tag aparece mais perto do início do texto (menor índice).
  let melhorEtapa: EtapaPlaybookInfo | null = null;
  let menorIndice = Infinity;

  for (const etapa of ETAPAS_PLAYBOOK) {
    const idx = notas.indexOf(etapa.tagHistorico);
    if (idx !== -1 && idx < menorIndice) {
      menorIndice = idx;
      melhorEtapa = etapa;
    }
  }

  return melhorEtapa;
}
