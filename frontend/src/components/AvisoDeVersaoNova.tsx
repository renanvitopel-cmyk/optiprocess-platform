import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { RefreshCw } from "lucide-react";

const INTERVALO_MINIMO = 2 * 60_000;
const ARQUIVO_PRINCIPAL = /\/assets\/index-[\w-]+\.js/;

/** Arquivo principal com que esta aba foi aberta. O nome muda a cada versao publicada; em
 * desenvolvimento ele nao existe, e o aviso fica desligado. */
const versaoAberta = document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/index-"]')?.src.match(ARQUIVO_PRINCIPAL)?.[0];

let ultimaConsulta = Date.now();

async function saiuVersaoNova(): Promise<boolean> {
  try {
    const resposta = await fetch("/", { cache: "no-store" });
    if (!resposta.ok) return false;
    const publicada = (await resposta.text()).match(ARQUIVO_PRINCIPAL)?.[0];
    return !!publicada && publicada !== versaoAberta;
  } catch {
    return false; // Sem internet ou servidor reiniciando: tenta na proxima.
  }
}

/**
 * Faixa que avisa quando ha uma versao mais nova publicada do que a desta aba. Navegar pelo
 * menu nao troca os arquivos ja carregados, entao uma aba aberta desde antes continua na tela
 * antiga ate alguem recarregar.
 *
 * So' consulta quando a pessoa usa o sistema (volta para a aba ou troca de tela), nunca por
 * tempo: uma aba esquecida aberta nao mantem o servidor acordado. E nao recarrega sozinha,
 * para nao apagar o que estiver sendo digitado.
 */
export function AvisoDeVersaoNova() {
  const { pathname } = useLocation();
  const [temNova, setTemNova] = useState(false);

  useEffect(() => {
    if (!versaoAberta || temNova) return;
    async function consultar() {
      if (document.visibilityState !== "visible" || Date.now() - ultimaConsulta < INTERVALO_MINIMO) return;
      ultimaConsulta = Date.now();
      if (await saiuVersaoNova()) setTemNova(true);
    }
    void consultar();
    document.addEventListener("visibilitychange", consultar);
    window.addEventListener("focus", consultar);
    return () => {
      document.removeEventListener("visibilitychange", consultar);
      window.removeEventListener("focus", consultar);
    };
  }, [pathname, temNova]);

  if (!temNova) return null;
  return (
    <div
      role="status"
      className="sticky top-16 z-10 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-safety-yellow/50 bg-yellow-50 px-4 py-2.5 text-sm text-graphite-700 sm:px-6"
    >
      <p>
        <strong className="font-semibold text-navy-900">Há uma versão nova do sistema.</strong> Salve o que estiver
        preenchendo antes de atualizar.
      </p>
      <button type="button" className="btn-primary btn-sm" onClick={() => window.location.reload()}>
        <RefreshCw className="h-4 w-4" /> Atualizar agora
      </button>
    </div>
  );
}
