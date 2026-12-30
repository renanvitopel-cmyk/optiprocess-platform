import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, Building2, ChevronDown, ChevronRight, CircleDot, Gauge, Plus, Search, Tags, X } from "lucide-react";
import { listInstrumentTree, type AtivoDaArvore, type PontoDaArvore } from "../../../api/instruments";
import { getApiErrorMessage } from "../../../api/client";
import { PageHeader } from "../../../components/PageHeader";
import { StatusBadge } from "../../../components/StatusBadge";
import { EmptyState, ErrorState } from "../../../components/EmptyState";
import { InlineSpinner } from "../../../components/Spinner";
import { clientDisplayName, formatDate } from "../../../lib/format";
import { InstrumentFormModal } from "./InstrumentFormModal";
import { useAuth } from "../../../auth/AuthContext";

type Situacao = "EXPIRED" | "DUE_SOON" | "VALID" | "IN_MAINTENANCE" | "SEM_DATA";

const ROTULO: Record<Situacao, string> = {
  EXPIRED: "Vencido",
  DUE_SOON: "Vence em até 30 dias",
  VALID: "Em dia",
  IN_MAINTENANCE: "Em manutenção",
  SEM_DATA: "Sem data",
};

interface GrupoDoCliente {
  id: string;
  nome: string;
  ativos: AtivoDaArvore[];
}

/** Sem data de vencimento nao da' para dizer que esta "em dia" - a tela diz que falta a data. */
function situacaoDoPonto(p: PontoDaArvore): Situacao {
  return p.nextDueDate ? p.derivedStatus ?? "VALID" : "SEM_DATA";
}

/** A data do ativo com pontos e' a do ponto que vence primeiro; sem pontos, a dele mesmo. */
function proximaDoAtivo(a: AtivoDaArvore): string | null {
  const pontos = a.instrumentCalibrationPoints;
  if (pontos.length === 0) return a.nextDueDate;
  const datas = pontos.map((p) => p.nextDueDate).filter((d): d is string => !!d);
  return datas.length > 0 ? datas.reduce((menor, d) => (d < menor ? d : menor)) : null;
}

function situacaoDoAtivo(a: AtivoDaArvore): Situacao {
  if (a.status === "IN_MAINTENANCE") return "IN_MAINTENANCE";
  const pior = a.derivedStatus ?? "VALID";
  // Um ponto vencido manda no ativo; mas "em dia" so se todos os pontos tiverem data.
  if (pior !== "VALID") return pior;
  const faltaData =
    a.instrumentCalibrationPoints.length > 0
      ? a.instrumentCalibrationPoints.some((p) => !p.nextDueDate)
      : !a.nextDueDate;
  return faltaData ? "SEM_DATA" : "VALID";
}

function Selo({ situacao }: { situacao: Situacao }) {
  return <StatusBadge status={situacao === "SEM_DATA" ? "INACTIVE" : situacao} label={ROTULO[situacao]} />;
}

function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

// O que esta aberto fica guardado na aba do navegador: abrir um ativo e voltar nao pode
// fechar a arvore em que a pessoa estava.
const CHAVE_ABERTOS = "optiprocess:ativos-abertos";

function lerAbertos(): string[] {
  try {
    const salvo = JSON.parse(sessionStorage.getItem(CHAVE_ABERTOS) ?? "[]");
    return Array.isArray(salvo) ? salvo : [];
  } catch {
    return [];
  }
}

export default function InstrumentsList() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const canManage = user?.role === "ADMIN" || user?.role === "TECHNICIAN";

  // Link "Ativos" na ficha do cliente: mostra so a arvore dele, ja aberta.
  const clienteDoLink = searchParams.get("clientId");

  const [busca, setBusca] = useState("");
  const [situacao, setSituacao] = useState<Situacao | "">("");
  const [abertos, setAbertos] = useState<Set<string>>(() => new Set(lerAbertos()));
  // null = janela fechada; "" = novo ativo sem cliente escolhido.
  const [novoAtivoPara, setNovoAtivoPara] = useState<string | null>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(CHAVE_ABERTOS, JSON.stringify([...abertos]));
    } catch {
      // Navegacao privada: a arvore so nao lembra o que estava aberto.
    }
  }, [abertos]);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["instruments", "arvore"],
    queryFn: listInstrumentTree,
  });

  const clientes = useMemo<GrupoDoCliente[]>(() => {
    const porId = new Map<string, GrupoDoCliente>();
    for (const ativo of data ?? []) {
      const grupo = porId.get(ativo.clientId) ?? { id: ativo.clientId, nome: clientDisplayName(ativo.client), ativos: [] };
      grupo.ativos.push(ativo);
      porId.set(ativo.clientId, grupo);
    }
    return [...porId.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [data]);

  const filtrando = busca.trim() !== "" || situacao !== "";

  const visiveis = useMemo<GrupoDoCliente[]>(() => {
    const termo = semAcento(busca.trim());
    return clientes
      .filter((c) => !clienteDoLink || c.id === clienteDoLink)
      .map((c) => {
        const clienteBate = termo !== "" && semAcento(c.nome).includes(termo);
        const ativos = c.ativos.filter((a) => {
          const texto = [
            a.tag, a.description, a.type, a.manufacturer, a.model, a.serialNumber, a.installationLocation,
            ...a.instrumentCalibrationPoints.map((p) => p.label),
          ];
          const bateBusca = termo === "" || clienteBate || texto.some((t) => t && semAcento(t).includes(termo));
          const bateSituacao =
            situacao === "" ||
            situacaoDoAtivo(a) === situacao ||
            a.instrumentCalibrationPoints.some((p) => situacaoDoPonto(p) === situacao);
          return bateBusca && bateSituacao;
        });
        return { ...c, ativos };
      })
      .filter((c) => c.ativos.length > 0);
  }, [clientes, clienteDoLink, busca, situacao]);

  function alternar(chave: string) {
    setAbertos((atual) => {
      const novo = new Set(atual);
      if (!novo.delete(chave)) novo.add(chave);
      return novo;
    });
  }

  const nomeDoLink = clienteDoLink ? clientes.find((c) => c.id === clienteDoLink)?.nome : undefined;

  return (
    <div>
      <PageHeader
        title="Ativos"
        description="Abra o cliente para ver os equipamentos e os pontos de calibração de cada um"
        actions={
          <>
            <button className="btn-outline" onClick={() => navigate("/gestao/instrumentos/cadastros")}>
              <Tags className="h-4 w-4" /> Cadastros técnicos
            </button>
            {canManage && (
              <button className="btn-primary" onClick={() => setNovoAtivoPara(clienteDoLink ?? "")}>
                <Plus className="h-4 w-4" /> Novo ativo
              </button>
            )}
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-graphite-400" />
          <input
            className="input pl-9"
            aria-label="Buscar ativos"
            placeholder="Buscar por cliente, TAG, equipamento ou ponto..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </div>
        <select
          className="input sm:w-60"
          aria-label="Situação"
          value={situacao}
          onChange={(e) => setSituacao(e.target.value as Situacao | "")}
        >
          <option value="">Todas as situações</option>
          <option value="EXPIRED">{ROTULO.EXPIRED}</option>
          <option value="DUE_SOON">{ROTULO.DUE_SOON}</option>
          <option value="VALID">{ROTULO.VALID}</option>
          <option value="SEM_DATA">{ROTULO.SEM_DATA}</option>
          <option value="IN_MAINTENANCE">{ROTULO.IN_MAINTENANCE}</option>
        </select>
      </div>

      {clienteDoLink && !isLoading && (
        <button
          type="button"
          className="mb-4 inline-flex items-center gap-2 rounded-full border border-navy-200 bg-navy-50 px-3 py-1 text-sm text-navy-800 hover:bg-navy-100"
          onClick={() => setSearchParams({}, { replace: true })}
        >
          {nomeDoLink ? `Só ${nomeDoLink}` : "Só um cliente"} · Ver todos os clientes <X className="h-3.5 w-3.5" />
        </button>
      )}

      {isLoading ? (
        <InlineSpinner label="Carregando ativos..." />
      ) : error ? (
        <ErrorState message={getApiErrorMessage(error)} onRetry={() => refetch()} />
      ) : visiveis.length === 0 ? (
        <EmptyState
          title={
            filtrando
              ? "Nenhum ativo encontrado"
              : clienteDoLink
                ? "Este cliente ainda não tem ativos"
                : "Nenhum ativo cadastrado"
          }
          description={filtrando ? "Mude a busca ou a situação escolhida." : "Cadastre o primeiro equipamento em Novo ativo."}
        />
      ) : (
        <div className="space-y-3">
          {visiveis.map((cliente) => (
            <ArvoreDoCliente
              key={cliente.id}
              cliente={cliente}
              // Buscando ou vindo da ficha do cliente, o resultado ja aparece aberto.
              aberto={filtrando || cliente.id === clienteDoLink || abertos.has(cliente.id)}
              podeFechar={!filtrando && cliente.id !== clienteDoLink}
              ativosAbertos={abertos}
              pontosSempreAbertos={filtrando}
              canManage={canManage}
              onAlternar={alternar}
              onNovoAtivo={() => setNovoAtivoPara(cliente.id)}
            />
          ))}
        </div>
      )}

      <InstrumentFormModal
        open={novoAtivoPara !== null}
        initialClientId={novoAtivoPara || undefined}
        onClose={() => setNovoAtivoPara(null)}
        onSaved={(instrument) => {
          setNovoAtivoPara(null);
          setAbertos((atual) => new Set(atual).add(instrument.clientId));
          queryClient.invalidateQueries({ queryKey: ["instruments"] });
          navigate(`/gestao/instrumentos/${instrument.id}`);
        }}
      />
    </div>
  );
}

function ArvoreDoCliente({
  cliente,
  aberto,
  podeFechar,
  ativosAbertos,
  pontosSempreAbertos,
  canManage,
  onAlternar,
  onNovoAtivo,
}: {
  cliente: GrupoDoCliente;
  aberto: boolean;
  podeFechar: boolean;
  ativosAbertos: Set<string>;
  pontosSempreAbertos: boolean;
  canManage: boolean;
  onAlternar: (chave: string) => void;
  onNovoAtivo: () => void;
}) {
  const situacoes = cliente.ativos.map(situacaoDoAtivo);
  const vencidos = situacoes.filter((s) => s === "EXPIRED").length;
  const aVencer = situacoes.filter((s) => s === "DUE_SOON").length;
  const pontos = cliente.ativos.reduce((n, a) => n + a.instrumentCalibrationPoints.length, 0);

  return (
    <section className="card overflow-hidden">
      <button
        type="button"
        className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-gray-50 disabled:cursor-default disabled:hover:bg-transparent"
        aria-expanded={aberto}
        disabled={!podeFechar}
        onClick={() => onAlternar(cliente.id)}
      >
        {aberto ? <ChevronDown className="h-5 w-5 shrink-0 text-graphite-400" /> : <ChevronRight className="h-5 w-5 shrink-0 text-graphite-400" />}
        <span className="hidden rounded-lg bg-navy-50 p-2 text-navy-700 sm:block">
          <Building2 className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-navy-900">{cliente.nome}</span>
          <span className="block text-xs text-graphite-500">
            {cliente.ativos.length} {cliente.ativos.length === 1 ? "equipamento" : "equipamentos"} · {pontos}{" "}
            {pontos === 1 ? "ponto de calibração" : "pontos de calibração"}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-2">
          {vencidos > 0 && <StatusBadge status="EXPIRED" label={`${vencidos} ${vencidos === 1 ? "vencido" : "vencidos"}`} />}
          {aVencer > 0 && <StatusBadge status="DUE_SOON" label={`${aVencer} a vencer`} />}
        </span>
      </button>

      {aberto && (
        <div className="border-t border-gray-100 px-3 pb-3 pt-1 sm:px-4">
          {/* A linha vertical liga cada equipamento ao cliente, e cada ponto ao equipamento. */}
          <ul className="ml-2 border-l border-gray-200 sm:ml-6">
            {cliente.ativos.map((ativo) => (
              <LinhaDoAtivo
                key={ativo.id}
                ativo={ativo}
                aberto={pontosSempreAbertos || ativosAbertos.has(ativo.id)}
                podeFechar={!pontosSempreAbertos}
                canManage={canManage}
                onAlternar={() => onAlternar(ativo.id)}
              />
            ))}
          </ul>
          {canManage && (
            <button type="button" className="btn-ghost btn-sm ml-2 mt-1 sm:ml-6" onClick={onNovoAtivo}>
              <Plus className="h-4 w-4" /> Novo ativo neste cliente
            </button>
          )}
        </div>
      )}
    </section>
  );
}

function LinhaDoAtivo({
  ativo,
  aberto,
  podeFechar,
  canManage,
  onAlternar,
}: {
  ativo: AtivoDaArvore;
  aberto: boolean;
  podeFechar: boolean;
  canManage: boolean;
  onAlternar: () => void;
}) {
  const pontos = ativo.instrumentCalibrationPoints;
  const situacao = situacaoDoAtivo(ativo);
  const proxima = proximaDoAtivo(ativo);
  const ficha = `/gestao/instrumentos/${ativo.id}`;
  const detalhe = [ativo.tag, ativo.type !== "A definir" ? ativo.type : null, ativo.installationLocation].filter(Boolean).join(" · ");

  return (
    <li className="border-b border-gray-100 last:border-b-0">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2.5 pl-1 sm:pl-2">
        <button
          type="button"
          className="rounded p-1.5 text-graphite-400 hover:bg-gray-100 hover:text-navy-700 disabled:hover:bg-transparent"
          aria-expanded={aberto}
          aria-label={`${aberto ? "Fechar" : "Abrir"} pontos de ${ativo.description || ativo.tag || ativo.type}`}
          disabled={!podeFechar}
          onClick={onAlternar}
        >
          {aberto ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </button>
        {ativo.photoUrl ? (
          <img src={ativo.photoUrl} alt="" className="h-9 w-9 shrink-0 rounded-md border border-gray-200 object-cover" />
        ) : (
          <Gauge className="h-5 w-5 shrink-0 text-navy-500" />
        )}
        <Link to={ficha} className="min-w-0 flex-1 basis-40 hover:underline">
          <span className="block font-medium text-navy-900">{ativo.description || ativo.type}</span>
          <span className="block text-xs text-graphite-500">{detalhe || "Sem TAG"}</span>
        </Link>
        <span className="ml-9 flex flex-wrap items-center gap-x-3 gap-y-1 sm:ml-0">
          <span className="text-xs text-graphite-500">
            {pontos.length === 0 ? "Sem pontos" : `${pontos.length} ${pontos.length === 1 ? "ponto" : "pontos"}`}
            {proxima && ` · Próxima: ${formatDate(proxima)}`}
          </span>
          <Selo situacao={situacao} />
          {canManage && pontos.length > 0 && (situacao === "EXPIRED" || situacao === "DUE_SOON") && (
            <Link
              to={`/gestao/calibracoes/novo?clientId=${ativo.clientId}&instrumentId=${ativo.id}`}
              className="btn-ghost btn-sm whitespace-nowrap"
            >
              <BadgeCheck className="h-4 w-4" /> Gerar calibração
            </Link>
          )}
        </span>
      </div>

      {aberto && (
        <div className="mb-2 ml-4 border-l border-gray-200 pl-3 sm:ml-6 sm:pl-4">
          {pontos.length === 0 ? (
            <p className="py-2 text-sm text-graphite-500">
              Nenhum ponto de calibração cadastrado.{" "}
              {canManage && (
                <Link to={`${ficha}?aba=points`} className="font-medium text-navy-700 hover:underline">
                  Cadastrar pontos
                </Link>
              )}
            </p>
          ) : (
            <>
              <ul>
                {pontos.map((p) => (
                  <LinhaDoPonto key={p.id} ponto={p} />
                ))}
              </ul>
              <Link to={`${ficha}?aba=points`} className="inline-block py-1.5 text-sm font-medium text-navy-700 hover:underline">
                {canManage ? "Incluir ou editar pontos" : "Ver pontos na ficha"}
              </Link>
            </>
          )}
        </div>
      )}
    </li>
  );
}

function LinhaDoPonto({ ponto }: { ponto: PontoDaArvore }) {
  const faixa = [ponto.measurementRange, ponto.unit].filter(Boolean).join(" ");
  const detalhe = [ponto.measurementType?.name, ponto.sensorType?.name, faixa].filter(Boolean).join(" · ");
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
      <CircleDot className="h-4 w-4 shrink-0 text-graphite-400" />
      <span className="min-w-0 flex-1 basis-40">
        <span className="block text-graphite-800">{ponto.label}</span>
        {detalhe && <span className="block text-xs text-graphite-500">{detalhe}</span>}
      </span>
      <span className="ml-7 flex flex-wrap items-center gap-x-3 gap-y-1 sm:ml-0">
        <span className="text-xs text-graphite-500">
          Última: {formatDate(ponto.lastCalibrationDate)} · Próxima: {formatDate(ponto.nextDueDate)}
        </span>
        <Selo situacao={situacaoDoPonto(ponto)} />
      </span>
    </li>
  );
}
