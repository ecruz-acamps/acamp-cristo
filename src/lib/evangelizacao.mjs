export function normalizarCidade(texto) {
    return texto
        .toLowerCase()
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^a-z0-9\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .replace(/^(.+?) sc$/, "$1");
}
export function resolverCidade(texto, mapa) {
    if (!texto)
        return null;
    const chave = normalizarCidade(texto);
    if (!chave)
        return null;
    return mapa.get(chave) ?? null;
}
export function chaveVizinha(a, b) {
    return a < b ? `${a}-${b}` : `${b}-${a}`;
}
export function saoVizinhas(v, a, b) {
    if (a == null || b == null)
        return false;
    return v.has(chaveVizinha(a, b));
}
export function validarEquipe(membros, viz) {
    const avisos = [];
    if (membros.length !== 3)
        avisos.push("TAMANHO");
    if (!membros.some((m) => m.temCarro))
        avisos.push("SEM_CARRO");
    if (membros.some((m) => m.cidadeId == null))
        avisos.push("CIDADE_DESCONHECIDA");
    const naoVizinhas = membros.some((a, i) => membros.slice(i + 1).some((b) => a.cidadeId != null &&
        b.cidadeId != null &&
        a.cidadeId !== b.cidadeId &&
        !saoVizinhas(viz, a.cidadeId, b.cidadeId)));
    if (naoVizinhas)
        avisos.push("NAO_VIZINHAS");
    return avisos;
}
function embaralhar(lista, rng) {
    const r = [...lista];
    for (let i = r.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [r[i], r[j]] = [r[j], r[i]];
    }
    return r;
}
// Percorre as cidades pela vizinhança (começa pela maior) para servos de cidades próximas ficarem seguidos.
function ordenarPorCidade(servos, viz, rng) {
    const grupos = new Map();
    for (const s of servos) {
        const g = grupos.get(s.cidadeId) ?? [];
        g.push(s);
        grupos.set(s.cidadeId, g);
    }
    const maiorPrimeiro = (a, b) => grupos.get(b).length - grupos.get(a).length || a - b;
    const restantes = new Set(grupos.keys());
    const ordem = [];
    while (restantes.size) {
        const inicio = [...restantes].sort(maiorPrimeiro)[0];
        const fila = [inicio];
        restantes.delete(inicio);
        while (fila.length) {
            const c = fila.shift();
            ordem.push(...embaralhar(grupos.get(c), rng));
            const vizinhas = [...restantes].filter((o) => saoVizinhas(viz, c, o)).sort(maiorPrimeiro);
            for (const v of vizinhas) {
                restantes.delete(v);
                fila.push(v);
            }
        }
    }
    return ordem;
}
function cortar(ordem) {
    const n = ordem.length;
    if (n === 0)
        return [];
    const k = Math.max(1, Math.floor(n / 3));
    const sobra = n - 3 * k;
    if (sobra < 0 || sobra > k) {
        // 1 ou 2 servos, ou sobra que não cabe como 4º membro (n=5): a última equipe fica menor e é avisada
        const equipes = Array.from({ length: k }, (_, i) => ordem.slice(3 * i, 3 * i + 3));
        const resto = ordem.slice(3 * k);
        return resto.length ? [...equipes.slice(0, k), resto] : equipes;
    }
    const equipes = [];
    let pos = 0;
    for (let i = 0; i < k; i++) {
        const tam = i >= k - sobra ? 4 : 3;
        equipes.push(ordem.slice(pos, pos + tam));
        pos += tam;
    }
    return equipes;
}
// Troca um servo sem carro de cada equipe sem carro por um carro de equipe com carro sobrando (a mais próxima na ordem).
function distribuirCarros(equipes) {
    for (let i = 0; i < equipes.length; i++) {
        if (equipes[i].some((m) => m.temCarro))
            continue;
        const doador = equipes
            .map((e, j) => ({ j, e }))
            .filter(({ j, e }) => j !== i && e.filter((m) => m.temCarro).length >= 2)
            .sort((a, b) => Math.abs(a.j - i) - Math.abs(b.j - i))[0];
        if (!doador)
            continue;
        const carro = doador.e.find((m) => m.temCarro);
        const semCarro = equipes[i][equipes[i].length - 1];
        equipes[i][equipes[i].length - 1] = carro;
        doador.e[doador.e.indexOf(carro)] = semCarro;
    }
}
export function formarEquipes(servos, viz, rng = Math.random) {
    const conhecidos = servos.filter((s) => s.cidadeId != null);
    const desconhecidos = servos.filter((s) => s.cidadeId == null);
    const comCidade = cortar(ordenarPorCidade(conhecidos, viz, rng));
    const semCidade = cortar(embaralhar(desconhecidos, rng));
    distribuirCarros(comCidade);
    distribuirCarros(semCidade);
    return { equipes: [...comCidade, ...semCidade].map((e) => e.map((s) => s.id)) };
}
// Cota de casas por equipe, na proporção dos carros (decisão da coordenação da Evangelização).
// Maior resto: a soma das cotas é sempre o total. Sem nenhum carro informado, divide igualmente.
export function calcularCotas(carros, total) {
    if (carros.length === 0)
        return [];
    const soma = carros.reduce((a, b) => a + b, 0);
    const pesos = soma > 0 ? carros : carros.map(() => 1);
    const somaPesos = soma > 0 ? soma : carros.length;
    const exatas = pesos.map((w) => (total * w) / somaPesos);
    const cotas = exatas.map(Math.floor);
    let faltam = total - cotas.reduce((a, b) => a + b, 0);
    const porResto = exatas
        .map((x, i) => ({ i, resto: x - Math.floor(x), peso: pesos[i] }))
        .filter((x) => x.peso > 0)
        .sort((a, b) => b.resto - a.resto || a.i - b.i);
    for (let k = 0; faltam > 0 && porResto.length; k++, faltam--)
        cotas[porResto[k % porResto.length].i]++;
    return cotas;
}
// Parcela fracionária de cada equipe (total * peso / soma dos pesos); o teto dela é o limite sem sobrar casa.
function parcelasPorCarros(carros, total) {
    const soma = carros.reduce((a, b) => a + b, 0);
    const pesos = soma > 0 ? carros : carros.map(() => 1);
    const somaPesos = soma > 0 ? soma : carros.length;
    return pesos.map((w) => (somaPesos ? (total * w) / somaPesos : 0));
}
export function limitesPorCarros(carros, total) {
    return parcelasPorCarros(carros, total).map((x) => Math.ceil(x - 1e-9));
}
export function validarCasa(equipe, casaCidadeId) {
    if (casaCidadeId == null || equipe.cidades.some((c) => c == null))
        return "CIDADE_DESCONHECIDA";
    if (equipe.cidades.includes(casaCidadeId))
        return "IMPEDIDA";
    return "OK";
}
const chaveBairro = (c) => (c.bairro ?? "").trim().toLowerCase();
export function sortearCasas(equipes, casas, viz, rng = Math.random) {
    const alocacao = new Map();
    const pendencias = [];
    const elegiveis = equipes.filter((e) => e.cidades.every((c) => c != null));
    const cotaDe = new Map(); // limite (teto da parcela)
    const parcelaDe = new Map();
    const carga = new Map(equipes.map((e) => [e.id, 0]));
    const casasDaEquipe = new Map(equipes.map((e) => [e.id, []]));
    const colocar = (c, equipeId) => {
        alocacao.set(c.id, equipeId);
        carga.set(equipeId, (carga.get(equipeId) ?? 0) + 1);
        casasDaEquipe.get(equipeId)?.push(c);
    };
    const livres = [];
    for (const c of casas) {
        if (c.fixadaEm != null)
            colocar(c, c.fixadaEm);
        else if (c.cidadeId == null)
            pendencias.push({ casaId: c.id, motivo: "SEM_CIDADE" });
        else
            livres.push(c);
    }
    if (elegiveis.length === 0) {
        for (const c of livres)
            pendencias.push({ casaId: c.id, motivo: "SEM_EQUIPE_PERMITIDA" });
    }
    else {
        const fixadasElegiveis = elegiveis.reduce((n, e) => n + (carga.get(e.id) ?? 0), 0);
        const total = fixadasElegiveis + livres.length;
        const carrosElegiveis = elegiveis.map((e) => e.carros ?? 1);
        const parcelas = parcelasPorCarros(carrosElegiveis, total);
        limitesPorCarros(carrosElegiveis, total).forEach((l, i) => {
            cotaDe.set(elegiveis[i].id, l);
            parcelaDe.set(elegiveis[i].id, parcelas[i]);
        });
        // grupos cidade+bairro andam juntos; as cidades mais restritas (menos equipes permitidas) vão primeiro
        const grupos = new Map();
        for (const c of livres) {
            const k = `${c.cidadeId}|${chaveBairro(c)}`;
            grupos.set(k, [...(grupos.get(k) ?? []), c]);
        }
        const permitidas = (cidadeId) => elegiveis.filter((e) => validarCasa(e, cidadeId) === "OK").length;
        const ordem = embaralhar([...grupos.values()], rng)
            .map((g) => embaralhar(g, rng))
            .sort((a, b) => permitidas(a[0].cidadeId) - permitidas(b[0].cidadeId))
            .flat();
        for (const c of ordem) {
            const permitidasEq = elegiveis.filter((e) => validarCasa(e, c.cidadeId) === "OK");
            if (permitidasEq.length === 0) {
                pendencias.push({ casaId: c.id, motivo: "SEM_EQUIPE_PERMITIDA" });
                continue;
            }
            // equilíbrio na proporção da cota (prioridade 2) vem antes de vizinhança e bairro:
            // só recebem as equipes com menor proporção carga/cota; passou da cota de todas, pega a menos cheia
            const cota = (e) => cotaDe.get(e.id) ?? 0;
            const proporcao = (e) => carga.get(e.id) / Math.max(parcelaDe.get(e.id) ?? 0, 0.5);
            const comVaga = permitidasEq.filter((e) => carga.get(e.id) < cota(e));
            const base = comVaga.length ? comVaga : permitidasEq.filter((e) => cota(e) > 0).length ? permitidasEq.filter((e) => cota(e) > 0) : permitidasEq;
            const menor = Math.min(...base.map(proporcao));
            const candidatas = base.filter((e) => proporcao(e) <= menor + 1e-9);
            const pontuada = candidatas.map((e) => {
                const mesmas = casasDaEquipe.get(e.id);
                return {
                    e,
                    vizinha: e.cidades.some((m) => saoVizinhas(viz, m, c.cidadeId)) ? 1 : 0,
                    mesmaCidade: mesmas.some((o) => o.cidadeId === c.cidadeId) ? 1 : 0,
                    mesmoBairro: chaveBairro(c) && mesmas.some((o) => o.cidadeId === c.cidadeId && chaveBairro(o) === chaveBairro(c)) ? 1 : 0,
                    carga: carga.get(e.id),
                    sorte: rng(),
                };
            });
            pontuada.sort((a, b) => b.vizinha - a.vizinha ||
                b.mesmoBairro - a.mesmoBairro ||
                b.mesmaCidade - a.mesmaCidade ||
                a.carga - b.carga ||
                a.sorte - b.sorte);
            colocar(c, pontuada[0].e.id);
        }
    }
    // acima da cota: sobrou casa só por causa do impedimento de cidade
    const equipesAcimaDoLimite = equipes
        .filter((e) => cotaDe.has(e.id) && (carga.get(e.id) ?? 0) > cotaDe.get(e.id))
        .map((e) => e.id);
    return { alocacao, pendencias, equipesAcimaDoLimite };
}
