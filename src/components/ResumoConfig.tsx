import { CATEGORIAS, NIVEL_NOME } from "@/data/catalogo";
import { slotsDaRodada, type ConfigRodada } from "@/lib/rodada";

const INTENSIDADE: Record<number, string> = { 1: "Só leve", 2: "Leve e médio", 3: "Todos os níveis" };
const VALIDADE: Record<number, string> = { 24: "24 horas", 72: "72 horas", 168: "7 dias" };

/** Opções da rodada, visíveis para os dois antes de responder. */
export function ResumoConfig({ config }: { config: ConfigRodada }) {
  const ativas = CATEGORIAS.filter((c) => config.categorias.includes(c.id));
  return (
    <dl className="grid gap-3 text-sm">
      <div>
        <dt className="text-suave">Intensidade máxima</dt>
        <dd className="font-medium">{INTENSIDADE[config.intensidadeMax]}</dd>
      </div>
      <div>
        <dt className="text-suave">Categorias</dt>
        <dd className="font-medium">{ativas.map((c) => c.nome).join(", ")}</dd>
      </div>
      {config.personalizados.length > 0 && (
        <div>
          <dt className="text-suave">Itens de vocês</dt>
          <dd>
            <ul className="mt-1 space-y-1">
              {config.personalizados.map((p, i) => (
                <li key={i} className="font-medium">
                  {p.rotulo}{" "}
                  <span className="text-suave">
                    · {NIVEL_NOME[p.nivel].toLowerCase()}
                    {p.tipo === "d" ? " · com quem faz e quem recebe" : ""}
                  </span>
                </li>
              ))}
            </ul>
          </dd>
        </div>
      )}
      <div>
        <dt className="text-suave">Transparência anti-trapaça</dt>
        <dd className="font-medium">
          {config.transparencia ? "Ligada: o resultado mostra quanto cada um marcou" : "Desligada"}
        </dd>
      </div>
      <div className="flex gap-6">
        <div>
          <dt className="text-suave">Validade</dt>
          <dd className="font-medium">{VALIDADE[config.validadeHoras]}</dd>
        </div>
        <div>
          <dt className="text-suave">Respostas</dt>
          <dd className="font-medium">{slotsDaRodada(config).length}</dd>
        </div>
      </div>
    </dl>
  );
}
