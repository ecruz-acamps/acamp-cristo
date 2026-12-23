const dois = (h) => String(h % 24).padStart(2, "0") + ":00";
export const HORAS = Array.from({ length: 24 }, (_, h) => h);
export const faixa = (h) => `${dois(h)} - ${dois(h + 1)}`;
export function comprovante({ edicao, nome, setor, hora }) {
  return ["Cerco de Jericó — comprovante de inscrição", edicao, "", `Nome: ${nome}`, `Setor: ${setor}`, `Hora de adoração: ${faixa(hora)}`].join("\n");
}
