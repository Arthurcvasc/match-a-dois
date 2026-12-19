/**
 * Catálogo base do Match a Dois. Rótulos curtos e neutros, sem descrição gráfica.
 * Qualquer mudança de id, nível ou tipo exige incrementar CATALOGO_VERSAO.
 */
export const CATALOGO_VERSAO = 1 as const;

export type Nivel = 1 | 2 | 3;
export type Tipo = "s" | "d";

export type CategoriaId =
  | "clima"
  | "lugares"
  | "sensacoes"
  | "conversa"
  | "fantasias"
  | "controle"
  | "brinquedos"
  | "novidades"
  | "outras"
  | "personalizados";

export type Item = {
  id: string;
  categoria: CategoriaId;
  nivel: Nivel;
  tipo: Tipo;
  rotulo: string;
  /** Só direcionais: rótulo de quem faz / de quem recebe. */
  fazer?: string;
  receber?: string;
};

export type Categoria = { id: CategoriaId; nome: string; ativaPorPadrao: boolean };

export const CATEGORIAS: readonly Categoria[] = [
  { id: "clima", nome: "Clima e conexão", ativaPorPadrao: true },
  { id: "lugares", nome: "Lugares e momentos", ativaPorPadrao: true },
  { id: "sensacoes", nome: "Sensações", ativaPorPadrao: true },
  { id: "conversa", nome: "Conversa e jogos", ativaPorPadrao: true },
  { id: "fantasias", nome: "Fantasias e encenação", ativaPorPadrao: true },
  { id: "controle", nome: "Controle e entrega", ativaPorPadrao: true },
  { id: "brinquedos", nome: "Brinquedos", ativaPorPadrao: true },
  { id: "novidades", nome: "Novidades a dois", ativaPorPadrao: true },
  { id: "outras", nome: "Outras pessoas", ativaPorPadrao: false },
];

export const CATEGORIA_PERSONALIZADOS: Categoria = {
  id: "personalizados",
  nome: "Itens de vocês",
  ativaPorPadrao: true,
};

export const NIVEL_NOME: Record<Nivel, string> = { 1: "Leve", 2: "Médio", 3: "Ousado" };

const s = (categoria: CategoriaId, id: string, nivel: Nivel, rotulo: string): Item => ({
  id,
  categoria,
  nivel,
  tipo: "s",
  rotulo,
});
const d = (
  categoria: CategoriaId,
  id: string,
  nivel: Nivel,
  rotulo: string,
  fazer: string,
  receber: string,
): Item => ({ id, categoria, nivel, tipo: "d", rotulo, fazer, receber });

export const CATALOGO: readonly Item[] = [
  // 7.1 Clima e conexão
  s("clima", "banho_juntos", 1, "Banho ou banheira juntos"),
  d("clima", "massagem", 1, "Massagem relaxante", "Fazer", "Receber"),
  s("clima", "noite_tematica", 1, "Noite preparada com velas e música"),
  s("clima", "mensagens_dia", 1, "Mensagens provocantes durante o dia"),
  d("clima", "fotos_sensuais", 2, "Fotos sensuais só entre vocês", "Mandar", "Receber"),
  d("clima", "danca_sensual", 2, "Dança sensual ou strip", "Fazer", "Assistir"),
  d("clima", "lingerie", 1, "Lingerie ou roupa especial", "Usar", "Ver o outro usando"),
  s("clima", "contar_fantasias", 1, "Contar fantasias um para o outro"),
  d("clima", "encontro_surpresa", 1, "Encontro surpresa planejado", "Planejar", "Ser surpreendido(a)"),
  s("clima", "motel_tematico", 1, "Noite em motel com suíte temática"),
  s("clima", "sem_pressa", 1, "Uma noite inteira sem pressa"),

  // 7.2 Lugares e momentos
  s("lugares", "outros_comodos", 1, "Em outros cômodos da casa"),
  s("lugares", "chuveiro", 1, "No chuveiro"),
  s("lugares", "carro_privado", 2, "No carro, em local seguro e privado"),
  s("lugares", "ar_livre_privado", 2, "Ao ar livre, em local privado"),
  s("lugares", "viagem_a_dois", 1, "Viagem ou hotel só para isso"),
  s("lugares", "espelho", 2, "Na frente do espelho"),
  s("lugares", "rapidinha", 1, "Rapidinha"),
  s("lugares", "manha_cedo", 1, "De manhã cedo"),
  s("lugares", "luz_acesa", 1, "Com a luz acesa"),

  // 7.3 Sensações
  d("sensacoes", "venda_olhos", 2, "Venda nos olhos", "Vendar", "Ser vendado(a)"),
  s("sensacoes", "temperatura", 2, "Brincar com gelo e temperatura"),
  s("sensacoes", "oleo_gel", 1, "Óleo ou gel de massagem"),
  d("sensacoes", "toques_leves", 1, "Pena e toques bem leves", "Fazer", "Receber"),
  d("sensacoes", "mordidas", 2, "Mordidas leves", "Morder", "Ser mordido(a)"),
  d("sensacoes", "cabelo", 2, "Puxão de cabelo", "Puxar", "Ter o cabelo puxado"),
  d("sensacoes", "tapas", 2, "Tapas leves", "Dar", "Receber"),
  d("sensacoes", "arranhoes", 2, "Arranhões", "Arranhar", "Ser arranhado(a)"),
  d("sensacoes", "pescoco", 1, "Beijos no pescoço e na orelha", "Fazer", "Receber"),
  d("sensacoes", "provocacao_longa", 2, "Provocar sem pressa de terminar", "Provocar", "Ser provocado(a)"),

  // 7.4 Conversa e jogos
  s("conversa", "falar_sacanagem", 2, "Falar sacanagem"),
  s("conversa", "audios_picantes", 2, "Áudios picantes"),
  s("conversa", "jogo_cartas", 1, "Jogo de cartas ou dados picante"),
  s("conversa", "verdade_desafio", 1, "Verdade ou desafio picante"),
  s("conversa", "desafios_premio", 1, "Apostas com prêmio picante"),
  s("conversa", "conteudo_adulto", 2, "Assistir conteúdo adulto juntos"),
  s("conversa", "contos_eroticos", 1, "Ler contos eróticos juntos"),

  // 7.5 Fantasias e encenação
  s("fantasias", "fantasia_roupa", 2, "Fantasia ou uniforme"),
  s("fantasias", "desconhecidos", 2, "Fingir que são desconhecidos"),
  d("fantasias", "chefe_funcionario", 2, "Chefe e funcionário(a)", "Ser o chefe", "Ser o funcionário(a)"),
  d("fantasias", "massagista_cliente", 2, "Massagista e cliente", "Ser o massagista", "Ser o cliente"),
  s("fantasias", "primeiro_encontro", 1, "Recriar o primeiro encontro"),
  s("fantasias", "personagens", 2, "Personagens inventados por vocês"),

  // 7.6 Controle e entrega
  d("controle", "amarrar", 3, "Amarrar ou algemar", "Amarrar", "Ser amarrado(a)"),
  d("controle", "dominar", 3, "Dominação", "Dominar", "Ser dominado(a)"),
  d("controle", "ordens", 2, "Dar ordens", "Dar ordens", "Obedecer"),
  d("controle", "noite_decide", 2, "Uma noite em que um decide tudo", "Decidir", "Deixar decidir"),
  d("controle", "imobilizar", 3, "Segurar os braços", "Segurar", "Ser segurado(a)"),

  // 7.7 Brinquedos
  s("brinquedos", "sex_shop_juntos", 1, "Ir a uma sex shop juntos"),
  s("brinquedos", "vibrador_dois", 2, "Vibrador a dois"),
  d("brinquedos", "controle_remoto", 2, "Brinquedo com controle remoto ou app", "Controlar", "Usar"),
  s("brinquedos", "geis_sensacao", 1, "Géis que esquentam ou esfriam"),
  s("brinquedos", "kit_bondage_leve", 2, "Kit de amarração leve"),

  // 7.8 Novidades a dois
  s("novidades", "posicoes_novas", 1, "Testar posições novas"),
  d("novidades", "oral", 2, "Sexo oral", "Fazer", "Receber"),
  d("novidades", "anal", 3, "Sexo anal", "Fazer", "Receber"),
  s("novidades", "maratona", 2, "Mais de uma vez na mesma noite"),
  s("novidades", "gravar_privado", 3, "Gravar só para vocês e apagar depois"),
  s("novidades", "fotos_juntos", 2, "Fotos íntimas juntos"),

  // 7.9 Outras pessoas (desligada por padrão)
  s("outras", "menage_fantasia", 2, "Ménage só como fantasia na conversa"),
  s("outras", "menage_real", 3, "Ménage de verdade"),
  s("outras", "swing_conhecer", 3, "Conhecer uma casa de swing"),
  s("outras", "troca_casais", 3, "Troca de casais"),
  s("outras", "ser_observado", 3, "Ser observados em ambiente liberal"),
];
