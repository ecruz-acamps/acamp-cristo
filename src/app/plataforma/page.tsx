import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { exigirConta, souPlataforma } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { gerarHash } from "@/lib/senha.mjs";
import perfis from "@/lib/perfis.json";
import { Aviso, Titulo } from "../ui";

const ERROS: Record<string, string> = {
  dados: "Confira os dados: endereço com letras minúsculas, números e hífen (2 a 41), e senha provisória de 10 caracteres ou mais.",
  endereco: "Esse endereço já está em uso ou é reservado pelo sistema.",
};

async function exigirPlataforma() {
  const contaId = await exigirConta();
  if (!(await souPlataforma(contaId))) notFound();
  return contaId;
}

async function criar(dados: FormData) {
  "use server";
  const contaId = await exigirPlataforma();
  const t = (k: string) => String(dados.get(k) ?? "").trim();
  const slug = t("slug").toLowerCase(), nome = t("nome"), email = t("email").toLowerCase(), admin = t("admin");
  const senha = String(dados.get("senha") ?? "");
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(slug) || !nome || nome.length > 100 || !admin || !/^[^@\s]+@[^@\s]+$/.test(email)
    || senha.length < 10 || senha.length > 200) redirect("/plataforma?erro=dados");
  const hash = await gerarHash(senha);
  try {
    await noContexto(contaId, "", (tx) => tx`select app.plataforma_criar(${slug}, ${nome}, ${email}, ${admin}, ${hash}, ${tx.json(perfis)})`);
  } catch (e) {
    const codigo = (e as { code?: string }).code; // 23505 repetido, 23514 reservado
    if (codigo === "23505" || codigo === "23514") redirect("/plataforma?erro=endereco");
    throw e;
  }
  redirect("/plataforma?ok=criado");
}

async function renomear(dados: FormData) {
  "use server";
  const contaId = await exigirPlataforma();
  const id = String(dados.get("id") ?? ""), nome = String(dados.get("nome") ?? "").trim();
  if (!/^[0-9a-f-]{36}$/.test(id) || !nome || nome.length > 100) redirect("/plataforma?erro=dados");
  await noContexto(contaId, "", (tx) => tx`select app.plataforma_renomear(${id}, ${nome})`);
  redirect("/plataforma?ok=salvo");
}

export default async function Plataforma({ searchParams }: { searchParams: Promise<{ erro?: string; ok?: string }> }) {
  const contaId = await exigirPlataforma();
  const { erro, ok } = await searchParams;
  const lista = await noContexto(contaId, "", (tx) => tx`select * from app.plataforma_listar()`);
  const rotulo = "block text-sm font-medium";
  return (
    <main data-tela className="mx-auto max-w-3xl p-4 md:p-6">
      <p className="mb-3 flex flex-wrap gap-x-5"><Link href="/" className="btn-link text-sm">Voltar aos meus acampamentos</Link>
        <Link href="/plataforma/acesso" className="btn-link text-sm">Login Google e Microsoft, endereço e e-mail</Link></p>
      <Titulo texto="Acampamentos" sub="Cada acampamento tem dados, usuários e configurações separados." />
      {ok && <Aviso>{ok === "criado" ? "✓ Acampamento criado." : "✓ Salvo."}</Aviso>}
      {erro && ERROS[erro] && <Aviso erro>{ERROS[erro]}</Aviso>}
      <div className="space-y-2 mb-6">
        {lista.map((a) => (
          <details key={a.id} className="card p-4">
            <summary className="cursor-pointer text-sm"><span className="font-medium">{a.nome}</span>{" "}
              <span className="text-xs text-[var(--ink-soft)]/70">/{a.slug}, {Number(a.usuarios)} usuário(s)</span></summary>
            <p className="mt-2 text-xs break-words">Administradores: {a.administradores ?? "nenhum"}</p>
            <form action={renomear} className="mt-3 flex flex-wrap gap-2">
              <input type="hidden" name="id" value={a.id} />
              <input name="nome" defaultValue={a.nome} aria-label="Nome do acampamento" required maxLength={100} className="input w-full sm:w-80" />
              <button className="btn-primary px-4 py-2 text-sm">Renomear</button>
            </form>
          </details>
        ))}
      </div>
      <div className="card p-4">
        <h2 className="font-medium text-[var(--ink)] mb-3">Novo acampamento</h2>
        <form action={criar} className="grid gap-3 sm:grid-cols-2">
          <label className={rotulo}>Nome<input name="nome" required maxLength={100} className="input mt-1" /></label>
          <label className={rotulo}>Endereço (ex.: sao-jose)<input name="slug" required pattern="[a-z0-9][a-z0-9\-]{1,40}" autoCapitalize="none" className="input mt-1" /></label>
          <label className={rotulo}>Nome do administrador<input name="admin" required maxLength={120} className="input mt-1" /></label>
          <label className={rotulo}>E-mail do administrador<input name="email" type="email" required className="input mt-1" /></label>
          <label className={`${rotulo} sm:col-span-2`}>Senha provisória (mín. 10)<input name="senha" type="password" minLength={10} autoComplete="new-password" required className="input mt-1" /></label>
          <button className="btn-primary px-4 py-2 text-sm justify-self-start">Criar acampamento</button>
        </form>
        <p className="mt-2 text-xs text-[var(--ink-soft)]/70">Se o e-mail já tiver conta, a senha atual é mantida.</p>
      </div>
    </main>
  );
}
