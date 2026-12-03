'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  Search,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  MapPin,
  Building2,
  Phone,
  Globe,
  Wrench,
  Loader2,
  MessageCircle,
  ExternalLink,
  RotateCcw,
  Smartphone,
  BarChart3,
} from 'lucide-react';

const NICHOS_COMUNS = [
  'Assistência Técnica de Eletrodomésticos',
  'Refrigeração e Conserto de Geladeiras / Freezers',
  'Climatização, Ar Condicionado e Higienização',
  'Conserto de Máquinas de Lavar e Lava e Seca',
  'Assistência Técnica de Celulares e Smartphones',
  'Outro Tipo de Assistência Técnica / Manutenção',
];

export const SolicitarDiagnostico: React.FC = () => {
  const [nome, setNome] = useState('');
  const [cidade, setCidade] = useState('');
  const [nicho, setNicho] = useState(NICHOS_COMUNS[0]);
  const [nichoOutro, setNichoOutro] = useState('');
  const [telefone, setTelefone] = useState('');
  const [site, setSite] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [stepScan, setStepScan] = useState(0);
  const [progresso, setProgresso] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [concluido, setConcluido] = useState(false);
  const [resultado, setResultado] = useState<{ slug: string; urlDiagnostico: string } | null>(null);

  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const limparTimers = () => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  useEffect(() => {
    return () => limparTimers();
  }, []);

  const formatarWhatsApp = (val: string) => {
    const limpo = val.replace(/\D/g, '').slice(0, 11);
    if (limpo.length <= 2) return limpo;
    if (limpo.length <= 6) return `(${limpo.slice(0, 2)}) ${limpo.slice(2)}`;
    if (limpo.length <= 10) return `(${limpo.slice(0, 2)}) ${limpo.slice(2, 6)}-${limpo.slice(6)}`;
    return `(${limpo.slice(0, 2)}) ${limpo.slice(2, 7)}-${limpo.slice(7)}`;
  };

  const handleTelefoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setTelefone(formatarWhatsApp(e.target.value));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const telLimpo = telefone.replace(/\D/g, '');
    if (!nome.trim() || !cidade.trim() || telLimpo.length < 10) {
      setErrorMsg('Preencha o nome da empresa, cidade e um WhatsApp válido com DDD.');
      return;
    }

    limparTimers();
    setIsSubmitting(true);
    setStepScan(1);
    setProgresso(6);

    try {
      const nichoFinal = nicho.startsWith('Outro') && nichoOutro.trim() ? nichoOutro.trim() : nicho;

      intervalRef.current = setInterval(() => {
        setProgresso((prev) => (prev < 92 ? prev + 2 : prev));
      }, 130);

      timersRef.current.push(
        setTimeout(() => {
          setStepScan(2);
          setProgresso((prev) => Math.max(prev, 38));
        }, 1500)
      );

      timersRef.current.push(
        setTimeout(() => {
          setStepScan(3);
          setProgresso((prev) => Math.max(prev, 68));
        }, 3200)
      );

      const esperarMinimo = new Promise<void>((resolve) => {
        timersRef.current.push(setTimeout(resolve, 4800));
      });

      const requisicao = fetch('/api/solicitar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome: nome.trim(),
          cidade: cidade.trim(),
          nicho: nichoFinal,
          telefone: telLimpo,
          site: site.trim() || undefined,
        }),
      }).then(async (res) => {
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || 'Falha ao processar diagnóstico.');
        }
        return data;
      });

      const [data] = await Promise.all([requisicao, esperarMinimo]);

      limparTimers();
      setStepScan(4);
      setProgresso(100);

      timersRef.current.push(
        setTimeout(() => {
          setResultado({ slug: data.slug, urlDiagnostico: data.urlDiagnostico });
          setIsSubmitting(false);
          setConcluido(true);
        }, 700)
      );
    } catch (err: any) {
      console.error(err);
      limparTimers();
      setErrorMsg(err.message || 'Ocorreu um erro ao gerar seu diagnóstico. Tente novamente.');
      setIsSubmitting(false);
      setStepScan(0);
      setProgresso(0);
    }
  };

  const handleReset = () => {
    limparTimers();
    setNome('');
    setCidade('');
    setTelefone('');
    setSite('');
    setNicho(NICHOS_COMUNS[0]);
    setNichoOutro('');
    setConcluido(false);
    setResultado(null);
    setStepScan(0);
    setProgresso(0);
    setErrorMsg(null);
  };

  const nichoExibicao = nicho.startsWith('Outro') && nichoOutro.trim() ? nichoOutro.trim() : nicho;
  const linkLaudo = resultado?.slug ? `/diagnostico/${resultado.slug}` : resultado?.urlDiagnostico;

  return (
    <div className="min-h-screen bg-zinc-100 text-zinc-800 antialiased font-inter flex flex-col justify-between">
      {/* Cabeçalho alinhado ao laudo */}
      <header className="bg-white border-b border-zinc-200 sticky top-0 z-40">
        <div className="max-w-[880px] mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-800 text-white flex items-center justify-center font-black text-sm shrink-0">
              E
            </div>
            <div>
              <span className="text-sm font-bold text-zinc-900 block leading-tight">Eixo Digital</span>
              <span className="text-xs text-zinc-500 block leading-tight">
                Raio-X de Clientes no Google
              </span>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
            <span>100% Gratuito</span>
          </div>
        </div>
      </header>

      <main className="max-w-[760px] mx-auto px-4 sm:px-6 py-7 sm:py-10 w-full">
        {concluido ? (
          /* ── Tela de Sucesso (Tema Claro) ──────────────────────────────── */
          <div className="max-w-xl mx-auto bg-white border border-zinc-200 rounded-2xl p-6 sm:p-9 shadow-sm text-center space-y-6">
            <div className="w-16 h-16 rounded-full bg-emerald-50 border-2 border-emerald-600 mx-auto flex items-center justify-center text-emerald-700">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <span className="inline-block text-xs font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
                Raio-X Gerado
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-zinc-900 tracking-tight leading-tight">
                Pronto! Enviamos para o seu WhatsApp
              </h2>
              <p className="text-sm text-zinc-600 leading-relaxed max-w-md mx-auto">
                O levantamento da <strong className="text-zinc-900">{nome}</strong> em{' '}
                <strong className="text-zinc-900">{cidade}</strong> já está disponível abaixo e no número informado.
              </p>
            </div>

            {/* Resumo dos dados informados */}
            <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-4 text-left space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-200">
                <span className="text-xs text-zinc-500">Empresa</span>
                <span className="font-bold text-zinc-900 truncate max-w-[240px]">{nome}</span>
              </div>
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-200">
                <span className="text-xs text-zinc-500">Cidade</span>
                <span className="font-semibold text-zinc-800">{cidade}</span>
              </div>
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-200">
                <span className="text-xs text-zinc-500">Especialidade</span>
                <span className="font-medium text-zinc-800 truncate max-w-[240px]">
                  {nichoExibicao}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-zinc-500">WhatsApp</span>
                <span className="font-bold text-emerald-800 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5" />
                  {telefone}
                </span>
              </div>
            </div>

            {/* Ações Diretas */}
            <div className="space-y-3">
              {linkLaudo && (
                <a
                  href={linkLaudo}
                  className="w-full bg-emerald-800 hover:bg-emerald-900 text-white font-extrabold py-4 px-6 rounded-xl text-base shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Ver Meu Raio-X Agora</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}

              <a
                href={`https://wa.me/5511944530448?text=${encodeURIComponent(
                  `Olá Douglas! Acabei de gerar o raio-X da ${nome} (${cidade}) e queria tirar uma dúvida.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full bg-white hover:bg-emerald-50 border border-emerald-300 text-emerald-900 font-bold py-3.5 px-5 rounded-xl text-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <MessageCircle className="w-4 h-4 text-emerald-700" />
                <span>Conversar com o Douglas no WhatsApp</span>
              </a>
            </div>

            <div className="pt-4 border-t border-zinc-200">
              <button
                onClick={handleReset}
                type="button"
                className="text-xs font-medium text-zinc-500 hover:text-zinc-800 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Consultar outra empresa</span>
              </button>
            </div>
          </div>
        ) : (
          /* ── Formulário Claro & Direto ────────────────────────────────── */
          <div className="space-y-6">
            <div className="text-center space-y-2.5">
              <h1 className="text-2xl sm:text-4xl font-black text-zinc-900 tracking-tight leading-tight">
                Veja quantas pessoas procuram conserto{' '}
                <span className="text-emerald-800">na sua cidade</span> no Google
              </h1>
              <p className="text-sm sm:text-base text-zinc-600 max-w-xl mx-auto leading-relaxed">
                Preencha os dados da sua assistência e receba o raio-X visual direto no seu WhatsApp.
              </p>
            </div>

            {/* 3 Mini-Cartões do que vem no Raio-X */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="bg-white border border-zinc-200 rounded-xl p-3.5 flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center justify-center shrink-0">
                  <BarChart3 className="w-4 h-4" />
                </div>
                <div>
                  <strong className="text-xs font-bold text-zinc-900 block">Buscas por mês</strong>
                  <span className="text-xs text-zinc-600">Quantos chamados existem aí perto</span>
                </div>
              </div>

              <div className="bg-white border border-zinc-200 rounded-xl p-3.5 flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4" />
                </div>
                <div>
                  <strong className="text-xs font-bold text-zinc-900 block">Tela do celular</strong>
                  <span className="text-xs text-zinc-600">Quem o cliente acha primeiro hoje</span>
                </div>
              </div>

              <div className="bg-white border border-zinc-200 rounded-xl p-3.5 flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div>
                  <strong className="text-xs font-bold text-zinc-900 block">Semáforo rápido</strong>
                  <span className="text-xs text-zinc-600">Os 3 pontos para receber chamados</span>
                </div>
              </div>
            </div>

            {/* Card Branco do Formulário */}
            <div className="bg-white border border-zinc-200 rounded-2xl p-5 sm:p-8 shadow-sm">
              {errorMsg && (
                <div className="mb-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-medium">
                  {errorMsg}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-zinc-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-emerald-700" />
                      <span>
                        Nome da Empresa <span className="text-rose-600">*</span>
                      </span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Ex: Secatec Assistência Técnica"
                      value={nome}
                      onChange={(e) => setNome(e.target.value)}
                      disabled={isSubmitting}
                      className="w-full bg-white border border-zinc-300 rounded-xl px-4 py-3 text-zinc-900 placeholder:text-zinc-400 text-base focus:outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15 transition-all"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-zinc-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                      <span>
                        Cidade e Estado <span className="text-rose-600">*</span>
                      </span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Ex: Sorocaba/SP ou Campinas/SP"
                      value={cidade}
                      onChange={(e) => setCidade(e.target.value)}
                      disabled={isSubmitting}
                      className="w-full bg-white border border-zinc-300 rounded-xl px-4 py-3 text-zinc-900 placeholder:text-zinc-400 text-base focus:outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15 transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-zinc-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                    <Wrench className="w-3.5 h-3.5 text-emerald-700" />
                    <span>
                      O que você conserta / Especialidade <span className="text-rose-600">*</span>
                    </span>
                  </label>
                  <select
                    value={nicho}
                    onChange={(e) => setNicho(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full bg-white border border-zinc-300 rounded-xl px-4 py-3 text-zinc-900 text-base focus:outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15 transition-all cursor-pointer"
                  >
                    {NICHOS_COMUNS.map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>

                  {nicho.startsWith('Outro') && (
                    <input
                      type="text"
                      placeholder="Qual é o seu serviço? (Ex: Conserto de fogões, TVs...)"
                      value={nichoOutro}
                      onChange={(e) => setNichoOutro(e.target.value)}
                      disabled={isSubmitting}
                      className="mt-2.5 w-full bg-white border border-zinc-300 rounded-xl px-4 py-3 text-zinc-900 placeholder:text-zinc-400 text-base focus:outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15 transition-all"
                    />
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-zinc-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-emerald-700" />
                      <span>
                        Seu WhatsApp com DDD <span className="text-rose-600">*</span>
                      </span>
                    </label>
                    <input
                      type="tel"
                      required
                      placeholder="(11) 99999-9999"
                      value={telefone}
                      onChange={handleTelefoneChange}
                      disabled={isSubmitting}
                      className="w-full bg-white border border-zinc-300 rounded-xl px-4 py-3 text-zinc-900 placeholder:text-zinc-400 text-base focus:outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15 transition-all"
                    />
                    <span className="text-xs text-zinc-500 mt-1 block">
                      Enviamos o link do raio-X direto neste número.
                    </span>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-zinc-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-emerald-700" />
                      <span>
                        Site ou Instagram{' '}
                        <span className="text-zinc-400 font-normal normal-case">(Opcional)</span>
                      </span>
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: minhaempresa.com.br ou @perfil"
                      value={site}
                      onChange={(e) => setSite(e.target.value)}
                      disabled={isSubmitting}
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      className="w-full bg-white border border-zinc-300 rounded-xl px-4 py-3 text-zinc-900 placeholder:text-zinc-400 text-base focus:outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15 transition-all"
                    />
                    <span className="text-xs text-zinc-500 mt-1 block">
                      Se tiver site, testamos a velocidade dele no celular.
                    </span>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full bg-emerald-800 hover:bg-emerald-900 disabled:opacity-70 disabled:cursor-not-allowed text-white font-extrabold py-4 px-6 rounded-xl text-base shadow-sm transition-all flex items-center justify-center gap-2.5 cursor-pointer"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span>Montando seu Raio-X...</span>
                      </>
                    ) : (
                      <>
                        <Search className="w-5 h-5" />
                        <span>RECEBER RAIO-X NO WHATSAPP</span>
                        <ArrowRight className="w-5 h-5" />
                      </>
                    )}
                  </button>
                </div>

                <div className="pt-4 border-t border-zinc-100 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs text-zinc-600 font-medium">
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>Gratuito e pronto na hora</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>Dados de busca da sua cidade</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>Sem compromisso</span>
                  </div>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>

      {/* Modal de Pesquisa ao Vivo (Tema Claro) */}
      {isSubmitting && (
        <div className="fixed inset-0 z-50 bg-zinc-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 max-w-md w-full text-center shadow-xl">
            <div className="relative w-16 h-16 mx-auto mb-5 flex items-center justify-center">
              {stepScan < 4 && (
                <span className="absolute inset-0 rounded-full bg-emerald-400/25 animate-ping" />
              )}
              <div
                className={`relative w-16 h-16 rounded-full border-2 flex items-center justify-center transition-colors ${
                  stepScan < 4
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                    : 'bg-emerald-100 border-emerald-600 text-emerald-800'
                }`}
              >
                {stepScan < 4 ? (
                  <Search className="w-7 h-7 animate-pulse" />
                ) : (
                  <CheckCircle2 className="w-8 h-8 text-emerald-700" />
                )}
              </div>
            </div>

            <h3 className="text-lg font-black text-zinc-900 mb-1">
              {stepScan < 4 ? 'Pesquisando sua região...' : 'Raio-X Concluído!'}
            </h3>
            <p className="text-xs sm:text-sm text-zinc-600 mb-5">
              Analisando <strong className="text-zinc-900">{nome}</strong> em{' '}
              <strong className="text-zinc-900">{cidade}</strong>
            </p>

            <div className="space-y-2.5 text-left mb-5">
              {[
                { id: 1, texto: `Conectando à base de buscas de ${cidade}...` },
                { id: 2, texto: `Mapeando buscas por ${nichoExibicao.toLowerCase()} em ${cidade}...` },
                { id: 3, texto: 'Verificando concorrentes da região e presença no Google...' },
                { id: 4, texto: `Raio-X da ${nome} pronto! Enviando no WhatsApp...` },
              ].map((etapa) => {
                const concluida = stepScan > etapa.id || stepScan === 4;
                const ativa = stepScan === etapa.id && stepScan < 4;
                return (
                  <div
                    key={etapa.id}
                    className={`p-3 rounded-xl border text-xs sm:text-sm font-medium transition-all flex items-center gap-2.5 ${
                      concluida
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                        : ativa
                          ? 'bg-white border-emerald-400 text-zinc-900 shadow-sm'
                          : 'bg-zinc-50 border-zinc-200 text-zinc-400'
                    }`}
                  >
                    <span className="shrink-0 w-4 h-4 flex items-center justify-center">
                      {concluida ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                      ) : ativa ? (
                        <Loader2 className="w-4 h-4 text-emerald-700 animate-spin" />
                      ) : (
                        <span className="text-xs font-bold">{etapa.id}.</span>
                      )}
                    </span>
                    <span className="leading-snug">{etapa.texto}</span>
                  </div>
                );
              })}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-500 font-medium">Progresso da análise</span>
                <span className="font-bold text-emerald-800 tabular-nums">{progresso}%</span>
              </div>
              <div className="w-full bg-zinc-200 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-emerald-700 h-full transition-all duration-300 ease-out"
                  style={{ width: `${progresso}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      <footer className="bg-white border-t border-zinc-200 py-4 text-xs text-zinc-500">
        <div className="max-w-[880px] mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-2">
          <span>© Eixo Digital · Captação Local para Assistências</span>
          <span>eixodigitalbr.com.br</span>
        </div>
      </footer>
    </div>
  );
};
