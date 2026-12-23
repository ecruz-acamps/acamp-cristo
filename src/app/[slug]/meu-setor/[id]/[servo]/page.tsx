import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { TD, Tabela, Titulo } from "../../../../ui";

export default async function Historico({ params }: { params: Promise<{ slug: string; id: string; servo: string }> }) {
  const { slug, id, servo } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, "quadrante.setor");
  if (![id, servo].every((x) => /^[0-9a-f-]{36}$/.test(x))) notFound();
  const linhas = await noContexto(contaId, acampamento.id, (tx) => tx`select * from app.historico_servo(${servo})`);
  if (!linhas.length) notFound();
  return (
    <div data-tela className="max-w-4xl">
      <Link href={`/${slug}/meu-setor/${id}`} className="btn-link text-sm">← Meu setor</Link>
      <Titulo texto={linhas[0].nome} sub={`Histórico de serviço · ${linhas.length} ${linhas.length === 1 ? "missão" : "missões"}`} />
      <Tabela colunas={["Missão", "Setor", "Função", "Tribo liderada", "Status"]}>
        {linhas.map((l, i) => <tr key={i}><td className={TD}>{l.missao}</td><td className={TD}>{l.setor}</td><td className={TD}>{l.funcao}</td><td className={TD}>{l.tribo ?? "—"}</td>
          <td className={TD}>{l.status === "ATIVO" ? "Ativo" : <span className="text-[var(--signal)]">{l.status}</span>}</td></tr>)}
      </Tabela>
    </div>
  );
}
