import Link from "next/link";
import { redirect } from "next/navigation";
import { exigirConta, meusAcampamentos, sair } from "@/lib/auth";

async function acaoSair() {
  "use server";
  await sair();
  redirect("/login");
}

export default async function Inicio() {
  const lista = await meusAcampamentos(await exigirConta());
  return (<>
    <main className="inicio"><h1>Seus acampamentos</h1>
    <ul className="blocos">{lista.map((a) => <li key={a.id}><Link href={`/${a.slug}`}>{a.nome}</Link></li>)}</ul>
    <p><a href="/conta">Trocar minha senha</a></p>
    <form action={acaoSair}><button>Sair</button></form></main>
  </>);
}
