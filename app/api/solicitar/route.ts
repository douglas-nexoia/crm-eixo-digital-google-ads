export const runtime = 'edge';

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { calcularPlanoGoogleAds } from '@/lib/demanda-busca';

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  process.env.SUPABASE_URL ||
  'https://cqvixmdkjvlgoeqxbavf.supabase.co';

const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNxdml4bWRranZsZ29lcXhiYXZmIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4NDk5MTY1MiwiZXhwIjoyMTAwNTY3NjUyfQ.3zl51IFQqr2xKEdFR_nsp_RgAfI2BhrtTHMckSy3bA0';

const supabase = createClient(supabaseUrl, supabaseKey);

function normalizarTexto(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extrairCidadeLimpa(cidadeBruta: string): string {
  return (cidadeBruta || '').split('/')[0].split(' - ')[0].trim();
}

function grupoNicho(nicho?: string | null): string {
  const n = normalizarTexto(nicho || '');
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

interface LeadHistorico {
  id: string;
  nome: string;
  nicho: string | null;
  cidade: string | null;
  posicao_maps: number | null;
  gmb_nota: number | null;
  gmb_avaliacoes: number | null;
  gmb_verificado: boolean | null;
}

async function consultarHistoricoRegiao(nomeEmpresa: string, cidadeBruta: string, nichoFinal: string) {
  const cidadeLimpa = extrairCidadeLimpa(cidadeBruta);
  const cidadeSemAcento = normalizarTexto(cidadeLimpa);
  const nomeNorm = normalizarTexto(nomeEmpresa);
  const grupoAlvo = grupoNicho(nichoFinal);

  try {
    const filtroSeguro = cidadeLimpa.replace(/[,()%]/g, '').trim();
    const filtroSemAcento = cidadeSemAcento.replace(/[,()%]/g, '').trim();

    let query = supabase
      .from('leads')
      .select('id, nome, nicho, cidade, posicao_maps, gmb_nota, gmb_avaliacoes, gmb_verificado');

    if (filtroSemAcento && filtroSemAcento !== filtroSeguro.toLowerCase()) {
      query = query.or(`cidade.ilike.%${filtroSeguro}%,cidade.ilike.%${filtroSemAcento}%`);
    } else if (filtroSeguro) {
      query = query.ilike('cidade', `%${filtroSeguro}%`);
    }

    const { data, error } = await query.limit(80);
    if (error || !data) {
      return { empresaExistente: null as LeadHistorico | null, concorrentes: [] as LeadHistorico[] };
    }

    const registros = data as LeadHistorico[];

    const empresaExistente =
      registros.find((item) => {
        const itemNorm = normalizarTexto(item.nome || '');
        if (!itemNorm || !nomeNorm) return false;
        if (itemNorm === nomeNorm) return true;
        const menorLen = Math.min(itemNorm.length, nomeNorm.length);
        return menorLen >= 5 && (itemNorm.includes(nomeNorm) || nomeNorm.includes(itemNorm));
      }) || null;

    const concorrentes = registros
      .filter((item) => {
        if (empresaExistente && item.id === empresaExistente.id) return false;
        if (item.posicao_maps == null) return false;
        if (grupoAlvo === 'outro') return true;
        return grupoNicho(item.nicho) === grupoAlvo;
      })
      .sort((a, b) => (a.posicao_maps ?? 999) - (b.posicao_maps ?? 999))
      .slice(0, 3);

    return { empresaExistente, concorrentes };
  } catch (err) {
    console.warn('Falha ao cruzar histórico da região:', err);
    return { empresaExistente: null as LeadHistorico | null, concorrentes: [] as LeadHistorico[] };
  }
}

async function consultarPageSpeedEdge(urlBruta: string) {
  try {
    let url = urlBruta.trim();
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      url = `https://${url}`;
    }

    const apiKey =
      process.env.GOOGLE_PAGESPEED_API_KEY ||
      'AIzaSyBV3ip3kdalaj8yrnJEyCqW7QGBqr_bRGM';

    const endpoint = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(
      url
    )}&strategy=mobile&category=performance&key=${apiKey}`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 35000); // 35s para Lighthouse renderizar no Chrome Headless

    const res = await fetch(endpoint, { signal: controller.signal });
    clearTimeout(timeout);

    if (!res.ok) return null;

    const data = await res.json();
    const lh = data.lighthouseResult || {};
    const categorias = lh.categories || {};
    const audits = lh.audits || {};

    const scoreBruto = categorias.performance?.score;
    const score = scoreBruto != null ? Math.round(scoreBruto * 100) : null;

    const lcpMs = audits['largest-contentful-paint']?.numericValue;
    const lcp_segundos = lcpMs != null ? Number((lcpMs / 1000).toFixed(2)) : null;

    let status = 'Bom';
    if (lcp_segundos != null) {
      if (lcp_segundos <= 2.5 && (score ?? 0) >= 80) status = 'Excelente';
      else if (lcp_segundos <= 3.5) status = 'Bom';
      else if (lcp_segundos <= 4.5 || (score ?? 0) < 50) status = 'Moderado';
      else status = 'Crítico';
    }

    return {
      url,
      score,
      lcp_segundos,
      status,
    };
  } catch (err) {
    console.warn('PageSpeed Edge timeout or error:', err);
    return null;
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { nome, cidade, nicho, telefone, site } = body;

    if (!nome || !cidade || !telefone) {
      return NextResponse.json(
        { success: false, error: 'Nome da empresa, cidade e WhatsApp são obrigatórios.' },
        { status: 400 }
      );
    }

    const nichoFinal = nicho || 'Assistência Técnica de Eletrodomésticos';
    const telLimpo = telefone.replace(/\D/g, '');

    // 1. Gerar slug padronizado
    const normalizarSlug = (str: string) =>
      str
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');

    const slugBase = `${normalizarSlug(nome)}-${normalizarSlug(cidade)}`;
    const slug = `${slugBase}-${Date.now().toString().slice(-4)}`;

    // 2. Rodar auditoria ao vivo do PageSpeed + cruzar histórico da cidade em paralelo
    const siteBruto = site ? site.trim() : '';
    const ehHandleInstagram = siteBruto.startsWith('@');
    let siteFinal: string | null = siteBruto && !ehHandleInstagram ? siteBruto : null;

    if (siteFinal && siteFinal.length > 3) {
      if (!siteFinal.startsWith('http://') && !siteFinal.startsWith('https://')) {
        siteFinal = `https://${siteFinal}`;
      }
    }

    const [psResult, historicoRegiao] = await Promise.all([
      siteFinal ? consultarPageSpeedEdge(siteFinal) : Promise.resolve(null),
      consultarHistoricoRegiao(nome, cidade, nichoFinal),
    ]);

    const { empresaExistente, concorrentes } = historicoRegiao;
    const planoAds = calcularPlanoGoogleAds(nichoFinal, cidade);
    const buscasMensais = planoAds.buscasMensais ?? 1450;
    const buscasPorDia = Math.max(1, Math.round(buscasMensais / 30));
    const cidadeLimpa = extrairCidadeLimpa(cidade);

    const posicaoMapsReal = empresaExistente?.posicao_maps ?? null;
    const gmbNotaReal = empresaExistente?.gmb_nota ?? null;
    const gmbAvaliacoesReal = empresaExistente?.gmb_avaliacoes ?? null;
    const gmbVerificadoReal = Boolean(empresaExistente?.gmb_verificado);

    const scoreDetalhes: string[] = [];
    let resumoPageSpeed = ehHandleInstagram
      ? `Informou Instagram (${siteBruto}) — sem site próprio`
      : 'Sem site informado';
    let siteHttps = false;
    let siteResponsivo = false;

    if (siteFinal) {
      siteHttps = siteFinal.startsWith('https://');
      if (psResult) {
        siteResponsivo = true;
        resumoPageSpeed = `Score ${psResult.score}/100 | LCP: ${psResult.lcp_segundos}s (${psResult.status})`;
        if (psResult.lcp_segundos && psResult.lcp_segundos > 3.5) {
          scoreDetalhes.push(`Site lento no celular (${psResult.lcp_segundos}s no PageSpeed)`);
        } else if (psResult.score && psResult.score >= 80) {
          scoreDetalhes.push(`Site rápido no celular (Score ${psResult.score}/100)`);
        } else if (psResult.score != null && psResult.score < 70) {
          scoreDetalhes.push(`Desempenho mobile baixo (${psResult.score}/100 no PageSpeed)`);
        }
      } else {
        resumoPageSpeed = `Site cadastrado: ${siteFinal}`;
      }
      if (!siteHttps) {
        scoreDetalhes.push('Site sem certificado seguro (HTTPS)');
      }
    } else {
      scoreDetalhes.push('Sem página rápida para captar chamados no WhatsApp');
    }

    scoreDetalhes.push('Sem anúncios ativos no topo do Google na região');
    if (gmbAvaliacoesReal === null) {
      scoreDetalhes.push('Ficha do Google Maps sem avaliações auditadas');
    } else if (gmbAvaliacoesReal < 20) {
      scoreDetalhes.push(`Poucas avaliações no Google Maps (${gmbAvaliacoesReal})`);
    }

    const concorrentesTexto =
      concorrentes.length > 0
        ? concorrentes
            .map(
              (c) =>
                `#${c.posicao_maps} ${c.nome} (${c.gmb_nota ?? 'N/A'}★, ${c.gmb_avaliacoes ?? 0} aval.)`
            )
            .join(' | ')
        : 'Nenhum concorrente dessa cidade coletado ainda no CRM';

    const situacaoEmpresaTexto = empresaExistente
      ? `Encontrada no banco (#${posicaoMapsReal ?? 'S/N'} no Maps, nota ${gmbNotaReal ?? 'N/A'}, ${gmbAvaliacoesReal ?? 0} aval.)`
      : 'Empresa nova (não constava na base do Maps)';

    const notasComerciais = [
      `[RESUMO COMERCIAL — INBOUND]`,
      `• Demanda em ${cidadeLimpa}: ~${buscasMensais.toLocaleString('pt-BR')} buscas/mês (~${buscasPorDia}/dia)`,
      `• Verba Google sugerida: R$ ${planoAds.cenarioPiloto.diario}/dia (CPC médio R$ ${planoAds.cpcMedio.toFixed(2)})`,
      `• Projeção inicial: ${planoAds.cenarioPiloto.contatosMesMin} a ${planoAds.cenarioPiloto.contatosMesMax} chamados/mês no WhatsApp`,
      `• Situação no Maps: ${situacaoEmpresaTexto}`,
      `• Site / PageSpeed: ${resumoPageSpeed}`,
      `• Concorrentes no CRM (${cidadeLimpa}): ${concorrentesTexto}`,
      `• WhatsApp informado: ${telLimpo}`,
    ].join('\n');

    // 3. Criar registro na tabela buscas
    const { data: busca } = await supabase
      .from('buscas')
      .insert({
        nicho: nichoFinal,
        cidade,
        data_busca: new Date().toISOString(),
        total_encontradas: 1,
        resumo_json: {
          tipo: 'inbound_form',
          origem: 'Inbound - Formulário Instagram/Web',
          empresa_alvo: nome,
          pagespeed: psResult,
          demanda: {
            buscasMensais,
            buscasPorDia,
            diarioPiloto: planoAds.cenarioPiloto.diario,
            cpcMedio: planoAds.cpcMedio,
            contatosMesMin: planoAds.cenarioPiloto.contatosMesMin,
            contatosMesMax: planoAds.cenarioPiloto.contatosMesMax,
          },
          concorrentes_cidade: concorrentes.map((c) => ({
            nome: c.nome,
            posicao_maps: c.posicao_maps,
            gmb_nota: c.gmb_nota,
            gmb_avaliacoes: c.gmb_avaliacoes,
          })),
        },
      })
      .select('id')
      .single();

    const buscaId = busca?.id || null;

    // 4. Inserir lead no Supabase com os dados reais encontrados e resumo comercial
    const pontosCalculados = psResult?.score
      ? Math.round(psResult.score * 0.4 + 20)
      : siteFinal
        ? 50
        : 35;

    const payloadLead = {
      busca_id: buscaId,
      nicho: nichoFinal,
      cidade,
      nome,
      telefone: telLimpo,
      site: siteFinal || null,
      instagram: ehHandleInstagram ? siteBruto : null,
      gmb_nota: gmbNotaReal,
      gmb_avaliacoes: gmbAvaliacoesReal,
      gmb_verificado: gmbVerificadoReal,
      site_https: siteHttps,
      site_responsivo: siteResponsivo,
      score_pontos: pontosCalculados,
      score_nivel: !siteFinal || pontosCalculados < 50 ? 'alto' : 'medio',
      score_detalhes: scoreDetalhes,
      posicao_maps: posicaoMapsReal,
      status_funil: 'Novo',
      slug,
      notas: notasComerciais,
      created_at: new Date().toISOString(),
    };

    const { data: novoLead, error: leadErr } = await supabase
      .from('leads')
      .insert(payloadLead)
      .select('id, slug')
      .single();

    if (leadErr || !novoLead) {
      console.error('Erro ao salvar lead:', leadErr);
      return NextResponse.json(
        { success: false, error: 'Não foi possível salvar os dados do diagnóstico. Tente novamente.' },
        { status: 500 }
      );
    }

    const urlDiagnostico = `https://crm.eixodigitalbr.com.br/diagnostico/${slug}`;

    // 5. Disparar notificação em 3 balões curtos no WhatsApp via Edge Function autenticada
    try {
      const mensagensWhatsApp = [
        {
          texto: `Prontinho! Acabei de gerar o diagnóstico da *${nome}* em *${cidadeLimpa || cidade}* 👇`,
          pausaAposMs: 2000,
        },
        {
          texto: urlDiagnostico,
          pausaAposMs: 2500,
        },
        {
          texto:
            'Dá uma olhada aí com calma — lá mostra quantas pessoas procuram na sua região e o que falta ajustar. Assim que conseguir ver, me fala o que achou!',
          pausaAposMs: 0,
        },
      ];

      const { data: linkData } = await supabase.auth.admin.generateLink({
        type: 'magiclink',
        email: 'suporte.eixodigital@gmail.com',
      });

      if (linkData?.properties?.hashed_token) {
        const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNxdml4bWRranZsZ29lcXhiYXZmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ5OTE2NTIsImV4cCI6MjEwMDU2NzY1Mn0.A_8wogQgOicXzK71ju_Gqes-kXdH59IR8AVtxVAErcM';
        const publicClient = createClient(supabaseUrl, anonKey);
        const { data: sessionData } = await publicClient.auth.verifyOtp({
          token_hash: linkData.properties.hashed_token,
          type: 'magiclink',
        });

        const token = sessionData?.session?.access_token;
        if (token) {
          const authedClient = createClient(supabaseUrl, anonKey, {
            global: { headers: { Authorization: `Bearer ${token}` } },
          });

          for (const etapa of mensagensWhatsApp) {
            await authedClient.functions.invoke('whatsapp-send', {
              body: { telefone: telLimpo, mensagem: etapa.texto },
            });
            if (etapa.pausaAposMs > 0) {
              await new Promise((resolve) => setTimeout(resolve, etapa.pausaAposMs));
            }
          }
        }
      }
    } catch (e) {
      console.warn('Aviso no envio automático de WhatsApp:', e);
    }

    return NextResponse.json({
      success: true,
      slug,
      urlDiagnostico,
      leadId: novoLead?.id,
      pagespeed: psResult,
    });
  } catch (err: any) {
    console.error('Erro na API de solicitação:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Erro interno ao processar a solicitação.' },
      { status: 500 }
    );
  }
}
