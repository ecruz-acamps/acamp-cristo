"use client";
import Link from "next/link";
import { useActionState } from "react";
import type { Estado } from "./acoes";

const CAMISETAS = ["PP", "P", "M", "G", "GG", "X1", "X2", "X3", "XG", "X4"];
const FORMAS = ["DINHEIRO", "PIX", "DÉBITO", "ISENTO", "PAGO OUTRA MISSAO"];

export function Formulario({ salvar, valores, nucleos, base, desabilitado, nova }: {
  salvar: (e: Estado, d: FormData) => Promise<Estado>; valores: Record<string, string>;
  nucleos: { id: string; nome: string }[]; base: string; desabilitado?: boolean; nova?: boolean;
}) {
  const [estado, enviar, enviando] = useActionState(salvar, { vez: 0 });
  const v = estado.valores ?? valores;
  const campo = (nome: string, rotulo: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block text-sm font-medium">{rotulo}<input className="input mt-1" name={nome} defaultValue={v[nome] ?? ""} maxLength={200} {...extra} /></label>);
  return (
    <form className="col" action={enviar} key={estado.vez}>
      {estado.erro && <p className="erro">{estado.erro}</p>}
      {estado.existe && (<><p><Link href={`${base}/${estado.existe}`}>Abrir a ficha dessa pessoa</Link></p>
        <label className="termo"><input type="checkbox" name="homonimo" value="1" /> É outra pessoa com o mesmo nome</label></>)}
      <fieldset className="grid gap-3 sm:grid-cols-2" disabled={desabilitado}>
        {campo("numero", "Nº da ficha (vazio = próximo)", { inputMode: "numeric" })}
        <label className="block text-sm font-medium">Núcleo<select className="input mt-1" name="nucleo" defaultValue={v.nucleo ?? ""}><option value="">—</option>{nucleos.map((n) => <option key={n.id} value={n.id}>{n.nome}</option>)}</select></label>
        {campo("nome", "Nome completo", { required: true, maxLength: 150 })}
        {campo("nascimento", "Data de nascimento", { type: "date", required: true })}
        <label className="block text-sm font-medium">Sexo<select className="input mt-1" name="sexo" required defaultValue={v.sexo ?? ""}><option value="">—</option><option value="masculino">Masculino</option><option value="feminino">Feminino</option></select></label>
        {campo("telefone", "Celular", { required: true, inputMode: "tel" })}
        {campo("cpf", "CPF")}
        {campo("endereco", "Endereço")}
        {campo("bairro", "Bairro")}
        {campo("cidade", "Cidade", { required: true })}
        {campo("uf", "UF", { required: true, maxLength: 2 })}
        {campo("altura", "Altura (m)", { inputMode: "decimal" })}
        {campo("peso", "Peso (kg)", { inputMode: "decimal" })}
        <label className="block text-sm font-medium">Camiseta<select className="input mt-1" name="camiseta" defaultValue={v.camiseta ?? ""}><option value="">—</option>{CAMISETAS.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="block text-sm font-medium">Forma de pagamento<select className="input mt-1" name="forma" defaultValue={v.forma ?? ""}><option value="">—</option>{FORMAS.map((f) => <option key={f}>{f}</option>)}</select></label>
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="pago" value="1" defaultChecked={!!v.pago} /> Pago (no PIX, só depois de conferir o comprovante)</label>
        <label className="block text-sm font-medium sm:col-span-2">Observação<textarea className="input mt-1" name="observacao" rows={3} maxLength={1000} defaultValue={v.observacao ?? ""} /></label>
        {!desabilitado && <button className="btn-primary px-4 py-2 text-sm justify-self-start" disabled={enviando}>{nova ? "Cadastrar ficha" : "Salvar ficha"}</button>}
      </fieldset>
    </form>
  );
}
