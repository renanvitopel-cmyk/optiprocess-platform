import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import type { Instrument } from "../api/types";

/** Na ficha: em qual maquina o ativo esta e o que ha dentro dele. Sem nada disso, some. */
export function HierarquiaDoAtivo({
  instrument,
  base,
}: {
  instrument: Instrument;
  base: "/gestao/instrumentos" | "/portal/instrumentos";
}) {
  const { parent, children = [] } = instrument;
  if (!parent && children.length === 0) return null;
  return (
    <div className="card space-y-3 p-5">
      {parent && (
        <p className="text-sm text-graphite-600">
          Fica dentro de{" "}
          <Link to={`${base}/${parent.id}`} className="font-medium text-navy-700 hover:underline">
            {parent.description || parent.tag}
          </Link>
        </p>
      )}
      {children.length > 0 && (
        <div>
          <h2 className="font-semibold text-navy-900">Equipamentos dentro deste ativo</h2>
          <ul className="mt-1 divide-y divide-gray-100">
            {children.map((c) => (
              <li key={c.id}>
                <Link to={`${base}/${c.id}`} className="flex items-center justify-between py-2.5 text-sm hover:text-navy-700">
                  <span>
                    <span className="font-medium text-graphite-800">{c.description || c.tag}</span>
                    {c.description && <span className="ml-2 text-xs text-graphite-500">{c.tag}</span>}
                  </span>
                  <ChevronRight className="h-4 w-4 text-graphite-400" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
