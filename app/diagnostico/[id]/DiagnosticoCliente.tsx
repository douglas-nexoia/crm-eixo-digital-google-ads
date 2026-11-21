'use client';

import React, { useState, useEffect } from 'react';
import {
  supabase,
  getDiagnosticoPublicoBySlugOrId,
  getTopConcorrentesDoMesmoNicho,
  solicitarDiagnosticoAvancado,
} from '@/lib/supabase-service';
import { getLocalLeads } from '@/lib/storage';
import { Lead } from '@/lib/types';
import { calcularPlanoGoogleAds } from '@/lib/demanda-busca';
import { obterCenarioUrgencia } from '@/lib/cenarios-urgencia';
import {
  AlertTriangle,
  MessageCircle,
  ArrowUpRight,
  CheckCircle2,
  Printer,
  Search,
  Star,
  Smartphone,
  Zap,
  MapPin,
} from 'lucide-react';
import { SolicitarDiagnostico } from '@/components/SolicitarDiagnostico';
import { MapaRaioAtendimento } from '@/components/MapaRaioAtendimento';

function nomeCurto(nome: string, limite = 38): string {
  const antesDoSufixo = nome.split(/\s[-–—|]\s/)[0].trim();
  const base = antesDoSufixo.length >= 3 ? antesDoSufixo : nome.trim();
  return base.length > limite ? `${base.slice(0, limite).trim()}…` : base;
}

function normalizarNichoGrupo(nicho?: string | null): string {
  const n = (nicho || '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

  if (!n) return 'outro';
  if (n.includes('ar condicionado') || n.includes('climatiz') || n.includes('split')) return 'climatizacao';
  if (n.includes('celular') || n.includes('smartphone') || n.includes('iphone')) return 'celular';
  if (
    n.includes('eletro') ||
    n.includes('refriger') ||
    n.includes('geladeira') ||
    n.includes('freezer') ||
    n.includes('lavadora') ||
    n.includes('lava') ||
    n.includes('assistencia tecnica')
  ) {
    return 'eletro';
  }
  if (n.includes('odonto') || n.includes('dentist')) return 'odonto';
  if (n.includes('mecan') || n.includes('oficina') || n.includes('autocenter')) return 'mecanica';
  if (n.includes('desentup') || n.includes('dedetiz')) return 'desentupidora';
  return n;
}

async function buscarConcorrentesDaCidade(lead: Lead): Promise<Lead[]> {
  const diretos = await getTopConcorrentesDoMesmoNicho(lead);
  if (diretos.length > 0) return diretos;

  const cidadeBruta = lead.cidade || lead.buscas?.cidade || '';
  const cidadeCurta = cidadeBruta.split('/')[0].split(' - ')[0].trim();
  if (!cidadeCurta) return [];

  const grupoAlvo = normalizarNichoGrupo(lead.nicho || lead.buscas?.nicho);

  const { data } = await supabase
    .from('diagnosticos_publicos')
    .select('*')
    .ilike('cidade', `%${cidadeCurta}%`)
    .not('posicao_maps', 'is', null)
    .neq('id', lead.id)
    .order('posicao_maps', { ascending: true })
    .limit(20);

  if (!data || data.length === 0) return [];

  const candidatos = data as Lead[];
  const mesmoGrupo =
    grupoAlvo === 'outro'
      ? candidatos
      : candidatos.filter((c) => normalizarNichoGrupo(c.nicho) === grupoAlvo);

  return mesmoGrupo.slice(0, 3);
}

interface StatusSemaforo {
  cor: 'verde' | 'amarelo' | 'vermelho';
  etiqueta: string;
  titulo: string;
  resumo: string;
}

function extrairLcpDosDetalhes(lead: Lead): number | null {
  if (typeof lead.pagespeed_lcp === 'number') return lead.pagespeed_lcp;
  const detalhes = lead.score_detalhes || [];
  for (const item of detalhes) {
    const match = item.match(/(\d+(?:[.,]\d+)?)s\s+no\s+(?:Google\s+)?PageSpeed/i);
    if (match) {
      const val = Number(match[1].replace(',', '.'));
      if (!Number.isNaN(val)) return val;
    }
  }
  return null;
}

function montarSemaforo(lead: Lead, metaAvaliacoesTop3: number | null): StatusSemaforo[] {
  // 1. Anúncio no Topo do Google
  const anuncioAtivo = Boolean(lead.anuncio_detectado);
  const itemAnuncio: StatusSemaforo = anuncioAtivo
    ? {
        cor: 'verde',
        etiqueta: 'Ligado',
        titulo: 'Anúncio no Topo',
        resumo: 'Sua empresa já aparece nos primeiros links patrocinados.',
      }
    : {
        cor: 'vermelho',
        etiqueta: 'Desligado',
        titulo: 'Anúncio no Topo',
        resumo: 'Quem procura socorro hoje clica nos concorrentes acima.',
      };

  // 2. Página Rápida para WhatsApp
  const lcp = extrairLcpDosDetalhes(lead);
  const detalheLento = (lead.score_detalhes || []).some((d) =>
    /lento|desempenho mobile baixo/i.test(d)
  );
  const temSite = Boolean(lead.site && lead.site.trim().length > 3);

  let itemPagina: StatusSemaforo;
  if (!temSite) {
    itemPagina = {
      cor: 'vermelho',
      etiqueta: 'Não tem',
      titulo: 'Página de WhatsApp',
      resumo: 'Sem página própria com botão direto para o seu WhatsApp.',
    };
  } else if (detalheLento || (lcp !== null && lcp > 3.5)) {
    itemPagina = {
      cor: 'amarelo',
      etiqueta: lcp ? `Lento (${lcp}s)` : 'Site lento',
      titulo: 'Página de WhatsApp',
      resumo: 'Demora para abrir no 4G do cliente e perde ligações.',
    };
  } else if (lead.site_https === false) {
    itemPagina = {
      cor: 'amarelo',
      etiqueta: 'Sem HTTPS',
      titulo: 'Página de WhatsApp',
      resumo: 'Site sem cadeado de segurança e sem foco no WhatsApp.',
    };
  } else {
    itemPagina = {
      cor: 'verde',
      etiqueta: lcp ? `Rápido (${lcp}s)` : 'No ar',
      titulo: 'Página de WhatsApp',
      resumo: 'Página ativa pronta para receber cliques do Google.',
    };
  }

  // 3. Ficha & Estrelas no Google Maps
  const nota = typeof lead.gmb_nota === 'number' ? lead.gmb_nota : null;
  const aval = typeof lead.gmb_avaliacoes === 'number' ? lead.gmb_avaliacoes : null;

  let itemMaps: StatusSemaforo;
  if (aval !== null && aval >= 30 && (nota ?? 0) >= 4.5) {
    itemMaps = {
      cor: 'verde',
      etiqueta: `${nota?.toFixed(1) ?? '4.5'} ★ (${aval} aval.)`,
      titulo: 'Estrelas no Maps',
      resumo: 'Boa nota e volume de avaliações para passar confiança.',
    };
  } else if (aval !== null && aval > 0) {
    const diferenca =
      metaAvaliacoesTop3 && metaAvaliacoesTop3 > aval
        ? `Faltam +${metaAvaliacoesTop3 - aval} para empatar com o Top 3.`
        : 'Pedir avaliações toda semana ajuda a fechar mais rápido.';
    itemMaps = {
      cor: 'amarelo',
      etiqueta: `${nota ? nota.toFixed(1) : '—'} ★ (${aval} aval.)`,
      titulo: 'Estrelas no Maps',
      resumo: diferenca,
    };
  } else {
    itemMaps = {
      cor: 'vermelho',
      etiqueta: 'Sem avaliações',
      titulo: 'Estrelas no Maps',
      resumo: 'Cliente novo olha as estrelas antes de chamar no WhatsApp.',
    };
  }

  return [itemAnuncio, itemPagina, itemMaps];
}

const ESTILO_COR: Record<StatusSemaforo['cor'], { borda: string; fundo: string; ponto: string }> = {
  verde: {
    borda: 'border-emerald-200',
    fundo: 'bg-emerald-50/50',
    ponto: 'bg-emerald-600',
  },
  amarelo: {
    borda: 'border-amber-200',
    fundo: 'bg-amber-50/50',
    ponto: 'bg-amber-500',
  },
  vermelho: {
    borda: 'border-rose-200',
    fundo: 'bg-rose-50/50',
    ponto: 'bg-rose-600',
  },
};

export default function DiagnosticoCliente({ slug }: { slug: string }) {
  const slugParam = slug || '';

  const isSolicitar =
    slugParam === 'solicitar' ||
    slugParam === 'novo' ||
    slugParam === 'gratis';

  const [lead, setLead] = useState<Lead | null>(null);
  const [concorrentes, setConcorrentes] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(!isSolicitar);
  const [pedido, setPedido] = useState<'idle' | 'enviando' | 'feito' | 'erro'>('idle');

  const MEU_NUMERO_WHATSAPP = '5511944530448';

  useEffect(() => {
    if (isSolicitar) {
      setLoading(false);
      return;
    }

    let ativo = true;

    async function loadData() {
      if (!slugParam) {
        if (ativo) setLoading(false);
        return;
      }

      setLoading(true);

      let found: Lead | null = await getDiagnosticoPublicoBySlugOrId(slugParam);

      if (!found) {
        const allLocal = getLocalLeads();
        found =
          allLocal.find(
            (l) =>
              l.slug === slugParam ||
              l.id === slugParam ||
              l.nome.toLowerCase().includes(slugParam.toLowerCase())
          ) || null;
      }

      if (found && ativo) {
        setLead(found);
        const listaConcorrentes = await buscarConcorrentesDaCidade(found);
        if (ativo) {
          setConcorrentes(listaConcorrentes);
        }
      }

      if (ativo) setLoading(false);
    }

    loadData();
    return () => {
      ativo = false;
    };
  }, [slugParam, isSolicitar]);

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-100 text-zinc-700 flex flex-col items-center justify-center p-6 gap-4">
        <div className="w-10 h-10 border-[3px] border-emerald-700 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm font-medium">Montando raio-X da sua região...</p>
      </div>
    );
  }

  if (isSolicitar) {
    return <SolicitarDiagnostico />;
  }

  if (!lead) {
    return (
      <div className="min-h-screen bg-zinc-100 flex flex-col items-center justify-center p-6 text-center gap-4">
        <div className="w-14 h-14 rounded-full bg-white border border-zinc-200 flex items-center justify-center text-amber-600">
          <AlertTriangle className="w-7 h-7" />
        </div>
        <div className="space-y-1 max-w-sm">
          <h2 className="text-xl font-bold text-zinc-900">Diagnóstico não localizado</h2>
          <p className="text-sm text-zinc-600">
            Verifique se a empresa está cadastrada ou se o link enviado está completo.
          </p>
        </div>
      </div>
    );
  }

  const nichoLead = lead.nicho || lead.buscas?.nicho;
  const cidadeLead = lead.cidade || lead.buscas?.cidade;
  const cidadeCurta = (cidadeLead || '').split('/')[0].split(' - ')[0].trim();
  const empresa = nomeCurto(lead.nome);
  const cenario = obterCenarioUrgencia(nichoLead, empresa);

  const planoAds = calcularPlanoGoogleAds(nichoLead, cidadeLead, {
    buscas_mensais: lead.buscas_mensais,
    cpc_medio: lead.cpc_medio,
  });
  const buscasMensais = planoAds.buscasMensais ?? 1450;
  const buscasPorDia = Math.max(1, Math.round(buscasMensais / 30));

  const termoBuscaLimpo = cenario.termoBuscaExemplo.replace(/\s+em$/i, '').trim();
  const buscaSimulada = cidadeCurta ? `${termoBuscaLimpo} em ${cidadeCurta}` : termoBuscaLimpo;

  const avaliacoesConcorrentes = concorrentes
    .map((c) => c.gmb_avaliacoes)
    .filter((v): v is number => typeof v === 'number' && v > 0);
  const mediaAvaliacoesTop3 =
    avaliacoesConcorrentes.length > 0
      ? Math.round(
          avaliacoesConcorrentes.reduce((acc, v) => acc + v, 0) / avaliacoesConcorrentes.length
        )
      : null;

  const semaforo = montarSemaforo(lead, mediaAvaliacoesTop3);

  const dataColeta = (() => {
    if (!lead.data_busca) return null;
    const data = new Date(lead.data_busca);
    return Number.isNaN(data.getTime()) ? null : data.toLocaleDateString('pt-BR');
  })();

  async function handleConversarWhatsApp() {
    if (!lead || pedido === 'enviando') return;

    setPedido('enviando');
    try {
      await solicitarDiagnosticoAvancado(lead.slug || lead.id);
    } catch {
      // Segue para o WhatsApp mesmo se o registro interno falhar
    }

    setPedido('feito');
    const msg = `Olá Douglas! Vi o raio-X da ${empresa} em ${cidadeCurta || 'minha cidade'} (${buscasMensais.toLocaleString('pt-BR')} buscas/mês). Quero colocar minha assistência no topo do Google.`;
    window.open(`https://wa.me/${MEU_NUMERO_WHATSAPP}?text=${encodeURIComponent(msg)}`, '_blank');
  }

  return (
    <div className="min-h-screen bg-zinc-100 text-zinc-800 antialiased font-inter">
      <style>{`
        @media print {
          .nao-imprimir { display: none !important; }
          body { background: #fff !important; }
          .folha { box-shadow: none !important; margin: 0 !important; max-width: none !important; }
          section { break-inside: avoid; }
        }
      `}</style>

      <div className="folha max-w-[880px] mx-auto bg-white sm:my-8 shadow-sm sm:rounded-2xl overflow-hidden">
        {/* ── Cabeçalho Rápido ─────────────────────────────────────────── */}
        <header className="px-5 sm:px-8 pt-6 pb-5 border-b border-zinc-200 bg-white">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-800 text-white flex items-center justify-center font-black text-sm shrink-0">
                E
              </div>
              <div>
                <span className="text-sm font-bold text-zinc-900 block leading-tight">Eixo Digital</span>
                <span className="text-xs text-zinc-500 block leading-tight">Raio-X de Clientes no Google</span>
              </div>
            </div>

            <button
              onClick={() => window.print()}
              className="nao-imprimir hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 hover:text-emerald-800 border border-zinc-300 hover:border-emerald-700 rounded-md px-3 py-1.5 transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir</span>
            </button>
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-zinc-900 leading-tight tracking-tight">
            {empresa}
          </h1>

          <div className="flex flex-wrap items-center gap-2 mt-2.5 text-xs font-semibold text-zinc-600">
            <span className="inline-flex items-center gap-1 bg-zinc-100 border border-zinc-200 px-2.5 py-1 rounded-full">
              <MapPin className="w-3.5 h-3.5 text-emerald-700" />
              {cidadeLead || 'Região Local'}
            </span>
            <span className="inline-flex items-center gap-1 bg-zinc-100 border border-zinc-200 px-2.5 py-1 rounded-full capitalize">
              {cenario.rotuloServico}
            </span>
            {dataColeta && (
              <span className="inline-flex items-center gap-1 bg-zinc-100 border border-zinc-200 px-2.5 py-1 rounded-full tabular-nums">
                Levantamento: {dataColeta}
              </span>
            )}
          </div>
        </header>

        <main className="px-5 sm:px-8 py-6 sm:py-8 space-y-8">
          {/* ── BLOCO 1: Placar da Demanda ("O Tamanho do Bolo") ─────────── */}
          <section>
            <div className="mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                01. Demanda na Sua Cidade
              </span>
              <h2 className="text-lg sm:text-xl font-black text-zinc-900">
                Tem gente procurando esse serviço todo dia aí perto
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 block">
                  Buscas em {cidadeCurta || 'sua cidade'}
                </span>
                <div className="text-3xl font-black text-emerald-950 mt-1 tabular-nums">
                  ~{buscasMensais.toLocaleString('pt-BR')}
                  <span className="text-sm font-bold text-emerald-800"> /mês</span>
                </div>
                <p className="text-xs text-emerald-900 font-medium mt-1">
                  Cerca de <strong>~{buscasPorDia} pessoas por dia</strong> procurando no Google
                </p>
              </div>

              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4">
                <span className="text-xs font-bold uppercase tracking-wider text-zinc-500 block">
                  Onde saem 70% dos serviços
                </span>
                <div className="text-2xl sm:text-3xl font-black text-zinc-900 mt-1">
                  Topo do Google
                </div>
                <p className="text-xs text-zinc-600 font-medium mt-1">
                  Nos <strong>2 primeiros links</strong> que já abrem o WhatsApp
                </p>
              </div>

              <div
                className={`rounded-xl border p-4 ${
                  lead.anuncio_detectado
                    ? 'border-emerald-200 bg-emerald-50/60'
                    : 'border-rose-200 bg-rose-50/70'
                }`}
              >
                <span
                  className={`text-xs font-bold uppercase tracking-wider block ${
                    lead.anuncio_detectado ? 'text-emerald-800' : 'text-rose-800'
                  }`}
                >
                  Situação da {empresa} hoje
                </span>
                <div
                  className={`text-2xl font-black mt-1 ${
                    lead.anuncio_detectado ? 'text-emerald-950' : 'text-rose-900'
                  }`}
                >
                  {lead.anuncio_detectado
                    ? '🟢 No Topo'
                    : lead.posicao_maps
                      ? `🔴 ${lead.posicao_maps}º no Mapa`
                      : '🔴 Fora do Topo'}
                </div>
                <p
                  className={`text-xs font-medium mt-1 ${
                    lead.anuncio_detectado ? 'text-emerald-900' : 'text-rose-800'
                  }`}
                >
                  {lead.anuncio_detectado
                    ? 'Anúncio ativo identificado.'
                    : 'Sem anúncio patrocinado ativo no topo hoje.'}
                </p>
              </div>
            </div>
          </section>

          {/* ── BLOCO 2: Desenho da Tela do Celular + Ranking Real ───────── */}
          <section className="bg-zinc-50 border border-zinc-200 rounded-2xl p-4 sm:p-6">
            <div className="mb-4">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                02. Na Tela do Celular do Cliente
              </span>
              <h2 className="text-lg sm:text-xl font-black text-zinc-900">
                Por que quem tem pressa chama o concorrente primeiro
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Mockup Visual do Celular */}
              <div className="lg:col-span-7 bg-zinc-900 rounded-[1.75rem] p-2.5 shadow-md max-w-md w-full mx-auto">
                <div className="bg-white rounded-[1.35rem] p-3.5 space-y-3">
                  {/* Barra de Busca do Google */}
                  <div className="flex items-center gap-2 bg-zinc-100 border border-zinc-200 rounded-full px-3.5 py-2">
                    <Search className="w-4 h-4 text-zinc-400 shrink-0" />
                    <span className="text-xs sm:text-sm font-medium text-zinc-800 truncate">
                      {buscaSimulada}
                    </span>
                  </div>

                  {/* Posição 1: Patrocinado (Quem leva o serviço) */}
                  <div className="relative rounded-xl border-2 border-emerald-600 bg-emerald-50/40 p-3">
                    <span className="absolute -top-2.5 right-3 bg-emerald-700 text-white text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                      7 de cada 10 cliques aqui
                    </span>

                    <div className="flex items-center gap-1.5 mb-1">
                      <span className="text-[11px] font-black uppercase bg-emerald-100 text-emerald-900 px-2 py-0.5 rounded">
                        Patrocinado · 1º Lugar
                      </span>
                    </div>

                    <p className="text-sm font-bold text-blue-700 leading-snug">
                      Conserto Hoje em {cidadeCurta || 'Sua Região'} | Técnico a Domicílio
                    </p>
                    <p className="text-xs text-zinc-600 mt-0.5">
                      Atendimento rápido na sua casa. Orçamento direto pelo WhatsApp.
                    </p>

                    <div className="flex items-center gap-2 mt-2.5">
                      <span className="inline-flex items-center gap-1 bg-emerald-700 text-white text-xs font-bold px-2.5 py-1 rounded-md">
                        💬 Chamar no WhatsApp
                      </span>
                      <span className="inline-flex items-center gap-1 bg-zinc-100 text-zinc-700 border border-zinc-200 text-xs font-semibold px-2.5 py-1 rounded-md">
                        📞 Ligar
                      </span>
                    </div>
                  </div>

                  {/* Bloco do Google Maps */}
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                      <span>Mapa do Google ({cidadeCurta || 'Região'})</span>
                      <span>{concorrentes.length > 0 ? 'Empresas reais' : 'Padrão Top 3'}</span>
                    </div>

                    {concorrentes.length > 0 ? (
                      <div className="space-y-1.5">
                        {concorrentes.map((conc, idx) => (
                          <div
                            key={conc.id || idx}
                            className="flex items-center justify-between gap-2 bg-white border border-zinc-200 rounded-lg px-2.5 py-1.5 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-black text-zinc-500 shrink-0">
                                #{conc.posicao_maps ?? idx + 1}
                              </span>
                              <span className="font-semibold text-zinc-800 truncate">
                                {nomeCurto(conc.nome, 28)}
                              </span>
                            </div>
                            <span className="inline-flex items-center gap-1 text-zinc-700 font-bold shrink-0">
                              <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                              {conc.gmb_nota ? conc.gmb_nota.toFixed(1) : '—'}
                              <span className="text-zinc-400 font-normal">
                                ({conc.gmb_avaliacoes ?? 0})
                              </span>
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {[
                          { pos: 1, nome: 'Líder da Região', nota: '4.9', aval: '110+' },
                          { pos: 2, nome: 'Concorrente Local', nota: '4.8', aval: '75+' },
                          { pos: 3, nome: 'Concorrente Local', nota: '4.7', aval: '50+' },
                        ].map((item) => (
                          <div
                            key={item.pos}
                            className="flex items-center justify-between bg-white border border-zinc-200 rounded-lg px-2.5 py-1.5 text-xs"
                          >
                            <span className="font-semibold text-zinc-700">
                              #{item.pos} {item.nome}
                            </span>
                            <span className="inline-flex items-center gap-1 text-zinc-600 font-bold">
                              <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                              {item.nota} ({item.aval})
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Posição atual do Prospect */}
                  <div
                    className={`rounded-xl border-2 border-dashed p-3 ${
                      lead.anuncio_detectado
                        ? 'border-emerald-400 bg-emerald-50/50'
                        : 'border-rose-300 bg-rose-50/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-black ${
                          lead.anuncio_detectado ? 'text-emerald-900' : 'text-rose-900'
                        }`}
                      >
                        {lead.anuncio_detectado ? '🟢' : '🔴'} {empresa}
                      </span>
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                          lead.anuncio_detectado
                            ? 'bg-emerald-100 text-emerald-900'
                            : 'bg-rose-100 text-rose-900'
                        }`}
                      >
                        {lead.anuncio_detectado
                          ? 'Aparece no topo'
                          : lead.posicao_maps
                            ? `${lead.posicao_maps}º no Mapa`
                            : 'Fora da 1ª tela'}
                      </span>
                    </div>
                    <p
                      className={`text-xs mt-1 ${
                        lead.anuncio_detectado ? 'text-emerald-800' : 'text-rose-800'
                      }`}
                    >
                      {lead.anuncio_detectado
                        ? 'Sua empresa aparece antes dos concorrentes na busca.'
                        : 'Quem está com pressa já chamou o concorrente lá em cima antes de rolar a tela.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Resumo Visual ao lado do Celular */}
              <div className="lg:col-span-5 space-y-3">
                <div className="bg-white border border-zinc-200 rounded-xl p-4 space-y-3">
                  <h3 className="text-sm font-black text-zinc-900 uppercase tracking-wider">
                    Em 30 segundos, o que o cliente faz:
                  </h3>

                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                      <Zap className="w-4 h-4" />
                    </div>
                    <div>
                      <strong className="text-sm text-zinc-900 block">1. Acontece o defeito</strong>
                      <span className="text-xs text-zinc-600">
                        Cliente precisa de conserto urgente hoje em {cidadeCurta || 'sua região'}.
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                      <Smartphone className="w-4 h-4" />
                    </div>
                    <div>
                      <strong className="text-sm text-zinc-900 block">2. Pesquisa no celular</strong>
                      <span className="text-xs text-zinc-600">
                        Clica nos 2 primeiros links patrocinados que aparecem na tela.
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-emerald-800 text-white flex items-center justify-center shrink-0">
                      <MessageCircle className="w-4 h-4" />
                    </div>
                    <div>
                      <strong className="text-sm text-zinc-900 block">3. Chama no WhatsApp</strong>
                      <span className="text-xs text-zinc-600">
                        Não preenche formulário: manda mensagem para o primeiro que abre rápido.
                      </span>
                    </div>
                  </div>
                </div>

                {mediaAvaliacoesTop3 !== null && (
                  <div className="bg-white border border-zinc-200 rounded-xl p-4">
                    <span className="text-xs font-bold uppercase tracking-wider text-zinc-500 block mb-1">
                      Comparativo de Avaliações
                    </span>
                    <div className="flex items-baseline justify-between text-sm">
                      <span className="text-zinc-700">Média do Top 3 na cidade:</span>
                      <strong className="text-zinc-900">{mediaAvaliacoesTop3} avaliações</strong>
                    </div>
                    <div className="flex items-baseline justify-between text-sm mt-1">
                      <span className="text-zinc-700">{empresa}:</span>
                      <strong className="text-zinc-900">
                        {typeof lead.gmb_avaliacoes === 'number'
                          ? `${lead.gmb_avaliacoes} avaliações`
                          : 'Não auditado'}
                      </strong>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* ── BLOCO 3: Semáforo de 3 Passos ────────────────────────────── */}
          <section>
            <div className="mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                03. Semáforo da Sua Assistência
              </span>
              <h2 className="text-lg sm:text-xl font-black text-zinc-900">
                Os 3 pontos para receber chamados todos os dias
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {semaforo.map((item) => {
                const estilo = ESTILO_COR[item.cor];
                return (
                  <div
                    key={item.titulo}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-2 ${estilo.borda} ${estilo.fundo}`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-0.5 rounded-full border bg-white/80 text-zinc-900 border-zinc-200">
                          <span className={`w-2 h-2 rounded-full ${estilo.ponto}`} />
                          {item.etiqueta}
                        </span>
                      </div>
                      <h3 className="text-base font-black text-zinc-900">{item.titulo}</h3>
                      <p className="text-xs text-zinc-700 leading-relaxed mt-1">{item.resumo}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* ── BLOCO 4: Mapa Compacto de Cobertura ──────────────────────── */}
          <MapaRaioAtendimento
            cidade={cidadeLead}
            nomeEmpresa={empresa}
            nicho={nichoLead}
            etiqueta="04. Área de Cobertura no Google"
          />

          {/* ── BLOCO 5: Projeção Direta & Botão WhatsApp ────────────────── */}
          <section className="nao-imprimir rounded-2xl border-2 border-emerald-700/30 bg-emerald-50/70 p-5 sm:p-7 space-y-5">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 block mb-1">
                05. Próximo Passo em 48 Horas
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-zinc-900 leading-tight">
                Quer colocar a {empresa} no topo de {cidadeCurta || 'sua região'}?
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="bg-white border border-emerald-200 rounded-lg px-3.5 py-2.5">
                <span className="text-zinc-500 block">Saldo no Google</span>
                <strong className="text-sm text-zinc-900">
                  A partir de R$ {planoAds.cenarioPiloto.diario}/dia
                </strong>
              </div>
              <div className="bg-white border border-emerald-200 rounded-lg px-3.5 py-2.5">
                <span className="text-zinc-500 block">Estimativa de Chamados</span>
                <strong className="text-sm text-emerald-900">
                  {planoAds.cenarioPiloto.contatosMesMin} a {planoAds.cenarioPiloto.contatosMesMax}{' '}
                  contatos/mês
                </strong>
              </div>
              <div className="bg-white border border-emerald-200 rounded-lg px-3.5 py-2.5">
                <span className="text-zinc-500 block">Estrutura Pronta</span>
                <strong className="text-sm text-zinc-900">Anúncio + Página em 48h</strong>
              </div>
            </div>

            {pedido === 'feito' ? (
              <div className="border border-emerald-300 bg-white rounded-xl p-4 flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                <p className="text-sm text-zinc-700">
                  Abrindo seu WhatsApp com o Douglas para alinhar os detalhes da{' '}
                  <strong>{empresa}</strong>.
                </p>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <button
                  onClick={handleConversarWhatsApp}
                  disabled={pedido === 'enviando'}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white font-extrabold px-7 py-3.5 rounded-xl transition-all text-base cursor-pointer shadow-sm"
                >
                  <MessageCircle className="w-5 h-5 shrink-0" />
                  <span>
                    {pedido === 'enviando'
                      ? 'Abrindo WhatsApp...'
                      : 'Conversar com o Douglas no WhatsApp'}
                  </span>
                </button>

                <a
                  href="/como-funciona"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-1 text-xs font-bold text-emerald-900 hover:underline px-2 py-2"
                >
                  <span>Ver como o anúncio funciona</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </section>
        </main>

        <footer className="px-5 sm:px-8 py-4 border-t border-zinc-200 text-xs text-zinc-500 flex flex-wrap items-center justify-between gap-2 bg-zinc-50">
          <span>© Eixo Digital · Captação Local para Assistências</span>
          <span>eixodigitalbr.com.br</span>
        </footer>
      </div>
    </div>
  );
}
