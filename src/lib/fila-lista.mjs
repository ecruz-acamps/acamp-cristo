// Filtros da fila de espera, usados pela tela e pela exportação.
const normal = (s) => String(s ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const NA_FILA = ["aguardando", "em_contato"];

export async function carregarFila(tx) {
  return tx`select f.id::text, p.posicao::int, f.nome_completo as nome, f.telefone, f.email, f.cidade, f.uf, f.dados->>'bairro' as bairro,
      f.dados->>'sexo' as sexo, f.dados->>'cpf' as cpf, f.status, app.preferencia_ativa(f.id) as preferencia, f.recusas_seguidas as recusas, f.modalidade, m.rotulo,
      extract(year from age(f.data_nascimento))::int as idade,
      to_char(f.entrada_fila_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as desde
    from app.pre_ficha f join app.modalidade m on m.valor = f.modalidade left join app.posicoes() p on p.id = f.id
    order by m.ordem, f.entrada_fila_em, f.id`;
}

export function filtrarFila(linhas, { q = "", status = "fila", modalidade = "", cidade = "", bairro = "", ordem = "", preferencia = "" }) {
  const termo = normal(q), digitos = q.replace(/\D/g, "");
  const lista = linhas.filter((l) =>
    (!modalidade || l.modalidade === modalidade)
    && (!preferencia || !!l.preferencia)
    && (status === "todos" || (status === "fila" ? NA_FILA.includes(l.status) : l.status === status))
    && (!cidade || normal(l.cidade) === normal(cidade))
    && (!bairro || normal(l.bairro) === normal(bairro))
    && (!termo || normal(`${l.nome} ${l.email ?? ""} ${l.cidade} ${l.bairro ?? ""}`).includes(termo)
      || (digitos.length >= 4 && `${l.telefone} ${l.cpf ?? ""}`.replace(/[^\d ]/g, "").includes(digitos))));
  return ordem === "nome" ? [...lista].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")) : lista;
}

export function repetidas(linhas) {
  const n = new Map();
  const chaves = (l) => [l.email && `e:${normal(l.email)}`, l.telefone && `t:${l.telefone.replace(/\D/g, "")}`].filter(Boolean);
  for (const l of linhas) for (const c of chaves(l)) n.set(c, (n.get(c) ?? 0) + 1);
  return new Set(linhas.filter((l) => chaves(l).some((c) => n.get(c) > 1)).map((l) => l.id));
}

/** Célula de CSV que o Excel não interpreta como fórmula. */
export function celula(v) {
  const s = String(v ?? "");
  return `"${(/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replaceAll('"', '""')}"`;
}
