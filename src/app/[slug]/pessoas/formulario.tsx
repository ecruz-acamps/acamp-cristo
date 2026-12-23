const CAMISETAS = ["PP", "P", "M", "G", "GG", "X1", "X2", "X3", "XG", "X4"];
const TEXTOS = [["celular", "Celular"], ["cpf", "CPF"], ["email", "E-mail"], ["nascimento", "Data de nascimento"],
  ["cidade", "Cidade"], ["bairro", "Bairro"], ["endereco", "Endereço"], ["paroquia", "Paróquia"]] as const;

export function Campos({ p = {} }: { p?: Record<string, string | null> }) {
  return (<>
    <label>Nome completo<input name="nome" required minLength={3} maxLength={200} defaultValue={p.nome ?? ""} /></label>
    {TEXTOS.map(([k, rotulo]) => <label key={k}>{rotulo}<input name={k} maxLength={200} defaultValue={p[k] ?? ""} /></label>)}
    <label>Sexo<select name="sexo" defaultValue={p.sexo ?? ""}><option value="">—</option><option value="masculino">Masculino</option><option value="feminino">Feminino</option></select></label>
    <label>Camiseta<select name="camiseta" defaultValue={p.camiseta ?? ""}><option value="">—</option>{CAMISETAS.map((c) => <option key={c}>{c}</option>)}</select></label>
  </>);
}
