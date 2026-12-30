import { forwardRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { listInstrumentTree, type AtivoDaArvore, type AtivoRef } from "../api/instruments";
import { montarArvore, type NoDaArvore } from "./ArvoreDeAtivos";
import { SelectInput } from "./form/Field";

interface Props {
  name: string;
  /** Empresa dona do ativo. No portal nao se informa: o servidor so devolve a do usuario. */
  clientId?: string;
  /** Ativo sendo editado: nem ele nem o que esta dentro dele pode ser o "pai". */
  ativoId?: string;
  /** Onde ele esta hoje: garante a opcao mesmo que esse ativo nao apareca na lista. */
  atual?: AtivoRef | null;
  onChange?: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  onBlur?: (e: React.FocusEvent<HTMLSelectElement>) => void;
}

const nome = (a: Pick<AtivoDaArvore, "tag" | "description">) =>
  a.description && a.tag ? `${a.description} (${a.tag})` : a.description || a.tag || "Sem TAG";

/** De qual maquina ou linha este ativo faz parte. Opcional: em branco, fica direto na empresa. */
export const DentroDeInput = forwardRef<HTMLSelectElement, Props>(function DentroDeInput(
  { clientId, ativoId, atual, ...rest },
  ref,
) {
  const { data } = useQuery({ queryKey: ["instruments", "arvore"], queryFn: listInstrumentTree });

  const options: { value: string; label: string }[] = [];
  function incluir(nos: NoDaArvore[], nivel: number) {
    for (const no of nos) {
      if (no.ativo.id === ativoId) continue; // pula ele e tudo o que esta dentro dele
      options.push({ value: no.ativo.id, label: `${"\u00a0\u00a0\u00a0".repeat(nivel)}${nome(no.ativo)}` });
      incluir(no.filhos, nivel + 1);
    }
  }
  incluir(montarArvore((data ?? []).filter((a) => !clientId || a.clientId === clientId)), 0);
  if (atual && !options.some((o) => o.value === atual.id)) {
    options.unshift({ value: atual.id, label: nome(atual) });
  }

  // Primeiro ativo da empresa: ainda nao ha onde colocar, o campo so confundiria.
  if (data && options.length === 0) return null;

  return (
    <SelectInput
      // Refeito quando a lista chega ou muda de empresa, para mostrar o valor ja escolhido.
      key={`${data ? "com-lista" : "carregando"}-${clientId ?? ""}`}
      ref={ref}
      label="Fica dentro de (opcional)"
      placeholder="Nenhum: direto na empresa"
      hint="A máquina ou linha de que este ativo faz parte. Se ela ainda não existe, cadastre-a antes como um ativo."
      options={options}
      {...rest}
    />
  );
});
