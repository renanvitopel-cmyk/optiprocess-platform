import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BadgeCheck, ChevronDown, ChevronRight, CircleDot, Gauge, Search } from "lucide-react";
import type { AtivoDaArvore, PontoDaArvore } from "../api/instruments";
import { StatusBadge } from "./StatusBadge";
import { formatDate } from "../lib/format";

// Pecas da arvore de ativos (equipamento > pontos de calibracao), usadas na gestao, onde
// ficam dentro de cada cliente, e no portal, onde o cliente ve so os dele.

export type Situacao = "EXPIRED" | "DUE_SOON" | "VALID" | "IN_MAINTENANCE" | "SEM_DATA";

export const ROTULO: Record<Situacao, string> = {
  EXPIRED: "Vencido",
  DUE_SOON: "Vence em até 30 dias",
  VALID: "Em dia",
  IN_MAINTENANCE: "Em manutenção",
  SEM_DATA: "Sem data",
};

/** Sem data de vencimento nao da' para dizer que esta "em dia" - a tela diz que falta a data. */
export function situacaoDoPonto(p: PontoDaArvore): Situacao {
  return p.nextDueDate ? p.derivedStatus ?? "VALID" : "SEM_DATA";
}

/** A data do ativo com pontos e' a do ponto que vence primeiro; sem pontos, a dele mesmo. */
function proximaDoAtivo(a: AtivoDaArvore): string | null {
  const pontos = a.instrumentCalibrationPoints;
  if (pontos.length === 0) return a.nextDueDate;
  const datas = pontos.map((p) => p.nextDueDate).filter((d): d is string => !!d);
  return datas.length > 0 ? datas.reduce((menor, d) => (d < menor ? d : menor)) : null;
}

export function situacaoDoAtivo(a: AtivoDaArvore): Situacao {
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

export function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

// O que esta aberto fica guardado na aba do navegador: abrir um ativo e voltar nao pode
// fechar a arvore em que a pessoa estava.
function lerAbertos(chave: string): string[] {
  try {
    const salvo = JSON.parse(sessionStorage.getItem(chave) ?? "[]");
    return Array.isArray(salvo) ? salvo : [];
  } catch {
    return [];
  }
}

/** Quais clientes e ativos estao abertos, lembrado enquanto a aba do navegador existir. */
export function useAbertos(chave: string) {
  const [abertos, setAbertos] = useState<Set<string>>(() => new Set(lerAbertos(chave)));

  useEffect(() => {
    try {
      sessionStorage.setItem(chave, JSON.stringify([...abertos]));
    } catch {
      // Navegacao privada: a arvore so nao lembra o que estava aberto.
    }
  }, [chave, abertos]);

  function alternar(id: string) {
    setAbertos((atual) => {
      const novo = new Set(atual);
      if (!novo.delete(id)) novo.add(id);
      return novo;
    });
  }
  function abrir(id: string) {
    setAbertos((atual) => new Set(atual).add(id));
  }
  return { abertos, alternar, abrir };
}

/** O ativo entra no resultado se ele, ou algum ponto dele, bater com a busca e a situacao. */
export function ativoCorresponde(a: AtivoDaArvore, busca: string, situacao: Situacao | ""): boolean {
  const termo = semAcento(busca.trim());
  const textos = [
    a.tag, a.description, a.type, a.manufacturer, a.model, a.serialNumber, a.installationLocation,
    ...a.instrumentCalibrationPoints.map((p) => p.label),
  ];
  const bateBusca = termo === "" || textos.some((t) => t && semAcento(t).includes(termo));
  const bateSituacao =
    situacao === "" ||
    situacaoDoAtivo(a) === situacao ||
    a.instrumentCalibrationPoints.some((p) => situacaoDoPonto(p) === situacao);
  return bateBusca && bateSituacao;
}

/** Busca e filtro de situacao, iguais na gestao e no portal. */
export function FiltrosDaArvore({
  busca,
  situacao,
  dicaDaBusca,
  onBusca,
  onSituacao,
}: {
  busca: string;
  situacao: Situacao | "";
  dicaDaBusca: string;
  onBusca: (v: string) => void;
  onSituacao: (v: Situacao | "") => void;
}) {
  return (
    <div className="mb-4 flex flex-col gap-3 sm:flex-row">
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-graphite-400" />
        <input
          className="input pl-9"
          aria-label="Buscar ativos"
          placeholder={dicaDaBusca}
          value={busca}
          onChange={(e) => onBusca(e.target.value)}
        />
      </div>
      <select
        className="input sm:w-60"
        aria-label="Situação"
        value={situacao}
        onChange={(e) => onSituacao(e.target.value as Situacao | "")}
      >
        <option value="">Todas as situações</option>
        <option value="EXPIRED">{ROTULO.EXPIRED}</option>
        <option value="DUE_SOON">{ROTULO.DUE_SOON}</option>
        <option value="VALID">{ROTULO.VALID}</option>
        <option value="SEM_DATA">{ROTULO.SEM_DATA}</option>
        <option value="IN_MAINTENANCE">{ROTULO.IN_MAINTENANCE}</option>
      </select>
    </div>
  );
}

/** Um equipamento e, aberto, os pontos de calibracao dele. */
export function LinhaDoAtivo({
  ativo,
  base,
  aberto,
  podeFechar,
  podeEditar,
  podeCalibrar = false,
  onAlternar,
}: {
  ativo: AtivoDaArvore;
  /** Onde fica a ficha do ativo: na gestao ou no portal do cliente. */
  base: "/gestao/instrumentos" | "/portal/instrumentos";
  aberto: boolean;
  podeFechar: boolean;
  podeEditar: boolean;
  /** So a equipe da OptiProcess abre uma calibracao. */
  podeCalibrar?: boolean;
  onAlternar: () => void;
}) {
  const pontos = ativo.instrumentCalibrationPoints;
  const situacao = situacaoDoAtivo(ativo);
  const proxima = proximaDoAtivo(ativo);
  const ficha = `${base}/${ativo.id}`;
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
          {podeCalibrar && pontos.length > 0 && (situacao === "EXPIRED" || situacao === "DUE_SOON") && (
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
              {podeEditar && (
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
                {podeEditar ? "Incluir ou editar pontos" : "Ver pontos na ficha"}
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
