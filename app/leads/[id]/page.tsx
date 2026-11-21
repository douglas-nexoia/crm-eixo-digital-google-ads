'use client';

export const runtime = 'edge';

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft, FileText, Save,
  Phone, Globe, AlertCircle, MessageSquare, Sparkles, Clock, PlusCircle, Check,
  Pencil, X, Copy, Zap, Target
} from 'lucide-react';
import { getLocalLeads, saveLocalLead } from '@/lib/storage';
import { getLeadBySlugOrIdFromSupabase, updateLeadInSupabase } from '@/lib/supabase-service';
import { enviarMensagemEvolutionAPI } from '@/lib/evolution-service';
import { gerarMensagemAbordagemIA } from '@/lib/openai-service';
import { calcularPlanoGoogleAds } from '@/lib/demanda-busca';
import {
  ETAPAS_PLAYBOOK,
  EtapaPlaybookId,
  gerarMensagemDiagnostico,
  gerarMensagemPropostaValor,
  gerarMensagemPorEtapa,
  obterEtapasConcluidas,
  obterUltimaEtapaPlaybook
} from '@/lib/mensagem-template';
import { Lead, StatusFunil } from '@/lib/types';
import { ScoreBadge } from '@/components/ScoreBadge';

export default function LeadDetalhesPage() {
  const params = useParams();
  const leadId = params.id as string;

  const [lead, setLead] = useState<Lead | null>(null);
  const [etapaAtiva, setEtapaAtiva] = useState<EtapaPlaybookId>('abordagem');
  const [mensagemText, setMensagemText] = useState<string>('');
  const [historicoNotas, setHistoricoNotas] = useState<string>('');
  const [novaNota, setNovaNota] = useState<string>('');
  const [statusFunil, setStatusFunil] = useState<StatusFunil>('Novo');
  const [saved, setSaved] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);

  // Edição do telefone
  const [editandoTelefone, setEditandoTelefone] = useState(false);
  const [telefoneInput, setTelefoneInput] = useState('');
  const [salvandoTelefone, setSalvandoTelefone] = useState(false);
  const [erroTelefone, setErroTelefone] = useState<string | null>(null);
  const [erroSalvar, setErroSalvar] = useState<string | null>(null);
  
  // Estados de IA e Disparos
  const [generatingIA, setGeneratingIA] = useState(false);
  const [sendingEvolution, setSendingEvolution] = useState(false);
  const [sendingCombo, setSendingCombo] = useState(false);
  const [evolutionFeedback, setEvolutionFeedback] = useState<{ success: boolean; msg: string; manualLink?: string } | null>(null);

  // Novos Estados Inbound
  const [anuncioDetectado, setAnuncioDetectado] = useState(false);
  const [tagGtm, setTagGtm] = useState(false);
  const [tagGoogleAds, setTagGoogleAds] = useState(false);
  const [tagGa4, setTagGa4] = useState(false);
  const [tagMetaPixel, setTagMetaPixel] = useState(false);

  const BASE_APP_URL = typeof window !== 'undefined' ? window.location.origin : 'https://crm.eixodigitalbr.com.br';

  useEffect(() => {
    async function loadLead() {
      let targetLead: Lead | null = await getLeadBySlugOrIdFromSupabase(leadId);
      
      if (!targetLead) {
        const allLeads = getLocalLeads();
        targetLead = allLeads.find(l => l.id === leadId) || null;
      }

      if (targetLead) {
        setLead(targetLead);
        setHistoricoNotas(targetLead.notas || '');
        setStatusFunil(targetLead.status_funil);
        setAnuncioDetectado(targetLead.anuncio_detectado || false);
        setTagGtm(targetLead.tags_rastreamento?.gtm || false);
        setTagGoogleAds(targetLead.tags_rastreamento?.google_ads || false);
        setTagGa4(targetLead.tags_rastreamento?.ga4 || false);
        setTagMetaPixel(targetLead.tags_rastreamento?.meta_pixel || false);

        const slug = targetLead.slug && targetLead.slug !== 'null' ? targetLead.slug : targetLead.id;
        const diagUrl = `${typeof window !== 'undefined' ? window.location.origin : 'https://crm.eixodigitalbr.com.br'}/diagnostico/${slug}`;

        // Sugere automaticamente a próxima etapa lógica com base no histórico do lead
        const concluidas = obterEtapasConcluidas(targetLead.notas, targetLead.status_funil);
        let etapaInicial: EtapaPlaybookId = 'abordagem';

        if (concluidas.includes('reativacao_2')) {
          etapaInicial = 'reativacao_3';
        } else if (concluidas.includes('reativacao_1')) {
          etapaInicial = 'reativacao_2';
        } else if (concluidas.includes('proposta_valor')) {
          etapaInicial = 'reativacao_1';
        } else if (concluidas.includes('diagnostico_link')) {
          etapaInicial = 'proposta_valor';
        } else if (concluidas.includes('abordagem')) {
          etapaInicial = 'diagnostico_link';
        }

        setEtapaAtiva(etapaInicial);

        if (etapaInicial === 'abordagem' && (targetLead.mensagem_editada || targetLead.mensagem_sugerida)) {
          setMensagemText(targetLead.mensagem_editada || targetLead.mensagem_sugerida || '');
        } else {
          setMensagemText(
            gerarMensagemPorEtapa(
              etapaInicial,
              targetLead,
              diagUrl,
              targetLead.buscas?.nicho || targetLead.nicho,
              targetLead.buscas?.cidade || targetLead.cidade
            )
          );
        }
      }
    }
    loadLead();
  }, [leadId]);

  if (!lead) {
    return (
      <div className="p-8 text-slate-400">
        <p>Carregando dados do lead...</p>
      </div>
    );
  }

  const slugValido = lead.slug && lead.slug !== 'null' ? lead.slug : lead.id;
  const diagnosticoRelativePath = `/diagnostico/${slugValido}`;
  const diagnosticoPublicUrl = `${BASE_APP_URL}${diagnosticoRelativePath}`;

  const etapasConcluidas = obterEtapasConcluidas(historicoNotas, statusFunil);
  const etapaAtualInfo = ETAPAS_PLAYBOOK.find(e => e.id === etapaAtiva) || ETAPAS_PLAYBOOK[0];
  const ultimaEtapaRegistrada = obterUltimaEtapaPlaybook({ ...lead, notas: historicoNotas });

  const nichoLead = lead.nicho || lead.buscas?.nicho;
  const cidadeLead = lead.cidade || lead.buscas?.cidade;
  const cidadeCurta = (cidadeLead || '').split('/')[0].split(' - ')[0].trim();
  const planoAds = calcularPlanoGoogleAds(nichoLead, cidadeLead, {
    buscas_mensais: lead.buscas_mensais,
    cpc_medio: lead.cpc_medio,
  });
  const buscasMensais = planoAds.buscasMensais ?? 1450;
  const buscasPorDia = Math.max(1, Math.round(buscasMensais / 30));

  const gargalos: string[] = [];
  if (!anuncioDetectado) gargalos.push('Sem anúncio no topo');
  if (!lead.site) gargalos.push('Sem site/página WhatsApp');
  else if ((lead.pagespeed_lcp || 0) > 3.5 || lead.pagespeed_status === 'Crítico') gargalos.push('Site lento no 4G');
  if ((lead.gmb_avaliacoes ?? 0) < 20) gargalos.push('Poucas avaliações no Maps');
  const gargaloPrincipal =
    gargalos.length > 0 ? gargalos.join(' + ') : 'Estrutura básica ativa (foco em escala)';

  const handleSelecionarEtapaPlaybook = (novaEtapa: EtapaPlaybookId) => {
    setEtapaAtiva(novaEtapa);
    setEvolutionFeedback(null);
    const texto = gerarMensagemPorEtapa(
      novaEtapa,
      lead,
      diagnosticoPublicUrl,
      lead.buscas?.nicho || lead.nicho,
      lead.buscas?.cidade || lead.cidade
    );
    setMensagemText(texto);
  };

  const handleCopiarMensagem = () => {
    navigator.clipboard.writeText(mensagemText);
    setCopiedMsg(true);
    setTimeout(() => setCopiedMsg(false), 2000);
  };

  const handleRegerarComIA = async () => {
    setGeneratingIA(true);
    const novaMsg = await gerarMensagemAbordagemIA(lead, lead.buscas?.nicho || lead.nicho, lead.buscas?.cidade || lead.cidade);
    setMensagemText(novaMsg);
    setGeneratingIA(false);
  };

  const determinarStatusParaEtapa = (etapa: EtapaPlaybookId, statusAtual: StatusFunil): StatusFunil => {
    if (statusAtual === 'Cliente') return 'Cliente';
    switch (etapa) {
      case 'abordagem':
        return statusAtual === 'Novo' || statusAtual === 'Aguardando Diagnóstico' ? 'Contatado' : statusAtual;
      case 'diagnostico_link':
        return 'Diagnóstico Enviado';
      case 'proposta_valor':
      case 'reativacao_1':
      case 'reativacao_2':
      case 'reativacao_3':
      case 'objecao_financeira':
      case 'link_cadastro':
        return 'Em Negociação';
    }
  };

  // 1. Disparar a mensagem da etapa selecionada no Playbook
  const handleEnviarEvolution = async () => {
    if (!lead.telefone) {
      setEvolutionFeedback({ success: false, msg: 'Este lead não possui telefone cadastrado.' });
      return;
    }

    setSendingEvolution(true);
    setEvolutionFeedback(null);

    const res = await enviarMensagemEvolutionAPI(lead.telefone, mensagemText);
    setSendingEvolution(false);

    if (res.success) {
      setEvolutionFeedback({ success: true, msg: `${etapaAtualInfo.curto} enviada com sucesso no WhatsApp!` });
      
      const agora = new Date();
      const dataFormatada = agora.toLocaleDateString('pt-BR');
      const horaFormatada = agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      
      const registroAutomatico = `[${dataFormatada} às ${horaFormatada}] ${etapaAtualInfo.tagHistorico} enviada pelo WhatsApp`;
      const novoHistorico = historicoNotas ? `${registroAutomatico}\n${historicoNotas}` : registroAutomatico;

      const novoStatus = determinarStatusParaEtapa(etapaAtiva, statusFunil);
      const dataContato = agora.toISOString();
      const updates = {
        mensagem_editada: mensagemText,
        notas: novoHistorico,
        status_funil: novoStatus,
        data_contato: dataContato
      };

      const salvo = await updateLeadInSupabase(lead.id, updates);

      if (!salvo) {
        setEvolutionFeedback({
          success: false,
          msg: 'Mensagem enviada, mas o registro não foi salvo. Não reenvie: atualize a página e ajuste o status à mão.'
        });
        return;
      }

      const updated: Lead = { ...lead, ...updates };
      saveLocalLead(updated);
      setLead(updated);
      setHistoricoNotas(novoHistorico);
      setStatusFunil(novoStatus);
    } else {
      const cleanPhone = lead.telefone.replace(/\D/g, '');
      const waLink = `https://api.whatsapp.com/send?phone=55${cleanPhone}&text=${encodeURIComponent(mensagemText)}`;
      setEvolutionFeedback({ 
        success: false, 
        msg: `Erro no envio automático. Deseja enviar de forma manual?`,
        manualLink: waLink
      });
    }
  };

  // 2. Disparo Combo: Link do Diagnóstico + Proposta de Valor (R$697/mês) em sequência
  const handleEnviarComboDiagnosticoEProposta = async () => {
    if (!lead.telefone) {
      setEvolutionFeedback({ success: false, msg: 'Este lead não possui telefone cadastrado.' });
      return;
    }

    setSendingCombo(true);
    setEvolutionFeedback(null);

    const msgLink = gerarMensagemDiagnostico(lead, diagnosticoPublicUrl);
    const msgProposta = gerarMensagemPropostaValor();

    // Envia primeiro o link do diagnóstico
    const res1 = await enviarMensagemEvolutionAPI(lead.telefone, msgLink);
    if (!res1.success) {
      setSendingCombo(false);
      const cleanPhone = lead.telefone.replace(/\D/g, '');
      const textoCombinado = `${msgLink}\n\n${msgProposta}`;
      const waLink = `https://api.whatsapp.com/send?phone=55${cleanPhone}&text=${encodeURIComponent(textoCombinado)}`;
      setEvolutionFeedback({
        success: false,
        msg: 'Erro no envio automático. Clique ao lado para enviar manualmente no WhatsApp Web.',
        manualLink: waLink
      });
      return;
    }

    // Aguarda 1.5s para o WhatsApp gerar o preview do link antes de enviar os valores
    await new Promise(resolve => setTimeout(resolve, 1500));

    const res2 = await enviarMensagemEvolutionAPI(lead.telefone, msgProposta);
    setSendingCombo(false);

    const agora = new Date();
    const dataFormatada = agora.toLocaleDateString('pt-BR');
    const horaFormatada = agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

    const registroAutomatico = res2.success
      ? `[${dataFormatada} às ${horaFormatada}] [ETAPA: Proposta R$697 Enviada] Proposta R$697 enviada pelo WhatsApp\n[${dataFormatada} às ${horaFormatada}] [ETAPA: Diagnóstico Enviado] Link do Diagnóstico Público enviado pelo WhatsApp (${diagnosticoPublicUrl})`
      : `[${dataFormatada} às ${horaFormatada}] [ETAPA: Diagnóstico Enviado] Link do Diagnóstico enviado (Proposta falhou no 2º envio)`;

    const novoHistorico = historicoNotas ? `${registroAutomatico}\n${historicoNotas}` : registroAutomatico;
    const novoStatus: StatusFunil = res2.success ? 'Em Negociação' : 'Diagnóstico Enviado';

    const updates = {
      notas: novoHistorico,
      status_funil: novoStatus,
      data_contato: agora.toISOString()
    };

    const salvo = await updateLeadInSupabase(lead.id, updates);

    if (salvo) {
      const updated: Lead = { ...lead, ...updates };
      saveLocalLead(updated);
      setLead(updated);
      setHistoricoNotas(novoHistorico);
      setStatusFunil(novoStatus);
    }

    setEvolutionFeedback({
      success: res2.success,
      msg: res2.success
        ? 'Link do Diagnóstico + Proposta de R$697 enviados em sequência com sucesso!'
        : 'O Link foi enviado, mas a mensagem de valor falhou. Selecione a aba "3. Proposta R$697" e envie.'
    });
  };

  // Atalho para registrar reação do lead em 1 clique
  const handleRegistrarReacaoRapida = async (textoReacao: string, novoStatusOpcional?: StatusFunil, irParaEtapa?: EtapaPlaybookId) => {
    const agora = new Date();
    const dataFormatada = agora.toLocaleDateString('pt-BR');
    const horaFormatada = agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

    const novaLinha = `[${dataFormatada} às ${horaFormatada}] ${textoReacao}`;
    const novoHistorico = historicoNotas ? `${novaLinha}\n${historicoNotas}` : novaLinha;
    const statusFinal = novoStatusOpcional || statusFunil;

    const updates = {
      notas: novoHistorico,
      status_funil: statusFinal
    };

    setErroSalvar(null);
    const salvo = await updateLeadInSupabase(lead.id, updates);
    if (!salvo) {
      setErroSalvar('Não foi possível registrar no histórico.');
      return;
    }

    const updated: Lead = { ...lead, ...updates };
    saveLocalLead(updated);
    setLead(updated);
    setHistoricoNotas(novoHistorico);
    setStatusFunil(statusFinal);

    if (irParaEtapa) {
      handleSelecionarEtapaPlaybook(irParaEtapa);
    }
  };

  const handleAdicionarNota = async () => {
    if (!novaNota.trim()) return;

    const agora = new Date();
    const dataFormatada = agora.toLocaleDateString('pt-BR');
    const horaFormatada = agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

    const novaLinha = `[${dataFormatada} às ${horaFormatada}] ${novaNota.trim()}`;
    const novoHistorico = historicoNotas ? `${novaLinha}\n${historicoNotas}` : novaLinha;

    const updates = {
      notas: novoHistorico,
      status_funil: statusFunil
    };

    setErroSalvar(null);
    const salvo = await updateLeadInSupabase(lead.id, updates);

    if (!salvo) {
      setErroSalvar('A anotação não foi salva. Veja o console para o motivo.');
      return;
    }

    const updated: Lead = { ...lead, ...updates };
    saveLocalLead(updated);
    setLead(updated);
    setHistoricoNotas(novoHistorico);
    setNovaNota('');
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const digitosTelefone = telefoneInput.replace(/\D/g, '');
  const telefoneValido = digitosTelefone.length >= 10 && digitosTelefone.length <= 13;

  const abrirEdicaoTelefone = () => {
    setTelefoneInput(lead.telefone || '');
    setEditandoTelefone(true);
  };

  const handleSalvarTelefone = async () => {
    if (!telefoneValido) return;

    const telefone = telefoneInput.trim();
    setSalvandoTelefone(true);
    setErroTelefone(null);

    const salvo = await updateLeadInSupabase(lead.id, { telefone });
    setSalvandoTelefone(false);

    if (!salvo) {
      setErroTelefone('Não foi possível salvar. Veja o console para o motivo.');
      return;
    }

    const updated: Lead = { ...lead, telefone };
    saveLocalLead(updated);
    setLead(updated);
    setEditandoTelefone(false);
  };

  const handleSalvarAlteracoes = async () => {
    const updates = {
      mensagem_editada: mensagemText,
      notas: historicoNotas,
      status_funil: statusFunil,
      anuncio_detectado: anuncioDetectado,
      tags_rastreamento: {
        gtm: tagGtm,
        google_ads: tagGoogleAds,
        ga4: tagGa4,
        meta_pixel: tagMetaPixel
      }
    };

    setErroSalvar(null);
    const salvo = await updateLeadInSupabase(lead.id, updates);

    if (!salvo) {
      setErroSalvar('Não foi possível salvar. Veja o console para o motivo.');
      return;
    }

    const updated: Lead = { ...lead, ...updates };
    saveLocalLead(updated);
    setLead(updated);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="p-8 space-y-6 max-w-6xl mx-auto">
      
      {/* Botão de Voltar */}
      <Link href="/explorar" className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 transition-colors">
        <ArrowLeft className="w-4 h-4" />
        <span>Voltar para lista de leads</span>
      </Link>

      {/* Header do Lead */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-6 shadow-xl">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-extrabold text-white">{lead.nome}</h1>
            <ScoreBadge nivel={lead.score_nivel} pontos={lead.score_pontos} />
            {ultimaEtapaRegistrada && (
              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold border ${ultimaEtapaRegistrada.corBadge}`}>
                Último disparo: {ultimaEtapaRegistrada.curto}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400">
            <span className="flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              {editandoTelefone ? (
                <>
                  <input
                    autoFocus
                    value={telefoneInput}
                    onChange={(e) => setTelefoneInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSalvarTelefone();
                      if (e.key === 'Escape') setEditandoTelefone(false);
                    }}
                    placeholder="(19) 99999-9999"
                    className="bg-slate-950 border border-slate-700 focus:border-emerald-500 rounded px-2 py-1 text-xs text-slate-100 placeholder:text-slate-600 w-40 outline-none transition-colors"
                  />
                  <button
                    onClick={handleSalvarTelefone}
                    disabled={!telefoneValido || salvandoTelefone}
                    title={telefoneValido ? 'Salvar telefone' : 'Informe de 10 a 13 dígitos'}
                    className="p-1 rounded text-emerald-400 hover:bg-emerald-500/10 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => { setEditandoTelefone(false); setErroTelefone(null); }}
                    title="Cancelar"
                    className="p-1 rounded text-slate-500 hover:text-slate-300 hover:bg-slate-800 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  {erroTelefone && (
                    <span className="flex items-center gap-1 text-xs text-red-400">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      {erroTelefone}
                    </span>
                  )}
                </>
              ) : (
                <>
                  <span className={lead.telefone ? '' : 'italic text-slate-500'}>
                    {lead.telefone || 'Sem telefone'}
                  </span>
                  <button
                    onClick={abrirEdicaoTelefone}
                    title={lead.telefone ? 'Editar telefone' : 'Adicionar telefone'}
                    className="p-1 rounded text-slate-500 hover:text-emerald-400 hover:bg-slate-800 transition-colors"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                </>
              )}
            </span>
            <span className="flex items-center gap-1">
              <Globe className="w-3.5 h-3.5 text-slate-400" />
              {lead.site ? (
                <a href={lead.site} target="_blank" rel="noreferrer" className="text-blue-400 hover:underline">
                  {lead.site}
                </a>
              ) : 'Sem site cadastrado'}
            </span>
          </div>
        </div>

        {/* Mudar Status no Funil */}
        <div className="flex items-center gap-3 bg-slate-950 p-3 rounded-lg border border-slate-800">
          <span className="text-xs font-semibold text-slate-400">Status do Funil:</span>
          <select
            value={statusFunil}
            onChange={(e) => setStatusFunil(e.target.value as StatusFunil)}
            className="bg-slate-900 text-slate-100 text-xs font-bold px-3 py-1.5 rounded border border-slate-700 focus:outline-none focus:border-blue-500"
          >
            <option value="Aguardando Diagnóstico">Aguardando Diagnóstico</option>
            <option value="Novo">Novo</option>
            <option value="Contatado">Contatado</option>
            <option value="Diagnóstico Enviado">Diagnóstico Enviado</option>
            <option value="Aceitou Diagnóstico">Aceitou Diagnóstico</option>
            <option value="Em Negociação">Em Negociação / Reativação</option>
            <option value="Cliente">Cliente Fechado</option>
            <option value="Descartado">Descartado</option>
          </select>
        </div>
      </div>

      {/* Grid de Indicadores e Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Coluna 1: Munição Comercial, Indicadores e Falhas */}
        <div className="space-y-6">

          {/* Card Raio-X da Região & Munição Comercial */}
          <div className="bg-emerald-950/25 border border-emerald-800/50 rounded-xl p-5 space-y-3.5">
            <h2 className="text-sm font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-2">
              <Target className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Raio-X da Região &amp; Munição Comercial</span>
            </h2>

            <div className="space-y-2.5 text-xs text-slate-200">
              <div className="flex items-center justify-between gap-2 py-1.5 border-b border-emerald-900/40">
                <span className="text-slate-400">Demanda em {cidadeCurta || 'Região'}</span>
                <span className="font-bold text-white text-right">
                  {buscasMensais.toLocaleString('pt-BR')} buscas/mês (~{buscasPorDia}/dia)
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 py-1.5 border-b border-emerald-900/40">
                <span className="text-slate-400">Verba Diária Recomendada</span>
                <span className="font-bold text-emerald-300 text-right">
                  R$ {planoAds.cenarioPiloto.diario}/dia (CPC médio R$ {planoAds.cpcMedio.toFixed(2)})
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 py-1.5 border-b border-emerald-900/40">
                <span className="text-slate-400">Projeção de Chamados</span>
                <span className="font-bold text-white text-right">
                  {planoAds.cenarioPiloto.contatosMesMin} a {planoAds.cenarioPiloto.contatosMesMax} contatos/mês no WhatsApp
                </span>
              </div>

              <div className="pt-1">
                <span className="text-slate-400 block mb-1">Gargalo Principal do Lead</span>
                <span className="inline-block font-semibold text-amber-300 bg-amber-950/50 border border-amber-800/50 rounded-md px-2.5 py-1.5 w-full">
                  {gargaloPrincipal}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-slate-900/40 border border-slate-800/80 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-200 uppercase tracking-wider">Indicadores de Presença</h2>
            
            <div className="space-y-2.5 text-xs text-slate-300">
              <div className="flex items-center justify-between py-1.5 border-b border-slate-800/60">
                <span className="text-slate-400">Posição no Maps</span>
                <span className="font-bold text-slate-100">
                  {lead.posicao_maps ? `${lead.posicao_maps}ª posição` : 'N/A'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-800/60">
                <span className="text-slate-400">Nota no GMB</span>
                <span className="font-bold text-amber-400">⭐ {lead.gmb_nota || 'N/A'}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-800/60">
                <span className="text-slate-400">Qtd Avaliações</span>
                <span className="font-bold text-slate-100">{lead.gmb_avaliacoes || 0}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-800/60">
                <span className="text-slate-400">GMB Verificado</span>
                <span>{lead.gmb_verificado ? '✅ Sim' : '❌ Não'}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-800/60">
                <span className="text-slate-400">Tem Site</span>
                <span>{lead.site ? '✅ Sim' : '❌ Não'}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-800/60">
                <span className="text-slate-400">HTTPS Seguro</span>
                <span>{lead.site_https ? '✅ Sim' : '❌ Não'}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-800/60">
                <span className="text-slate-400">Site Responsivo</span>
                <span>{lead.site_responsivo ? '✅ Sim' : '❌ Não'}</span>
              </div>
            </div>
          </div>

          <div className="bg-slate-900/40 border border-slate-800/80 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-200 uppercase tracking-wider">Anúncios & Rastreamento</h2>
            
            <div className="space-y-3 text-xs text-slate-300">
              <div className="flex items-center justify-between py-1 border-b border-slate-800/60">
                <span className="text-slate-400">Origem</span>
                <span className="font-bold text-slate-200">{lead.origem || 'Outbound'}</span>
              </div>
              
              <div className="flex items-center justify-between py-1 border-b border-slate-800/60">
                <span className="text-slate-400">Anunciando no Google</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={anuncioDetectado}
                    onChange={(e) => setAnuncioDetectado(e.target.checked)}
                    className="rounded border-slate-850 text-[#10B981] focus:ring-[#10B981] w-4 h-4 bg-slate-950"
                  />
                  <span className="font-semibold text-slate-200">Sim</span>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <span className="text-slate-400 block mb-1">Tags de Conversão / Rastreamento:</span>
                <div className="grid grid-cols-2 gap-2.5 bg-slate-950/60 p-2.5 rounded-lg border border-slate-800/65">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tagGtm}
                      onChange={(e) => setTagGtm(e.target.checked)}
                      className="rounded border-slate-850 text-[#10B981] focus:ring-[#10B981] w-3.5 h-3.5 bg-slate-950"
                    />
                    <span>GTM Container</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tagGoogleAds}
                      onChange={(e) => setTagGoogleAds(e.target.checked)}
                      className="rounded border-slate-850 text-[#10B981] focus:ring-[#10B981] w-3.5 h-3.5 bg-slate-950"
                    />
                    <span>Google Ads Tag</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tagGa4}
                      onChange={(e) => setTagGa4(e.target.checked)}
                      className="rounded border-slate-850 text-[#10B981] focus:ring-[#10B981] w-3.5 h-3.5 bg-slate-950"
                    />
                    <span>GA4 Tag</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tagMetaPixel}
                      onChange={(e) => setTagMetaPixel(e.target.checked)}
                      className="rounded border-slate-850 text-[#10B981] focus:ring-[#10B981] w-3.5 h-3.5 bg-slate-950"
                    />
                    <span>Meta Pixel</span>
                  </label>
                </div>
              </div>

              {/* Google PageSpeed Insights */}
              <div className="pt-2 border-t border-slate-800/60 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 font-semibold">PageSpeed Mobile:</span>
                  <span className="font-bold text-slate-200">
                    {lead.pagespeed_score != null ? `${lead.pagespeed_score}/100` : 'Lighthouse'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 bg-slate-950/60 p-2.5 rounded border border-slate-800/65 text-xs">
                  <div>
                    <span className="text-slate-500 block">Tempo LCP:</span>
                    <span className="font-bold text-slate-200">
                      {lead.pagespeed_lcp != null ? `${lead.pagespeed_lcp.toFixed(2)}s` : '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Status:</span>
                    <span className={`font-bold ${
                      (lead.pagespeed_lcp || 0) > 3.5 || lead.pagespeed_status === 'Crítico' ? 'text-rose-400' : 'text-emerald-400'
                    }`}>
                      {lead.pagespeed_status || ((lead.pagespeed_lcp || 0) > 3.5 ? 'Crítico' : 'Normal')}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-red-950/20 border border-red-900/40 rounded-xl p-5 space-y-3">
            <h2 className="text-xs font-bold text-red-400 uppercase tracking-wider">Falhas Identificadas (Score)</h2>
            <ul className="space-y-2 text-xs text-red-200">
              {lead.score_detalhes?.map((detalhe, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-red-500">•</span>
                  <span>{detalhe}</span>
                </li>
              ))}
            </ul>
          </div>

        </div>

        {/* Coluna 2 e 3: Playbook de Mensagens, Reativação e Histórico */}
        <div className="lg:col-span-2 space-y-6">
          
          <div className="bg-slate-900/40 border border-slate-800/80 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-100">Central de Mensagens & Reativação (Playbook)</h2>
                <p className="text-xs text-slate-400">
                  Escolha a etapa abaixo para carregar a mensagem pronta. Itens com ✅ já foram enviados para este lead.
                </p>
              </div>
              
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={handleRegerarComIA}
                  disabled={generatingIA}
                  className="flex items-center gap-1.5 bg-purple-950 hover:bg-purple-900 text-purple-300 border border-purple-800 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50"
                  title="Gerar variação com IA"
                >
                  <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                  <span>{generatingIA ? 'Gerando...' : 'IA'}</span>
                </button>

                <Link
                  href={diagnosticoRelativePath}
                  target="_blank"
                  className="flex items-center gap-1.5 bg-cyan-950 hover:bg-cyan-900 text-cyan-300 border border-cyan-800 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Ver Diagnóstico Web</span>
                </Link>
              </div>
            </div>

            {/* RÉGUA DE BOTÕES DO PLAYBOOK (Etapas 1 a 8) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              {ETAPAS_PLAYBOOK.map((item) => {
                const selecionada = etapaAtiva === item.id;
                const jaEnviada = etapasConcluidas.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelecionarEtapaPlaybook(item.id)}
                    className={`flex items-center justify-between gap-1.5 px-3 py-2 rounded-lg text-xs font-bold border text-left transition-all cursor-pointer ${
                      selecionada
                        ? 'bg-emerald-600/20 border-emerald-500 text-white shadow-md shadow-emerald-950/50'
                        : jaEnviada
                          ? 'bg-slate-900/90 border-emerald-800/50 text-emerald-300 hover:bg-slate-800'
                          : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:bg-slate-800/80 hover:text-slate-200'
                    }`}
                  >
                    <span className="truncate">{item.curto}</span>
                    {jaEnviada && (
                      <span className="shrink-0 w-4 h-4 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-[10px] text-emerald-400" title="Já enviada para este lead">
                        ✓
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Descrição contextual da etapa selecionada */}
            <div className="flex items-center justify-between bg-slate-950/80 border border-slate-800/80 rounded-lg px-3.5 py-2 text-xs">
              <div>
                <span className="font-bold text-emerald-400">{etapaAtualInfo.titulo}: </span>
                <span className="text-slate-400">{etapaAtualInfo.descricao}</span>
              </div>
              <button
                type="button"
                onClick={handleCopiarMensagem}
                className="flex items-center gap-1 text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 px-2.5 py-1 rounded font-semibold shrink-0 ml-2 transition-colors"
              >
                {copiedMsg ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedMsg ? 'Copiado!' : 'Copiar Texto'}</span>
              </button>
            </div>

            <textarea
              value={mensagemText}
              onChange={(e) => setMensagemText(e.target.value)}
              rows={10}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-4 text-sm text-slate-200 focus:outline-none focus:border-emerald-500 leading-relaxed font-sans"
            />

            {/* Banner de Feedback */}
            {evolutionFeedback && (
              <div className={`p-3 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                evolutionFeedback.success 
                  ? 'bg-emerald-950/60 border border-emerald-800 text-emerald-300' 
                  : 'bg-red-950/60 border border-red-800 text-red-300'
              }`}>
                <div className="flex items-center gap-2">
                  {evolutionFeedback.success ? <Check className="w-4 h-4 text-emerald-400 shrink-0" /> : <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />}
                  <span>{evolutionFeedback.msg}</span>
                </div>
                {evolutionFeedback.manualLink && (
                  <a 
                    href={evolutionFeedback.manualLink}
                    target="_blank"
                    rel="noreferrer"
                    className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-1.5 rounded text-xs uppercase tracking-wider text-center shrink-0 transition-colors"
                  >
                    Enviar Manualmente (WhatsApp Web)
                  </a>
                )}
              </div>
            )}

            {/* Painel de Botões de Ação */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              
              <div className="flex flex-wrap items-center gap-2.5">
                
                {/* Botão 1: Enviar a mensagem que está no editor */}
                <button
                  onClick={handleEnviarEvolution}
                  disabled={sendingEvolution || sendingCombo}
                  className="flex items-center gap-2 bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 disabled:opacity-50 text-white font-bold px-4 py-2.5 rounded-lg text-xs transition-all shadow-lg shadow-emerald-600/20 cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>
                    {sendingEvolution ? 'Disparando...' : `Disparar: ${etapaAtualInfo.curto}`}
                  </span>
                </button>

                {/* Botão 2: Combo Link Diagnóstico + Proposta R$697 */}
                <button
                  onClick={handleEnviarComboDiagnosticoEProposta}
                  disabled={sendingEvolution || sendingCombo}
                  className="flex items-center gap-2 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 disabled:opacity-50 text-white font-bold px-4 py-2.5 rounded-lg text-xs transition-all shadow-lg shadow-cyan-600/20 cursor-pointer"
                  title="Envia o Link do Diagnóstico e logo em seguida a mensagem com a explicação e valor de R$697/mês"
                >
                  <Zap className="w-4 h-4" />
                  <span>{sendingCombo ? 'Enviando Link + Valor...' : 'Enviar Link + Proposta R$697'}</span>
                </button>

              </div>

              <div className="flex items-center gap-3">
                {erroSalvar && (
                  <span className="flex items-center gap-1.5 text-xs text-red-400">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    {erroSalvar}
                  </span>
                )}
                <button
                  onClick={handleSalvarAlteracoes}
                  className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saved ? 'Salvo!' : 'Salvar Alterações'}</span>
                </button>
              </div>

            </div>
          </div>

          {/* Registro Rápido de Resposta / Situação do Lead + Histórico */}
          <div className="bg-slate-900/40 border border-slate-800/80 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-200 flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-400" />
                <span>O que aconteceu após o envio? (Marcar com 1 clique)</span>
              </h2>
            </div>

            {/* Botões de Situação Rápida */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleRegistrarReacaoRapida('👻 [SITUAÇÃO] Visualizou / Não respondeu — agendado para Reativação', 'Em Negociação', 'reativacao_1')}
                className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-amber-950/60 hover:bg-amber-900/80 text-amber-300 border border-amber-800/60 transition-colors cursor-pointer"
              >
                👻 Sumiu / Não Respondeu (Abrir Reativação)
              </button>

              <button
                type="button"
                onClick={() => handleRegistrarReacaoRapida('💸 [OBJEÇÃO] Disse que está sem dinheiro no momento', 'Em Negociação', 'objecao_financeira')}
                className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-yellow-950/60 hover:bg-yellow-900/80 text-yellow-300 border border-yellow-800/60 transition-colors cursor-pointer"
              >
                💸 Disse que está Sem Dinheiro (Carregar Quebra de Objeção)
              </button>

              <button
                type="button"
                onClick={() => handleRegistrarReacaoRapida('🔥 [AVANÇOU] Demonstrou interesse em fechar — enviando cadastro', 'Em Negociação', 'link_cadastro')}
                className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-cyan-950/60 hover:bg-cyan-900/80 text-cyan-300 border border-cyan-800/60 transition-colors cursor-pointer"
              >
                🔥 Quer Avançar (Carregar Link de Cadastro)
              </button>

              <button
                type="button"
                onClick={() => handleRegistrarReacaoRapida('✅ [FECHADO] Cliente realizou cadastro e fechou parceria!', 'Cliente')}
                className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-emerald-950/60 hover:bg-emerald-900/80 text-emerald-300 border border-emerald-800/60 transition-colors cursor-pointer"
              >
                ✅ Fechou Contrato (Mover p/ Cliente)
              </button>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <input
                type="text"
                value={novaNota}
                onChange={(e) => setNovaNota(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAdicionarNota()}
                placeholder="Escreva uma observação livre (ex: pediu para chamar dia 05)..."
                className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
              />
              <button
                onClick={handleAdicionarNota}
                className="flex items-center gap-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold px-3 py-2 rounded-lg border border-slate-700 transition-colors cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5 text-emerald-400" />
                <span>Adicionar Nota</span>
              </button>
            </div>

            <div className="bg-slate-950 border border-slate-800/80 rounded-xl p-4 text-xs font-mono text-slate-300 leading-relaxed whitespace-pre-wrap max-h-56 overflow-y-auto">
              {historicoNotas ? (
                historicoNotas
              ) : (
                <span className="text-slate-600 font-sans italic">Nenhum evento ou anotação cadastrada para este lead.</span>
              )}
            </div>
          </div>

        </div>

      </div>

    </div>
  );
}
