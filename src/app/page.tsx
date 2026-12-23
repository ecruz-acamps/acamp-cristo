import Link from "next/link";
import { redirect } from "next/navigation";
import { exigirConta, meusAcampamentos, sair, souPlataforma } from "@/lib/auth";

async function acaoSair() {
  "use server";
  await sair();
  redirect("/login");
}

export default async function Inicio() {
  const conta = await exigirConta();
  const lista = await meusAcampamentos(conta);
  const plataforma = await souPlataforma(conta);
  return (<>
    <main className="inicio"><h1>Seus acampamentos</h1>
    <ul className="blocos">{lista.map((a) => <li key={a.id}><Link href={`/${a.slug}`}>{a.nome}</Link></li>)}</ul>
    {plataforma && <p><Link href="/plataforma">Administrar acampamentos</Link></p>}
    <p><a href="/conta">Trocar minha senha</a></p>
    <form action={acaoSair}><button>Sair</button></form></main>
  </>);
}
