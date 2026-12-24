// Ao subir o servidor, passa a escutar as mudanças de situação (gatilho no banco) para avisar no celular.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.DATABASE_URL) {
    const [{ db }, { avisarFicha }] = await Promise.all([import("./lib/db"), import("./lib/avisos.mjs")]);
    db().listen("ficha_status", (id) => {
      if (/^\d{1,18}$/.test(id)) avisarFicha(db(), id).catch((e) => console.error("Falha ao avisar:", e.message));
    }).catch((e) => console.error("Avisos no celular: não consegui escutar o banco:", e.message));
  }
}
