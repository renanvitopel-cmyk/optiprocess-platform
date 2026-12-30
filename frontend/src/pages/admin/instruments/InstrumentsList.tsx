import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, ChevronDown, ChevronRight, Plus, Tags, X } from "lucide-react";
import { listInstrumentTree, type AtivoDaArvore } from "../../../api/instruments";
import { getApiErrorMessage } from "../../../api/client";
import {
  ativoCorresponde,
  FiltrosDaArvore,
  LinhaDoAtivo,
  semAcento,
  situacaoDoAtivo,
  useAbertos,
  type Situacao,
} from "../../../components/ArvoreDeAtivos";
import { PageHeader } from "../../../components/PageHeader";
import { StatusBadge } from "../../../components/StatusBadge";
import { EmptyState, ErrorState } from "../../../components/EmptyState";
import { InlineSpinner } from "../../../components/Spinner";
import { clientDisplayName } from "../../../lib/format";
import { InstrumentFormModal } from "./InstrumentFormModal";
import { useAuth } from "../../../auth/AuthContext";

interface GrupoDoCliente {
  id: string;
  nome: string;
  ativos: AtivoDaArvore[];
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
  const { abertos, alternar, abrir } = useAbertos("optiprocess:ativos-abertos");
  // null = janela fechada; "" = novo ativo sem cliente escolhido.
  const [novoAtivoPara, setNovoAtivoPara] = useState<string | null>(null);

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
        // Buscar pelo nome do cliente traz todos os ativos dele.
        const ativos = c.ativos.filter((a) => ativoCorresponde(a, clienteBate ? "" : busca, situacao));
        return { ...c, ativos };
      })
      .filter((c) => c.ativos.length > 0);
  }, [clientes, clienteDoLink, busca, situacao]);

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

      <FiltrosDaArvore
        busca={busca}
        situacao={situacao}
        dicaDaBusca="Buscar por cliente, TAG, equipamento ou ponto..."
        onBusca={setBusca}
        onSituacao={setSituacao}
      />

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
          abrir(instrument.clientId);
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
                base="/gestao/instrumentos"
                aberto={pontosSempreAbertos || ativosAbertos.has(ativo.id)}
                podeFechar={!pontosSempreAbertos}
                podeEditar={canManage}
                podeCalibrar={canManage}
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
