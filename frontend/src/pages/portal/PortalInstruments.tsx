import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Tags } from "lucide-react";
import { listInstrumentTree } from "../../api/instruments";
import { getApiErrorMessage } from "../../api/client";
import {
  filtrarArvore,
  FiltrosDaArvore,
  LinhaDoAtivo,
  montarArvore,
  useAbertos,
  type Situacao,
} from "../../components/ArvoreDeAtivos";
import { PageHeader } from "../../components/PageHeader";
import { EmptyState, ErrorState } from "../../components/EmptyState";
import { InlineSpinner } from "../../components/Spinner";
import { PortalInstrumentFormModal } from "./PortalInstrumentFormModal";

/** A mesma arvore da gestao, sem o nivel do cliente: o servidor so devolve os ativos da
 * empresa de quem entrou. */
export default function PortalInstruments() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [busca, setBusca] = useState("");
  const [situacao, setSituacao] = useState<Situacao | "">("");
  // null = janela fechada; com parentId, o novo ativo ja nasce dentro daquela maquina.
  const [novoAtivoEm, setNovoAtivoEm] = useState<{ parentId?: string } | null>(null);
  const { abertos, alternar, abrir } = useAbertos("optiprocess:portal-ativos-abertos");

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["instruments", "arvore"],
    queryFn: listInstrumentTree,
  });

  const filtrando = busca.trim() !== "" || situacao !== "";
  const arvore = filtrarArvore(montarArvore(data ?? []), busca, situacao);

  return (
    <div>
      <PageHeader
        title="Meus ativos"
        description="Abra o equipamento para ver os pontos de calibração e o vencimento de cada um"
        actions={
          <>
            <button className="btn-outline" onClick={() => navigate("/portal/instrumentos/cadastros")}>
              <Tags className="h-4 w-4" /> Cadastros técnicos
            </button>
            <button className="btn-primary" onClick={() => setNovoAtivoEm({})}>
              <Plus className="h-4 w-4" /> Novo ativo
            </button>
          </>
        }
      />

      <FiltrosDaArvore
        busca={busca}
        situacao={situacao}
        dicaDaBusca="Buscar por TAG, equipamento ou ponto..."
        onBusca={setBusca}
        onSituacao={setSituacao}
      />

      {isLoading ? (
        <InlineSpinner label="Carregando ativos..." />
      ) : error ? (
        <ErrorState message={getApiErrorMessage(error)} onRetry={() => refetch()} />
      ) : arvore.length === 0 ? (
        <EmptyState
          title={filtrando ? "Nenhum ativo encontrado" : "Nenhum ativo cadastrado"}
          description={filtrando ? "Mude a busca ou a situação escolhida." : "Cadastre o primeiro equipamento em Novo ativo."}
        />
      ) : (
        <ul className="card px-2 py-1 sm:px-4">
          {arvore.map((no) => (
            <LinhaDoAtivo
              key={no.ativo.id}
              no={no}
              base="/portal/instrumentos"
              abertos={abertos}
              tudoAberto={filtrando}
              podeEditar
              onAlternar={alternar}
              onNovoDentro={(ativo) => setNovoAtivoEm({ parentId: ativo.id })}
            />
          ))}
        </ul>
      )}

      <PortalInstrumentFormModal
        open={novoAtivoEm !== null}
        initialParentId={novoAtivoEm?.parentId}
        onClose={() => setNovoAtivoEm(null)}
        onSaved={(instrument) => {
          setNovoAtivoEm(null);
          if (instrument.parentId) abrir(instrument.parentId);
          queryClient.invalidateQueries({ queryKey: ["instruments"] });
          navigate(`/portal/instrumentos/${instrument.id}`);
        }}
      />
    </div>
  );
}
