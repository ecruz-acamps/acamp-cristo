"use client";
import { useEffect, useRef, useState } from "react";
import { situacaoCep } from "@/lib/cep.mjs";
import { buscarCep } from "@/lib/cep-acao";

/** Dentro de um <form> com o campo "cep": completa rua, bairro e cidade quando o CEP fica completo. */
export function PreencherPorCep() {
  const ref = useRef<HTMLSpanElement>(null);
  const [aviso, setAviso] = useState("");
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    let ultimo = (form.elements.namedItem("cep") as HTMLInputElement | null)?.value.replace(/\D/g, "") ?? "";
    const escrever = (nomes: string[], valor: string) => {
      const campo = nomes.map((n) => form.elements.namedItem(n)).find(Boolean) as HTMLInputElement | undefined;
      if (!campo || !valor) return;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(campo, valor);
      campo.dispatchEvent(new Event("input", { bubbles: true }));
    };
    const ouvir = async (ev: Event) => {
      const alvo = ev.target as HTMLInputElement;
      if (alvo.name !== "cep") return;
      const s = situacaoCep(alvo.value);
      if (s.tipo === "excesso") return setAviso("O CEP tem 8 números. Confira o que foi digitado.");
      if (s.tipo !== "completo" || s.cep === ultimo) return setAviso("");
      ultimo = s.cep;
      setAviso("Procurando o endereço…");
      const r = await buscarCep(s.cep).catch(() => ({ tipo: "falhou" as const }));
      if (ultimo !== s.cep) return;
      if (r.tipo !== "encontrado") return setAviso(r.tipo === "nao-encontrado" ? "CEP não encontrado. Preencha o endereço." : "Não consegui consultar o CEP. Preencha o endereço.");
      setAviso("");
      escrever(["endereco", "logradouro"], r.dados.endereco);
      escrever(["bairro"], r.dados.bairro);
      escrever(["cidade"], r.dados.cidade);
    };
    form.addEventListener("input", ouvir);
    return () => form.removeEventListener("input", ouvir);
  }, []);
  return <span ref={ref} role="status" style={{ fontSize: "0.8rem" }}>{aviso}</span>;
}
