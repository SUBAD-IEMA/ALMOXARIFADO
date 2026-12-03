/**
 * SISTEMA DE PEDIDOS – ALMOXARIFADO IEMA  (servidor)
 * Roda no Google Apps Script, ligado a uma Planilha Google que funciona como banco de dados.
 *
 * INSTALAÇÃO (detalhes no README.md):
 *  1. Planilha Google nova > Extensões > Apps Script > apague tudo e cole este arquivo > Salvar.
 *  2. Volte à planilha, recarregue (F5) e use o menu  Almoxarifado > Configurar sistema.
 *  3. Apps Script > Implantar > Nova implantação > App da Web
 *     (Executar como: Eu · Quem pode acessar: Qualquer pessoa) > copie a URL que termina em /exec.
 *  4. No GitHub, cole a URL em config.js (API_URL).
 *
 * ATUALIZAÇÃO: cole a versão nova por cima e publique em
 *  Implantar > Gerenciar implantações > lápis > Versão: Nova versão. Os dados da planilha são mantidos.
 * Este mesmo arquivo também é usado pelo "modo demonstração" das páginas.
 *
 * VERSÃO 45 (dezembro/2026): assistente virtual (chatbot) no lugar da tela de consulta. Cada atendimento vira uma "demanda" (aba Demandas da planilha,
 *   criada sozinha) que o gestor confere demanda por demanda, responde e conclui na área do gestor; a resposta volta para o chatbot do solicitante.
 * VERSÃO 44 (dezembro/2026): volta a chave azul "Sob consulta" (aparece com o balão azul e não pode ser pedido) e some a chave
 *   "Quantidade disponível". Todo material com código AV (Catálogo GOV ES) tem a quantidade disponível SEMPRE 0 (automático, ao cadastrar,
 *   editar ou importar) e mesmo assim pode ser pedido normalmente, sem baixa de estoque. Os demais materiais mantêm o controle de estoque.
 * VERSÃO 42 (dezembro/2026): a chave "Sob consulta" do catálogo foi substituída por "Quantidade disponível" (substituída na versão 44).
 *   Nova coluna U ("Controla quantidade") na aba Catálogo; relatórios com tipo de código (AV, estoque, interno) e filtro por código.
 * VERSÃO 40 (novembro/2026): os materiais com código CAT-… passam a usar o código do Catálogo GOV ES,
 * "AV-" + Cód. Item (ex.: CAT-001 → AV-026868), com a coluna "Código anterior"; nova aparência das páginas e relatórios.
 */

/* ======================= Opções ======================= */
const ENVIAR_EMAIL = true;        // liga/desliga os e-mails de etapa do pedido
/* Etapas do pedido que geram e-mail para o solicitante. Hoje só duas: "Aguardando retirada" (materiais disponíveis para retirada)
   e "Recusado" (pedido recusado, com o motivo). Para avisar também em outras etapas, acrescente o nome:
   'Em Análise / Separação' (confirmação do pedido), 'Entrega total realizada' ou 'Entrega parcial realizada'. */
const EMAILS_DE_ETAPA = ['Aguardando retirada', 'Recusado'];
/* Primeira etapa: assim que o solicitante envia o pedido, ele recebe um e-mail de confirmação ("Pedido recebido", status Em Análise / Separação).
   Mude para false se não quiser esse e-mail. */
const EMAIL_AO_ENVIAR = true;
const ORGAO = 'IEMA - Instituto Estadual de Meio Ambiente';
const NOME_REMETENTE = 'IEMA - Almoxarifado (não responda)';
const LOCAL_RETIRADA = 'no Almoxarifado do IEMA';          // onde retirar os materiais (e-mail "disponíveis para retirada")
const HORARIO_RETIRADA = 'em horário de expediente';       // quando retirar
const MAX_GESTORES = 5;           // número máximo de logins de gestor (incluindo o gestor principal/master)
const INATIVIDADE_MIN = 15;       // regra de segurança: sessão do gestor encerra após 15 minutos sem atividade
/* Pedidos só são aceitos com e-mail institucional deste domínio (qualquer nome antes do @). */
const DOMINIO_EMAIL = 'iema.es.gov.br';
/* Backup mensal automático (todo dia 1º, às 6h): PDF, Excel e JSON com solicitações, histórico e estoque.
   Os e-mails já estão definidos; o backup se ativa sozinho no primeiro acesso de um gestor (não precisa do menu da planilha). */
const BACKUP_EMAILS = ['subad@iema.es.gov.br', 'subad.iema2026@gmail.com', 'almoxarifado@iema.es.gov.br'];   // destinatários do backup mensal
const BACKUP_MES_INICIAL = '2026-10';   // primeiro mês de referência dos backups mensais (outubro de 2026)
const HORAS_SESSAO = 10;          // duração máxima de uma sessão, mesmo com atividade

/* ======================= Estrutura ======================= */
/* Fluxo do pedido: Em Análise / Separação (automático, logo após o pedido recebido) → (Atendimento total ou parcial) → Aguardando retirada
   → (Entrega realizada) → Entrega total realizada ou Entrega parcial realizada. Em Análise / Separação também pode virar Recusado. */
const ST_ANALISE = 'Em Análise / Separação';
const RETIRADA = 'Aguardando retirada';                   // materiais separados, aguardando o solicitante retirar
const ENTREGA_TOTAL = 'Entrega total realizada', ENTREGA_PARCIAL = 'Entrega parcial realizada';
const SITUACOES = [ST_ANALISE, RETIRADA, ENTREGA_TOTAL, ENTREGA_PARCIAL, 'Recusado'];
const ABERTAS = [ST_ANALISE];                             // quantidades reservadas, aguardando o atendimento
const FINAIS = [ENTREGA_TOTAL, ENTREGA_PARCIAL, 'Recusado'];
const ABAS = {
  catalogo: ['Catálogo', ['id', 'Código', 'Descrição', 'Unidade', 'Natureza (código)', 'Natureza (nome)', 'Conta contábil', 'Qtd. disponível', 'Limite por pedido', 'Indisponível', 'Imagem', 'Termo de busca', 'Qtd. no relatório', 'Ativo', 'Atualizado em', 'Versão da imagem', 'Oculto', 'Sob consulta', 'Estoque mínimo', 'Código anterior', 'Controla quantidade'], 'A:B,T:T'],
  imagens:  ['Imagens enviadas', ['id', 'Imagem (parte 1)', 'Atualizado em', 'Parte 2', 'Parte 3', 'Parte 4', 'Parte 5', 'Parte 6'], 'A:A'],
  pedidos:  ['Pedidos', ['Pedido', 'Data', 'Nome completo', 'Setor', 'Telefone', 'E-mail', 'Observação', 'Itens (dados)', 'Qtd. de itens', 'Unidades solicitadas', 'Unidades atendidas', 'Situação', 'Atualizado em', 'Resposta do gestor', 'Andamento (dados)', 'Rascunho do atendimento (dados)', 'Conversa (dados)'], 'A:A,E:E'],
  historico:['Histórico', ['Data', 'Tipo', 'Pedido', 'id', 'Código', 'Descrição', 'Antes', 'Depois', 'Variação', 'Detalhes', 'Responsável'], 'C:E'],
  demandas: ['Demandas', ['Protocolo', 'Sessão', 'Criada em', 'Atualizada em', 'Solicitante', 'Setor', 'E-mail', 'Telefone', 'Pedido', 'Assunto', 'Situação', 'Não lida', 'Aguarda resposta', 'Eventos (dados)'], 'A:B,E:J'],
  config:   ['Configuração', ['Chave', 'Valor'], 'A:B']
};
const NCOL = 21;
const MAX_SEM_CONTROLE = 99999;   // quantidade máxima por material em um pedido quando o material é de código AV (sem controle de quantidade) e não há limite por pedido
const COL = { id: 0, codigo: 1, descricao: 2, unidade: 3, natureza: 4, naturezaNome: 5, conta: 6, qtd: 7, limite: 8, indisponivel: 9, imagem: 10, busca: 11, qtdRelatorio: 12, ativo: 13, atualizado: 14, imagemVersao: 15, oculto: 16, soVisualizar: 17, minimo: 18, codigoAnterior: 19, controla: 20 };

/* ======================= Perfis de acesso dos gestores ======================= */
/* Todo gestor sempre pode VISUALIZAR o painel, os pedidos, o catálogo e o estoque em tempo real.
   As permissões abaixo liberam as ações; o gestor principal (master) tem todas. */
const PERMISSOES = ['pedidos_atender', 'pedidos_excluir', 'estoque_ajustar', 'catalogo_editar', 'relatorios', 'auditoria', 'backup', 'backup_importar', 'configuracoes', 'usuarios'];
const PERMISSOES_ESCRITA = ['pedidos_atender', 'pedidos_excluir', 'estoque_ajustar', 'catalogo_editar', 'backup_importar', 'configuracoes', 'usuarios'];
const PERFIS = {
  admin:        { nome: 'Administrador do Sistema', p: PERMISSOES },
  operacional:  { nome: 'Gestor operacional', p: ['pedidos_atender', 'pedidos_excluir', 'estoque_ajustar', 'catalogo_editar', 'relatorios', 'auditoria', 'backup', 'configuracoes'] },
  estoque:      { nome: 'Almoxarife (estoque e catálogo)', p: ['pedidos_atender', 'estoque_ajustar', 'catalogo_editar', 'relatorios'] },
  pedidos:      { nome: 'Atendimento de pedidos', p: ['pedidos_atender', 'relatorios'] },
  auditor:      { nome: 'Auditor', p: ['relatorios', 'auditoria', 'backup'] },
  leitura:      { nome: 'Visualizador (leitura)', p: ['auditoria'] },
  personalizado:{ nome: 'Personalizado', p: [] }
};
/* Ação do sistema -> permissão exigida (conferida no servidor, não só na tela). */
const PERMISSAO_ACAO = { atender: 'pedidos_atender', excluirPedido: 'pedidos_excluir', ajustarEstoque: 'estoque_ajustar',
  salvarItem: 'catalogo_editar', indisponivel: 'catalogo_editar', visibilidade: 'catalogo_editar', soVisualizar: 'catalogo_editar', limitarQuantidade: 'catalogo_editar', removerItem: 'catalogo_editar',
  salvarContato: 'configuracoes', salvarRegras: 'configuracoes', ativarBackup: 'configuracoes',
  salvarRascunho: 'pedidos_atender', descartarRascunho: 'pedidos_atender', responderPedido: 'pedidos_atender', demandaResponder: 'pedidos_atender', demandaSituacao: 'pedidos_atender', definirMinimo: 'estoque_ajustar', linkPainel: 'relatorios', backupDados: 'backup', backupEmailAgora: 'backup', backupEnviarArquivos: 'backup', importarBackup: 'backup_importar',
  adicionarGestor: 'usuarios', removerGestor: 'usuarios', redefinirSenha: 'usuarios', editarGestor: 'usuarios' };
function permissoesDe(g) {
  const o = {};
  // Gestores de versões anteriores (sem perfil) mantêm o que podiam fazer: perfil "Gestor operacional".
  const lista = g.principal ? PERMISSOES : (Array.isArray(g.permissoes) ? g.permissoes : PERFIS.operacional.p);
  PERMISSOES.forEach(k => o[k] = lista.indexOf(k) >= 0);
  return o;
}
function perfilDe(g) {
  if (g.principal) return { id: 'master', nome: 'Gestor principal (master)' };
  const id = PERFIS[g.perfil] ? g.perfil : (Array.isArray(g.permissoes) ? 'personalizado' : 'operacional');
  return { id: id, nome: PERFIS[id].nome };
}
function pode(p) { return !!GESTOR && (GESTOR.principal || permissoesDe(GESTOR)[p]); }
const NOMES_PERMISSAO = { pedidos_atender: 'atender pedidos', pedidos_excluir: 'excluir pedidos', estoque_ajustar: 'ajustar quantidades do estoque',
  catalogo_editar: 'editar o catálogo', relatorios: 'gerar relatórios', auditoria: 'ver o histórico', backup: 'gerar ou enviar backup',
  backup_importar: 'importar backup', configuracoes: 'alterar configurações', usuarios: 'gerenciar usuários e perfis' };
function exigirPermissao(p) {
  if (!pode(p)) throw amigavel('Seu perfil (' + perfilDe(GESTOR).nome + ') não tem permissão para ' + (NOMES_PERMISSAO[p] || p) + '. Fale com o gestor principal.');
}
function normalizarPerfil(perfil, permissoes) {
  let lista = Array.isArray(permissoes) ? permissoes : ((PERFIS[perfil] || PERFIS.personalizado).p);
  lista = PERMISSOES.filter(k => lista.indexOf(k) >= 0);
  let id = PERFIS[perfil] ? perfil : 'personalizado';
  if (id !== 'personalizado' && PERFIS[id].p.join() !== lista.join()) id = 'personalizado';
  if (id === 'personalizado') Object.keys(PERFIS).forEach(k => { if (k !== 'personalizado' && id === 'personalizado' && PERFIS[k].p.join() === lista.join()) id = k; });
  return { perfil: id, permissoes: lista };
}

let QUEM = 'Sistema';     // quem está fazendo a operação (vai para a coluna "Responsável" do histórico)
let GESTOR = null;        // gestor conectado (ações do gestor)

/* ======================= Entrada ======================= */
function doGet() {
  return saida({ ok: true, servico: 'Almoxarifado IEMA', versao: versaoAtual(), mensagem: 'Servidor no ar. Cole este endereço em config.js (API_URL).' });
}

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return saida({ ok: false, erro: 'Requisição inválida.' }); }
  QUEM = 'Sistema'; GESTOR = null;
  const publicas = { versao: acaoVersao, catalogo: acaoCatalogo, imagens: acaoImagens, solicitar: acaoSolicitar, consultar: acaoConsultar,
    login: acaoLogin, situacaoAcesso: acaoSituacaoAcesso, criarPrimeiroGestor: acaoCriarPrimeiroGestor,
    esqueciSenha: acaoEsqueciSenha, redefinirComCodigo: acaoRedefinirComCodigo, painelPublico: acaoPainelPublico, mensagemPedido: acaoMensagemPedido, demandaEvento: acaoDemandaEvento, demandaConsultar: acaoDemandaConsultar };
  const doGestor = { sair: acaoSair, painel: acaoPainel, atender: acaoAtender, excluirPedido: acaoExcluirPedido,
    salvarItem: acaoSalvarItem, ajustarEstoque: acaoAjustarEstoque, indisponivel: acaoIndisponivel, visibilidade: acaoVisibilidade, soVisualizar: acaoSoVisualizar, limitarQuantidade: acaoLimitarQuantidade,
    removerItem: acaoRemoverItem, salvarContato: acaoSalvarContato, gestores: acaoGestores, adicionarGestor: acaoAdicionarGestor,
    removerGestor: acaoRemoverGestor, redefinirSenha: acaoRedefinirSenha, trocarSenha: acaoTrocarSenha,
    alterarEmailGestor: acaoAlterarEmailGestor, editarGestor: acaoEditarGestor, linkPainel: acaoLinkPainel, salvarRascunho: acaoSalvarRascunho, descartarRascunho: acaoDescartarRascunho, responderPedido: acaoResponderPedido, demandaDetalhe: acaoDemandaDetalhe, demandaResponder: acaoDemandaResponder, demandaSituacao: acaoDemandaSituacao, definirMinimo: acaoDefinirMinimo, salvarRegras: acaoSalvarRegras, manterConectado: acaoManterConectado, backupDados: acaoBackupDados, backupEmailAgora: acaoBackupEmailAgora,
    backupEnviarArquivos: acaoBackupEnviarArquivos, ativarBackup: acaoAtivarBackup, importarBackup: acaoImportarBackup };
  try {
    let f = publicas[req.acao];
    if (!f && doGestor[req.acao]) { exigirSessao(req.token, !!req.auto); if (PERMISSAO_ACAO[req.acao]) exigirPermissao(PERMISSAO_ACAO[req.acao]); f = doGestor[req.acao]; }
    if (!f) throw amigavel('Ação desconhecida: ' + req.acao);
    if (req.site && /^https?:\/\//.test(req.site)) lembrarSite(req.site);
    return saida(Object.assign({ ok: true }, f(req) || {}));
  } catch (err) {
    if (!err.amigavel) { try { console.error('Erro na ação ' + req.acao + ': ' + (err.stack || err)); } catch (x) {} }
    return saida({ ok: false, erro: err.amigavel ? err.message : 'Erro no servidor: ' + err.message + ' [ação: ' + req.acao + ']', sessaoExpirada: !!err.sessao });
  }
}

const VERSAO_CODIGO = 53;   // versão deste Code.gs: a página avisa o gestor quando o Apps Script publicado estiver desatualizado
function saida(obj) { obj.servidorVersao = VERSAO_CODIGO; return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
function amigavel(msg) { const e = new Error(msg); e.amigavel = true; return e; }

/* ======================= Planilha ======================= */
const ABAS_OK = {};
function aba(chave) {
  const [nome, cab, texto] = ABAS[chave];
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(nome);
  if (!sh) {
    sh = ss.insertSheet(nome);
    if (texto) texto.split(',').forEach(a1 => sh.getRange(a1).setNumberFormat('@'));
    sh.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight('bold').setBackground('#E2EDE8');
    sh.setFrozenRows(1);
  } else if (!ABAS_OK[chave]) {
    // Atualização de versões anteriores: acrescenta colunas novas no cabeçalho.
    const atual = sh.getRange(1, 1, 1, cab.length).getValues()[0];
    if (atual[cab.length - 1] === '') sh.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight('bold').setBackground('#E2EDE8');
  }
  ABAS_OK[chave] = true;
  return sh;
}
function linhas(sh) {
  const n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, sh.getLastColumn()).getValues();
}
function anexar(chave, rows) {
  if (!rows.length) return;
  const sh = aba(chave);
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
}
/* Datas: nunca deixam o sistema travar. Valor vazio ou inválido vira '' (a linha continua aparecendo, só sem data). */
function dataValida(v) { if (v === '' || v === null || v === undefined) return ''; const d = v instanceof Date ? v : new Date(v); return isNaN(d.getTime()) ? '' : d; }
function iso(v) { if (!v) return ''; if (v instanceof Date) return isNaN(v.getTime()) ? '' : v.toISOString(); return String(v); }
/* Texto digitado pelos usuários nunca vira fórmula na planilha (ex.: "=IMPORTXML(...)"). */
function seguro(v) { return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v; }
const props = () => PropertiesService.getScriptProperties();
function versaoAtual() { return Number(props().getProperty('VERSAO') || 1); }
function novaVersao() { props().setProperty('VERSAO', String(versaoAtual() + 1)); }
function bloquear() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) throw amigavel('O sistema está ocupado com outra operação. Tente de novo em alguns segundos.');
  return lock;
}
function lerConfig() { const c = {}; linhas(aba('config')).forEach(r => c[r[0]] = r[1]); return c; }
function gravarConfig(pares) {
  const sh = aba('config'), dados = linhas(sh);
  Object.keys(pares).forEach(k => {
    const i = dados.findIndex(r => r[0] === k);
    if (i >= 0) sh.getRange(i + 2, 2).setValue(pares[k]);
    else { sh.appendRow([k, pares[k]]); dados.push([k, pares[k]]); }
  });
}
function lembrarSite(site) {
  const base = site.replace(/[?#].*$/, '').replace(/[^/]*$/, '');
  if (props().getProperty('SITE_URL') !== base) props().setProperty('SITE_URL', base);
}
function dadosContato() {
  const c = lerConfig();
  return { nome: c.gestor_nome || '', setor: c.gestor_setor || '', telefone: String(c.gestor_telefone || ''), email: c.gestor_email || '' };
}
function dataBR(d) { const x = d ? dataValida(d) : new Date(); return x ? Utilities.formatDate(x, 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm') : ''; }
function registrar(rows) { anexar('historico', rows.map(r => (r.length >= 11 ? r : r.concat(new Array(10 - r.length).fill(''), [QUEM])).map(seguro))); }

/* ---------- Catálogo ---------- */
function simNao(v) { return v === true || String(v).toUpperCase() === 'SIM'; }
/* Coluna "Controla quantidade": vazio ou SIM = a "Quantidade disponível" está ligada (o gestor informa a quantidade e o estoque é controlado);
   NÃO = desligada (o solicitante pede sem quantidade cadastrada; não há baixa de estoque). */
/* Código AV (Catálogo GOV ES): quantidade disponível sempre 0 e pedido liberado, sem controle de estoque. */
/* Código limpo para comparar: sem espaços, caracteres invisíveis (zero-width, BOM), aspas e acentos de colagem no começo. */
function limparCodigo(c) {
  let t = String(c == null ? '' : c);
  try { t = t.normalize('NFKC'); } catch (e) {}
  return t.replace(/^[\s\u00A0\u200B-\u200F\u2028-\u202F\u2060\uFEFF'"`´‘’“”]+/, '').trim();
}
/* Todo código que começa com as letras AV (AV-026868, AV 026868, AV026868, av-…; travessões e invisíveis não atrapalham) é AV. */
function ehCodigoAV(c) { return /^AV(?![A-Za-zÀ-ÿ])/i.test(limparCodigo(c)); }
function ctlOn(v) { if (v === false) return false; const t = String(v == null ? '' : v).toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim(); return !(t === 'NAO' || t === 'FALSE' || t === '0'); }
/* Tipo do código do material (usado nos relatórios): AV (Catálogo GOV ES), código do relatório de estoque (ex.: 48288-1), interno do almoxarifado (ALM-…) ou outro. */
function tipoCodigo(c) {
  c = String(c == null ? '' : c).trim().toUpperCase();
  return ehCodigoAV(c) ? 'AV' : /^ALM-/.test(c) ? 'ALM' : /^\d+-\d+[A-Z]?$/.test(c) ? 'EST' : 'OUTRO';
}
const ROTULO_TIPO_CODIGO = { AV: 'AV – Catálogo GOV ES', EST: 'Estoque (ex.: 48288-1)', ALM: 'Interno (ALM-…)', OUTRO: 'Outro código' };
/* Coluna "Indisponível" do catálogo: SIM (ligado pelo gestor), AUTO (ligado sozinho porque o estoque zerou) ou NÃO. */
/* Código AV: só vale o "Indisponível" ligado à mão pelo gestor; a marca automática (estoque zerado) nunca bloqueia o pedido. */
function indManual(v) { return v === true || String(v).toUpperCase() === 'SIM'; }
function indOn(v) { const t = String(v).toUpperCase(); return v === true || t === 'SIM' || t === 'AUTO'; }
/* ======================= Estoque mínimo por material ======================= */
/* Sugestão inicial, analisando a descrição e a unidade de cada material:
   - consumo diário (copa, higiene, escritório) → mínimo maior; equipamentos e bens duráveis → mínimo 1;
   - embalagens com várias unidades (caixa, pacote, fardo…) → mínimo menor;
   - o mínimo nunca passa de 25% do estoque do relatório original (itens com pouco estoque não ficam sempre em alerta).
   Depois de gravado, o valor só muda pelo gestor, com senha (acaoDefinirMinimo). */
function semAcentoMaiusc(v) { return String(v || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
function minimoSugerido(it) {
  const d = semAcentoMaiusc(it.descricao), u = semAcentoMaiusc(it.unidade), tem = re => re.test(d);
  const DIARIO = /PAPEL HIGIENICO|PAPEL TOALHA|COPO DESCART|COPO PLAST|CAFE EM PO|CAFE TORRADO|CAFE|ACUCAR|ADOCANTE|SACO (DE |PARA )?LIXO|SACO PLASTICO|GUARDANAPO|FILTRO DE PAPEL|CHA /;
  const LIMPEZA = /DETERGENTE|SABAO|SABONETE|DESINFETANTE|ALCOOL|AGUA SANITARIA|HIPOCLORITO|SANITIZANTE|SAPONACEO|AMACIANTE|MULTIUSO|LUSTRA|LIMPADOR|CLORO|ESPONJA|PANO|FLANELA|LIMPA|INSETICIDA|AROMATIZANTE|DESODORIZADOR|CERA/;
  const ESCRITA = /CANETA|LAPIS|LAPISEIRA|MARCADOR|MARCA ?TEXTO|PINCEL|BORRACHA|CORRETIVO|GRAFITE/;   // consumo frequente, mesmo com palavras de bens (ex.: "quadro branco")
  const ESCRITORIO = /CANETA|LAPIS|LAPISEIRA|BORRACHA|CORRETIVO|MARCA ?TEXTO|MARCADOR|PINCEL|APONTADOR|COLA|FITA|ENVELOPE|PASTA|CADERNO|BLOCO|ADESIVO|ETIQUETA|PILHA|BATERIA|CLIPE|CLIPS|GRAMPO|ELASTICO|PAPEL/;
  const EPI = /LUVA|MASCARA|OCULOS|PROTETOR|TOUCA|AVENTAL|REPELENTE/;
  const VESTUARIO = /BOTA|CAPACETE|COLETE|UNIFORME|CAMISA|CAMISETA|CALCA|JAQUETA|CAPA DE CHUVA|BONE|CHAPEU|PERNEIRA|BOTINA|MEIA/;
  const SUPRIMENTO = /TONER|CARTUCHO|REFIL|TINTA/;
  const DURAVEL = /CALCULADORA|TESOURA|GRAMPEADOR|PERFURADOR|EXTRATOR|ESTILETE|EXTENSAO|FONE|TECLADO|MOUSE|CABO|ADAPTADOR|XICARA|GARRAFA|BANDEJA|JARRA|ORGANIZADOR|LIXEIRA|VASSOURA|RODO|BALDE|PA DE LIXO|SUPORTE|QUADRO|RELOGIO|TELEFONE|RADIO|LANTERNA|BINOCULO|GPS|TRENA|FACAO|MACHADO|FERRAMENTA|ALICATE|CHAVE|MARTELO|CADEADO|PRANCHETA|REGUA|CARIMBO|ESCADA|MOCHILA|BOLSA|CANTIL|PANELA|CHALEIRA|CAFETEIRA|COADOR|DISPENSER|PORTA|APARELHO|EQUIPAMENTO|CHUVEIRO|DUCHA|TORNEIRA|SIFAO|TERMOMETRO|DESENTUPIDOR|XICARA|CANECA|PRATO|TALHER|COLHER|FACA|GARFO|COPO/;
  let m;
  if (/RESMA/.test(u) || (/RESMA/.test(d) && !/CAIXA/.test(u))) m = 10;
  else if (/CAIXA|PACOTE|FARDO|SACO|ENVELOPE|BLOCO|ROLO|GALAO|BOMBONA|LITRO|FRASCO|QUILO|KG|POTE|TUBO|CARTELA|JOGO|KIT/.test(u)) {
    const descartavel = /DESCART|PLASTIC/.test(d);
    m = tem(DURAVEL) && !tem(ESCRITA) && !descartavel ? 1 : tem(DIARIO) ? 10 : tem(LIMPEZA) ? 6 : 3;
    if (/1000|500|100 UNIDADES/.test(u) && !tem(DIARIO)) m = Math.min(m, 2);   // embalagem grande (ex.: caixa com 1.000 grampos)
  } else if (/PAR/.test(u)) m = 2;
  else {
    m = tem(ESCRITA) ? 10 : tem(/LAMPADA/) ? 10 : tem(/RESISTENCIA|REPARO|BOIA|VEDA/) ? 3 : tem(DURAVEL) ? 1 : tem(DIARIO) ? 10 : tem(ESCRITORIO) ? 10 : tem(LIMPEZA) ? 6 : tem(EPI) ? 4 : tem(SUPRIMENTO) ? 2 : tem(VESTUARIO) ? 2 : 3;
  }
  const base = Number(it.qtdRelatorio) || 0;
  if (base > 0) m = Math.min(m, Math.max(1, Math.round(base * 0.25)));
  return m;
}
/* Uma única vez: grava o estoque mínimo sugerido de cada material (a partir daí só o gestor altera, com senha). */
function minimosIniciais() {
  if (props().getProperty('MINIMO_V20')) return;
  const sh = aba('catalogo'), n = sh.getLastRow() - 1;
  if (n > 0) {
    const cat = lerCatalogo(), col = sh.getRange(2, COL.minimo + 1, n, 1).getValues();
    const porLinha = {}; cat.itens.forEach(it => porLinha[it.linha] = it);
    col.forEach((r, i) => { if (r[0] === '' || r[0] === null) { const it = porLinha[i + 2]; if (it) r[0] = it.minimo; } });
    sh.getRange(2, COL.minimo + 1, n, 1).setValues(col);
  }
  props().setProperty('MINIMO_V20', '1');
}
/* Confirmação com a senha do próprio gestor (no máximo 5 tentativas a cada 10 minutos). */
function conferirSenhaGestor(senha, motivo) {
  const cache = CacheService.getScriptCache(), chaveT = 'senha_' + GESTOR.usuario, tent = Number(cache.get(chaveT) || 0);
  if (tent >= 5) throw amigavel('Muitas tentativas com senha incorreta. Aguarde 10 minutos.');
  if (hashSenha(GESTOR.salt, String(senha || '')) !== GESTOR.hash) { cache.put(chaveT, String(tent + 1), 600); throw amigavel('Senha incorreta. ' + motivo); }
  cache.remove(chaveT);
}
function acaoDefinirMinimo(req) {
  conferirSenhaGestor(req.senha, 'O estoque mínimo não foi alterado.');
  const v = Number(req.minimo);
  if (!Number.isInteger(v) || v < 0 || v > 999999) throw amigavel('Informe um estoque mínimo inteiro (0 ou mais).');
  const lock = bloquear();
  try {
    const cat = lerCatalogo(), it = cat.mapa[String(req.id)];
    if (!it || !it.ativo) throw amigavel('Material não encontrado.');
    const antes = it.minimo; if (antes === v) return { item: publico(it) };
    it.minimo = v; gravarItem(cat.sh, it);
    registrar([[new Date(), 'Estoque mínimo alterado', '', it.id, it.codigo, it.descricao, antes, v, v - antes, 'Estoque mínimo de ' + antes + ' para ' + v]]);
    novaVersao();
    return { item: publico(it) };
  } finally { lock.releaseLock(); }
}
function lerCatalogo() {
  const sh = aba('catalogo');
  const itens = linhas(sh).map((r, i) => ({
    linha: i + 2, id: String(r[COL.id]), codigo: String(r[COL.codigo]), descricao: String(r[COL.descricao]), unidade: String(r[COL.unidade]),
    natureza: String(r[COL.natureza]), naturezaNome: String(r[COL.naturezaNome]), conta: String(r[COL.conta] || ''),
    qtd: ehCodigoAV(r[COL.codigo]) ? 0 : Number(r[COL.qtd]) || 0, limite: Number(r[COL.limite]) || 0, indisponivel: ehCodigoAV(r[COL.codigo]) ? indManual(r[COL.indisponivel]) : indOn(r[COL.indisponivel]), indisponivelAuto: !ehCodigoAV(r[COL.codigo]) && String(r[COL.indisponivel]).toUpperCase() === 'AUTO',
    imagem: String(r[COL.imagem] || ''), busca: String(r[COL.busca] || ''), qtdRelatorio: Number(r[COL.qtdRelatorio]) || 0,
    ativo: r[COL.ativo] === '' || r[COL.ativo] === undefined ? true : simNao(r[COL.ativo]), atualizado: iso(r[COL.atualizado]),
    imagemVersao: Number(r[COL.imagemVersao]) || 0, oculto: simNao(r[COL.oculto]), soVisualizar: simNao(r[COL.soVisualizar]), controlaQtd: !ehCodigoAV(r[COL.codigo]),
    minimo: r[COL.minimo] === '' || r[COL.minimo] === undefined || r[COL.minimo] === null ? null : Math.max(0, Math.floor(Number(r[COL.minimo]) || 0)),
    codigoAnterior: String(r[COL.codigoAnterior] == null ? '' : r[COL.codigoAnterior])
  })).filter(it => it.id);
  itens.forEach(it => { if (it.minimo === null) it.minimo = minimoSugerido(it); it.qtdAntes = it.qtd; });
  const mapa = {}; itens.forEach(it => mapa[it.id] = it);
  return { sh, itens, mapa };
}
function linhaItem(it) {
  return [it.id, seguro(it.codigo), seguro(it.descricao), seguro(it.unidade), seguro(it.natureza), seguro(it.naturezaNome), seguro(it.conta || ''), ehCodigoAV(it.codigo) ? 0 : it.qtd, it.limite || 0,
    it.indisponivel ? (it.indisponivelAuto ? 'AUTO' : 'SIM') : 'NÃO', it.imagem || '', it.busca || '', it.qtdRelatorio || 0, it.ativo === false ? 'NÃO' : 'SIM', new Date(), it.imagemVersao || 0, it.oculto ? 'SIM' : 'NÃO', it.soVisualizar ? 'SIM' : 'NÃO',
    it.minimo == null ? minimoSugerido(it) : it.minimo, seguro(it.codigoAnterior || ''), ehCodigoAV(it.codigo) ? 'NÃO' : 'SIM'];
}
/* Estoque zerado liga sozinho o "Indisponível"; ao repor o estoque, desliga se foi ligado sozinho.
   O gestor pode ligar ou desligar à mão quando quiser (isso vale até o estoque zerar de novo). */
function aplicarIndisponivelAuto(it) {
  const antes = it.qtdAntes === undefined ? null : it.qtdAntes;
  if (ehCodigoAV(it.codigo)) {   // código AV: a quantidade é sempre 0 e não vale, então o estoque zero não bloqueia o pedido
    if (it.indisponivelAuto) { it.indisponivel = false; it.indisponivelAuto = false; }
    it.qtdAntes = it.qtd; return;
  }
  if (it.qtd <= 0 && (antes === null || antes > 0) && !it.indisponivel) {
    it.indisponivel = true; it.indisponivelAuto = true;
    registrar([[new Date(), 'Material indisponível (estoque zerado)', '', it.id, it.codigo, it.descricao, '', '', '', 'Ligado automaticamente. O gestor pode desligar em Catálogo de estoque.']]);
  } else if (it.qtd > 0 && antes !== null && antes <= 0 && it.indisponivel && it.indisponivelAuto) {
    it.indisponivel = false; it.indisponivelAuto = false;
    registrar([[new Date(), 'Material disponível (estoque reposto)', '', it.id, it.codigo, it.descricao, '', '', '', 'Desligado automaticamente porque o estoque foi reposto.']]);
  }
  it.qtdAntes = it.qtd;
}
function gravarItem(sh, it) {
  aplicarIndisponivelAuto(it);
  if (it.linha) sh.getRange(it.linha, 1, 1, NCOL).setValues([linhaItem(it)]);
  else { sh.getRange(sh.getLastRow() + 1, 1, 1, NCOL).setValues([linhaItem(it)]); it.linha = sh.getLastRow(); }
}
function publico(it) {
  return { id: it.id, codigo: it.codigo, descricao: it.descricao, unidade: it.unidade, natureza: it.natureza, naturezaNome: it.naturezaNome, conta: it.conta,
    qtd: it.qtd, limite: it.limite, indisponivel: it.indisponivel, indisponivelAuto: !!it.indisponivelAuto, oculto: it.oculto, soVisualizar: !!it.soVisualizar, controlaQtd: !ehCodigoAV(it.codigo), imagem: it.imagem, imagemVersao: it.imagemVersao, busca: it.busca, qtdRelatorio: it.qtdRelatorio, minimo: it.minimo, codigoAnterior: it.codigoAnterior || '' };
}

/* Carrega sozinho o catálogo inicial e os materiais acrescentados (Catálogo GOV ES), sem depender do gestor. */
function garantirCatalogo() {
  const vazio = aba('catalogo').getLastRow() < 2;
  if (!vazio && props().getProperty('CAT_ADICIONAL_V1') && props().getProperty('IMG_V6') && props().getProperty('HIST_ZERADO_V5') && props().getProperty('NOMES_MAIUSCULOS_V17') && props().getProperty('MINIMO_V20') && props().getProperty('STATUS_V24') && props().getProperty('IND_AUTO_V34') && props().getProperty('CODIGOS_AV_V40') && props().getProperty('QTD_V44') && props().getProperty('AV_LIVRE_V51')) return;
  const lock = bloquear();
  try { carregarCatalogoInicial(); aplicarCatalogoAdicional(); limparImagensV5(); zerarHistoricoUmaVez(); nomesPedidosMaiusculos(); minimosIniciais(); statusNovoFluxo(); indisponivelAutoInicial(); padronizarCodigosAV(); migrarQuantidadeV42(); liberarAV_V51(); } finally { lock.releaseLock(); }
}
/* Versão 6: só os materiais do Catálogo GOV ES têm foto. As imagens aproximadas colocadas na versão 5
   nos demais materiais são retiradas (os quadrinhos ficam em branco para o gestor inserir a imagem).
   Imagens que o gestor já tenha trocado são mantidas. */
function limparImagensV5() {
  if (props().getProperty('IMG_V6')) return 0;
  let n = 0;
  if (props().getProperty('IMG_V5')) {
    const cat = lerCatalogo();
    Object.keys(IMAGENS_APROXIMADAS_V5).forEach(id => { const it = cat.mapa[id]; if (it && it.imagem === IMAGENS_APROXIMADAS_V5[id]) { it.imagem = ''; gravarItem(cat.sh, it); n++; } });
  }
  props().setProperty('IMG_V6', '1'); novaVersao();
  return n;
}
/* Versão 5: o histórico começa zerado (uma única vez). Depois, só o gestor principal pode zerar de novo. */
function zerarHistoricoUmaVez() {
  if (props().getProperty('HIST_ZERADO_V5')) return;
  limparHistorico();
  props().setProperty('HIST_ZERADO_V5', '1'); novaVersao();
}
function limparHistorico() {
  const sh = aba('historico'), n = sh.getLastRow();
  if (n > 1) sh.deleteRows(2, n - 1);
}
/* Completa a linha até o número de colunas do catálogo (a planilha exige a mesma largura em setValues). */
function larguraCatalogo(r) { const c = r.slice(0, NCOL); while (c.length < NCOL) c.push(''); if (c[COL.controla] === '') c[COL.controla] = 'SIM'; return c; }
/* Versão 40 – padronização dos códigos do Catálogo GOV ES (BrSupply): SOMENTE os materiais com código interno CAT-… recebem
   o código "AV-" + Cód. Item do catálogo (ex.: CAT-001 → AV-026868). Os demais códigos (Relatório de Itens em Estoque) não mudam.
   O código anterior fica guardado na coluna "Código anterior" e cada troca vai para o histórico. Roda uma única vez. */
function padronizarCodigosAV() {
  if (props().getProperty('CODIGOS_AV_V40')) return 0;
  const sh = aba('catalogo'), n = sh.getLastRow() - 1, agora = new Date(), rows = [], av = codigosAV();
  let trocados = 0;
  if (n > 0) {
    try { sh.getRange('T:T').setNumberFormat('@'); } catch (e) {}
    const ids = sh.getRange(2, 1, n, 1).getValues(), desc = sh.getRange(2, COL.descricao + 1, n, 1).getValues();
    const cod = sh.getRange(2, COL.codigo + 1, n, 1).getValues(), ant = sh.getRange(2, COL.codigoAnterior + 1, n, 1).getValues();
    ids.forEach((r, i) => {
      const atual = String(cod[i][0] == null ? '' : cod[i][0]).trim(), novo = av[atual.toUpperCase()];
      if (!novo || !/^CAT/i.test(atual)) return;   // só os materiais com código CAT-…; os demais códigos não mudam
      if (!String(ant[i][0] || '')) ant[i][0] = seguro(atual);
      cod[i][0] = novo;
      rows.push([agora, 'Código padronizado (Catálogo GOV ES)', '', String(r[0]), novo, String(desc[i][0] || ''), '', '', '', 'Código anterior: ' + atual + ' → código do Catálogo GOV ES: ' + novo]);
    });
    if (rows.length) {
      sh.getRange(2, COL.codigoAnterior + 1, n, 1).setNumberFormat('@');
      sh.getRange(2, COL.codigo + 1, n, 1).setValues(cod);
      sh.getRange(2, COL.codigoAnterior + 1, n, 1).setValues(ant);
      trocados = rows.length;
    }
  }
  // Itens do Catálogo GOV ES que não estão cadastrados (nem como CAT-…, nem como material da lista original): entram com o código AV
  const cat = lerCatalogo(), ativo = id => !!(cat.mapa[id] && cat.mapa[id].ativo);
  const codigosAtivos = {}; cat.itens.forEach(i => { if (i.ativo) codigosAtivos[String(i.codigo).trim().toUpperCase()] = 1; });
  CATALOGO_GOV_ES.forEach(e => {
    const id = 'AV_' + e[0].slice(3);
    if (e[1].some(ativo) || codigosAtivos[e[0]] || cat.mapa[id]) return;
    const it = { id: id, codigo: e[0], descricao: e[2], unidade: e[3], natureza: e[4], naturezaNome: e[5], conta: '', qtd: 0, limite: 0,
      indisponivel: false, indisponivelAuto: false, imagem: e[6], busca: e[7], qtdRelatorio: 0, ativo: true, imagemVersao: 0, oculto: false, soVisualizar: false, controlaQtd: false, minimo: null, codigoAnterior: '' };
    gravarItem(cat.sh, it);
    rows.push([agora, 'Material cadastrado (Catálogo GOV ES)', '', id, e[0], e[2], '', 0, 0, 'Item do Catálogo GOV ES que não estava na lista de materiais; código AV: quantidade sempre 0 e pedido liberado']);
  });
  if (rows.length) registrar(rows);
  props().setProperty('CODIGOS_AV_V40', '1');
  if (rows.length) novaVersao();
  return trocados;
}
/* Versão 44 – (1) volta a chave "Sob consulta" (coluna R); (2) todo material com código AV passa a ter a quantidade disponível 0.
   Roda uma única vez (e de novo, sozinha, para materiais AV novos: a leitura do catálogo e a gravação já forçam 0).
   A migração da versão 42 (que trocava "Sob consulta" por "Quantidade disponível") deixou de existir. */
function migrarQuantidadeV42() {   // nome mantido por compatibilidade com as chamadas existentes
  if (props().getProperty('QTD_V44')) return 0;
  const sh = aba('catalogo'), n = sh.getLastRow() - 1, agora = new Date(), rows = [];
  if (n > 0) {
    const ids = sh.getRange(2, 1, n, 1).getValues(), cod = sh.getRange(2, COL.codigo + 1, n, 1).getValues(), desc = sh.getRange(2, COL.descricao + 1, n, 1).getValues();
    const qtd = sh.getRange(2, COL.qtd + 1, n, 1).getValues(), ind = sh.getRange(2, COL.indisponivel + 1, n, 1).getValues();
    const leg = sh.getRange(2, COL.soVisualizar + 1, n, 1).getValues(), ctl = sh.getRange(2, COL.controla + 1, n, 1).getValues();
    qtd.forEach((r, i) => {
      const av = ehCodigoAV(cod[i][0]);
      ctl[i][0] = av ? 'NÃO' : 'SIM';
      if (av) {
        const antes = Number(r[0]) || 0;
        if (String(ind[i][0]).toUpperCase() === 'AUTO') ind[i][0] = 'NÃO';   // estava indisponível só porque o estoque zerou
        if (antes !== 0) { r[0] = 0; rows.push([agora, 'Quantidade zerada (código AV)', '', String(ids[i][0]), String(cod[i][0]), String(desc[i][0]), antes, 0, -antes, 'Material de código AV: a quantidade disponível é sempre 0 e o pedido é liberado normalmente, sem baixa de estoque.']); }
      }
      if (leg[i][0] !== '' && leg[i][0] !== null) leg[i][0] = simNao(leg[i][0]) ? 'SIM' : 'NÃO';
    });
    sh.getRange(2, COL.qtd + 1, n, 1).setValues(qtd);
    sh.getRange(2, COL.indisponivel + 1, n, 1).setValues(ind);
    sh.getRange(2, COL.soVisualizar + 1, n, 1).setValues(leg);
    sh.getRange(2, COL.controla + 1, n, 1).setValues(ctl);
  }
  try { sh.getRange(1, COL.soVisualizar + 1).setValue('Sob consulta'); sh.getRange(1, COL.controla + 1).setValue('Controla quantidade (automático: AV = NÃO)'); } catch (e) {}
  if (rows.length) registrar(rows);
  props().setProperty('QTD_V44', '1'); props().setProperty('QTD_V42', '1');
  novaVersao();
  return rows.length;
}
/* Mapa código interno CAT-… → código AV do Catálogo GOV ES (montado a partir de CATALOGO_GOV_ES). */
function codigosAV() {
  const m = {};
  CATALOGO_GOV_ES.forEach(e => e[1].forEach(id => { if (/^CAT_/.test(id)) m[id.replace('_', '-')] = e[0]; }));
  return m;
}
function carregarCatalogoInicial() {
  const sh = aba('catalogo');
  if (sh.getLastRow() > 1) return 0;
  const agora = new Date();
  const rows = CATALOGO_INICIAL.map(r => larguraCatalogo([r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[9] || 0, r[12] ? 'SIM' : 'NÃO', '', r[8], r[13] == null ? r[7] : r[13], 'SIM', agora, 0, r[11] ? 'SIM' : 'NÃO', 'NÃO', r[10] == null ? '' : r[10]]));
  sh.getRange(2, 1, rows.length, NCOL).setValues(rows);
  registrar([[agora, 'Catálogo carregado', '', '', '', 'Lista de materiais do almoxarifado de 26/11/2026 (' + rows.length + ' materiais)']]);
  novaVersao();
  return rows.length;
}
function aplicarCatalogoAdicional() {
  if (props().getProperty('CAT_ADICIONAL_V1')) return 0;
  const cat = lerCatalogo(), agora = new Date();
  const rows = CATALOGO_ADICIONAL.filter(r => !cat.mapa[r[0]])
    .map(r => larguraCatalogo([r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[10] || 0, r[13] ? 'SIM' : 'NÃO', r[9], r[8], 0, 'SIM', agora, 0, r[12] ? 'SIM' : 'NÃO', 'NÃO', r[11] == null ? '' : r[11]]));
  if (rows.length) cat.sh.getRange(cat.sh.getLastRow() + 1, 1, rows.length, NCOL).setValues(rows);
  let vinculadas = 0;
  Object.keys(VINCULOS_IMAGEM).forEach(id => { const it = cat.mapa[id]; if (it && !it.imagem) { it.imagem = VINCULOS_IMAGEM[id]; gravarItem(cat.sh, it); vinculadas++; } });
  registrar([[agora, 'Catálogo ampliado', '', '', '', 'Catálogo GOV ES: ' + rows.length + ' materiais incluídos e ' + vinculadas + ' imagens vinculadas a materiais existentes']]);
  props().setProperty('CAT_ADICIONAL_V1', '1');
  novaVersao();
  return rows.length;
}

/* ---------- Pedidos ---------- */
/* Pedido entregue por completo? (todas as quantidades atendidas = solicitadas) */
function entregaCompleta(itens) { return (itens || []).length > 0 && itens.every(l => Number(l.atendida) === Number(l.qtd)); }
/* Nomes antigos dos status → nomes do fluxo atual (pedidos gravados em versões anteriores). */
function statusAtual(st, itens) {
  switch (String(st || '')) {
    case '': case 'Pendente': case 'Aprovado': return ST_ANALISE;
    case 'Atendido': return ENTREGA_TOTAL;
    case 'Parcialmente atendido': return ENTREGA_PARCIAL;
    case 'Entrega realizada': return entregaCompleta(itens) ? ENTREGA_TOTAL : ENTREGA_PARCIAL;
    default: return String(st);
  }
}
/* Versão 51 – todo material de código AV pode ser pedido mesmo com estoque 0. Uma única vez, tira as marcas de "Indisponível"
   (automáticas ou antigas) que ficaram gravadas nos materiais AV e que ainda os bloqueavam. Depois disso, só o botão
   "Indisponível" ligado de propósito pelo gestor volta a bloquear um item AV. */
function liberarAV_V51() {
  if (props().getProperty('AV_LIVRE_V51')) return 0;
  const sh = aba('catalogo'), n = sh.getLastRow() - 1, agora = new Date(), rows = [];
  if (n > 0) {
    const ids = sh.getRange(2, 1, n, 1).getValues(), cod = sh.getRange(2, COL.codigo + 1, n, 1).getValues(), desc = sh.getRange(2, COL.descricao + 1, n, 1).getValues();
    const qtd = sh.getRange(2, COL.qtd + 1, n, 1).getValues(), ind = sh.getRange(2, COL.indisponivel + 1, n, 1).getValues(), ctl = sh.getRange(2, COL.controla + 1, n, 1).getValues();
    ind.forEach((r, i) => {
      if (!ehCodigoAV(cod[i][0])) return;
      qtd[i][0] = 0; ctl[i][0] = 'NÃO';
      if (indOn(r[0])) { r[0] = 'NÃO'; rows.push([agora, 'Material liberado (código AV)', '', String(ids[i][0]), String(cod[i][0]), String(desc[i][0]), '', '', '', 'Código AV: o pedido é liberado mesmo com estoque 0; a marca de indisponível foi retirada.']); }
    });
    sh.getRange(2, COL.qtd + 1, n, 1).setValues(qtd);
    sh.getRange(2, COL.indisponivel + 1, n, 1).setValues(ind);
    sh.getRange(2, COL.controla + 1, n, 1).setValues(ctl);
  }
  if (rows.length) registrar(rows);
  props().setProperty('AV_LIVRE_V51', '1');
  novaVersao();
  return rows.length;
}
/* Uma única vez: materiais com estoque zero passam a ficar "Indisponível" automaticamente (o gestor pode desligar depois). */
function indisponivelAutoInicial() {
  if (props().getProperty('IND_AUTO_V34')) return;
  const cat = lerCatalogo(), n = cat.sh.getLastRow() - 1;
  if (n > 0) {
    const col = cat.sh.getRange(2, COL.indisponivel + 1, n, 1).getValues();
    cat.itens.forEach(it => { if (it.ativo && !ehCodigoAV(it.codigo) && it.qtd <= 0 && !it.indisponivel && col[it.linha - 2]) col[it.linha - 2][0] = 'AUTO'; });
    cat.sh.getRange(2, COL.indisponivel + 1, n, 1).setValues(col);
  }
  props().setProperty('IND_AUTO_V34', '1');
}
/* Uma única vez: grava na planilha os nomes novos dos status e do andamento. */
function statusNovoFluxo() {
  if (props().getProperty('STATUS_V24')) return;
  const sh = aba('pedidos'), n = sh.getLastRow() - 1;
  if (n > 0) {
    const { pedidos } = lerPedidos();   // já devolve os status com os nomes novos
    const cS = sh.getRange(2, 12, n, 1).getValues(), cA = sh.getRange(2, 15, n, 1).getValues();
    pedidos.forEach(p => { cS[p.linha - 2][0] = p.status; cA[p.linha - 2][0] = JSON.stringify(p.andamento); });
    sh.getRange(2, 12, n, 1).setValues(cS); sh.getRange(2, 15, n, 1).setValues(cA);
  }
  props().setProperty('STATUS_V24', '1');
}
function lerPedidos() {
  const sh = aba('pedidos');
  const pedidos = linhas(sh).map((r, i) => {
    let itens = [], andamento = [];
    try { itens = JSON.parse(r[7] || '[]'); } catch (e) {}
    try { andamento = JSON.parse(r[14] || '[]'); } catch (e) {}
    let rascunho = null; try { rascunho = r[15] ? JSON.parse(r[15]) : null; } catch (e) {}
    let conversa = { msgs: [], pendente: false }; try { if (r[16]) conversa = JSON.parse(r[16]); } catch (e) {}
    return {
      linha: i + 2, numero: String(r[0]), dataISO: iso(r[1]),
      solicitante: { nome: nomeMaiusculo(r[2]), setor: String(r[3]), telefone: String(r[4]), email: String(r[5]) },
      obs: String(r[6] || ''), itens, totalItens: Number(r[8]) || 0, totalUnidades: Number(r[9]) || 0, totalAtendido: r[10] === '' ? null : Number(r[10]),
      status: statusAtual(r[11], itens), atualizadoISO: iso(r[12]), resposta: String(r[13] || ''),
      andamento: andamento.map(a => Object.assign({}, a, { status: statusAtual(a.status, itens) })), rascunho, conversa
    };
  }).filter(p => p.numero);
  return { sh, pedidos };
}
function linhaPedido(p) {
  return [p.numero, dataValida(p.dataISO), seguro(nomeMaiusculo(p.solicitante.nome)), seguro(p.solicitante.setor), seguro(p.solicitante.telefone), seguro(p.solicitante.email), seguro(p.obs),
    JSON.stringify(p.itens), p.itens.length, p.totalUnidades, p.totalAtendido == null ? '' : p.totalAtendido, p.status, new Date(), seguro(p.resposta || ''), JSON.stringify(p.andamento),
    p.rascunho ? JSON.stringify(p.rascunho) : '', p.conversa && p.conversa.msgs && p.conversa.msgs.length ? JSON.stringify(p.conversa) : ''];
}
function semLinha(p) { const c = Object.assign({}, p); delete c.linha; return c; }

/* ======================= Gestores (até 3 logins) ======================= */
function hashSenha(salt, senha) {
  const b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + senha, Utilities.Charset.UTF_8);
  return b.map(x => ('0' + ((x + 256) % 256).toString(16)).slice(-2)).join('');
}
function validarSenha(s) { s = String(s || ''); if (s.length < 8) throw amigavel('A senha precisa ter pelo menos 8 caracteres.'); return s; }
function validarEmailGestor(e) {
  e = String(e || '').trim().toLowerCase().slice(0, 120);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw amigavel('Informe um e-mail válido para o gestor (usado para recuperar a senha).');
  return e;
}
function novoGestor(usuario, nome, senha, principal, email) {
  usuario = String(usuario || '').trim().toLowerCase();
  nome = String(nome || '').trim().slice(0, 80);
  if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) throw amigavel('O usuário deve ter de 3 a 30 caracteres: letras minúsculas, números, ponto, hífen ou sublinhado.');
  if (nome.length < 3) throw amigavel('Informe o nome do gestor.');
  const salt = Utilities.getUuid();
  return { usuario, nome, email: email === undefined ? '' : validarEmailGestor(email), principal: !!principal, salt, hash: hashSenha(salt, validarSenha(senha)), criadoEm: new Date().toISOString() };
}
function lerGestores() {
  let g = [];
  try { g = JSON.parse(props().getProperty('GESTORES') || '[]'); } catch (e) {}
  if (!g.length && props().getProperty('SENHA_GESTOR')) {
    // Versão anterior tinha uma senha única: vira o usuário "gestor" (principal) com a mesma senha.
    try { g = [novoGestor('gestor', dadosContato().nome || 'Gestor principal', props().getProperty('SENHA_GESTOR'), true)]; gravarGestores(g); } catch (e) { g = []; }
  }
  return g;
}
function gravarGestores(g) { props().setProperty('GESTORES', JSON.stringify(g)); }
const gestorPublico = g => { const p = permissoesDe(g); return { usuario: g.usuario, nome: g.nome, email: g.email || '', principal: !!g.principal, criadoEm: g.criadoEm,
  perfil: perfilDe(g), permissoes: p, somenteLeitura: !PERMISSOES_ESCRITA.some(k => p[k]) }; };

/* Cada sessão fica numa propriedade própria (SESS_<token>): vários gestores ao mesmo tempo não sobrescrevem a sessão um do outro.
   e = fim absoluto da sessão; a = último uso feito pelo gestor (as atualizações automáticas da tela não contam). */
const LIMITE_INATIVO_MS = INATIVIDADE_MIN * 60000 + 90000;   // 15 min + 1,5 min de tolerância de rede
function lerSessao(token) { try { return JSON.parse(props().getProperty('SESS_' + token) || 'null'); } catch (e) { return null; } }
function chavesSessao() { return props().getKeys().filter(k => k.indexOf('SESS_') === 0); }
function limparSessoesVencidas() {
  const agora = Date.now();
  chavesSessao().forEach(k => { let s = null; try { s = JSON.parse(props().getProperty(k) || 'null'); } catch (e) {} if (!s || s.e < agora || agora - s.a > LIMITE_INATIVO_MS) props().deleteProperty(k); });
}
function encerrarSessoesDe(usuario, exceto) {
  chavesSessao().forEach(k => { if (k === 'SESS_' + exceto) return; let s = null; try { s = JSON.parse(props().getProperty(k) || 'null'); } catch (e) {} if (!s || s.u === usuario) props().deleteProperty(k); });
}
function abrirSessao(g) {
  limparSessoesVencidas();
  const token = Utilities.getUuid() + Utilities.getUuid(), agora = Date.now();
  props().setProperty('SESS_' + token, JSON.stringify({ u: g.usuario, e: agora + HORAS_SESSAO * 36e5, a: agora }));
  return { token, gestor: gestorPublico(g), inatividadeMin: INATIVIDADE_MIN };
}
function exigirSessao(token, automatico) {
  const s = token ? lerSessao(token) : null, agora = Date.now();
  let motivo = 'Sua sessão expirou ou o acesso foi removido. Entre novamente.';
  if (s && agora - s.a > LIMITE_INATIVO_MS) motivo = 'Sessão encerrada por segurança após ' + INATIVIDADE_MIN + ' minutos sem atividade. Entre novamente.';
  const g = s && s.e > agora && agora - s.a <= LIMITE_INATIVO_MS ? lerGestores().find(x => x.usuario === s.u) : null;
  if (!g) { if (token) props().deleteProperty('SESS_' + token); const e = amigavel(motivo); e.sessao = true; throw e; }
  if (!automatico && agora - s.a > 20000) { s.a = agora; props().setProperty('SESS_' + token, JSON.stringify(s)); }
  GESTOR = g; QUEM = g.nome + ' (' + g.usuario + ')';
}
function acaoManterConectado() { return { inatividadeMin: INATIVIDADE_MIN }; }

function acaoSituacaoAcesso() { return { temGestores: lerGestores().length > 0, maxGestores: MAX_GESTORES }; }
function acaoCriarPrimeiroGestor(req) {
  garantirCatalogo();   // catálogo pronto e histórico zerado antes do primeiro registro
  const lock = bloquear();
  try {
    if (lerGestores().length) throw amigavel('O primeiro gestor já foi cadastrado. Entre com usuário e senha.');
    const g = novoGestor(req.usuario, req.nome, req.senha, true, req.email || '');
    gravarGestores([g]); GESTOR = g; QUEM = g.nome + ' (' + g.usuario + ')';
    registrar([[new Date(), 'Gestor cadastrado', '', '', '', g.nome + ' (' + g.usuario + ')', '', '', '', 'Gestor principal (primeiro acesso)']]);
    return abrirSessao(g);
  } finally { lock.releaseLock(); }
}
function acaoLogin(req) {
  const usuario = String(req.usuario || '').trim().toLowerCase();
  const cache = CacheService.getScriptCache(), chave = 'falhas_' + usuario;
  const falhas = Number(cache.get(chave) || 0);
  if (falhas >= 8) throw amigavel('Muitas tentativas com senha errada para este usuário. Aguarde 10 minutos.');
  const g = lerGestores().find(x => x.usuario === usuario);
  if (!g || hashSenha(g.salt, String(req.senha || '')) !== g.hash) {
    cache.put(chave, String(falhas + 1), 600);
    Utilities.sleep(600);
    throw amigavel('Usuário ou senha incorretos.');
  }
  cache.remove(chave);
  return abrirSessao(g);
}
function acaoSair(req) { if (req.token) props().deleteProperty('SESS_' + req.token); return {}; }

/* ---------- Esqueci minha senha: código enviado ao e-mail cadastrado ---------- */
function mascararEmail(e) { const p = String(e).split('@'); return p[0].slice(0, 2) + '•••••@' + (p[1] || ''); }
function acaoEsqueciSenha(req) {
  const chave = String(req.usuario || '').trim().toLowerCase();
  const g = lerGestores().find(x => x.usuario === chave || (x.email && x.email === chave));
  if (!g) throw amigavel('Não encontramos um gestor com esse usuário ou e-mail.');
  if (!g.email) throw amigavel('Este gestor não tem e-mail cadastrado. Peça ao gestor principal para cadastrar uma nova senha presencialmente.');
  const cache = CacheService.getScriptCache();
  if (cache.get('recup_espera_' + g.usuario)) throw amigavel('Um código acabou de ser enviado. Aguarde 1 minuto para pedir outro.');
  const codigo = String(100000 + Math.floor(Math.random() * 900000));
  const salt = Utilities.getUuid();
  props().setProperty('RECUP_' + g.usuario, JSON.stringify({ s: salt, h: hashSenha(salt, codigo), e: Date.now() + 15 * 60000, t: 0 }));
  cache.put('recup_espera_' + g.usuario, '1', 60);
  QUEM = g.nome + ' (' + g.usuario + ')';
  registrar([[new Date(), 'Recuperação de senha', '', '', '', g.nome + ' (' + g.usuario + ')', '', '', '', 'Código enviado para ' + mascararEmail(g.email)]]);
  if (typeof MailApp === 'undefined') return { usuario: g.usuario, email: mascararEmail(g.email), codigoDemo: codigo };   // modo demonstração (sem e-mail)
  const html = '<div style="font-family:Arial,sans-serif;color:#17201D"><p style="font-size:12px;color:#5B6964">' + ORGAO + ' · Almoxarifado</p>' +
    '<p>Olá, ' + esc(g.nome.split(' ')[0]) + '.</p><p>Use o código abaixo para criar uma nova senha na área do gestor. Ele vale por 15 minutos.</p>' +
    '<p style="font-size:30px;font-weight:bold;letter-spacing:6px;background:#E2EDE8;padding:12px 18px;display:inline-block">' + codigo + '</p>' +
    '<p>Se você não pediu a recuperação, ignore este e-mail: a sua senha atual continua valendo.</p>' +
    '<p style="color:#5B6964;font-size:12px">E-mail automático. Não responda.</p></div>';
  enviarEmail({ to: g.email, subject: 'Código para nova senha – ' + ORGAO + ' (não responda)', htmlBody: html, name: NOME_REMETENTE });
  return { usuario: g.usuario, email: mascararEmail(g.email) };
}
function acaoRedefinirComCodigo(req) {
  const usuario = String(req.usuario || '').trim().toLowerCase();
  const lista = lerGestores(), g = lista.find(x => x.usuario === usuario);
  let r = null; try { r = JSON.parse(props().getProperty('RECUP_' + usuario) || 'null'); } catch (e) {}
  if (!g || !r || r.e < Date.now()) throw amigavel('Código vencido ou inexistente. Peça um novo código.');
  if (r.t >= 5) throw amigavel('Muitas tentativas com código errado. Peça um novo código.');
  if (hashSenha(r.s, String(req.codigo || '').trim()) !== r.h) { r.t++; props().setProperty('RECUP_' + usuario, JSON.stringify(r)); throw amigavel('Código incorreto.'); }
  g.salt = Utilities.getUuid(); g.hash = hashSenha(g.salt, validarSenha(req.nova));
  gravarGestores(lista); props().setProperty('RECUP_' + usuario, ''); encerrarSessoesDe(usuario);
  QUEM = g.nome + ' (' + g.usuario + ')';
  registrar([[new Date(), 'Senha recuperada', '', '', '', g.nome + ' (' + g.usuario + ')', '', '', '', 'Nova senha criada com o código enviado por e-mail']]);
  return abrirSessao(g);
}
function acaoAlterarEmailGestor(req) {
  const alvo = String(req.usuario || GESTOR.usuario);
  if (alvo !== GESTOR.usuario) { exigirPermissao('usuarios'); if ((lerGestores().find(x => x.usuario === alvo) || {}).principal) throw amigavel('Somente o próprio gestor principal pode alterar o e-mail dele.'); }
  const lista = lerGestores(), g = lista.find(x => x.usuario === alvo);
  if (!g) throw amigavel('Gestor não encontrado.');
  g.email = validarEmailGestor(req.email); gravarGestores(lista);
  registrar([[new Date(), 'E-mail de gestor alterado', '', '', '', g.nome + ' (' + g.usuario + ')', '', '', '', 'Novo e-mail de recuperação: ' + mascararEmail(g.email)]]);
  novaVersao();
  return acaoGestores();
}
function acaoGestores() { return { gestores: lerGestores().map(gestorPublico), max: MAX_GESTORES, perfis: PERFIS }; }
function acaoAdicionarGestor(req) {
  const lock = bloquear();
  try {
    const lista = lerGestores();
    if (lista.length >= MAX_GESTORES) throw amigavel('Limite de ' + MAX_GESTORES + ' gestores atingido. Remova um login antes de cadastrar outro.');
    const g = novoGestor(req.usuario, req.nome, req.senha, false, req.email || '');
    if (lista.some(x => x.usuario === g.usuario)) throw amigavel('Já existe um gestor com o usuário "' + g.usuario + '".');
    const pf = normalizarPerfil(req.perfil || 'leitura', req.permissoes);
    g.perfil = pf.perfil; g.permissoes = pf.permissoes;
    lista.push(g); gravarGestores(lista);
    registrar([[new Date(), 'Gestor cadastrado', '', '', '', g.nome + ' (' + g.usuario + ')', '', '', '', 'Perfil: ' + perfilDe(g).nome + ' – permissões: ' + (pf.permissoes.join(', ') || 'somente visualização')]]);
    novaVersao();
  } finally { lock.releaseLock(); }
  return acaoGestores();
}
function acaoRemoverGestor(req) {
  const usuario = String(req.usuario || '');
  if (usuario === GESTOR.usuario) throw amigavel('Você não pode remover o seu próprio login.');
  const lock = bloquear();
  try {
    const lista = lerGestores(), g = lista.find(x => x.usuario === usuario);
    if (!g) throw amigavel('Gestor não encontrado.');
    if (g.principal) throw amigavel('O gestor principal (master) não pode ser removido.');
    gravarGestores(lista.filter(x => x.usuario !== usuario));
    encerrarSessoesDe(usuario);
    registrar([[new Date(), 'Gestor removido', '', '', '', g.nome + ' (' + g.usuario + ')']]);
    novaVersao();
  } finally { lock.releaseLock(); }
  return acaoGestores();
}
function acaoRedefinirSenha(req) {
  const lista = lerGestores(), g = lista.find(x => x.usuario === String(req.usuario || ''));
  if (!g) throw amigavel('Gestor não encontrado.');
  if (g.principal && !GESTOR.principal) throw amigavel('Somente o próprio gestor principal pode trocar a senha dele.');
  g.salt = Utilities.getUuid(); g.hash = hashSenha(g.salt, validarSenha(req.nova));
  gravarGestores(lista); encerrarSessoesDe(g.usuario, req.token);
  registrar([[new Date(), 'Senha redefinida', '', '', '', g.nome + ' (' + g.usuario + ')', '', '', '', 'Nova senha cadastrada presencialmente por ' + GESTOR.nome + '; sessões abertas desse gestor foram encerradas']]);
  return {};
}
/* Muda o tipo de perfil e as permissões de um gestor (o gestor principal não pode ser alterado). */
function acaoEditarGestor(req) {
  const lock = bloquear();
  try {
    const lista = lerGestores(), g = lista.find(x => x.usuario === String(req.usuario || ''));
    if (!g) throw amigavel('Gestor não encontrado.');
    if (g.principal) throw amigavel('O perfil do gestor principal (master) não pode ser alterado: ele tem todas as permissões.');
    if (g.usuario === GESTOR.usuario) throw amigavel('Você não pode alterar o seu próprio perfil. Peça a outro gestor com permissão ou ao gestor principal.');
    const antes = perfilDe(g).nome + ' (' + (permissoesDe(g) && PERMISSOES.filter(k => permissoesDe(g)[k]).join(', ') || 'somente visualização') + ')';
    const pf = normalizarPerfil(req.perfil, req.permissoes);
    g.perfil = pf.perfil; g.permissoes = pf.permissoes;
    if (req.nome && String(req.nome).trim().length >= 3) g.nome = String(req.nome).trim().slice(0, 80);
    gravarGestores(lista);
    registrar([[new Date(), 'Perfil de gestor alterado', '', '', '', g.nome + ' (' + g.usuario + ')', '', '', '', 'Antes: ' + antes + ' → agora: ' + perfilDe(g).nome + ' (' + (pf.permissoes.join(', ') || 'somente visualização') + ')']]);
    novaVersao();
  } finally { lock.releaseLock(); }
  return acaoGestores();
}
function acaoTrocarSenha(req) {
  const lista = lerGestores(), g = lista.find(x => x.usuario === GESTOR.usuario);
  if (hashSenha(g.salt, String(req.atual || '')) !== g.hash) throw amigavel('A senha atual não confere.');
  g.salt = Utilities.getUuid(); g.hash = hashSenha(g.salt, validarSenha(req.nova));
  gravarGestores(lista); encerrarSessoesDe(g.usuario);
  registrar([[new Date(), 'Senha alterada', '', '', '', g.nome + ' (' + g.usuario + ')', '', '', '', 'Os outros computadores desse gestor foram desconectados']]);
  return abrirSessao(g);
}

/* ======================= Ações públicas ======================= */
function acaoVersao() { return { versao: versaoAtual(), versaoDem: Number(props().getProperty('VERSAO_DEM') || 1) }; }

/* O que a página do solicitante recebe de cada material: sem quantidade em estoque e sem conta contábil.
   (O controle de estoque fica só na área do gestor.) */
function paraSolicitante(i) {
  return { id: i.id, codigo: i.codigo, descricao: i.descricao, unidade: i.unidade, natureza: i.natureza, naturezaNome: i.naturezaNome,
    limite: i.limite || 0, indisponivel: !!i.indisponivel, soVisualizar: !!i.soVisualizar, semQtd: ehCodigoAV(i.codigo),
    imagem: i.imagem || '', imagemVersao: i.imagemVersao || 0, busca: i.busca || '', codigoAnterior: i.codigoAnterior || '' };
}
function acaoCatalogo() {
  garantirCatalogo();
  const { itens } = lerCatalogo();
  return { versao: versaoAtual(), inicializado: itens.length > 0, itens: itens.filter(i => i.ativo && !i.oculto).map(paraSolicitante), gestor: dadosContato(), regras: dadosRegras() };
}

function acaoImagens(req) {
  const ids = (req.ids || []).map(String);
  const out = {};
  linhas(aba('imagens')).forEach(r => { if (ids.indexOf(String(r[0])) >= 0) out[r[0]] = [r[1]].concat(r.slice(3)).map(x => String(x || '')).join(''); });
  return { imagens: out };
}

function emailInstitucional(e) {
  const dom = DOMINIO_EMAIL.replace(/\./g, '\\.');
  return new RegExp('^[^\\s@]+@' + dom + '$', 'i').test(String(e || '').trim());
}
/* Padrão do nome do solicitante: sempre em CAIXA ALTA, sem espaços repetidos. */
function nomeMaiusculo(v) { return String(v || '').replace(/\s+/g, ' ').trim().toUpperCase(); }
/* Uma única vez: passa para CAIXA ALTA os nomes dos pedidos já gravados. */
function nomesPedidosMaiusculos() {
  if (props().getProperty('NOMES_MAIUSCULOS_V17')) return;
  const sh = aba('pedidos'), n = sh.getLastRow() - 1;
  if (n > 0) {
    const col = sh.getRange(2, 3, n, 1).getValues();
    let mudou = false;
    col.forEach(r => { const novo = nomeMaiusculo(r[0]); if (novo !== String(r[0])) { r[0] = seguro(novo); mudou = true; } });
    if (mudou) sh.getRange(2, 3, n, 1).setValues(col);
  }
  props().setProperty('NOMES_MAIUSCULOS_V17', '1');
}
function validarSolicitante(s) {
  s = s || {};
  const r = { nome: nomeMaiusculo(s.nome).slice(0, 120), setor: String(s.setor || '').trim().slice(0, 120), telefone: String(s.telefone || '').trim().slice(0, 30), email: String(s.email || '').trim().toLowerCase().slice(0, 120) };
  if (r.nome.split(/\s+/).length < 2) throw amigavel('Informe o nome completo do solicitante.');
  if (!r.setor) throw amigavel('Informe o setor do solicitante.');
  if (r.telefone.replace(/\D/g, '').length < 10) throw amigavel('Informe um telefone para contato com DDD.');
  if (!emailInstitucional(r.email)) throw amigavel('Use o seu e-mail institucional terminado em @' + DOMINIO_EMAIL + '.');
  return r;
}

function acaoSolicitar(req) {
  const sol = validarSolicitante(req.solicitante);
  QUEM = sol.nome + ' (solicitante, ' + sol.setor + ')';
  const obs = String(req.obs || '').trim().slice(0, 1000);
  const pedidos = (req.itens || []).filter(i => Number(i.qtd) > 0);
  if (!pedidos.length) throw amigavel('Selecione pelo menos um item e informe a quantidade.');
  if (pedidos.length > 200) throw amigavel('Pedido grande demais.');
  const lock = bloquear();
  let pedido;
  try {
    const { sh, mapa } = lerCatalogo();
    const vistos = {};
    const itens = pedidos.map(i => {
      const q = Number(i.qtd), e = mapa[i.id];
      if (!e || !e.ativo || e.oculto) throw amigavel('Um dos materiais não está mais disponível no catálogo. Atualize a página.');
      if (vistos[i.id]) throw amigavel('Material repetido no pedido: ' + e.descricao);
      vistos[i.id] = true;
      if (e.indisponivel) throw amigavel(e.codigo + ' – ' + e.descricao + ' está indisponível e não pode ser pedido.');
      if (e.soVisualizar) throw amigavel(e.codigo + ' – ' + e.descricao + ' está sob consulta e não pode ser pedido pela página. Fale com o almoxarifado.');
      const semCtl = ehCodigoAV(e.codigo);   // código AV: quantidade sempre 0, mas o pedido é liberado (sem baixa de estoque)
      if (!Number.isInteger(q) || q <= 0) throw amigavel('Quantidade inválida para ' + e.descricao + '.');
      if (!semCtl && q > e.qtd) throw amigavel('A quantidade solicitada de ' + e.codigo + ' – ' + e.descricao + ' não está disponível no momento. Reduza a quantidade ou fale com o almoxarifado.');
      if (e.limite > 0 && q > e.limite) throw amigavel('O limite por pedido de ' + e.codigo + ' – ' + e.descricao + ' é ' + e.limite + '.');
      if (semCtl && !(e.limite > 0) && q > MAX_SEM_CONTROLE) throw amigavel('A quantidade máxima por pedido de ' + e.codigo + ' – ' + e.descricao + ' é ' + MAX_SEM_CONTROLE + '.');
      const l = { id: e.id, codigo: e.codigo, descricao: e.descricao, unidade: e.unidade, qtd: q, atendida: null };
      if (semCtl) l.semCtl = true;   // código AV: não baixa nem devolve estoque
      return l;
    });
    const agora = new Date(), ano = agora.getFullYear();
    const seq = Number(props().getProperty('SEQ_' + ano) || 0) + 1;
    props().setProperty('SEQ_' + ano, String(seq));
    const numero = ano + '-' + ('0000' + seq).slice(-5);
    itens.forEach(l => { const e = mapa[l.id]; if (l.semCtl) return; e.qtd -= l.qtd; gravarItem(sh, e); });
    pedido = { numero, dataISO: agora.toISOString(), solicitante: sol, obs, itens, totalItens: itens.length, totalUnidades: itens.reduce((a, b) => a + b.qtd, 0),
      totalAtendido: null, status: ST_ANALISE, resposta: '', andamento: [{ dataISO: agora.toISOString(), status: ST_ANALISE, texto: 'Pedido recebido. Em análise e separação pelo almoxarifado.' }] };
    anexar('pedidos', [linhaPedido(pedido)]);
    registrar(itens.map(l => l.semCtl ? [agora, 'Pedido recebido', numero, l.id, l.codigo, l.descricao, '', '', '', sol.nome + ' (' + sol.setor + ') – código AV: ' + l.qtd + ' un., sem baixa de estoque']
      : [agora, 'Pedido recebido', numero, l.id, l.codigo, l.descricao, mapa[l.id].qtd + l.qtd, mapa[l.id].qtd, -l.qtd, sol.nome + ' (' + sol.setor + ')']));
    novaVersao();
  } finally { lock.releaseLock(); }
  const emailEnviado = avisar(pedido, true);
  return { pedido, gestor: dadosContato(), emailEnviado };
}

function acaoConsultar(req) {
  const cache = CacheService.getScriptCache();
  const tent = Number(cache.get('consultas') || 0);
  if (tent > 40) throw amigavel('Muitas consultas seguidas. Aguarde alguns minutos.');
  const numero = String(req.numero || '').trim(), email = String(req.email || '').trim().toLowerCase();
  const p = lerPedidos().pedidos.find(x => x.numero === numero);
  if (!p || p.solicitante.email.toLowerCase() !== email) {
    cache.put('consultas', String(tent + 1), 300);
    throw amigavel('Pedido não encontrado ou o e-mail não confere com o informado no pedido.');
  }
  const pub = semLinha(p); delete pub.rascunho;   // o rascunho do atendimento é interno do almoxarifado
  return { pedido: pub, gestor: dadosContato() };
}

/* ======================= Ações do gestor ======================= */
function acaoPainel() {
  garantirCatalogo();
  ativarBackupAutomatico();
  const cat = lerCatalogo();
  const hist = linhas(aba('historico')).slice(-3000).map(r => ({
    dataISO: iso(r[0]), tipo: String(r[1]), pedido: String(r[2] || ''), id: String(r[3] || ''), codigo: String(r[4] || ''), descricao: String(r[5] || ''),
    antes: r[6] === '' ? null : Number(r[6]), depois: r[7] === '' ? null : Number(r[7]), delta: r[8] === '' ? null : Number(r[8]), detalhes: String(r[9] || ''), quem: String(r[10] || '')
  }));
  return { versao: versaoAtual(), inicializado: cat.itens.length > 0, itens: cat.itens.filter(i => i.ativo).map(publico), pedidos: lerPedidos().pedidos.map(semLinha), demandas: listaDemandas(), versaoDem: Number(props().getProperty('VERSAO_DEM') || 1),
    historico: pode('auditoria') ? hist : [], gestor: dadosContato(), eu: gestorPublico(GESTOR),
    gestores: pode('usuarios') ? lerGestores().map(gestorPublico) : [gestorPublico(GESTOR)], totalGestores: lerGestores().length, maxGestores: MAX_GESTORES,
    perfis: PERFIS, permissoesLista: PERMISSOES, regras: dadosRegras(), inatividadeMin: INATIVIDADE_MIN,
    backup: situacaoBackup() };
}

function acaoAtender(req) {
  const tipo = String(req.tipo || '');
  const resposta = String(req.resposta || '').trim().slice(0, 1000);
  const lock = bloquear();
  let pedido;
  try {
    const { sh: shP, pedidos } = lerPedidos();
    const p = pedidos.find(x => x.numero === String(req.numero));
    if (!p) throw amigavel('Pedido não encontrado (pode ter sido excluído por outro gestor).');
    if (FINAIS.indexOf(p.status) >= 0) throw amigavel('O pedido ' + p.numero + ' já foi finalizado como "' + p.status + '".');
    const agora = new Date();
    const cat = lerCatalogo();
    const devolver = (l, q) => {
      if (q <= 0 || l.semCtl) return;   // item sob demanda nunca saiu do estoque
      const e = cat.mapa[l.id];
      if (e) { e.qtd += q; gravarItem(cat.sh, e); }
      registrar([[agora, 'Devolução ao estoque', p.numero, l.id, l.codigo, l.descricao, e ? e.qtd - q : '', e ? e.qtd : '', q, 'Quantidade não entregue do pedido']]);
    };
    let novo, texto;
    const exigeAberto = () => { if (ABERTAS.indexOf(p.status) < 0) throw amigavel('O pedido ' + p.numero + ' está "' + p.status + '" e não pode mais receber esta ação.'); };
    if (tipo === 'recusar') {
      exigeAberto();
      if (!resposta) throw amigavel('Informe o motivo da recusa.');
      p.itens.forEach(l => { devolver(l, l.qtd); l.atendida = 0; });
      novo = 'Recusado'; texto = 'Pedido recusado.';
    } else if (tipo === 'atender') {
      exigeAberto();
      // Trava de segurança: com atendimento parcial salvo, o atendimento total só depois de desfazer o parcial
      if (p.rascunho) throw amigavel('Atendimento parcial em andamento. Para fazer o atendimento total, primeiro desfaça o atendimento parcial salvo neste pedido.');
      p.itens.forEach(l => l.atendida = l.qtd);
      novo = RETIRADA; texto = 'Atendimento total: os materiais foram separados e estão aguardando retirada no almoxarifado.';
    } else if (tipo === 'parcial') {
      exigeAberto();
      const at = req.atendidas || {};
      p.itens.forEach(l => {
        const q = Number(at[l.id]);
        if (!Number.isInteger(q) || q < 0 || q > l.qtd) throw amigavel('Quantidade atendida inválida para ' + l.descricao + ' (de 0 a ' + l.qtd + ').');
      });
      const total = p.itens.reduce((a, l) => a + Number(at[l.id]), 0);
      if (total === 0 && !resposta) throw amigavel('Nenhum item foi atendido: informe o motivo (o pedido será recusado).');
      p.itens.forEach(l => { const q = Number(at[l.id]); devolver(l, l.qtd - q); l.atendida = q; });
      if (total === 0) { novo = 'Recusado'; texto = 'Pedido recusado.'; }
      else if (p.itens.every(l => l.atendida === l.qtd)) { novo = RETIRADA; texto = 'Atendimento total: os materiais foram separados e estão aguardando retirada no almoxarifado.'; }
      else { novo = RETIRADA; texto = 'Atendimento parcial: ' + total + ' de ' + p.totalUnidades + ' unidades foram separadas e estão aguardando retirada no almoxarifado. O restante voltou ao estoque.'; }
    } else if (tipo === 'entregar') {
      if (p.status !== RETIRADA) throw amigavel('Só pedidos "Aguardando retirada" podem ter a entrega registrada.');
      // Entrega total ou parcial, conforme o atendimento feito (Atendimento total ou Atendimento parcial)
      const completa = entregaCompleta(p.itens), un = p.itens.reduce((a, l) => a + (Number(l.atendida) || 0), 0);
      novo = completa ? ENTREGA_TOTAL : ENTREGA_PARCIAL;
      texto = completa ? 'Entrega total realizada: os materiais foram retirados. Pedido concluído.'
        : 'Entrega parcial realizada: ' + un + ' de ' + p.totalUnidades + ' unidades foram retiradas. Pedido concluído.';
    } else throw amigavel('Ação inválida.');
    if (tipo !== 'entregar') p.rascunho = null;
    p.status = novo;
    p.totalAtendido = FINAIS.indexOf(novo) >= 0 || novo === RETIRADA ? p.itens.reduce((a, l) => a + (l.atendida || 0), 0) : null;
    if (resposta) p.resposta = resposta;
    p.andamento.push({ dataISO: agora.toISOString(), status: novo, texto: texto + (resposta ? ' Mensagem do almoxarifado: ' + resposta : '') });
    shP.getRange(p.linha, 1, 1, 17).setValues([linhaPedido(p)]);
    registrar([[agora, 'Pedido ' + novo.toLowerCase(), p.numero, '', '', p.solicitante.nome + ' (' + p.solicitante.setor + ')', '', '', '', (p.totalAtendido != null ? p.totalAtendido + ' de ' + p.totalUnidades + ' unidades atendidas. ' : '') + resposta]]);
    novaVersao();
    pedido = semLinha(p);
  } finally { lock.releaseLock(); }
  avisar(pedido, false);
  return { pedido };
}

/* ======================= Conversa do pedido (assistente do solicitante ↔ gestor) ======================= */
/* Quando as respostas automáticas do assistente não ajudam, o solicitante deixa um recado registrado no pedido.
   O gestor responde pela janela do pedido; os dois lados recebem aviso por e-mail. */
function textoConversa(v) { return String(v || '').replace(/\s+\n/g, '\n').trim().slice(0, 1500); }
function acaoMensagemPedido(req) {
  const numero = String(req.numero || '').trim(), email = String(req.email || '').trim().toLowerCase(), texto = textoConversa(req.texto);
  if (texto.length < 3) throw amigavel('Escreva a sua mensagem.');
  const cache = CacheService.getScriptCache(), chave = 'msg_' + numero, n = Number(cache.get(chave) || 0);
  if (n >= 10) throw amigavel('Muitas mensagens seguidas neste pedido. Aguarde um pouco ou fale com o almoxarifado por telefone.');
  const lock = bloquear();
  let p;
  try {
    const { sh, pedidos } = lerPedidos();
    p = pedidos.find(x => x.numero === numero);
    if (!p || p.solicitante.email.toLowerCase() !== email) throw amigavel('Pedido não encontrado ou o e-mail não confere com o informado no pedido.');
    p.conversa = p.conversa || { msgs: [] }; p.conversa.msgs = p.conversa.msgs || [];
    p.conversa.msgs.push({ de: 'solicitante', nome: p.solicitante.nome, texto, assunto: String(req.assunto || '').slice(0, 80), emISO: new Date().toISOString() });
    p.conversa.pendente = true;
    sh.getRange(p.linha, 1, 1, 17).setValues([linhaPedido(p)]);
    QUEM = p.solicitante.nome + ' (solicitante)';
    registrar([[new Date(), 'Mensagem do solicitante', p.numero, '', '', p.solicitante.nome + ' (' + p.solicitante.setor + ')', '', '', '', (req.assunto ? '[' + req.assunto + '] ' : '') + texto.slice(0, 300)]]);
    novaVersao();
  } finally { lock.releaseLock(); }
  cache.put(chave, String(n + 1), 3600);
  // aviso ao almoxarifado (e-mail do contato cadastrado)
  const g = dadosContato();
  if (ENVIAR_EMAIL && g.email && typeof MailApp !== 'undefined') {
    try {
      enviarEmail({ to: g.email, subject: 'Nova mensagem no pedido ' + p.numero + ' – ' + ORGAO + ' (não responda)', name: NOME_REMETENTE,
        htmlBody: '<div style="font-family:Arial,sans-serif;color:#17201D"><p style="font-size:12px;color:#5B6964">' + ORGAO + ' · Almoxarifado</p>' +
          '<p><b>' + esc(p.solicitante.nome) + '</b> (' + esc(p.solicitante.setor) + ') deixou uma mensagem no pedido <b>' + esc(p.numero) + '</b>' + (req.assunto ? ' sobre <i>' + esc(req.assunto) + '</i>' : '') + ':</p>' +
          '<blockquote style="border-left:4px solid #1E5240;margin:0;padding:8px 12px;background:#F4F7F6">' + esc(texto).replace(/\n/g, '<br>') + '</blockquote>' +
          '<p>Responda pela área do gestor: abra o pedido e clique em <b>Conversa</b>.</p><p style="color:#5B6964;font-size:12px">E-mail automático. Não responda.</p></div>' });
    } catch (e) {}
  }
  const pub = semLinha(p); delete pub.rascunho;
  return { conversa: pub.conversa };
}
function acaoResponderPedido(req) {
  const texto = textoConversa(req.texto);
  if (texto.length < 2) throw amigavel('Escreva a resposta.');
  const lock = bloquear();
  let p;
  try {
    const { sh, pedidos } = lerPedidos();
    p = pedidos.find(x => x.numero === String(req.numero));
    if (!p) throw amigavel('Pedido não encontrado (pode ter sido excluído por outro gestor).');
    p.conversa = p.conversa || { msgs: [] }; p.conversa.msgs = p.conversa.msgs || [];
    p.conversa.msgs.push({ de: 'gestor', nome: GESTOR.nome, texto, emISO: new Date().toISOString() });
    p.conversa.pendente = false;
    sh.getRange(p.linha, 1, 1, 17).setValues([linhaPedido(p)]);
    registrar([[new Date(), 'Resposta ao solicitante', p.numero, '', '', p.solicitante.nome + ' (' + p.solicitante.setor + ')', '', '', '', texto.slice(0, 300)]]);
    novaVersao();
  } finally { lock.releaseLock(); }
  if (ENVIAR_EMAIL && typeof MailApp !== 'undefined') {
    try {
      const site = props().getProperty('SITE_URL') || '', link = site ? site + 'solicitante.html?pedido=' + encodeURIComponent(p.numero) : '';
      enviarEmail({ to: p.solicitante.email, subject: 'Resposta do almoxarifado – pedido ' + p.numero + ' – ' + ORGAO + ' (não responda)', name: NOME_REMETENTE,
        htmlBody: '<div style="font-family:Arial,sans-serif;color:#17201D"><p style="font-size:12px;color:#5B6964">' + ORGAO + ' · Almoxarifado</p>' +
          '<p>Olá, ' + esc(p.solicitante.nome.split(' ')[0]) + '. O almoxarifado respondeu à sua mensagem sobre o pedido <b>' + esc(p.numero) + '</b>:</p>' +
          '<blockquote style="border-left:4px solid #1E5240;margin:0;padding:8px 12px;background:#F4F7F6">' + esc(texto).replace(/\n/g, '<br>') + '</blockquote>' +
          (link ? '<p><a href="' + link + '">Abrir o pedido e a conversa</a> (informe o e-mail usado no pedido).</p>' : '') +
          '<p style="color:#5B6964;font-size:12px">E-mail automático. Não responda: para continuar a conversa, use o assistente na página de acompanhamento do pedido.</p></div>' });
    } catch (e) {}
  }
  return { pedido: semLinha(p) };
}


/* ======================= Demandas do assistente virtual (chatbot) ======================= */
/* Cada pessoa que conversa com o assistente tem uma "sessão" (guardada no navegador dela). Tudo o que ela pergunta, consulta e escreve
   fica registrado como UMA demanda, que o gestor abre na aba "Demandas", confere, responde e conclui. A resposta aparece no próprio
   assistente do solicitante (e por e-mail, quando ele informou o e-mail). Se a demanda é sobre um pedido, a resposta também vai para a conversa do pedido. */
const SIT_DEMANDA = ['Nova', 'Em atendimento', 'Resolvida'];
const MAX_EVENTOS = 80;
function txtCurto(v, n) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n); }
function novaVersaoDem() { props().setProperty('VERSAO_DEM', String(Number(props().getProperty('VERSAO_DEM') || 1) + 1)); }
function lerDemandas() {
  const sh = aba('demandas');
  const lista = linhas(sh).map((r, i) => {
    let eventos = []; try { eventos = JSON.parse(r[13] || '[]'); } catch (e) {}
    return { linha: i + 2, protocolo: String(r[0]), sessao: String(r[1]), criadaISO: iso(r[2]), atualizadaISO: iso(r[3]), nome: String(r[4] || ''), setor: String(r[5] || ''),
      email: String(r[6] || ''), telefone: String(r[7] || ''), pedido: String(r[8] || ''), assunto: String(r[9] || ''), situacao: SIT_DEMANDA.indexOf(r[10]) >= 0 ? r[10] : 'Nova',
      naoLida: r[11] === 'SIM', aguarda: r[12] === 'SIM', eventos };
  }).filter(d => d.protocolo);
  return { sh, lista };
}
function linhaDemanda(d) {
  let ev = d.eventos.slice(-MAX_EVENTOS), json = JSON.stringify(ev);
  while (json.length > 45000 && ev.length > 5) { ev = ev.slice(1); json = JSON.stringify(ev); }
  return [d.protocolo, d.sessao, dataValida(d.criadaISO), new Date(), seguro(d.nome), seguro(d.setor), seguro(d.email), seguro(d.telefone), seguro(d.pedido), seguro(d.assunto),
    d.situacao, d.naoLida ? 'SIM' : 'NÃO', d.aguarda ? 'SIM' : 'NÃO', json];
}
function resumoDemanda(d) {
  const ev = d.eventos, ult = ev[ev.length - 1] || {};
  return { protocolo: d.protocolo, criadaISO: d.criadaISO, atualizadaISO: d.atualizadaISO, nome: d.nome, setor: d.setor, email: d.email, telefone: d.telefone, pedido: d.pedido,
    assunto: d.assunto, situacao: d.situacao, naoLida: d.naoLida, aguarda: d.aguarda, total: ev.length,
    mensagens: ev.filter(e => e.t === 'mensagem').length, respostas: ev.filter(e => e.de === 'gestor').length,
    ultimo: { de: ult.de || '', t: ult.t || '', texto: String(ult.texto || '').slice(0, 140), emISO: ult.emISO || '' } };
}
function listaDemandas() {
  return lerDemandas().lista.map(resumoDemanda).sort((a, b) => String(b.atualizadaISO).localeCompare(String(a.atualizadaISO))).slice(0, 600);
}
function emailValido(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || '')); }
function acaoDemandaEvento(req) {
  const sessao = String(req.sessao || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 40);
  if (sessao.length < 8) throw amigavel('Sessão inválida. Recarregue a página.');
  const evs = Array.isArray(req.eventos) ? req.eventos.slice(0, 20) : [];
  if (!evs.length) return {};
  const encaminhar = !!req.encaminhar, c = req.contato || {};
  const cache = CacheService.getScriptCache(), chave = 'dem_' + sessao, n = Number(cache.get(chave) || 0);
  if (n >= 60) throw amigavel('Muitas interações seguidas. Aguarde alguns minutos ou fale com o almoxarifado por telefone.');
  cache.put(chave, String(n + 1), 900);
  if (encaminhar) {
    if (txtCurto(c.nome, 80).length < 3) throw amigavel('Informe o seu nome para o almoxarifado poder responder.');
    if (!emailValido(c.email) && String(c.telefone || '').replace(/\D/g, '').length < 8) throw amigavel('Informe um e-mail ou um telefone para contato.');
  }
  const lock = bloquear();
  let d, ehNova = false;
  try {
    const { sh, lista } = lerDemandas(), agora = new Date().toISOString();
    d = lista.find(x => x.sessao === sessao);
    if (!d) {
      ehNova = true;
      const maior = lista.reduce((m, x) => Math.max(m, Number(String(x.protocolo).replace(/\D/g, '')) || 0), 0);
      d = { linha: 0, protocolo: 'DEM-' + String(maior + 1).padStart(4, '0'), sessao, criadaISO: agora, nome: '', setor: '', email: '', telefone: '', pedido: '', assunto: '', situacao: 'Nova', naoLida: false, aguarda: false, eventos: [] };
    }
    if (txtCurto(c.nome, 80)) d.nome = txtCurto(c.nome, 80);
    if (txtCurto(c.setor, 60)) d.setor = txtCurto(c.setor, 60);
    if (emailValido(c.email)) d.email = txtCurto(c.email, 120).toLowerCase();
    if (txtCurto(c.telefone, 30)) d.telefone = txtCurto(c.telefone, 30);
    if (txtCurto(req.assunto, 80)) d.assunto = txtCurto(req.assunto, 80);
    let seq = d.eventos.length ? Number(d.eventos[d.eventos.length - 1].i) || d.eventos.length : 0;
    evs.forEach(e => {
      const t = ['pergunta', 'material', 'pedido', 'mensagem'].indexOf(e.t) >= 0 ? e.t : 'pergunta';
      const texto = t === 'mensagem' ? textoConversa(e.texto) : txtCurto(e.texto, 300);
      if (!texto) return;
      d.eventos.push({ i: ++seq, t, de: 'solicitante', texto, ref: txtCurto(e.ref, 60), emISO: agora });
      if ((t === 'pedido' || (t === 'mensagem' && e.ref)) && e.ref) {   // só vincula o pedido se o e-mail confere com o do pedido
        const num = txtCurto(e.ref, 30), ped = lerPedidos().pedidos.find(x => x.numero === num);
        if (ped && String(ped.solicitante.email || '').toLowerCase() === String(e.email || '').trim().toLowerCase()) d.pedido = num;
      }
    });
    d.naoLida = true;
    if (encaminhar) { d.aguarda = true; if (d.situacao === 'Resolvida') d.situacao = 'Nova'; }
    d.eventos = d.eventos.slice(-MAX_EVENTOS);
    if (d.linha) sh.getRange(d.linha, 1, 1, 14).setValues([linhaDemanda(d)]);
    else sh.getRange(sh.getLastRow() + 1, 1, 1, 14).setValues([linhaDemanda(d)]);
    novaVersaoDem();
  } finally { lock.releaseLock(); }
  if (encaminhar && ENVIAR_EMAIL && typeof MailApp !== 'undefined') {
    const g = dadosContato(), msg = evs.filter(e => e.t === 'mensagem').map(e => textoConversa(e.texto)).join('\n');
    if (g.email) {
      try {
        enviarEmail({ to: g.email, subject: 'Nova demanda ' + d.protocolo + ' no assistente – ' + ORGAO + ' (não responda)', name: NOME_REMETENTE,
          htmlBody: '<div style="font-family:Arial,sans-serif;color:#17201D"><p style="font-size:12px;color:#5B6964">' + ORGAO + ' · Almoxarifado</p>' +
            '<p><b>' + esc(d.nome) + '</b>' + (d.setor ? ' (' + esc(d.setor) + ')' : '') + ' deixou uma mensagem no assistente (demanda <b>' + esc(d.protocolo) + '</b>)' + (d.assunto ? ' sobre <i>' + esc(d.assunto) + '</i>' : '') + ':</p>' +
            '<blockquote style="border-left:4px solid #1E5240;margin:0;padding:8px 12px;background:#F4F7F6">' + esc(msg).replace(/\n/g, '<br>') + '</blockquote>' +
            '<p>Responda pela área do gestor, na aba <b>Demandas</b>.</p><p style="color:#5B6964;font-size:12px">E-mail automático. Não responda.</p></div>' });
      } catch (e) {}
    }
  }
  return { protocolo: d.protocolo, situacao: d.situacao, respostas: d.eventos.filter(e => e.de === 'gestor') };
}
function acaoDemandaConsultar(req) {
  const sessao = String(req.sessao || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 40);
  if (sessao.length < 8) return { protocolo: '', respostas: [] };
  const d = lerDemandas().lista.find(x => x.sessao === sessao);
  if (!d) return { protocolo: '', respostas: [] };
  return { protocolo: d.protocolo, situacao: d.situacao, aguarda: d.aguarda, pedido: d.pedido, respostas: d.eventos.filter(e => e.de === 'gestor').map(e => ({ i: e.i, texto: e.texto, nome: e.nome || '', emISO: e.emISO })) };
}
function acaoDemandaDetalhe(req) {
  const lock = bloquear();
  try {
    const { sh, lista } = lerDemandas(), d = lista.find(x => x.protocolo === String(req.protocolo));
    if (!d) throw amigavel('Demanda não encontrada.');
    if (d.naoLida && req.ler !== false) { d.naoLida = false; sh.getRange(d.linha, 12).setValue('NÃO'); novaVersaoDem(); }
    return { demanda: Object.assign(resumoDemanda(d), { eventos: d.eventos }) };
  } finally { lock.releaseLock(); }
}
function acaoDemandaResponder(req) {
  const texto = textoConversa(req.texto);
  if (texto.length < 2) throw amigavel('Escreva a resposta.');
  const lock = bloquear();
  let d, mirror = null;
  try {
    const { sh, lista } = lerDemandas();
    d = lista.find(x => x.protocolo === String(req.protocolo));
    if (!d) throw amigavel('Demanda não encontrada.');
    const agora = new Date().toISOString(), seq = d.eventos.length ? Number(d.eventos[d.eventos.length - 1].i) || d.eventos.length : 0;
    d.eventos.push({ i: seq + 1, t: 'resposta', de: 'gestor', nome: GESTOR.nome, texto, emISO: agora });
    d.eventos = d.eventos.slice(-MAX_EVENTOS);
    d.aguarda = false; d.naoLida = false;
    if (d.situacao === 'Nova') d.situacao = 'Em atendimento';
    if (SIT_DEMANDA.indexOf(req.situacao) >= 0) d.situacao = req.situacao;
    sh.getRange(d.linha, 1, 1, 14).setValues([linhaDemanda(d)]);
    if (d.pedido) {   // a resposta também fica na conversa do pedido
      const r = lerPedidos(), p = r.pedidos.find(x => x.numero === d.pedido);
      if (p) {
        p.conversa = p.conversa || { msgs: [] }; p.conversa.msgs = p.conversa.msgs || [];
        p.conversa.msgs.push({ de: 'gestor', nome: GESTOR.nome, texto, emISO: agora }); p.conversa.pendente = false;
        r.sh.getRange(p.linha, 1, 1, 17).setValues([linhaPedido(p)]); mirror = p;
      }
    }
    registrar([[new Date(), 'Resposta a demanda', d.pedido, '', '', d.nome + (d.setor ? ' (' + d.setor + ')' : '') + ' – ' + d.protocolo, '', '', '', texto.slice(0, 300)]]);
    novaVersaoDem(); if (mirror) novaVersao();
  } finally { lock.releaseLock(); }
  const para = d.email || (mirror && mirror.solicitante.email) || '';
  if (ENVIAR_EMAIL && para && typeof MailApp !== 'undefined') {
    try {
      const site = props().getProperty('SITE_URL') || '', link = site ? site + 'solicitante.html?acompanhar=1' + (d.pedido ? '&pedido=' + encodeURIComponent(d.pedido) : '') : '';
      enviarEmail({ to: para, subject: 'Resposta do almoxarifado – ' + d.protocolo + ' – ' + ORGAO + ' (não responda)', name: NOME_REMETENTE,
        htmlBody: '<div style="font-family:Arial,sans-serif;color:#17201D"><p style="font-size:12px;color:#5B6964">' + ORGAO + ' · Almoxarifado</p>' +
          '<p>Olá' + (d.nome ? ', ' + esc(d.nome.split(' ')[0]) : '') + '. O almoxarifado respondeu à sua mensagem (<b>' + esc(d.protocolo) + '</b>):</p>' +
          '<blockquote style="border-left:4px solid #1E5240;margin:0;padding:8px 12px;background:#F4F7F6">' + esc(texto).replace(/\n/g, '<br>') + '</blockquote>' +
          (link ? '<p><a href="' + link + '">Abrir o assistente</a> para continuar a conversa.</p>' : '') +
          '<p style="color:#5B6964;font-size:12px">E-mail automático. Não responda: use o assistente na página de pedidos.</p></div>' });
    } catch (e) {}
  }
  return { demanda: Object.assign(resumoDemanda(d), { eventos: d.eventos }) };
}
function acaoDemandaSituacao(req) {
  if (SIT_DEMANDA.indexOf(req.situacao) < 0) throw amigavel('Situação inválida.');
  const lock = bloquear();
  try {
    const { sh, lista } = lerDemandas(), d = lista.find(x => x.protocolo === String(req.protocolo));
    if (!d) throw amigavel('Demanda não encontrada.');
    d.situacao = req.situacao; d.naoLida = false; if (d.situacao === 'Resolvida') d.aguarda = false;
    sh.getRange(d.linha, 1, 1, 14).setValues([linhaDemanda(d)]);
    registrar([[new Date(), 'Demanda ' + (d.situacao === 'Resolvida' ? 'resolvida' : 'atualizada'), d.pedido, '', '', d.nome + ' – ' + d.protocolo, '', '', '', 'Situação: ' + d.situacao]]);
    novaVersaoDem();
    return { demanda: Object.assign(resumoDemanda(d), { eventos: d.eventos }) };
  } finally { lock.releaseLock(); }
}

/* Atendimento parcial: o gestor pode ir salvando as quantidades e voltar depois para continuar (não mexe no estoque). */
function acaoSalvarRascunho(req) {
  const lock = bloquear();
  try {
    const { sh, pedidos } = lerPedidos();
    const p = pedidos.find(x => x.numero === String(req.numero));
    if (!p) throw amigavel('Pedido não encontrado (pode ter sido excluído por outro gestor).');
    if (ABERTAS.indexOf(p.status) < 0) throw amigavel('O pedido ' + p.numero + ' está "' + p.status + '" e não aceita mais rascunho.');
    const at = req.atendidas || {}, limpo = {};
    p.itens.forEach(l => { const q = Number(at[l.id]); if (!Number.isInteger(q) || q < 0 || q > l.qtd) throw amigavel('Quantidade inválida para ' + l.descricao + ' (de 0 a ' + l.qtd + ').'); limpo[l.id] = q; });
    p.rascunho = { atendidas: limpo, resposta: String(req.resposta || '').trim().slice(0, 1000), por: GESTOR.nome, emISO: new Date().toISOString() };
    sh.getRange(p.linha, 1, 1, 17).setValues([linhaPedido(p)]);
    registrar([[new Date(), 'Rascunho de atendimento salvo', p.numero, '', '', p.solicitante.nome + ' (' + p.solicitante.setor + ')', '', '', '',
      'Atendimento parcial em edição: ' + p.itens.map(l => l.codigo + ' ' + limpo[l.id] + '/' + l.qtd).join('; ')]]);
    novaVersao();
    return { pedido: semLinha(p) };
  } finally { lock.releaseLock(); }
}
/* Desfaz o atendimento parcial salvo (rascunho): libera de novo o atendimento total. Não mexe no estoque. */
function acaoDescartarRascunho(req) {
  const lock = bloquear();
  try {
    const { sh, pedidos } = lerPedidos();
    const p = pedidos.find(x => x.numero === String(req.numero));
    if (!p) throw amigavel('Pedido não encontrado (pode ter sido excluído por outro gestor).');
    if (!p.rascunho) return { pedido: semLinha(p) };
    const era = p.rascunho; p.rascunho = null;
    sh.getRange(p.linha, 1, 1, 17).setValues([linhaPedido(p)]);
    registrar([[new Date(), 'Atendimento parcial desfeito', p.numero, '', '', p.solicitante.nome + ' (' + p.solicitante.setor + ')', '', '', '',
      'Rascunho salvo por ' + (era.por || '') + ' descartado; o atendimento total foi liberado']]);
    novaVersao();
    return { pedido: semLinha(p) };
  } finally { lock.releaseLock(); }
}
function acaoExcluirPedido(req) {
  conferirSenhaGestor(req.senha, 'A exclusão não foi feita.');   // confirmada com a senha do próprio gestor
  const motivo = String(req.motivo || '').trim().slice(0, 500);
  if (!motivo) throw amigavel('Informe o motivo da exclusão.');
  const lock = bloquear();
  let numero;
  try {
    const { sh, pedidos } = lerPedidos();
    const p = pedidos.find(x => x.numero === String(req.numero));
    if (!p) throw amigavel('Pedido não encontrado (pode já ter sido excluído por outro gestor).');
    numero = p.numero;
    const agora = new Date();
    let devolvidas = 0;
    if (ABERTAS.indexOf(p.status) >= 0 || p.status === RETIRADA) {
      // Pedido em aberto devolve o reservado; pedido aguardando retirada devolve o que foi separado.
      const cat = lerCatalogo(), rows = [];
      p.itens.forEach(l => {
        const e = cat.mapa[l.id], q = p.status === RETIRADA ? (Number(l.atendida) || 0) : l.qtd; if (!e || !q || l.semCtl) return;
        e.qtd += q; gravarItem(cat.sh, e); devolvidas += q;
        rows.push([agora, 'Devolução ao estoque', p.numero, l.id, l.codigo, l.descricao, e.qtd - q, e.qtd, q, 'Pedido excluído']);
      });
      registrar(rows);
    }
    sh.deleteRow(p.linha);
    const resumo = p.itens.map(l => l.codigo + ' × ' + l.qtd).join('; ');
    registrar([[agora, 'Pedido excluído', p.numero, '', '', p.solicitante.nome + ' (' + p.solicitante.setor + ')', '', '', '',
      ('Excluído por ' + GESTOR.nome + ' (' + GESTOR.usuario + ') em ' + dataBR(agora) + '. Status: ' + p.status + '. Pedido de ' + dataBR(new Date(p.dataISO)) +
       ', ' + p.totalItens + ' materiais, ' + p.totalUnidades + ' unidades' + (devolvidas ? ' (devolvidas ao estoque)' : '') + '. Motivo: ' + motivo + '. Itens: ' + resumo).slice(0, 2000)]]);
    novaVersao();
  } finally { lock.releaseLock(); }
  return { numero };
}

function textoImagem(v) {
  v = String(v || '').trim();
  if (!v) return '';
  if (/^cat:img\d{3}$/.test(v)) return v;
  if (/^https?:\/\//i.test(v)) return v.slice(0, 2000);
  throw amigavel('Endereço de imagem inválido.');
}

function acaoSalvarItem(req) {
  const d = req.item || {};
  const motivo = String(req.motivo || '').trim().slice(0, 300);
  const campos = {
    codigo: String(d.codigo || '').trim().slice(0, 40), descricao: String(d.descricao || '').trim().slice(0, 400), unidade: String(d.unidade || '').trim().slice(0, 60),
    natureza: String(d.natureza || '').trim().slice(0, 30), naturezaNome: String(d.naturezaNome || '').trim().slice(0, 120), conta: String(d.conta || '').trim().slice(0, 160),
    limite: Math.max(0, Math.floor(Number(d.limite) || 0)), indisponivel: !!d.indisponivel, oculto: !!d.oculto, soVisualizar: !!d.soVisualizar, busca: String(d.busca || '').trim().slice(0, 200)
  };
  if (!campos.codigo || !campos.descricao || !campos.unidade) throw amigavel('Preencha código, descrição e unidade.');
  if (!campos.natureza || !campos.naturezaNome) throw amigavel('Informe a natureza de despesa (código e nome).');
  const av = ehCodigoAV(campos.codigo);   // código AV: a quantidade disponível é sempre 0
  const qtd = av ? 0 : Number(d.qtd);
  if (!(qtd >= 0)) throw amigavel('Informe uma quantidade disponível válida (0 ou mais).');
  const lock = bloquear();
  let it;
  try {
    const cat = lerCatalogo();
    const agora = new Date();
    const novo = !d.id;
    if (novo) it = Object.assign({ id: 'N' + agora.getTime().toString(36), qtd: qtd, qtdRelatorio: 0, imagem: '', imagemVersao: 0, ativo: true }, campos);
    else { it = cat.mapa[d.id]; if (!it || !it.ativo) throw amigavel('Material não encontrado.'); }
    let imagemMudou = false;
    if (d.imagemDados) {
      const dados = String(d.imagemDados);
      if (!/^data:image\/(jpeg|png|webp);base64,/.test(dados)) throw amigavel('Formato de imagem não aceito.');
      if (dados.length > 6 * 49000) throw amigavel('Imagem grande demais. Tente outra foto.');
      const partes = []; for (let p = 0; p < dados.length; p += 49000) partes.push(dados.slice(p, p + 49000));
      while (partes.length < 6) partes.push('');
      const linhaI = [it.id, partes[0], agora].concat(partes.slice(1));
      const shI = aba('imagens'), lin = linhas(shI);
      const i = lin.findIndex(r => String(r[0]) === it.id);
      if (i >= 0) shI.getRange(i + 2, 1, 1, 8).setValues([linhaI]);
      else shI.getRange(shI.getLastRow() + 1, 1, 1, 8).setValues([linhaI]);
      it.imagem = 'upload'; it.imagemVersao = (it.imagemVersao || 0) + 1; imagemMudou = true;
    } else if (d.imagem !== undefined && d.imagem !== 'upload' && String(d.imagem) !== it.imagem) {
      it.imagem = textoImagem(d.imagem); imagemMudou = true;
    }
    const mudancas = [];
    if (!novo) {
      const rot = { codigo: 'código', descricao: 'descrição', unidade: 'unidade', natureza: 'natureza', naturezaNome: 'nome da natureza', conta: 'conta contábil', limite: 'limite por pedido', indisponivel: 'indisponível', oculto: 'oculto', soVisualizar: 'sob consulta', busca: 'termo de busca' };
      const fmtv = (k, v) => (k === 'indisponivel' || k === 'oculto' || k === 'soVisualizar') ? (v ? 'sim' : 'não') : v;
      Object.keys(campos).forEach(k => { if (String(it[k]) !== String(campos[k])) { mudancas.push(rot[k] + ': "' + fmtv(k, it[k]) + '" → "' + fmtv(k, campos[k]) + '"'); it[k] = campos[k]; } });
      if (imagemMudou) mudancas.push('imagem alterada');
    }
    if (!it.indisponivel) it.indisponivelAuto = false;
    const antes = novo ? 0 : it.qtd;
    if (antes !== qtd && !av) exigirPermissao('estoque_ajustar');
    it.qtd = qtd; it.controlaQtd = !av;
    gravarItem(cat.sh, it);
    if (novo) registrar([[agora, 'Material cadastrado', '', it.id, it.codigo, it.descricao, '', qtd, qtd, motivo || (av ? 'Cadastro de novo material (código AV: quantidade sempre 0, pedido liberado)' : 'Cadastro de novo material')]]);
    else {
      if (mudancas.length) registrar([[agora, 'Material alterado', '', it.id, it.codigo, it.descricao, '', '', '', mudancas.join('; ')]]);
      if (antes !== qtd) registrar([[agora, av ? 'Quantidade zerada (código AV)' : 'Ajuste de estoque', '', it.id, it.codigo, it.descricao, antes, qtd, qtd - antes, motivo || (av ? 'Material de código AV: a quantidade disponível é sempre 0' : 'Ajuste na edição do material')]]);
    }
    novaVersao();
  } finally { lock.releaseLock(); }
  return { item: publico(it) };
}

function acaoAjustarEstoque(req) {
  const motivo = String(req.motivo || '').trim().slice(0, 300);
  if (!motivo) throw amigavel('Informe o motivo do ajuste.');
  const lock = bloquear(); let n = 0;
  try {
    const cat = lerCatalogo(), agora = new Date(), rows = [];
    (req.ajustes || []).forEach(a => {
      const e = cat.mapa[a.id], q = Number(a.qtd);
      if (!e) throw amigavel('Material não encontrado: ' + a.id);
      if (ehCodigoAV(e.codigo)) return;   // código AV: a quantidade é sempre 0 (o pedido continua liberado)
      if (!(q >= 0)) throw amigavel('Quantidade inválida para ' + e.descricao + '.');
      if (q === e.qtd) return;
      rows.push([agora, 'Ajuste de estoque', '', e.id, e.codigo, e.descricao, e.qtd, q, q - e.qtd, motivo]);
      e.qtd = q; gravarItem(cat.sh, e); n++;
    });
    registrar(rows);
    if (n) novaVersao();
  } finally { lock.releaseLock(); }
  return { alterados: n };
}

function alternar(req, campo, tipoSim, tipoNao) {
  const lock = bloquear(); let it;
  try {
    const cat = lerCatalogo(); it = cat.mapa[req.id];
    if (!it) throw amigavel('Material não encontrado.');
    it[campo] = !!req.valor; if (campo === 'indisponivel') it.indisponivelAuto = false; gravarItem(cat.sh, it);   // ligar/desligar à mão tira a marca de automático
    registrar([[new Date(), it[campo] ? tipoSim : tipoNao, '', it.id, it.codigo, it.descricao, '', '', '', String(req.motivo || '').slice(0, 300)]]);
    novaVersao();
  } finally { lock.releaseLock(); }
  return { item: publico(it) };
}
function acaoIndisponivel(req) { return alternar(req, 'indisponivel', 'Material indisponível', 'Material disponível'); }
function acaoVisibilidade(req) { return alternar(req, 'oculto', 'Material ocultado', 'Material visível'); }
/* Chave azul "Sob consulta": o material aparece na página com o balão azul "Sob consulta", mas não pode ser pedido. */
/* Botão "Limitar quantidade solicitada": define (ou retira, com 0) o máximo que o solicitante pode pedir deste material por pedido. */
function acaoLimitarQuantidade(req) {
  const v = Number(req.limite);
  if (!Number.isInteger(v) || v < 0 || v > 99999) throw amigavel('Informe um número inteiro de 0 a 99999 (0 = sem limite).');
  const lock = bloquear(); let it;
  try {
    const cat = lerCatalogo(); it = cat.mapa[req.id];
    if (!it) throw amigavel('Material não encontrado.');
    const antes = it.limite; it.limite = v; gravarItem(cat.sh, it);
    registrar([[new Date(), v > 0 ? 'Quantidade solicitada limitada' : 'Limite de quantidade retirado', '', it.id, it.codigo, it.descricao, antes || '', v || '', '', v > 0 ? 'Máximo por pedido: ' + v : 'Sem limite por pedido']]);
    novaVersao();
  } finally { lock.releaseLock(); }
  return { item: publico(it) };
}
function acaoSoVisualizar(req) { return alternar(req, 'soVisualizar', 'Material sob consulta', 'Material liberado para pedido'); }

function acaoRemoverItem(req) {
  const lock = bloquear();
  try {
    const cat = lerCatalogo(), it = cat.mapa[req.id];
    if (!it) throw amigavel('Material não encontrado.');
    it.ativo = false; gravarItem(cat.sh, it);
    registrar([[new Date(), 'Material removido', '', it.id, it.codigo, it.descricao, it.qtd, '', '', String(req.motivo || 'Removido do catálogo').slice(0, 300)]]);
    novaVersao();
  } finally { lock.releaseLock(); }
  return {};
}

function dadosRegras() { const c = lerConfig(), m = Number(c.estoque_minimo); return { estoqueMinimo: c.estoque_minimo === undefined || c.estoque_minimo === '' || isNaN(m) ? null : m }; }
function acaoSalvarRegras(req) {
  const m = Math.floor(Number(req.estoqueMinimo));
  if (!(m >= 0) || m > 100000) throw amigavel('Informe um estoque mínimo entre 0 e 100.000.');
  const antes = dadosRegras().estoqueMinimo;
  gravarConfig({ estoque_minimo: m });
  registrar([[new Date(), 'Regra alterada', '', '', '', 'Alerta de estoque mínimo', antes == null ? '' : antes, m, antes == null ? '' : m - antes, 'Materiais com ' + m + ' unidades ou menos aparecem como estoque baixo']]);
  novaVersao();
  return { regras: dadosRegras() };
}
function acaoSalvarContato(req) {
  const g = req.gestor || {};
  gravarConfig({ gestor_nome: seguro(String(g.nome || '').trim()), gestor_setor: seguro(String(g.setor || '').trim()), gestor_telefone: seguro(String(g.telefone || '').trim()), gestor_email: seguro(String(g.email || '').trim()) });
  registrar([[new Date(), 'Contato do almoxarifado', '', '', '', String(g.nome || '')]]);
  novaVersao();
  return { gestor: dadosContato() };
}

/* ======================= Painel de gráficos para o Google Looker Studio ======================= */
/* O link (painel.html?t=CHAVE) mostra somente gráficos. O servidor entrega apenas números agregados por pedido
   (data, situação, setor e itens) e o estoque – nunca nomes, e-mails, telefones ou observações. */
function acaoLinkPainel(req) {
  const op = String(req.op || 'obter');
  if (op === 'obter') return { chave: props().getProperty('PAINEL_CHAVE') || '' };
  exigirPermissao('configuracoes');
  if (op === 'novo') {
    const chave = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
    props().setProperty('PAINEL_CHAVE', chave);
    registrar([[new Date(), 'Link do painel criado', '', '', '', 'Painel de gráficos (Looker Studio)', '', '', '', 'Novo link gerado; o link anterior, se havia, deixou de funcionar']]);
    return { chave };
  }
  if (op === 'desativar') {
    props().deleteProperty('PAINEL_CHAVE');
    registrar([[new Date(), 'Link do painel desativado', '', '', '', 'Painel de gráficos (Looker Studio)', '', '', '', 'O painel deixou de aparecer onde o link era usado']]);
    return { chave: '' };
  }
  throw amigavel('Operação inválida.');
}
function acaoPainelPublico(req) {
  const chave = props().getProperty('PAINEL_CHAVE') || '';
  if (!chave || String(req.t || '') !== chave) throw amigavel('Link do painel inválido ou desativado. Gere um novo link na área do gestor (Relatórios › Dashboard › Link para o Looker Studio).');
  garantirCatalogo();
  const pedidos = lerPedidos().pedidos, res = {};
  pedidos.forEach(p => { if (ABERTAS.indexOf(p.status) >= 0) p.itens.forEach(l => { res[l.id] = (res[l.id] || 0) + (Number(l.qtd) || 0); });
    else if (p.status === RETIRADA) p.itens.forEach(l => { res[l.id] = (res[l.id] || 0) + (Number(l.atendida) || 0); }); });
  const regra = dadosRegras().estoqueMinimo;
  return {
    versao: versaoAtual(), geradoEm: new Date().toISOString(), baixo: regra == null ? null : regra,
    pedidos: pedidos.map(p => ({ dataISO: p.dataISO, status: p.status, setor: (p.solicitante || {}).setor || '',
      andamento: (p.andamento || []).map(a => ({ status: a.status, dataISO: a.dataISO })),   // só status e data (para o tempo médio de atendimento)
      itens: p.itens.map(l => ({ id: l.id, codigo: l.codigo, descricao: l.descricao, qtd: Number(l.qtd) || 0, atendida: l.atendida == null ? null : Number(l.atendida) })) })),
    itens: lerCatalogo().itens.filter(i => i.ativo).map(i => ({ id: i.id, codigo: i.codigo, codigoAnterior: i.codigoAnterior || '', descricao: i.descricao, natureza: i.natureza, naturezaNome: i.naturezaNome,
      qtd: i.qtd, reservado: res[i.id] || 0, oculto: !!i.oculto, indisponivel: !!i.indisponivel, soVisualizar: !!i.soVisualizar, controlaQtd: i.controlaQtd !== false, minimo: i.minimo }))
  };
}

/* ======================= Backup (PDF, Excel e JSON) ======================= */
function lerHistoricoCompleto() {
  return linhas(aba('historico')).map(r => ({
    dataISO: iso(r[0]), tipo: String(r[1]), pedido: String(r[2] || ''), id: String(r[3] || ''), codigo: String(r[4] || ''), descricao: String(r[5] || ''),
    antes: r[6] === '' ? null : Number(r[6]), depois: r[7] === '' ? null : Number(r[7]), delta: r[8] === '' ? null : Number(r[8]), detalhes: String(r[9] || ''), quem: String(r[10] || '')
  }));
}
function montarDadosBackupBase() {
  const cat = lerCatalogo();
  return { sistema: 'Pedidos de material – Almoxarifado – ' + ORGAO, formato: 'backup-almoxarifado-iema/1', geradoEm: new Date().toISOString(),
    contato: dadosContato(), pedidos: lerPedidos().pedidos.map(semLinha), historico: lerHistoricoCompleto(),
    estoque: cat.itens.filter(i => i.ativo).map(i => { const p = publico(i); delete p.imagemVersao; return p; }) };
}
/* Backup baixado pelo gestor (o navegador monta o PDF, o Excel e o JSON). */
function acaoBackupDados(req) {
  const d = montarDadosBackup(mesValido(req && req.mes));
  if (req && req.paraEmail) return { dados: d };   // o envio por e-mail é registrado no histórico pelo próprio envio
  registrar([[new Date(), 'Backup gerado', '', '', '', d.pedidos.length + ' pedidos, ' + d.historico.length + ' registros de histórico', '', '', '', 'Arquivos PDF, Excel e JSON baixados pelo gestor']]);
  return { dados: d };
}
function dataArq(d) { return Utilities.formatDate((d && dataValida(d)) || new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd'); }
function tabelasBackupBase(d) {
  const dt = s => s ? dataValida(s) : '';
  return {
    'Pedidos': [['Pedido', 'Data', 'Nome completo', 'Setor', 'Telefone', 'E-mail', 'Materiais', 'Solicitado', 'Atendido', 'Status', 'Observação', 'Resposta do almoxarifado']]
      .concat(d.pedidos.map(p => [p.numero, dt(p.dataISO), p.solicitante.nome, p.solicitante.setor, p.solicitante.telefone, p.solicitante.email, p.itens.length, p.totalUnidades, p.totalAtendido == null ? '' : p.totalAtendido, p.status, p.obs || '', p.resposta || ''])),
    'Itens dos pedidos': [['Pedido', 'Data', 'Solicitante', 'Setor', 'Código', 'Material', 'Unidade', 'Solicitado', 'Atendido', 'Status']]
      .concat([].concat.apply([], d.pedidos.map(p => p.itens.map(l => [p.numero, dt(p.dataISO), p.solicitante.nome, p.solicitante.setor, l.codigo, l.descricao, l.unidade, l.qtd, l.atendida == null ? '' : l.atendida, p.status])))),
    'Histórico': [['Data', 'Tipo', 'Pedido', 'Código', 'Descrição', 'Antes', 'Depois', 'Variação', 'Detalhes', 'Responsável']]
      .concat(d.historico.map(h => [dt(h.dataISO), h.tipo, h.pedido, h.codigo, h.descricao, h.antes == null ? '' : h.antes, h.depois == null ? '' : h.depois, h.delta == null ? '' : h.delta, h.detalhes, h.quem])),
    'Estoque': [['Natureza', 'Nome da natureza', 'Código', 'Código anterior', 'Tipo de código', 'Descrição', 'Unidade', 'Quantidade disponível', 'Limite por pedido', 'Indisponível', 'Visível', 'Sob consulta']]
      .concat(d.estoque.map(i => [i.natureza, i.naturezaNome, i.codigo, i.codigoAnterior || '', ROTULO_TIPO_CODIGO[tipoCodigo(i.codigo)], i.descricao, i.unidade, i.qtd, i.limite || '', i.indisponivel ? 'Sim' : 'Não', i.oculto ? 'Não' : 'Sim', i.soVisualizar ? 'Sim' : 'Não']))
  };
}
/* Gera os 3 arquivos no servidor (planilha temporária exportada pelo Google em Excel e PDF) e envia por e-mail. */
function gerarArquivosBackup(mes) {
  const d = montarDadosBackup(mes), t = tabelasBackup(d), base = 'Backup_Almoxarifado_IEMA_' + (mesValido(mes) || dataArq());
  const tmp = SpreadsheetApp.create(base);
  Object.keys(t).forEach((nome, i) => {
    const sh = i === 0 ? tmp.getSheets()[0].setName(nome) : tmp.insertSheet(nome), rows = t[nome].map(r => r.map(seguro));
    sh.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
    sh.getRange(1, 1, 1, rows[0].length).setFontWeight('bold').setBackground('#E2EDE8'); sh.setFrozenRows(1);
  });
  SpreadsheetApp.flush();
  const id = tmp.getId(), auth = { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } };
  const url = 'https://docs.google.com/spreadsheets/d/' + id + '/export?format=';
  const xlsx = UrlFetchApp.fetch(url + 'xlsx', auth).getBlob().setName(base + '.xlsx');
  const pdf = UrlFetchApp.fetch(url + 'pdf&size=A4&portrait=false&fitw=true&gridlines=false&sheetnames=true&printtitle=true', auth).getBlob().setName(base + '.pdf');
  const json = Utilities.newBlob(JSON.stringify(d, null, 1), 'application/json', base + '.json');
  DriveApp.getFileById(id).setTrashed(true);
  return { d: d, arquivos: [pdf, xlsx, json] };
}
/* ======================= Backup mensal por e-mail =======================
   Todo dia 1º, às 6h, sai o backup do MÊS ANTERIOR (em 01/11/2026, o de outubro de 2026) para os e-mails de BACKUP_EMAILS.
   Para não depender de um único gatilho, há várias camadas:
   (1) gatilho do dia 1º às 6h; (2) verificação diária às 7h, que envia, retroativamente, qualquer mês que não tenha saído;
   (3) o primeiro acesso de um gestor também envia o que estiver pendente; (4) se o PDF/Excel não puderem ser gerados,
   sai ao menos o JSON (cópia completa); (5) se nada puder ser enviado, os mesmos e-mails recebem um aviso de falha.
   Cada mês só é enviado uma vez (propriedade BKP_aaaa-mm). A contagem começa em BACKUP_MES_INICIAL. */
const NOMES_MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const mesSP = d => Utilities.formatDate(d, 'America/Sao_Paulo', 'yyyy-MM');
function mesValido(m) { return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(m || '')) ? String(m) : ''; }
function mesDeslocado(m, delta) { const p = String(m).split('-'), d = new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1 + delta, 1)); return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2); }
function rotuloMes(m) { const p = String(m).split('-'); return NOMES_MES[Number(p[1]) - 1] + ' de ' + p[0]; }
function inicioMes(m) { return new Date(m + '-01T00:00:00-03:00'); }   // o Brasil não tem horário de verão desde 2019
function temDadosBackup() { return aba('pedidos').getLastRow() > 1 || aba('historico').getLastRow() > 1; }
/* Meses cujo backup ainda não saiu: de BACKUP_MES_INICIAL até o mês anterior ao atual. */
function mesesPendentesBackup(agora) {
  const fim = mesDeslocado(mesSP(agora || new Date()), -1), lista = [];
  for (let m = BACKUP_MES_INICIAL, n = 0; m <= fim && n < 60; m = mesDeslocado(m, 1), n++) if (!props().getProperty('BKP_' + m)) lista.push(m);
  return lista;
}
function resumoDoMes(d, mes) {
  const ini = inicioMes(mes), fim = inicioMes(mesDeslocado(mes, 1)), no = x => { const t = new Date(x); return t >= ini && t < fim; };
  const ped = d.pedidos.filter(p => no(p.dataISO)), porStatus = {};
  SITUACOES.forEach(st => porStatus[st] = 0); ped.forEach(p => porStatus[p.status] = (porStatus[p.status] || 0) + 1);
  return { mes, rotulo: rotuloMes(mes), pedidosRecebidos: ped.length, porStatus,
    unidadesSolicitadas: ped.reduce((a, p) => a + (Number(p.totalUnidades) || 0), 0), unidadesAtendidas: ped.reduce((a, p) => a + (Number(p.totalAtendido) || 0), 0),
    entregasConcluidasNoMes: d.pedidos.filter(p => (p.andamento || []).some(a => (a.status === ENTREGA_TOTAL || a.status === ENTREGA_PARCIAL) && no(a.dataISO))).length,
    registrosHistoricoNoMes: d.historico.filter(h => no(h.dataISO)).length,
    materiais: d.estoque.length, materiaisNaZonaMinima: d.estoque.filter(i => i.controlaQtd !== false && i.minimo != null && i.qtd <= i.minimo).length,
    materiaisAV: d.estoque.filter(i => tipoCodigo(i.codigo) === 'AV').length, materiaisSobConsulta: d.estoque.filter(i => i.soVisualizar).length };
}
function montarDadosBackup(mes) {
  const d = montarDadosBackupBase(), m = mesValido(mes);
  if (m) { d.mesReferencia = m; d.resumoMes = resumoDoMes(d, m); }   // os dados continuam completos (para restaurar); o resumo destaca o mês
  return d;
}
function tabelasBackup(d) {
  const t = {}, r = d.resumoMes;
  if (r) {
    const st = r.porStatus || {};
    t['Resumo'] = [['Item', 'Valor'], ['Mês de referência', r.rotulo], ['Gerado em', dataBR(d.geradoEm)], ['Pedidos recebidos no mês', r.pedidosRecebidos]]
      .concat(SITUACOES.map(x => ['      ' + x + ' (status atual)', st[x] || 0]))
      .concat([['Unidades solicitadas no mês', r.unidadesSolicitadas], ['Unidades atendidas no mês', r.unidadesAtendidas], ['Entregas concluídas no mês', r.entregasConcluidasNoMes],
        ['Registros de histórico no mês', r.registrosHistoricoNoMes], ['Materiais cadastrados', r.materiais], ['Materiais com código AV (Catálogo GOV ES)', r.materiaisAV], ['Materiais com outros códigos', r.materiais - r.materiaisAV], ['Materiais sob demanda (sem quantidade)', r.materiaisSobDemanda], ['Materiais na zona de estoque mínimo', r.materiaisNaZonaMinima],
        ['Aviso', 'Contém dados pessoais (LGPD): guarde em local de acesso restrito. As demais abas trazem todos os dados (não só o mês).']]);
  }
  return Object.assign(t, tabelasBackupBase(d));
}
function backupGatilhoOk() { return props().getProperty('BACKUP_ATIVO') === '1' && props().getProperty('BACKUP_GATILHO_V') === '2'; }
function situacaoBackup() {
  const agora = new Date(), atual = mesSP(agora);
  let pend = [], proximoEnvio = '', erroSit = '';
  try { pend = temDadosBackup() ? mesesPendentesBackup(agora) : []; } catch (e) { erroSit = 'Não foi possível verificar os meses pendentes: ' + e.message; }
  try { const ini = inicioMes(mesDeslocado(atual, 1)); if (!isNaN(ini.getTime())) proximoEnvio = new Date(ini.getTime() + 6 * 36e5).toISOString(); } catch (e) {}
  return { emails: BACKUP_EMAILS, ativo: backupGatilhoOk(), ultimo: props().getProperty('ULTIMO_BACKUP') || '', ultimoMes: props().getProperty('ULTIMO_BACKUP_MES') || '',
    erro: erroSit || props().getProperty('BACKUP_ERRO') || '', pendente: pend.length > 0, pendentes: pend, mesInicial: BACKUP_MES_INICIAL,
    proximoReferencia: atual, proximoEnvio, google: typeof MailApp !== 'undefined' };
}
/* Ativa (ou atualiza) sozinho os gatilhos, sem precisar do menu da planilha: no máximo uma tentativa a cada 6 horas. */
function ativarBackupAutomatico() {
  if (typeof ScriptApp === 'undefined' || backupGatilhoOk()) return;
  const ult = Number(props().getProperty('BACKUP_TENTATIVA') || 0);
  if (Date.now() - ult < 6 * 36e5) return;
  props().setProperty('BACKUP_TENTATIVA', String(Date.now()));
  try { instalarBackupMensal(); props().setProperty('BACKUP_ERRO', ''); try { protegerAbas(); } catch (e) {} }
  catch (e) { props().setProperty('BACKUP_ERRO', String(e.message || e).slice(0, 300)); }
}
function acaoAtivarBackup() {
  if (typeof ScriptApp === 'undefined') throw amigavel('O backup automático funciona depois de ligar a Planilha Google (modo demonstração).');
  try { instalarBackupMensal(); props().setProperty('BACKUP_ERRO', ''); try { protegerAbas(); } catch (e) {} }
  catch (e) { props().setProperty('BACKUP_ERRO', String(e.message || e).slice(0, 300)); throw amigavel('Não foi possível ativar o envio do dia 1º: ' + e.message + '. Publique a nova versão no Apps Script e clique em “Autorizar acesso” quando o Google pedir. Mesmo assim, os backups pendentes são enviados no primeiro acesso de um gestor.'); }
  registrar([[new Date(), 'Backup mensal ativado', '', '', '', BACKUP_EMAILS.join(', '), '', '', '', 'Envio automático todo dia 1º às 6h (mês anterior) e verificação diária às 7h']]);
  return { backup: situacaoBackup() };
}
/* Envia o backup de um mês de referência ('aaaa-mm') e marca o mês como enviado. degradar = se o PDF/Excel não puderem ser gerados, envia só o JSON. */
function enviarBackupDoMes(mes, degradar, agora) {
  agora = agora || new Date(); QUEM = QUEM === 'Sistema' ? 'Sistema (backup automático)' : QUEM;
  let r, aviso = '';
  try { r = gerarArquivosBackup(mes); }
  catch (e) {
    if (!degradar) throw e;
    aviso = String(e.message || e).slice(0, 200);
    const d = montarDadosBackup(mes);
    r = { d, arquivos: [Utilities.newBlob(JSON.stringify(d, null, 1), 'application/json', 'Backup_Almoxarifado_IEMA_' + mes + '.json')] };
  }
  const retro = !(mesSP(agora) === mesDeslocado(mes, 1) && Number(Utilities.formatDate(agora, 'America/Sao_Paulo', 'd')) === 1);
  enviarEmail({ to: BACKUP_EMAILS.join(','), subject: 'Backup mensal – ' + rotuloMes(mes) + ' – ' + ORGAO + ' (não responda)', htmlBody: htmlBackupMensal(r.d, mes, agora, retro, aviso), name: NOME_REMETENTE, attachments: r.arquivos });
  props().setProperty('BKP_' + mes, agora.toISOString()); props().setProperty('ULTIMO_BACKUP', agora.toISOString()); props().setProperty('ULTIMO_BACKUP_MES', mes);
  props().setProperty('BACKUP_ERRO', aviso ? 'O PDF e o Excel de ' + rotuloMes(mes) + ' não puderam ser gerados automaticamente (' + aviso + '). Foi enviado o JSON, com todos os dados.' : '');
  registrar([[agora, 'Backup enviado por e-mail', '', '', '', BACKUP_EMAILS.join(', '), '', '', '', 'Referente a ' + rotuloMes(mes) + (retro ? ' (envio retroativo)' : '') + ': ' + (aviso ? 'somente JSON' : 'PDF, Excel e JSON') + ' – ' + r.d.pedidos.length + ' pedidos, ' + r.d.historico.length + ' registros de histórico']]);
  return { mes, pedidos: r.d.pedidos.length, historico: r.d.historico.length };
}
function htmlBackupMensal(d, mes, agora, retro, aviso) {
  const r = d.resumoMes || { porStatus: {} }, st = r.porStatus || {}, qtd = SITUACOES.filter(x => st[x]).map(x => '<li>' + st[x] + ' ' + esc(x) + '</li>').join('');
  return '<div style="font-family:Arial,sans-serif;color:#17201D"><p style="font-size:12px;color:#5B6964">' + ORGAO + ' · Almoxarifado</p>' +
    '<p>Segue o <b>backup mensal</b> do sistema de pedidos de material de consumo, referente a <b>' + esc(rotuloMes(mes)) + '</b>.</p>' +
    '<p>Enviado em ' + dataBR(agora) + '.' + (retro ? ' <b>Envio retroativo:</b> o backup deste mês não havia saído no dia 1º.' : '') + '</p>' +
    '<p><b>Resumo de ' + esc(rotuloMes(mes)) + ':</b></p><ul><li>' + (r.pedidosRecebidos || 0) + ' pedidos recebidos, com ' + (r.unidadesSolicitadas || 0) + ' unidades solicitadas e ' + (r.unidadesAtendidas || 0) + ' atendidas</li>' +
    '<li>' + (r.entregasConcluidasNoMes || 0) + ' entregas concluídas no mês</li><li>' + (r.registrosHistoricoNoMes || 0) + ' registros de histórico</li><li>' + (r.materiaisNaZonaMinima || 0) + ' de ' + (r.materiais || 0) + ' materiais na zona de estoque mínimo</li></ul>' +
    (qtd ? '<p>Situação atual dos pedidos do mês:</p><ul>' + qtd + '</ul>' : '') +
    '<p><b>Anexos:</b></p><ul>' + (aviso ? '' : '<li><b>PDF</b> – para leitura e impressão;</li><li><b>Excel</b> – abas Resumo, Pedidos, Itens dos pedidos, Histórico e Estoque;</li>') + '<li><b>JSON</b> – cópia completa dos dados, para restauração (botão “Importar backup” na área do gestor).</li></ul>' +
    '<p>Os arquivos trazem todos os dados do sistema (' + d.pedidos.length + ' pedidos, ' + d.historico.length + ' registros de histórico e ' + d.estoque.length + ' materiais), não só os do mês.</p>' +
    (aviso ? '<p style="background:#FBF0DC;border:1px solid #E6C68F;padding:8px 12px;font-size:13px"><b>Atenção:</b> o PDF e o Excel não puderam ser gerados automaticamente (' + esc(aviso) + '). O JSON em anexo tem todos os dados. Para receber também o PDF e o Excel, abra a área do gestor e use “Enviar backup por e-mail agora”.</p>' : '') +
    '<p>Sugestão: salve os anexos no Porta-arquivos do Comunica ES, numa pasta de acesso restrito. Os arquivos contêm dados pessoais (LGPD).</p>' +
    '<p style="color:#5B6964;font-size:12px">E-mail automático. Não responda.</p></div>';
}
/* Envia os meses pendentes (no máximo "max" por vez). Chamar com o lock do script já obtido. */
function enviarBackupsPendentes(max, degradar, agora) {
  const enviados = [];
  if (!temDadosBackup()) return enviados;
  const lista = mesesPendentesBackup(agora).slice(0, max || 2);
  for (let k = 0; k < lista.length; k++) {
    try { enviados.push(enviarBackupDoMes(lista[k], degradar, agora)); }
    catch (e) { if (!enviados.length) throw e; props().setProperty('BACKUP_ERRO', 'Falha ao enviar ' + rotuloMes(lista[k]) + ': ' + String(e.message || e).slice(0, 200)); break; }
  }
  return enviados;
}
function avisarFalhaBackup(msg, origem) {
  try {
    const ult = Number(props().getProperty('BACKUP_AVISO_EM') || 0); if (Date.now() - ult < 3 * 864e5) return;   // no máximo um aviso a cada 3 dias
    props().setProperty('BACKUP_AVISO_EM', String(Date.now()));
    const meses = mesesPendentesBackup().map(rotuloMes).join(', ');
    enviarEmail({ to: BACKUP_EMAILS.join(','), subject: 'ATENÇÃO: backup mensal não enviado (' + meses + ') – ' + ORGAO + ' (não responda)', name: NOME_REMETENTE,
      htmlBody: '<div style="font-family:Arial,sans-serif;color:#17201D"><p style="font-size:12px;color:#5B6964">' + ORGAO + ' · Almoxarifado</p>' +
        '<p>O backup mensal de <b>' + esc(meses) + '</b> não pôde ser enviado automaticamente (' + esc(origem) + ').</p><p><b>Motivo:</b> ' + esc(msg) + '</p>' +
        '<p>O sistema tenta de novo todos os dias às 7h. Para enviar agora: abra a área do gestor (o envio pendente sai sozinho) ou, no Apps Script, execute a função <b>enviarBackupsPendentesAgora</b> e autorize o acesso quando o Google pedir.</p>' +
        '<p style="color:#5B6964;font-size:12px">E-mail automático. Não responda.</p></div>' });
  } catch (e) {}
}
function rodarBackupsPendentes(origem) {
  if (typeof MailApp === 'undefined') return [];
  const lock = LockService.getScriptLock(); if (!lock.tryLock(30000)) return [];
  try { return enviarBackupsPendentes(2, true); }
  catch (e) { const msg = String(e.message || e).slice(0, 300); props().setProperty('BACKUP_ERRO', msg); avisarFalhaBackup(msg, origem); return []; }
  finally { lock.releaseLock(); }
}
/* Gatilho do dia 1º às 6h: envia o backup do mês anterior. */
function backupMensal() { return rodarBackupsPendentes('gatilho do dia 1º'); }
/* Gatilho diário às 7h: rede de segurança, envia retroativamente qualquer mês que não tenha saído. */
function verificarBackupPendente() { return rodarBackupsPendentes('verificação diária'); }
/* Para executar no editor do Apps Script (Executar): envia na hora os backups pendentes, como o de outubro de 2026. */
function enviarBackupsPendentesAgora() {
  const lock = LockService.getScriptLock(); if (!lock.tryLock(30000)) throw new Error('Já há um backup sendo enviado.');
  try { const r = enviarBackupsPendentes(12, true); if (typeof Logger !== 'undefined') Logger.log(r.length ? 'Backups enviados: ' + r.map(x => x.mes).join(', ') + ' para ' + BACKUP_EMAILS.join(', ') : 'Nenhum backup pendente.'); return r; }
  finally { lock.releaseLock(); }
}
/* Backup avulso (botão "Enviar backup por e-mail agora"): foto dos dados de agora; não conta como backup mensal. */
function enviarBackupManual() {
  QUEM = QUEM === 'Sistema' ? 'Sistema (backup automático)' : QUEM;
  const r = gerarArquivosBackup(), agora = new Date();
  enviarEmail({ to: BACKUP_EMAILS.join(','), subject: 'Backup do almoxarifado – ' + dataArq(agora) + ' – ' + ORGAO + ' (não responda)', htmlBody: htmlEmailBackup(r.d.pedidos.length + ' pedidos, ' + r.d.historico.length + ' registros de histórico e ' + r.d.estoque.length + ' materiais', agora, ''), name: NOME_REMETENTE, attachments: r.arquivos });
  props().setProperty('ULTIMO_BACKUP', agora.toISOString());
  registrar([[agora, 'Backup enviado por e-mail', '', '', '', BACKUP_EMAILS.join(', '), '', '', '', 'PDF, Excel e JSON: ' + r.d.pedidos.length + ' pedidos, ' + r.d.historico.length + ' registros de histórico']]);
  return r.d;
}
function htmlEmailBackup(qtd, agora, mes) {
  return '<div style="font-family:Arial,sans-serif;color:#17201D"><p style="font-size:12px;color:#5B6964">' + ORGAO + ' · Almoxarifado</p>' +
    '<p>Segue o backup do sistema de pedidos de material' + (mes ? ', referente a <b>' + esc(rotuloMes(mes)) + '</b>' : '') + ', gerado em ' + dataBR(agora) + ':</p><ul>' +
    '<li><b>PDF</b> – para leitura e impressão;</li><li><b>Excel</b> – abas Resumo, Pedidos, Itens dos pedidos, Histórico e Estoque;</li><li><b>JSON</b> – cópia completa dos dados, para restauração (botão “Importar backup” na área do gestor).</li></ul>' +
    (qtd ? '<p>Conteúdo: ' + esc(qtd) + '.</p>' : '') +
    '<p>Sugestão: salve os anexos no Porta-arquivos do Comunica ES, numa pasta de acesso restrito. Os arquivos contêm dados pessoais (LGPD).</p>' +
    '<p style="color:#5B6964;font-size:12px">E-mail automático. Não responda.</p></div>';
}
/* Botão "Enviar backup por e-mail agora" e envio dos meses pendentes pelo primeiro acesso de um gestor. */
function acaoBackupEmailAgora(req) {
  if (typeof MailApp === 'undefined') throw amigavel('O envio por e-mail funciona depois de ligar a Planilha Google (modo demonstração).');
  if (typeof UrlFetchApp === 'undefined' || typeof ScriptApp === 'undefined') throw amigavel('GERAR_NO_NAVEGADOR');
  const lock = LockService.getScriptLock(); if (!lock.tryLock(30000)) throw amigavel('Já há um backup sendo enviado. Aguarde um instante.');
  let res = [], d = null;
  try { if (req.automatico) res = enviarBackupsPendentes(2, false); else d = enviarBackupManual(); }
  catch (e) { throw amigavel('GERAR_NO_NAVEGADOR'); }
  finally { lock.releaseLock(); }
  if (req.automatico) return res.length ? { enviadoPara: BACKUP_EMAILS, meses: res.map(x => x.mes), pedidos: res[0].pedidos, historico: res[0].historico } : { jaEnviado: true, enviadoPara: BACKUP_EMAILS };
  return { enviadoPara: BACKUP_EMAILS, pedidos: d.pedidos.length, historico: d.historico.length };
}
/* Plano B: os 3 arquivos são gerados no navegador do gestor e o servidor só envia o e-mail (usa apenas a permissão de e-mail). */
function acaoBackupEnviarArquivos(req) {
  if (typeof MailApp === 'undefined') throw amigavel('O envio por e-mail funciona depois de ligar a Planilha Google (modo demonstração).');
  const lock = LockService.getScriptLock(); if (!lock.tryLock(30000)) throw amigavel('Já há um backup sendo enviado. Aguarde um instante.');
  try {
    const pend = mesesPendentesBackup(), mes = req.automatico ? (mesValido(req.mes) || pend[0] || '') : '';
    if (req.automatico && (!mes || pend.indexOf(mes) < 0)) return { jaEnviado: true, enviadoPara: BACKUP_EMAILS };
    const tipos = { pdf: 'application/pdf', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', json: 'application/json' };
    const anexos = (req.arquivos || []).slice(0, 3).map(a => {
      const ext = String(a.nome || '').split('.').pop().toLowerCase();
      if (!tipos[ext] || !/^Backup_Almoxarifado_IEMA_[\w-]+\.(pdf|xlsx|json)$/.test(a.nome)) throw amigavel('Arquivo de backup inválido.');
      return Utilities.newBlob(Utilities.base64Decode(String(a.base64 || '')), tipos[ext], a.nome);
    });
    if (anexos.length !== 3) throw amigavel('O backup precisa ter os 3 arquivos (PDF, Excel e JSON).');
    const agora = new Date(), resumo = String(req.resumo || '').slice(0, 200);
    enviarEmail({ to: BACKUP_EMAILS.join(','), subject: (mes ? 'Backup mensal – ' + rotuloMes(mes) : 'Backup do almoxarifado – ' + dataArq(agora)) + ' – ' + ORGAO + ' (não responda)', htmlBody: htmlEmailBackup(resumo, agora, mes), name: NOME_REMETENTE, attachments: anexos });
    props().setProperty('ULTIMO_BACKUP', agora.toISOString());
    if (mes) { props().setProperty('BKP_' + mes, agora.toISOString()); props().setProperty('ULTIMO_BACKUP_MES', mes); props().setProperty('BACKUP_ERRO', ''); }
    registrar([[agora, 'Backup enviado por e-mail', '', '', '', BACKUP_EMAILS.join(', '), '', '', '', 'PDF, Excel e JSON gerados na área do gestor' + (mes ? ' (referente a ' + rotuloMes(mes) + ')' : '') + (resumo ? ': ' + resumo : '')]]);
    return { enviadoPara: BACKUP_EMAILS, meses: mes ? [mes] : [] };
  } finally { lock.releaseLock(); }
}

/* ======================= Importar backup (arquivo JSON) ======================= */
/* Nada é apagado: pedidos e registros de histórico que já existem são mantidos e só entram os que faltam.
   Os materiais do backup atualizam os dados e as quantidades dos materiais atuais (cada mudança de quantidade vai para o histórico). */
function acaoImportarBackup(req) {
  const d = req.dados || {}, op = req.opcoes || { pedidos: true, historico: true, estoque: true }, simular = !!req.simular;
  if (d.formato !== 'backup-almoxarifado-iema/1' || !Array.isArray(d.pedidos) || !Array.isArray(d.historico) || !Array.isArray(d.estoque))
    throw amigavel('Arquivo inválido. Use o arquivo .json gerado pelo botão “Gerar backup” ou recebido no e-mail de backup.');
  const res = { geradoEm: d.geradoEm || '', pedidos: 0, historico: 0, materiaisNovos: 0, materiaisAtualizados: 0, ajustesQtd: 0 };
  const lock = bloquear();
  try {
    const agora = new Date(), origem = 'Importação do backup de ' + (dataBR(d.geradoEm) || 'data desconhecida');
    const txt = (v, n) => String(v == null ? '' : v).trim().slice(0, n || 400);
    // Estoque e catálogo
    if (op.estoque) {
      const cat = lerCatalogo(), rows = [];
      d.estoque.forEach(b => {
        if (!b || !b.id) return;
        const campos = { codigo: txt(b.codigo, 40), descricao: txt(b.descricao), unidade: txt(b.unidade, 60), natureza: txt(b.natureza, 30), naturezaNome: txt(b.naturezaNome, 120),
          conta: txt(b.conta, 160), qtd: Math.max(0, Number(b.qtd) || 0), limite: Math.max(0, Math.floor(Number(b.limite) || 0)), indisponivel: !!b.indisponivel, oculto: !!b.oculto, soVisualizar: !!b.soVisualizar };
        const avBk = codigosAV()[campos.codigo.toUpperCase()]; if (avBk) campos.codigo = avBk;   // backup antigo (CAT-…): vira o código AV padronizado
        const img = /^cat:img\d{3}$/.test(b.imagem || '') || /^https?:\/\//i.test(b.imagem || '') ? String(b.imagem) : null;
        // mesmo material com outro id (ex.: backup de outra planilha): procura pelo código e pela descrição
        let it = cat.mapa[String(b.id)] || cat.itens.find(x => x.ativo && x.codigo === campos.codigo && x.descricao === campos.descricao);
        if (!it) {
          res.materiaisNovos++;
          if (!simular) { it = Object.assign({ id: String(b.id), qtdRelatorio: Number(b.qtdRelatorio) || 0, imagem: img || '', imagemVersao: 0, ativo: true, busca: txt(b.busca, 200), codigoAnterior: txt(b.codigoAnterior, 40) }, campos); gravarItem(cat.sh, it);
            rows.push([agora, 'Material restaurado', '', it.id, it.codigo, it.descricao, '', it.qtd, it.qtd, origem]); }
          return;
        }
        const antes = it.qtd; let mudou = !it.ativo;
        Object.keys(campos).forEach(k => { if (String(it[k]) !== String(campos[k])) mudou = true; });
        if (img && img !== it.imagem) mudou = true;
        if (!mudou) return;
        res.materiaisAtualizados++; if (antes !== campos.qtd) res.ajustesQtd++;
        if (simular) return;
        Object.assign(it, campos); it.ativo = true; if (img) it.imagem = img;
        gravarItem(cat.sh, it);
        if (antes !== it.qtd) rows.push([agora, 'Ajuste de estoque', '', it.id, it.codigo, it.descricao, antes, it.qtd, it.qtd - antes, origem]);
      });
      if (!simular) registrar(rows);
    }
    // Pedidos que faltam
    if (op.pedidos) {
      const existentes = new Set(lerPedidos().pedidos.map(p => p.numero));
      const novos = d.pedidos.filter(p => p && p.numero && !existentes.has(String(p.numero))).map(p => ({
        numero: String(p.numero), dataISO: dataValida(p.dataISO) ? iso(dataValida(p.dataISO)) : agora.toISOString(),
        solicitante: { nome: txt((p.solicitante || {}).nome, 120), setor: txt((p.solicitante || {}).setor, 120), telefone: txt((p.solicitante || {}).telefone, 30), email: txt((p.solicitante || {}).email, 120) },
        obs: txt(p.obs, 1000), itens: (p.itens || []).map(l => ({ id: String(l.id), codigo: txt(l.codigo, 40), descricao: txt(l.descricao), unidade: txt(l.unidade, 60), qtd: Number(l.qtd) || 0, atendida: l.atendida == null ? null : Number(l.atendida) , semCtl: l.semCtl ? true : undefined})),
        totalUnidades: Number(p.totalUnidades) || 0, totalAtendido: p.totalAtendido == null ? null : Number(p.totalAtendido),
        status: String(p.status || ''), resposta: txt(p.resposta, 1000), andamento: Array.isArray(p.andamento) ? p.andamento : [] }))
        .map(p => Object.assign(p, { status: statusAtual(p.status, p.itens), andamento: p.andamento.map(a => Object.assign({}, a, { status: statusAtual(a.status, p.itens) })) }));
      res.pedidos = novos.length;
      if (!simular && novos.length) {
        anexar('pedidos', novos.map(linhaPedido));
        novos.forEach(p => { const m = p.numero.match(/^(\d{4})-(\d+)$/); if (m && Number(props().getProperty('SEQ_' + m[1]) || 0) < Number(m[2])) props().setProperty('SEQ_' + m[1], String(Number(m[2]))); });
      }
    }
    // Histórico: junta os registros que faltam, em ordem de data
    if (op.historico) {
      const sh = aba('historico'), atuais = linhas(sh).map(r => r.slice(0, 11));
      const chave = r => [iso(dataValida(r[0])), r[1], r[2], r[3], r[9]].join('|');
      const vistos = new Set(atuais.map(chave));
      const novos = d.historico.filter(h => h && h.tipo && dataValida(h.dataISO)).map(h => [dataValida(h.dataISO), txt(h.tipo, 80), txt(h.pedido, 20), txt(h.id, 40), txt(h.codigo, 40), txt(h.descricao),
        h.antes == null ? '' : Number(h.antes), h.depois == null ? '' : Number(h.depois), h.delta == null ? '' : Number(h.delta), txt(h.detalhes, 2000), txt(h.quem, 120)]).filter(r => !vistos.has(chave(r)));
      res.historico = novos.length;
      if (!simular && novos.length) {
        const todas = atuais.map(r => { const c = r.slice(); while (c.length < 11) c.push(''); return c; }).concat(novos)
          .sort((a, b) => (dataValida(a[0]) || 0) - (dataValida(b[0]) || 0)).map(r => r.map(seguro));
        if (sh.getLastRow() > 1) sh.deleteRows(2, sh.getLastRow() - 1);
        sh.getRange(2, 1, todas.length, 11).setValues(todas);
      }
    }
    if (!simular) {
      registrar([[agora, 'Backup importado', '', '', '', origem, '', '', '', res.pedidos + ' pedidos, ' + res.historico + ' registros de histórico, ' + res.materiaisNovos + ' materiais restaurados e ' + res.materiaisAtualizados + ' atualizados']]);
      novaVersao();
    }
  } finally { lock.releaseLock(); }
  return { resultado: res, simulacao: simular };
}
function instalarBackupMensal() {
  ScriptApp.getProjectTriggers().forEach(t => { const h = t.getHandlerFunction(); if (h === 'backupMensal' || h === 'verificarBackupPendente') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('backupMensal').timeBased().onMonthDay(1).atHour(6).inTimezone('America/Sao_Paulo').create();             // dia 1º, 6h: backup do mês anterior
  ScriptApp.newTrigger('verificarBackupPendente').timeBased().everyDays(1).atHour(7).inTimezone('America/Sao_Paulo').create();   // todo dia, 7h: envia o que estiver pendente
  DriveApp.getRootFolder(); UrlFetchApp.getRequest('https://docs.google.com');   // pede as autorizações necessárias
  props().setProperty('BACKUP_ATIVO', '1'); props().setProperty('BACKUP_GATILHO_V', '2');
}
/* Registros só podem ser editados à mão pelo dono da planilha (o sistema continua gravando normalmente). */
function protegerAbas() {
  ['historico', 'pedidos'].forEach(k => {
    const sh = aba(k), pr = sh.protect().setDescription('Registros do sistema – somente o dono da planilha edita');
    pr.removeEditors(pr.getEditors()); if (pr.canDomainEdit()) pr.setDomainEdit(false);
  });
}

/* ======================= E-mails (somente consulta – não responder) ======================= */
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function enviarEmail(o) {
  o.noReply = true;
  try { MailApp.sendEmail(o); }
  catch (e1) {
    // Contas Gmail comuns não aceitam o remetente "no-reply": a resposta é desviada para um endereço inexistente.
    delete o.noReply; o.replyTo = 'nao-responda@nao-responda.invalid';
    MailApp.sendEmail(o);
  }
}
/* E-mail enviado quando o pedido passa para "Aguardando retirada": informa que os materiais estão disponíveis para retirada.
   É só informativo: sai como "não responda" (sem possibilidade de resposta). */
function avisarRetirada(p) {
  try {
    const g = dadosContato(), site = props().getProperty('SITE_URL') || '', link = site ? site + 'solicitante.html?pedido=' + encodeURIComponent(p.numero) : '';
    const parcial = p.itens.some(l => Number(l.atendida) < Number(l.qtd)), nome = p.solicitante.nome.split(' ')[0];
    const totalAt = p.itens.reduce((a, l) => a + (Number(l.atendida) || 0), 0);
    const tabela = '<table border="1" cellpadding="5" style="border-collapse:collapse;font-size:13px" bordercolor="#D9E1DE"><tr style="background:#1E5240;color:#fff"><th>Código</th><th>Material</th><th>Unidade</th>' + (parcial ? '<th>Solicitado</th>' : '') + '<th>Disponível para retirada</th></tr>' +
      p.itens.map(l => '<tr><td>' + esc(l.codigo) + '</td><td>' + esc(l.descricao) + '</td><td>' + esc(l.unidade) + '</td>' + (parcial ? '<td align="right">' + l.qtd + '</td>' : '') + '<td align="right"><b>' + (Number(l.atendida) || 0) + '</b></td></tr>').join('') + '</table>';
    const html = '<div style="font-family:Arial,sans-serif;color:#17201D">' +
      '<p style="font-size:12px;color:#5B6964;margin:0 0 8px">' + ORGAO + ' · Almoxarifado</p>' +
      '<p style="background:#FBF0DC;border:1px solid #E6C68F;padding:8px 12px;font-size:13px"><b>Mensagem automática, somente informativa. Não responda este e-mail</b>: as respostas não são recebidas.</p>' +
      '<p>Olá, ' + esc(nome) + '.</p>' +
      '<div style="background:#E2EDE8;border-left:5px solid #1E5240;padding:12px 14px;margin:12px 0"><b style="font-size:16px;color:#1E5240">Os materiais do seu pedido estão disponíveis para retirada.</b></div>' +
      '<p>O pedido <b>' + esc(p.numero) + '</b> está com o status <b>Aguardando retirada</b>. Os materiais já foram separados e podem ser retirados ' + esc(LOCAL_RETIRADA) + ', ' + esc(HORARIO_RETIRADA) + '. Informe o número do pedido e confira os itens no momento da retirada.</p>' +
      (parcial ? '<p><b>Atendimento parcial:</b> foram separadas ' + totalAt + ' de ' + p.totalUnidades + ' unidades. O restante não foi atendido neste pedido.</p>' : '') +
      (p.resposta ? '<p><b>Mensagem do almoxarifado:</b> ' + esc(p.resposta) + '</p>' : '') +
      tabela +
      (link ? '<p><a href="' + link + '">Acompanhar o pedido</a> (informe o e-mail usado no pedido). Na página de acompanhamento você também pode tirar dúvidas ou deixar uma mensagem para o almoxarifado.</p>' : '') +
      (g.telefone ? '<p>Em caso de dúvida, ligue para o almoxarifado: ' + esc(g.telefone) + '.</p>' : '') +
      '<p style="color:#5B6964;font-size:12px">Mensagem automática do sistema de pedidos do Almoxarifado – ' + ORGAO + '. Não responda.</p></div>';
    const texto = 'Olá, ' + nome + '. Os materiais do seu pedido ' + p.numero + ' estão disponíveis para retirada ' + LOCAL_RETIRADA + ', ' + HORARIO_RETIRADA + '. Informe o número do pedido na retirada. Mensagem automática, somente informativa: não responda este e-mail.';
    enviarEmail({ to: p.solicitante.email, subject: 'Materiais disponíveis para retirada – pedido ' + p.numero + ' – ' + ORGAO + ' (não responda)', body: texto, htmlBody: html, name: NOME_REMETENTE });
    return true;
  } catch (err) { console.error('Falha no e-mail de retirada: ' + err); return false; }
}
/* E-mail enviado quando o pedido é recusado: informa o motivo. Só informativo: sai como "não responda". */
function avisarRecusa(p) {
  try {
    const g = dadosContato(), site = props().getProperty('SITE_URL') || '', link = site ? site + 'solicitante.html?pedido=' + encodeURIComponent(p.numero) : '';
    const nome = p.solicitante.nome.split(' ')[0];
    const tabela = '<table border="1" cellpadding="5" style="border-collapse:collapse;font-size:13px" bordercolor="#D9E1DE"><tr style="background:#1E5240;color:#fff"><th>Código</th><th>Material</th><th>Unidade</th><th>Solicitado</th></tr>' +
      p.itens.map(l => '<tr><td>' + esc(l.codigo) + '</td><td>' + esc(l.descricao) + '</td><td>' + esc(l.unidade) + '</td><td align="right">' + l.qtd + '</td></tr>').join('') + '</table>';
    const html = '<div style="font-family:Arial,sans-serif;color:#17201D">' +
      '<p style="font-size:12px;color:#5B6964;margin:0 0 8px">' + ORGAO + ' · Almoxarifado</p>' +
      '<p style="background:#FBF0DC;border:1px solid #E6C68F;padding:8px 12px;font-size:13px"><b>Mensagem automática, somente informativa. Não responda este e-mail</b>: as respostas não são recebidas.</p>' +
      '<p>Olá, ' + esc(nome) + '.</p>' +
      '<div style="background:#FBE4E4;border-left:5px solid #B42318;padding:12px 14px;margin:12px 0"><b style="font-size:16px;color:#B42318">O seu pedido foi recusado.</b></div>' +
      '<p>O pedido <b>' + esc(p.numero) + '</b> está com o status <b>Recusado</b>. Nenhum material foi separado e as quantidades solicitadas voltaram ao estoque.</p>' +
      (p.resposta ? '<p><b>Motivo informado pelo almoxarifado:</b> ' + esc(p.resposta) + '</p>' : '') +
      '<p>Itens do pedido:</p>' + tabela +
      '<p>Se ainda precisar dos materiais, faça um novo pedido' + (link ? ' ou <a href="' + link + '">acompanhe este pedido</a> (informe o e-mail usado no pedido) e deixe uma mensagem para o almoxarifado na página de acompanhamento' : '') + '.</p>' +
      (g.telefone ? '<p>Em caso de dúvida, ligue para o almoxarifado: ' + esc(g.telefone) + '.</p>' : '') +
      '<p style="color:#5B6964;font-size:12px">Mensagem automática do sistema de pedidos do Almoxarifado – ' + ORGAO + '. Não responda.</p></div>';
    const texto = 'Olá, ' + nome + '. O seu pedido ' + p.numero + ' foi recusado.' + (p.resposta ? ' Motivo: ' + p.resposta + '.' : '') + ' Mensagem automática, somente informativa: não responda este e-mail.';
    enviarEmail({ to: p.solicitante.email, subject: 'Pedido recusado – pedido ' + p.numero + ' – ' + ORGAO + ' (não responda)', body: texto, htmlBody: html, name: NOME_REMETENTE });
    return true;
  } catch (err) { console.error('Falha no e-mail de recusa: ' + err); return false; }
}
/* E-mail da primeira etapa: confirmação de que o pedido foi recebido e está em análise e separação. Só informativo ("não responda"). */
function avisarRecebido(p) {
  try {
    const g = dadosContato(), site = props().getProperty('SITE_URL') || '', link = site ? site + 'solicitante.html?pedido=' + encodeURIComponent(p.numero) : '';
    const nome = p.solicitante.nome.split(' ')[0];
    const tabela = '<table border="1" cellpadding="5" style="border-collapse:collapse;font-size:13px" bordercolor="#D9E1DE"><tr style="background:#1E5240;color:#fff"><th>Código</th><th>Material</th><th>Unidade</th><th>Solicitado</th></tr>' +
      p.itens.map(l => '<tr><td>' + esc(l.codigo) + '</td><td>' + esc(l.descricao) + '</td><td>' + esc(l.unidade) + '</td><td align="right">' + l.qtd + '</td></tr>').join('') + '</table>';
    const html = '<div style="font-family:Arial,sans-serif;color:#17201D">' +
      '<p style="font-size:12px;color:#5B6964;margin:0 0 8px">' + ORGAO + ' · Almoxarifado</p>' +
      '<p style="background:#FBF0DC;border:1px solid #E6C68F;padding:8px 12px;font-size:13px"><b>Mensagem automática, somente informativa. Não responda este e-mail</b>: as respostas não são recebidas.</p>' +
      '<p>Olá, ' + esc(nome) + '.</p>' +
      '<div style="background:#E2EDE8;border-left:5px solid #1E5240;padding:12px 14px;margin:12px 0"><b style="font-size:16px;color:#1E5240">Recebemos o seu pedido.</b></div>' +
      '<p>Número do pedido: <b>' + esc(p.numero) + '</b><br>Enviado em: ' + esc(dataBR(p.dataISO)) + '<br>Status: <b>' + esc(p.status) + '</b></p>' +
      '<p>O almoxarifado vai analisar e separar os materiais. Guarde o número do pedido: ele é pedido na retirada e para acompanhar o andamento.</p>' +
      tabela +
      (p.obs ? '<p><b>Observação enviada:</b> ' + esc(p.obs) + '</p>' : '') +
      (link ? '<p><a href="' + link + '">Acompanhar o pedido</a> (informe o e-mail usado no pedido). Na página de acompanhamento você também pode tirar dúvidas ou deixar uma mensagem para o almoxarifado.</p>' : '') +
      (g.telefone ? '<p>Em caso de dúvida, ligue para o almoxarifado: ' + esc(g.telefone) + '.</p>' : '') +
      '<p style="color:#5B6964;font-size:12px">Mensagem automática do sistema de pedidos do Almoxarifado – ' + ORGAO + '. Não responda.</p></div>';
    const texto = 'Olá, ' + nome + '. Recebemos o seu pedido ' + p.numero + ' (' + dataBR(p.dataISO) + '). Status: ' + p.status + '. Guarde o número do pedido para acompanhar o andamento e para a retirada. Mensagem automática, somente informativa: não responda este e-mail.';
    const o = { to: p.solicitante.email, subject: 'Pedido ' + p.numero + ' recebido – ' + ORGAO + ' (não responda)', body: texto, htmlBody: html, name: NOME_REMETENTE };
    if (g.email) o.bcc = g.email;   // cópia oculta ao almoxarifado: o solicitante não vê nem responde para ela
    enviarEmail(o);
    return true;
  } catch (err) { console.error('Falha no e-mail de pedido recebido: ' + err); return false; }
}
function avisar(p, novo) {
  if (!ENVIAR_EMAIL || typeof MailApp === 'undefined') return false;
  if (novo) return EMAIL_AO_ENVIAR ? avisarRecebido(p) : false;   // primeira etapa: pedido enviado
  if (EMAILS_DE_ETAPA.indexOf(p.status) < 0) return false;   // só as etapas listadas em EMAILS_DE_ETAPA geram e-mail
  if (!novo && p.status === RETIRADA) return avisarRetirada(p);
  if (!novo && p.status === 'Recusado') return avisarRecusa(p);   // e-mail próprio, com o motivo da recusa   // etapa "Aguardando retirada": e-mail próprio, informando que os materiais estão disponíveis
  try {
    const g = dadosContato(), site = props().getProperty('SITE_URL') || '';
    const link = site ? site + 'solicitante.html?pedido=' + encodeURIComponent(p.numero) : '';
    const tabela = '<table border="1" cellpadding="5" style="border-collapse:collapse;font-size:13px" bordercolor="#D9E1DE"><tr style="background:#1E5240;color:#fff"><th>Código</th><th>Material</th><th>Unidade</th><th>Solicitado</th>' + (novo ? '' : '<th>Atendido</th>') + '</tr>' +
      p.itens.map(l => '<tr><td>' + esc(l.codigo) + '</td><td>' + esc(l.descricao) + '</td><td>' + esc(l.unidade) + '</td><td align="right">' + l.qtd + '</td>' + (novo ? '' : '<td align="right">' + (l.atendida == null ? '—' : l.atendida) + '</td>') + '</tr>').join('') + '</table>';
    const ultimo = p.andamento[p.andamento.length - 1];
    const html = '<div style="font-family:Arial,sans-serif;color:#17201D">' +
      '<p style="font-size:12px;color:#5B6964;margin:0 0 8px">' + ORGAO + ' · Almoxarifado</p>' +
      '<p style="background:#FBF0DC;border:1px solid #E6C68F;padding:8px 12px;font-size:13px"><b>E-mail automático somente para consulta. Não responda esta mensagem</b>: as respostas não são recebidas. Para acompanhar o pedido, use o link abaixo.</p>' +
      '<p>Olá, ' + esc(p.solicitante.nome.split(' ')[0]) + '.</p>' +
      (novo ? '<p>Recebemos o seu pedido <b>' + esc(p.numero) + '</b>. Guarde este número para acompanhar o andamento.</p>'
            : '<p>O pedido <b>' + esc(p.numero) + '</b> mudou para o status <b>' + esc(p.status) + '</b>.</p><p>' + esc(ultimo ? ultimo.texto : '') + '</p>') +
      tabela +
      (link ? '<p><a href="' + link + '">Acompanhar o pedido</a> (informe o e-mail usado no pedido).</p>' : '') +
      (g.telefone ? '<p>Em caso de dúvida, ligue para o almoxarifado: ' + esc(g.telefone) + '.</p>' : '') +
      '<p style="color:#5B6964;font-size:12px">Mensagem automática do sistema de pedidos do Almoxarifado – ' + ORGAO + '. Não responda.</p></div>';
    const o = { to: p.solicitante.email, subject: (novo ? 'Pedido ' + p.numero + ' recebido' : 'Pedido ' + p.numero + ': ' + p.status) + ' – ' + ORGAO + ' (não responda)', htmlBody: html, name: NOME_REMETENTE };
    if (novo && g.email) o.bcc = g.email;   // cópia oculta ao almoxarifado: o solicitante não vê nem responde para ela
    enviarEmail(o);
    return true;
  } catch (err) { console.error('Falha no e-mail: ' + err); return false; }
}

/* ======================= Menu na planilha ======================= */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Almoxarifado')
    .addItem('Configurar sistema (primeira vez)', 'configurarSistema')
    .addItem('Ativar backup mensal por e-mail (dia 1º)', 'menuBackup')
    .addItem('Enviar backups pendentes por e-mail agora', 'menuBackupAgora')
    .addItem('Redefinir a senha de um gestor', 'menuRedefinirSenha')
    .addItem('Verificar datas da planilha', 'menuVerificarDatas')
    .addItem('Desconectar todos os gestores', 'menuDesconectar')
    .addToUi();
}
function configurarSistema() {
  const ui = SpreadsheetApp.getUi();
  Object.keys(ABAS).forEach(aba);
  carregarCatalogoInicial(); const n = aplicarCatalogoAdicional(); limparImagensV5(); zerarHistoricoUmaVez();
  nomesPedidosMaiusculos(); minimosIniciais(); statusNovoFluxo(); indisponivelAutoInicial(); padronizarCodigosAV(); migrarQuantidadeV42(); liberarAV_V51();
  if (ENVIAR_EMAIL) MailApp.getRemainingDailyQuota();   // pede a autorização de e-mail
  try { instalarBackupMensal(); protegerAbas(); } catch (e) {}
  let msg = 'Catálogo pronto (' + lerCatalogo().itens.length + ' materiais' + (n ? ', incluindo ' + n + ' do Catálogo GOV ES' : '') + ').\n\n';
  if (!lerGestores().length) {
    const nome = ui.prompt('Gestor principal (1 de ' + MAX_GESTORES + ')', 'Nome do gestor principal:', ui.ButtonSet.OK_CANCEL);
    if (nome.getSelectedButton() === ui.Button.OK) {
      const usu = ui.prompt('Gestor principal', 'Usuário para entrar (ex.: cleilson):', ui.ButtonSet.OK_CANCEL);
      const sen = usu.getSelectedButton() === ui.Button.OK ? ui.prompt('Gestor principal', 'Senha (mínimo 8 caracteres):', ui.ButtonSet.OK_CANCEL) : null;
      if (sen && sen.getSelectedButton() === ui.Button.OK) {
        const em = ui.prompt('Gestor principal', 'E-mail do gestor (para recuperar a senha):', ui.ButtonSet.OK_CANCEL);
        try { gravarGestores([novoGestor(usu.getResponseText(), nome.getResponseText(), sen.getResponseText(), true, em.getResponseText())]); msg += 'Gestor principal cadastrado. Os outros ' + (MAX_GESTORES - 1) + ' logins podem ser criados na área do gestor.\n\n'; }
        catch (e) { msg += 'Gestor não cadastrado: ' + e.message + ' Ele pode ser criado no primeiro acesso à área do gestor.\n\n'; }
      }
    }
  }
  ui.alert(ORGAO + ' – sistema configurado', msg + 'Backup mensal ativado (dia 1º, para ' + BACKUP_EMAILS.join(' e ') + ').\n\nPróximo passo: no Apps Script, clique em Implantar > Nova implantação > App da Web (Executar como: Eu; Quem pode acessar: Qualquer pessoa) e copie a URL para o arquivo config.js no GitHub.', ui.ButtonSet.OK);
}
function menuRedefinirSenha() {
  const ui = SpreadsheetApp.getUi(), lista = lerGestores();
  if (!lista.length) { ui.alert('Ainda não há gestores. Use "Configurar sistema".'); return; }
  const u = ui.prompt('Redefinir senha', 'Gestores: ' + lista.map(g => g.usuario + ' (' + g.nome + ')').join(', ') + '\n\nUsuário:', ui.ButtonSet.OK_CANCEL);
  if (u.getSelectedButton() !== ui.Button.OK) return;
  const g = lista.find(x => x.usuario === u.getResponseText().trim().toLowerCase());
  if (!g) { ui.alert('Usuário não encontrado.'); return; }
  const s = ui.prompt('Redefinir senha', 'Nova senha para ' + g.usuario + ' (mínimo 8 caracteres):', ui.ButtonSet.OK_CANCEL);
  if (s.getSelectedButton() !== ui.Button.OK) return;
  try { g.salt = Utilities.getUuid(); g.hash = hashSenha(g.salt, validarSenha(s.getResponseText())); gravarGestores(lista); encerrarSessoesDe(g.usuario); QUEM = 'Planilha (dono)'; registrar([[new Date(), 'Senha redefinida', '', '', '', g.nome + ' (' + g.usuario + ')']]); ui.alert('Senha redefinida.'); }
  catch (e) { ui.alert(e.message); }
}
function menuBackup() {
  const ui = SpreadsheetApp.getUi();
  try {
    instalarBackupMensal(); protegerAbas();
    const env = rodarBackupsPendentes('ativação pelo menu'), pend = mesesPendentesBackup().map(rotuloMes);
    ui.alert('Backup mensal ativado', 'Todo dia 1º, às 6h, o backup do mês anterior (PDF, Excel e JSON) será enviado para:\n' + BACKUP_EMAILS.join('\n') + '\n\nHá também uma verificação diária às 7h, que envia qualquer mês que tenha ficado para trás.' +
      (env.length ? '\n\nBackups enviados agora: ' + env.map(x => rotuloMes(x.mes)).join(', ') + '.' : '') + (pend.length ? '\n\nAinda pendente (veja o erro na área do gestor): ' + pend.join(', ') + '.' : '') +
      '\n\nAs abas Histórico e Pedidos foram protegidas contra edição manual.', ui.ButtonSet.OK);
  }
  catch (e) { ui.alert('Não foi possível ativar: ' + e.message); }
}
function menuBackupAgora() {
  const ui = SpreadsheetApp.getUi();
  try {
    const pend = mesesPendentesBackup();
    if (pend.length) { const r = enviarBackupsPendentesAgora(); ui.alert('Backups pendentes enviados para ' + BACKUP_EMAILS.join(', '), r.map(x => rotuloMes(x.mes) + ': ' + x.pedidos + ' pedidos, ' + x.historico + ' registros de histórico').join('\n') || 'Nenhum.', ui.ButtonSet.OK); }
    else { const d = enviarBackupManual(); ui.alert('Nenhum mês pendente. Foi enviado um backup avulso de agora para ' + BACKUP_EMAILS.join(', ') + ' (' + d.pedidos.length + ' pedidos, ' + d.historico.length + ' registros de histórico).'); }
  }
  catch (e) { ui.alert('Não foi possível enviar: ' + e.message); }
}
/* Procura linhas com data ausente ou inválida (o sistema funciona mesmo assim; a linha só aparece sem data). */
function verificarDatasPlanilha() {
  const achados = [];
  const confere = (nome, rotulo, col, obrigatoria) => {
    const sh = aba(nome), n = sh.getLastRow() - 1; if (n < 1) return;
    sh.getRange(2, col, n, 1).getValues().forEach((r, i) => {
      const v = r[0], vazio = v === '' || v === null, ok = v instanceof Date ? !isNaN(v.getTime()) : (!vazio && !isNaN(new Date(v).getTime()));
      if (!ok && !(vazio && !obrigatoria)) achados.push({ aba: rotulo, linha: i + 2, coluna: col, valor: v instanceof Date ? 'data inválida' : String(v).slice(0, 40) });
    });
  };
  confere('pedidos', 'Pedidos', 2, true); confere('pedidos', 'Pedidos', 13, false); confere('historico', 'Histórico', 1, true);
  return achados;
}
function menuVerificarDatas() {
  const ui = SpreadsheetApp.getUi(), a = verificarDatasPlanilha();
  ui.alert(a.length ? 'Datas com problema (' + a.length + ')' : 'Datas conferidas', a.length ? a.slice(0, 25).map(x => 'Aba ' + x.aba + ', linha ' + x.linha + ', coluna ' + x.coluna + ': "' + x.valor + '"').join('\n') + (a.length > 25 ? '\n… e mais ' + (a.length - 25) + '.' : '') + '\n\nCorrija ou apague a data dessas células. O sistema continua funcionando; essas linhas só aparecem sem data.' : 'Nenhum problema encontrado nas datas dos pedidos e do histórico.', ui.ButtonSet.OK);
}
function menuDesconectar() { chavesSessao().forEach(k => props().deleteProperty(k)); SpreadsheetApp.getUi().alert('Todos os gestores foram desconectados.'); }

/* ======================= Catálogos de materiais ======================= */
/* Lista de materiais do almoxarifado – planilha "Catálogo" exportada da área do gestor em 26/11/2026 (usada só em instalação nova;
   numa planilha que já tem materiais nada é recarregado). Colunas: id, código, descrição, unidade, natureza, nome da natureza, conta contábil,
   quantidade (estoque), termo de busca, limite por pedido, estoque mínimo, oculto (1 = não visível), indisponível (1 = ligado pelo gestor), qtd. de referência. */
const CATALOGO_INICIAL = [
  ["333903007_0", "48288-1", "AÇUCAR CRISTAL BRANCO - 5KG", "QUILOGRAMAS", "333903007", "GÊNEROS DE ALIMENTAÇÃO", "", 333, "granulated sugar bag; sugar", 0, 10, 0, 0, 350],
  ["333903007_1", "168133-1", "ADOÇANTE DIETÉTICO LIQUIDO", "UNIDADE", "333903007", "GÊNEROS DE ALIMENTAÇÃO", "", 132, "liquid sweetener bottle; sweetener", 0, 10, 0, 0, 134],
  ["333903009_0", "39100-1", "BOLSA TÉRMICA 2 LITROS", "UNIDADE", "333903009", "MATERIAL FARMACOLÓGICO", "", 1, "hot water bottle; ice pack", 0, 1, 0, 1, 3],
  ["333903011_0", "106466-1", "REPELENTE DE INSETOS", "UNIDADE", "333903011", "MATERIAL QUÍMICO", "", 142, "insect repellent spray; insect repellent", 0, 4, 0, 0, 176],
  ["333903016_0", "10305-1", "APAGADOR P/ QUADRO BRANCO", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 27, "whiteboard eraser; board eraser", 0, 1, 0, 0, 30],
  ["333903016_1", "10304-1", "APONTADOR DE LÁPIS", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 117, "pencil sharpener", 0, 10, 0, 0, 115],
  ["333903016_2", "45249-1", "BLOCO DE AUTO DE INTIMAÇÃO - COM 02 PÁGINAS, EM 4 (QUATRO) VIAS NUMERADAS; PAPEL AP RECICLADO; SENDO: - 1ª VIA NA COR BRANCA; -2ª VIA NA COR ROSA E PAPEL AUTO COPIATIVO; - 3ª VIA NA COR AZUL PAPEL A", "BLOCO", "333903016", "MATERIAL DE EXPEDIENTE", "", 12, "carbonless copy paper; receipt book", 0, 3, 0, 0, 16],
  ["333903016_3", "1620-1", "BOBINA DE SENHA; COM: 2.000 SENHAS POR ROLO", "ROLO", "333903016", "MATERIAL DE EXPEDIENTE", "", 72, "queue ticket roll; ticket roll", 0, 3, 0, 0, 72],
  ["333903016_4", "32680-2", "BORRACHA PARA DINHEIRO PACOTE 50 UNIDADES", "PACOTE", "333903016", "MATERIAL DE EXPEDIENTE", "", 51, "rubber bands", 0, 10, 0, 0, 53],
  ["333903016_5", "173911-1", "CAIXA PARA CORRESPONDENCIA", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 8, "letter tray; desk tray", 0, 2, 0, 0, 9],
  ["333903016_6", "58701-1", "CANETA MARCA TEXTO - CAIXA C/ 12 UNID.", "CAIXA", "333903016", "MATERIAL DE EXPEDIENTE", "", 1234, "highlighter pens; highlighter", 0, 12, 0, 0, 1287],
  ["333903016_7", "35195-1", "CANETA PARA RETROPROJETOR, COR AZUL.", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 38, "blue permanent marker; permanent marker", 0, 10, 0, 0, 50],
  ["333903016_8", "35196-1", "CANETA PARA RETROPROJETOR NA COR PRETA", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 51, "black permanent marker; permanent marker", 0, 10, 0, 0, 55],
  ["333903016_9", "35197-1", "CANETA PARA RETROPROJETOR NA COR VERMELHA", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 166, "red permanent marker; permanent marker", 0, 10, 0, 0, 174],
  ["333903016_10", "10391-1", "CAPA DE PROCESSO", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 137, "manila folder; file folder", 0, 3, 0, 0, 154],
  ["333903016_11", "36963-1", "CAPA PROCESSO SIMPLES BRANCA", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 377, "white paper folder; file folder", 0, 3, 0, 0, 427],
  ["333903016_12", "24168-1", "CARTOLINA AZUL 240GRS - 55X73", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 61, "blue construction paper; blue paper", 0, 3, 0, 0, 71],
  ["333903016_13", "24132-2", "CARTOLINA BRANCA", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 4, "white cardboard paper; white paper sheet", 0, 1, 0, 0, 2],
  ["333903016_14", "24134-1", "CARTOLINA VERDE; 240GRS - 55X73", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 60, "green construction paper; green paper", 0, 3, 0, 0, 65],
  ["333903016_16", "308151-1", "CLIPS TRATAMENTO, TAMANHO:6, MATERIAL:AÇO CARBONO, FORMATO:PARALELO", "CAIXA 25 UNIDADES", "333903016", "MATERIAL DE EXPEDIENTE", "", 120, "paper clips box; paper clips", 0, 3, 0, 0, 53],
  ["333903016_17", "259804-1", "CLIPS; Nº 2; GALVANIZADO; CAIXA: 50 UNIDADES", "CAIXA", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "small paper clips; paper clips", 0, 1, 0, 0, 2],
  ["333903016_18", "260183-1", "CLIPS; Nº 8;  CAIXA C/ 25 UNIDADES", "CAIXA", "333903016", "MATERIAL DE EXPEDIENTE", "", 26, "paper clips pile; paper clips", 0, 3, 0, 0, 39],
  ["333903016_19", "15319-1", "COLA BRANCA EM BASTAO", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 170, "glue stick", 0, 10, 0, 0, 189],
  ["333903016_20", "47320-1", "COLA TERMOPLÁSTICA TRANSPARENTE 11,3 MM DIÂMETRO, BASTÃO COM 30CM APROXIMADAMENTE, GROSSO. (COLA QUENTE)", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 1, "hot glue sticks; hot glue", 0, 10, 0, 1, 41],
  ["333903016_21", "11652-1", "COLCHETE Nº 12 - CAIXA C/ 72 UNIDADES", "CAIXA", "333903016", "MATERIAL DE EXPEDIENTE", "", 23, "brass paper fastener; split pin", 0, 3, 0, 0, 26],
  ["333903016_22", "10321-1", "COLCHETE Nº 15 -  CAIXA C/72 UNIDADES", "CAIXA", "333903016", "MATERIAL DE EXPEDIENTE", "", 1, "brass paper fasteners; split pin", 0, 1, 0, 0, 2],
  ["333903016_23", "49501-1", "COLCHETE Nº 3 - CAIXA C/ 72 UNIDADES", "CAIXA", "333903016", "MATERIAL DE EXPEDIENTE", "", 25, "brass paper fasteners; split pin", 0, 3, 0, 0, 18],
  ["333903016_25", "11650-1", "COLCHETE N° 7 - CAIXA C/72 UNID", "CAIXA", "333903016", "MATERIAL DE EXPEDIENTE", "", 12, "brass paper fastener; split pin", 0, 3, 0, 0, 12],
  ["333903016_26", "11656-1", "CORRETIVO LIQUIDO", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 455, "correction fluid", 0, 10, 0, 0, 415],
  ["333903016_27", "10394-1", "ENVELOPE BRANCO P/ CORRESPONDENCIA 9 X 14 - CX C/ 500 UNIDADES", "CAIXA", "333903016", "MATERIAL DE EXPEDIENTE", "", 4035, "white envelope; envelope", 0, 10, 0, 0, 3531],
  ["333903016_28", "76249-1", "ENVELOPE PAPEL KRAFT NATURAL 185MMX248MM - CX C/ 250 UNIDADES", "CAIXA", "333903016", "MATERIAL DE EXPEDIENTE", "", 70968, "kraft envelope; brown envelope", 0, 10, 0, 0, 69218],
  ["333903016_29", "49692-1", "ENVELOPE PAPEL KRAFT NATURAL 310MMX410MM - CX C/ 100 UNIDADES", "CAIXA", "333903016", "MATERIAL DE EXPEDIENTE", "", 4954, "large brown envelope; kraft envelope", 0, 10, 0, 0, 4941],
  ["333903016_30", "77990-1", "ENVELOPE PAPEL; MATERIAL: PAPEL KRAFT: 240 MM; ALTURA: 340 MM - CX C/ 250 UNIDADES", "CAIXA", "333903016", "MATERIAL DE EXPEDIENTE", "", 1987, "brown paper envelope; kraft envelope", 0, 10, 0, 0, 2017],
  ["333903016_31", "15348-1", "ESTILETE MEDIO", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 1, "utility knife; box cutter", 0, 1, 0, 1, 16],
  ["333903016_32", "62620-1", "ETIQUETA AUTO ADESIVA, COR: BRANCA; ALTURA: 99,1 MM; LARGURA: 34 MM; APRESENTAÇÃO:FOLHA SOLTA; QUANTIDADE: 16 ETIQUETAS POR FOLHA; FORMATO DA FOLHA: A4; MARCA: SIMILAR PIMACO A 4362 (PARA SMO); UNIDA", "ENVELOPE", "333903016", "MATERIAL DE EXPEDIENTE", "", 15, "address labels sheet; label sheet", 0, 3, 0, 0, 20],
  ["333903016_33", "34476-1", "ETIQUETA AUTO ADESIVA PARA INK-JET/LASER; COR ETIQUETA: BRANCA ; ALTURA: 25,4 MM ; LARGURA: 101,6 MM ; APRESENTACAO: FOLHA SOLTA ; QUANTIDADE: 20 ETIQUETAS POR FOLHA ; FORMATO DA FOLHA: CARTA; MARCA:", "ENVELOPE", "333903016", "MATERIAL DE EXPEDIENTE", "", 3, "address labels sheet; label sheet", 0, 2, 0, 0, 6],
  ["333903016_34", "34473-1", "ETIQUETA AUTO ADESIVA PARA INK-JET/LASER; COR ETIQUETA: BRANCA ; ALTURA: 50,8 MM ; LARGURA: 101,6 MM ; APRESENTACAO: FOLHA SOLTA ; QUANTIDADE: 10 ETIQUETAS POR FOLHA ; FORMATO DA FOLHA: CARTA; MARCA:", "ENVELOPE", "333903016", "MATERIAL DE EXPEDIENTE", "", 14, "shipping labels sheet; label sheet", 0, 3, 0, 0, 19],
  ["333903016_35", "10381-1", "ETIQUETA AUTO ADESIVA URGENTE", "PACOTE", "333903016", "MATERIAL DE EXPEDIENTE", "", 100, "urgent sticker; urgent stamp", 0, 3, 0, 0, 99],
  ["333903016_36", "76982-2", "ETIQUETA PARA CAPA DE PROCESSO PCT C/ 100 FLS COM 2 (DUAS) ETIQUETAS CADA", "PACOTE", "333903016", "MATERIAL DE EXPEDIENTE", "", 67, "file folder labels; adhesive labels", 0, 3, 0, 0, 20],
  ["333903016_37", "78006-1", "EXTRATOR DE GRAMPO", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 296, "staple remover", 0, 1, 0, 0, 304],
  ["333903016_38", "10293-1", "FICHA PAUTADA 4 X 6 - C/100 UNID", "PACOTE", "333903016", "MATERIAL DE EXPEDIENTE", "", 7, "index cards", 0, 3, 0, 0, 10],
  ["333903016_39", "10295-1", "FICHA PAUTADA 5 X 8 C/ 100 UNID", "PACOTE", "333903016", "MATERIAL DE EXPEDIENTE", "", 9, "index cards; index card", 0, 3, 0, 0, 10],
  ["333903016_40", "104568-1", "FITA ADESIVA DUPLA FACE; MATERIAL DO ADESIVO: ADESIVO ACRILICO; COR: BRANCA; LARGURA: 18 MM; COMPRIMENTO: 30 M; UNIDADE DE FORNECIMENTO", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 305, "double-sided tape; adhesive tape roll", 0, 3, 0, 0, 317],
  ["333903016_41", "11677-1", "FITA ADESIVA PLASTICA FACE SIMPLES INCOLOR; 19 MM X 50 M", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 903, "transparent adhesive tape; sellotape", 0, 10, 0, 0, 936],
  ["333903016_42", "10342-1", "GRAFITE 0,5MM - C/12 UNID", "TUBO", "333903016", "MATERIAL DE EXPEDIENTE", "", 336, "mechanical pencil leads; pencil lead", 0, 3, 0, 0, 344],
  ["333903016_43", "10296-1", "GRAFITE 0,7MM - C/12 UNID", "TUBO", "333903016", "MATERIAL DE EXPEDIENTE", "", 76, "mechanical pencil leads; pencil lead", 0, 3, 0, 0, 79],
  ["333903016_44", "10341-1", "GRAFITE 0,9MM - C/ 12 UNID", "TUBO", "333903016", "MATERIAL DE EXPEDIENTE", "", 8, "mechanical pencil leads; pencil lead", 0, 3, 0, 0, 11],
  ["333903016_45", "35208-2", "GRAMPO PARA GRAMPEADOR, MEDINDO 9/14MM - 1000 UNID", "CAIXA", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "box of staples; staples", 0, 1, 0, 0, 2],
  ["333903016_46", "15393-1", "GRAMPO PARA GRAMPEADOR DE MESA, 26/6  - 1000 UNID", "CAIXA", "333903016", "MATERIAL DE EXPEDIENTE", "", 90, "staples 26/6; box of staples", 0, 1, 0, 0, 63],
  ["333903016_47", "11760-1", "GRAMPO P/GRAMPEADOR; MATERIAL: ACO CARBONO; ACABAMENTO: GALVANIZADO; TAMANHO: 23/8; UNIDADE DE FORNECIMENTO: CAIXA 1000 UNIDADES", "CAIXA", "333903016", "MATERIAL DE EXPEDIENTE", "", 2, "heavy duty staples; box of staples", 0, 1, 0, 0, 1],
  ["333903016_48", "10297-1", "GRAMPO P/GRAMPEADOR 26/6", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "stapler staples; box of staples", 0, 1, 0, 0, 38],
  ["333903016_49", "121865-1", "GRAMPO TRILHO PLASTICO ESTENDIDO C/50 UNID", "PACOTE", "333903016", "MATERIAL DE EXPEDIENTE", "", 79, "plastic prong fastener; paper fastener", 0, 3, 0, 0, 69],
  ["333903016_50", "121866-1", "GRAMPO TRILHO PLASTICO PEQUENO C/50 UNID", "PACOTE", "333903016", "MATERIAL DE EXPEDIENTE", "", 140, "plastic prong fastener; paper fastener", 0, 3, 0, 0, 142],
  ["333903016_51", "54404-1", "LACRE DE SEGURANCA AZUL; APLICACAO: MALOTE; MATERIAL: POLIPROPILENO", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 500, "plastic security seal; security seal", 0, 3, 0, 0, 500],
  ["333903016_52", "10343-1", "LÁPIS PRETO Nº 02", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 764, "graphite pencil; pencil", 0, 10, 0, 0, 921],
  ["333903016_53", "15406-1", "LAPISEIRA 0,5MM", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 42, "mechanical pencil", 0, 10, 0, 0, 48],
  ["333903016_54", "241894-1", "LAPISEIRA 0,7MM", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 11, "mechanical pencil", 0, 3, 0, 0, 12],
  ["333903016_55", "258579-1", "LAPISEIRA 0,9MM", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 46, "mechanical pencil", 0, 10, 0, 0, 48],
  ["333903016_56", "49878-1", "LIVRO PROTOCOLO PARA CORRESPONDENCIA", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 166, "ledger book; register book", 0, 3, 0, 0, 169],
  ["333903016_57", "16481-1", "MARCADOR PERMANENTE PARA CD", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 1, "CD marker pen; permanent marker", 0, 1, 0, 1, 3],
  ["333903016_58", "234287-1", "MARCADOR/PINCEL ATOMICO PERMANENTE AZUL", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 78, "blue marker pen; marker pen", 0, 10, 0, 0, 158],
  ["333903016_59", "45228-1", "PAPEL A3 PCT C/500 FLS CHAMEX", "PACOTE", "333903016", "MATERIAL DE EXPEDIENTE", "", 1, "ream of paper; paper ream", 0, 1, 0, 1, 1],
  ["333903016_60", "77985-1", "PAPEL CONTACT TRANSPARENTE - FOLHA 50 CM", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 12, "self-adhesive film roll; plastic film roll", 0, 6, 0, 0, 22],
  ["333903016_61", "11765-2", "PAPEL COUCHE", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 3994, "glossy paper; coated paper", 0, 10, 0, 0, 4061],
  ["333903016_62", "11713-1", "PAPEL DE SEDA ; GRAMATURA: 18 G/M²; TINTA: ATOXICA, BASE AGUA ; LARGURA: 480 MM ; COMPRIMENTO: 600 MM ; UNIDADE DE FORNECIMENTO: PACOTE 200 FL;", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 8, "tissue paper; colored tissue paper", 0, 2, 0, 0, 8],
  ["333903016_63", "10347-1", "PAPEL OFÍCIO II", "PACOTE", "333903016", "MATERIAL DE EXPEDIENTE", "", 2, "ream of paper; paper ream", 0, 1, 0, 0, 2],
  ["333903016_64", "11709-1", "PAPEL SULFITE; MATERIAL: ALCALINO; COR: BRANCO; GRAMATURA: 75 G/M²; FORMATO: A4; LARGURA: 210 MM; ALTURA: 297 MM; APLICACAO: MULTIUSO; APRESENTACAO: PACOTE 500 FL; UNIDADE DE FORNECIMENTO: PACOTE", "PACOTE", "333903016", "MATERIAL DE EXPEDIENTE", "", 588, "A4 paper ream; ream of paper", 0, 6, 0, 0, 657],
  ["333903016_65", "254145-1", "PASTA AZ LOMBO ESTREITO", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 136, "lever arch file; ring binder", 0, 10, 0, 0, 139],
  ["333903016_66", "10365-1", "PASTA AZ LOMBO ESTREITO MEMORANDO", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 39, "lever arch file; ring binder", 0, 10, 0, 0, 38],
  ["333903016_67", "1637-1", "PASTA AZ; USUAL CARTÃO; LOMBO LARGO (LL); DIMENSÃO 35X28X8 CM; ESPESSURA 1,7MM; MECANISMO NIQUELADO TIPO EXPORTAÇÃO; OLHAL E COMPRESSOR PLÁSTICO; FORRADO COM PAPEL MONOLÚCIDO 75 GR PLASTIFICADO; AVUL", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 25, "lever arch file; ring binder", 0, 1, 0, 0, 28],
  ["333903016_68", "15438-2", "PASTA CLASSIFICADORA", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 38, "document folder; file folder", 0, 9, 0, 0, 37],
  ["333903016_69", "10373-1", "PASTA COM TRILHO", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 285, "plastic report cover; plastic folder", 0, 10, 0, 0, 287],
  ["333903016_70", "11717-1", "PASTA DE PAPEL CARTÃO C/ ELÁSTICO", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 3233, "folder with elastic band; document folder", 0, 10, 0, 0, 2854],
  ["333903016_71", "11721-1", "PASTA L ; MATERIAL: CLORETO DE POLIVINILA (PVC) ; GRAMATURA/ESPESSURA: 0,25 MM ; COR: CRISTAL TRANSPARENTE ; LARGURA: 225 MM ; COMPRIMENTO: 340 MM ; UNIDADE DE FORNECIMENTO: PACOTE 10 UN;", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 209, "clear plastic folder; plastic sleeve", 0, 10, 0, 0, 238],
  ["333903016_72", "76242-1", "PASTA POLIONDA COM ELASTICO", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 603, "plastic folder elastic; plastic folder", 0, 10, 0, 0, 533],
  ["333903016_73", "11722-1", "PASTA SUSPENSA ; MATERIAL: CARTAO TRIPLEX ; GRAMATURA/ESPESSURA: 350 G/M² ; ACABAMENTO: MARMORIZADA E PLASTIFICADA ; COR: CASTANHO CLARO ; HASTE: METALICO ; PONTEIRA: METALICA ; LARGURA: 240 MM ; COM", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 134, "hanging file folders; hanging folder", 0, 10, 0, 0, 45],
  ["333903016_74", "50830-1", "REGUA PLASTICA 30 CM CRISTAL", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 17, "transparent ruler; ruler", 0, 1, 0, 0, 18],
  ["333903016_75", "10377-1", "REGUA TRANSPARENTE 50CM", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 7, "plastic ruler; ruler", 0, 1, 0, 0, 6],
  ["333903016_76", "10323-1", "REQUISIÇÃO DE MATERIAL PERMANENTE", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 198, "paper form pad; paper forms", 0, 3, 0, 0, 196],
  ["333903016_77", "1211-1", "SACO PLÁSTICO, TRANSPARENTE, CRISTAL, INCOLOR, EXTRA GROSSO, COM 4 FUROS, TAMANHO A4", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 318, "sheet protector; plastic sleeve", 0, 10, 0, 0, 402],
  ["333903016_78", "10430-1", "TERMO DE ENTREGA VOLUNTÁRIA DE ANIMAIS", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 12, "paper forms; paper form pad", 0, 3, 1, 0, 12],
  ["333903019_0", "10489-1", "FILME PVC TRANSPARENTE", "UNIDADE", "333903019", "MATERIAL DE ACONDICIONAMENTO E EMBALAGEM", "", 1, "plastic wrap; cling film", 0, 2, 0, 1, 7],
  ["333903019_1", "10487-1", "FITILHO DE NYLON", "ROLO", "333903019", "MATERIAL DE ACONDICIONAMENTO E EMBALAGEM", "", 0, "polypropylene twine; twine", 0, 1, 0, 0, 1],
  ["333903019_2", "154062-1", "LACRE MOD.009 CABO AÇO 1 MTR, AZUL, GRAVADO E NUMERADO PCTE 100 UND", "PACOTE", "333903019", "MATERIAL DE ACONDICIONAMENTO E EMBALAGEM", "", 271, "cable seal; security seal", 0, 1, 0, 0, 92],
  ["333903019_3", "10488-1", "PAPEL ALUMINIO", "UNIDADE", "333903019", "MATERIAL DE ACONDICIONAMENTO E EMBALAGEM", "", 57, "aluminium foil roll; aluminium foil", 0, 10, 0, 0, 52],
  ["333903021_0", "43278-1", "BANDEJA REDONDA INOX 40 CM", "UNIDADE", "333903021", "MATERIAL DE COPA E COZINHA", "", 13, "round stainless steel tray; serving tray", 0, 1, 1, 1, 13],
  ["333903021_1", "2558-1", "BANDEJA RETANGULAR; MATERIAL: AÇO INOX", "UNIDADE", "333903021", "MATERIAL DE COPA E COZINHA", "", 15, "stainless steel tray; serving tray", 0, 1, 1, 1, 16],
  ["333903021_2", "34507-1", "CANECAO ALUMINIO FORTE COM ALÇA MADEIRA CAPACIDADE 3,5 LITROS", "UNIDADE", "333903021", "MATERIAL DE COPA E COZINHA", "", 6, "aluminium saucepan; saucepan", 0, 1, 1, 0, 6],
  ["333903021_3", "45576-1", "COADOR DE CAFE ALGODÃO PEQUENO", "UNIDADE", "333903021", "MATERIAL DE COPA E COZINHA", "", 8, "cloth coffee filter; coffee filter", 0, 1, 0, 1, 12],
  ["333903021_4", "73862-1", "COPO DESCARTÁVEL DE 200 ML - 100 UNIDADES", "PACOTE", "333903021", "MATERIAL DE COPA E COZINHA", "", 1525, "disposable plastic cups; plastic cup", 0, 10, 0, 0, 1685],
  ["333903021_5", "275930-1", "COPO DESCARTAVEL 50ML - 100 UNIDADES", "PACOTE", "333903021", "MATERIAL DE COPA E COZINHA", "", 548, "small plastic cups; plastic cup", 0, 10, 0, 0, 576],
  ["333903021_6", "175090-1", "FILTRO REFIL PARA PURIFICADOR DE AGUA", "UNIDADE", "333903021", "MATERIAL DE COPA E COZINHA", "", 45, "water filter cartridge; water filter", 0, 2, 0, 0, 51],
  ["333903021_7", "250483-1", "FUNIL INOX COM ALÇA 13 CM", "UNIDADE", "333903021", "MATERIAL DE COPA E COZINHA", "", 0, "stainless steel funnel; funnel", 0, 1, 1, 0, 1],
  ["333903021_8", "6377-1", "JARRA; DE VIDRO; CAPACIDADE DE: 1,5 LITROS", "UNIDADE", "333903021", "MATERIAL DE COPA E COZINHA", "", 23, "glass pitcher; glass jug", 0, 1, 1, 0, 23],
  ["333903021_9", "75656-1", "LIXEIRA REDONDA SEM TAMPA 14 LITROS", "UNIDADE", "333903021", "MATERIAL DE COPA E COZINHA", "", 6, "plastic waste basket; waste basket", 0, 1, 0, 0, 9],
  ["333903021_10", "16369-2", "MEXEDOR PARA CAFÉ DE PLÁSTICO;PACOTE COM 500 UNIDADES", "PACOTE", "333903021", "MATERIAL DE COPA E COZINHA", "", 40, "coffee stirrer; stirrer", 0, 10, 0, 0, 42],
  ["333903021_11", "78103-1", "PANO DE PRATO", "UNIDADE", "333903021", "MATERIAL DE COPA E COZINHA", "", 60, "tea towel; dish towel", 0, 1, 0, 0, 90],
  ["333903021_12", "36590-1", "XÍCARA DE CAFÉ EM PORCELANA 75 ML COM PIRES", "UNIDADE", "333903021", "MATERIAL DE COPA E COZINHA", "", 2, "espresso cup and saucer; coffee cup", 0, 1, 1, 0, 36],
  ["333903021_13", "106220-1", "XICARA DE CHA COM PIRES - PORCELANA", "UNIDADE", "333903021", "MATERIAL DE COPA E COZINHA", "", 48, "white tea cup and saucer; teacup", 0, 1, 1, 0, 20],
  ["333903022_0", "246258-1", "ALCOOL ETILICO HIDRATADO 70% INPM, USO HOSPITALAR, FRASCO PLASTICO RESISTENTE, EMBALAGEM CONTENDO 1L", "FRASCO", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 5, "rubbing alcohol bottle; ethanol bottle", 0, 2, 0, 1, 8],
  ["333903022_1", "246259-1", "DISPENSER PARA ALCOOL GEL", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 2, "hand sanitizer dispenser; soap dispenser", 0, 1, 0, 0, 2],
  ["333903022_2", "15629-1", "ESPONJA DUPLA FACE", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 156, "kitchen sponge; sponge", 0, 6, 1, 1, 156],
  ["333903023_0", "221443-1", "CAMISA MANGA LONGA MASCULINA - TAMANHO GG", "UNIDADE", "333903023", "UNIFORMES, TECIDOS E AVIAMENTOS", "", 1, "men's dress shirt; dress shirt", 0, 1, 0, 1, 1],
  ["333903024_0", "68991-1", "DUCHA HIGIENICA", "UNIDADE", "333903024", "MATERIAL PARA MANUTENÇÃO DE BENS IMÓVEIS", "", 8, "bidet shower; bidet sprayer", 0, 1, 0, 1, 8],
  ["333903024_1", "244833-1", "KIT: REPARO COMPLETO PARA CAIXA ACOPLADA DE VASOS SANITARIOS", "UNIDADE", "333903024", "MATERIAL PARA MANUTENÇÃO DE BENS IMÓVEIS", "", 40, "toilet fill valve; toilet cistern", 0, 3, 0, 0, 40],
  ["333903024_2", "69702-1", "OBTURADOR COMPATIVEL COM CAIXA ACOPLADA ICASA.", "UNIDADE", "333903024", "MATERIAL PARA MANUTENÇÃO DE BENS IMÓVEIS", "", 118, "toilet flapper; toilet cistern", 0, 3, 0, 0, 122],
  ["333903024_3", "252317-1", "SIFAO SANFONADO UNIVERSAL EM PVC", "UNIDADE", "333903024", "MATERIAL PARA MANUTENÇÃO DE BENS IMÓVEIS", "", 30, "flexible sink trap; sink trap", 0, 1, 1, 0, 30],
  ["333903026_0", "231524-1", "CHUVEIRO ELETRICO TIPO DUCHA, 127V, 5500W, 3 TEMPERATURAS, COR BRANCA.", "UNIDADE", "333903026", "MATERIAL ELÉTRICO E ELETRÔNICO", "115610100 - MATERIAL DE CONSUMO (ALMOXARIFADO CENTRAL)", 20, "electric shower; shower head", 1, 1, 0, 1, 4],
  ["333903026_2", "251211-1", "CHUVEIRO ELETRICO 220V", "UNIDADE", "333903026", "MATERIAL ELÉTRICO E ELETRÔNICO", "", 29, "electric shower; shower head", 1, 1, 0, 1, 13],
  ["333903026_4", "132585-1", "LÂMPADA A-60 LED 12 W BIVOLT BRANCA FRIA", "UNIDADE", "333903026", "MATERIAL ELÉTRICO E ELETRÔNICO", "", 807, "LED light bulb; LED lamp", 0, 10, 0, 0, 1861],
  ["333903026_5", "132583-1", "LAMPADA TUBULAR T8; TIPO: LED; POTENCIA: 20W", "UNIDADE", "333903026", "MATERIAL ELÉTRICO E ELETRÔNICO", "", 246, "LED tube light; T8 LED tube", 0, 10, 0, 0, 1402],
  ["333903026_6", "152294-2", "LAMPADA TUBULAR LED, 10W, TENSAO BIVOLT, TEMPERATURA DE COR 6.400K,FLUXO LUMINISO 4.000LM, EQUIVALENTE A FLUORESCENTE DE 20W", "UNIDADE", "333903026", "MATERIAL ELÉTRICO E ELETRÔNICO", "", 956, "LED tube; LED tube light", 0, 10, 0, 0, 945],
  ["333903026_7", "11728-1", "PILHA ; TIPO: ALCALINA ; TAMANHO: PEQUENA (AA) 1,5 V - CARTELA C/02 UNIDADES", "CARTELA", "333903026", "MATERIAL ELÉTRICO E ELETRÔNICO", "", 8, "AA battery; alkaline battery", 0, 3, 0, 0, 15],
  ["333903026_8", "11728-1", "PILHA ; TIPO: ALCALINA ; TAMANHO: PEQUENA (AA) 1,5 V - CARTELA C/08 UNIDADES", "CARTELA", "333903026", "MATERIAL ELÉTRICO E ELETRÔNICO", "115610100 - MATERIAL DE CONSUMO (ALMOXARIFADO CENTRAL)", 6, "AA battery; alkaline battery", 0, 3, 0, 0, 100],
  ["333903026_9", "1200-1", "PILHA ALCALINA, TAMANHO PALITO (AAA), 1,5 VOLTS - CARTELA C/02 UNIDADES", "CARTELA", "333903026", "MATERIAL ELÉTRICO E ELETRÔNICO", "", 38, "AAA battery; alkaline battery", 0, 3, 0, 0, 48],
  ["333903026_10", "1200-1", "PILHA ALCALINA, TAMANHO PALITO (AAA), 1,5 VOLTS - CARTELA C/08 UNIDADES", "CARTELA", "333903026", "MATERIAL ELÉTRICO E ELETRÔNICO", "115610100 - MATERIAL DE CONSUMO (ALMOXARIFADO CENTRAL)", 14, "AAA battery; alkaline battery", 0, 3, 0, 0, 200],
  ["333903026_11", "1691-1", "PILHA RECARREGÁVEL AA DE 2.050 MAH A 2500 MAH, 1,2 VOLTS, GARANTIA 1000 RECARGAS, 02 UNIDADES", "CARTELA", "333903026", "MATERIAL ELÉTRICO E ELETRÔNICO", "", 47, "rechargeable AA batteries; NiMH battery", 0, 3, 0, 0, 110],
  ["333903026_12", "237967-1", "PLUG FEMEA; 10 AMPERES; 2 PINOS EM PLASTICO POLIAMIDA ANTI-CHAMA; PINO MACICO EM LIGA DE COBRE; FABRICADO DE ACORDO COM A NBR 14136 DA ABNT.", "UNIDADE", "333903026", "MATERIAL ELÉTRICO E ELETRÔNICO", "", 4, "NBR 14136 plug; electrical plug", 0, 1, 0, 1, 5],
  ["333903026_13", "152314-1", "PLUG MACHO DE 10A 2P+T.", "UNIDADE", "333903026", "MATERIAL ELÉTRICO E ELETRÔNICO", "", 38, "NBR 14136 plug; electrical plug", 0, 3, 0, 1, 40],
  ["333903026_15", "216441-1", "RESISTENCIA PARA CHUVEIRO -127V", "UNIDADE", "333903026", "MATERIAL ELÉTRICO E ELETRÔNICO", "", 44, "electric shower heating element; heating element", 0, 3, 0, 0, 40],
  ["333903026_16", "266034-1", "RESISTENCIA PARA CHUVEIRO CORONA 220V", "UNIDADE", "333903026", "MATERIAL ELÉTRICO E ELETRÔNICO", "", 39, "electric shower heating element; heating element", 0, 3, 0, 0, 39],
  ["333903028_0", "194601-1", "BONE AMERICANO EM BRIM AZUL ROYAL", "UNIDADE", "333903028", "MATERIAL DE PROTEÇÃO E SEGURANÇA", "", 1, "blue baseball cap; baseball cap", 0, 1, 0, 1, 1],
  ["333903028_1", "100770-2", "BOTA TATICA; MATERIAL DO CABEDAL: COURO BOVINO HIDROFUGADO; COR: PRETA; COMPRIMENTO DO CANO: 21 CM; TAMANHO: DO 37 AO 44; SOLADO: ANTIDERRAPANTE, MA", "PAR", "333903028", "MATERIAL DE PROTEÇÃO E SEGURANÇA", "", 5, "black combat boots; combat boots", 0, 2, 0, 0, 46],
  ["333903028_2", "266773-1", "CADEADO COMUM; MATERIAL CORPO: LATAO MACICO", "UNIDADE", "333903028", "MATERIAL DE PROTEÇÃO E SEGURANÇA", "", 1, "brass padlock; padlock", 0, 1, 0, 1, 4],
  ["333903028_3", "245494-1", "MASCARA (MODELO 3D) DE USO INDIVIDUAL, LAVAVEL COM TRIPLA CAMADA DE TECIDO, NA COR PRETA, COM ELASTICO PARA PRENDER NO ROSTO E LOGOMARCA DO ORGAO EM SILKSCREEN.", "UNIDADE", "333903028", "MATERIAL DE PROTEÇÃO E SEGURANÇA", "", 6, "black cloth face mask; cloth face mask", 0, 3, 0, 0, 12],
  ["333903028_4", "167269-1", "MASCARA TIPO RESPIRADOR PFF2, MASCARA N95", "UNIDADE", "333903028", "MATERIAL DE PROTEÇÃO E SEGURANÇA", "", 254, "N95 mask; N95 respirator", 0, 4, 0, 0, 259],
  ["333903028_5", "11743-1", "MASCARA-RESPIRADOR/PURIFICADOR DE AR SEMI FACIAL", "UNIDADE", "333903028", "MATERIAL DE PROTEÇÃO E SEGURANÇA", "", 65, "half face respirator; respirator mask", 0, 4, 0, 0, 79],
  ["333903028_6", "266774-1", "CADEADO TETRA; MATERIAL CORPO: LATAO MACICO; LARGURA: ENTRE 50 E 53 MM", "UNIDADE", "333903028", "MATERIAL DE PROTEÇÃO E SEGURANÇA", "", 1, "brass padlock; padlock", 0, 1, 0, 1, 1],
  ["333903028_7", "274332-1", "PROTETOR/BLOQUEADOR SOLAR; PROTECAO: RAIOS UVA/UVB; FATOR DE PROTECAO SOLAR 60; APRESENTACAO: LOCAO CREMOSA; VALIDADE: 12 MESES, ACONDICIONAMENTO: FRA", "UNIDADE", "333903028", "MATERIAL DE PROTEÇÃO E SEGURANÇA", "", 433, "sunscreen bottle; sunscreen", 0, 4, 0, 0, 458],
  ["333903048_0", "0289346-1", "TELEFONE SEM FIO - ALCANCE: 300 M; COM IDENTIFICADOR DE CHAMADAS", "UNIDADE", "333903048", "BENS MÓVEIS NÃO ATIVÁVEIS", "", 53, "cordless phone; cordless telephone", 1, 1, 0, 0, 35],
  ["333903048_1", "243067-1", "TERMOMETRO CLINICO INFRAVERMELHO SEM CONTATO", "UNIDADE", "333903048", "BENS MÓVEIS NÃO ATIVÁVEIS", "", 0, "infrared thermometer; forehead thermometer", 0, 1, 0, 0, 1],
  ["333903026_17", "132585-1W", "LÂMPADA A-60 LED 15 W BIVOLT BRANCA FRIA", "UNIDADE", "333903026", "MATERIAL ELÉTRICO E ELETRÔNICO", "", 986, "LÂMPADA A-60 LED 15 W BIVOLT BRANCA FRIA", 0, 10, 0, 0, 986],
  ["333903026_18", "132583-11", "LAMPADA TUBULAR T8; TIPO: LED; POTENCIA: 18W", "UNIDADE", "333903026", "MATERIAL ELÉTRICO E ELETRÔNICO", "", 1125, "LAMPADA TUBULAR T8; TIPO: LED; POTENCIA: 18W", 0, 10, 0, 0, 1125],
  ["333903026_19", "ALM-001", "RESISTÊNCIA PARA CHUVEIRO 127V /5500 - 3 TEMPERATURAS", "UNIDADE", "333903026", "MATERIAL ELÉTRICO E ELETRÔNICO", "", 36, "RESISTÊNCIA PARA CHUVEIRO 127V /5500 - 3 TEMPERATURAS", 0, 3, 0, 0, 36],
  ["333903016_79", "ALM-002", "GRAMPEADOR GP 104 - ATÉ 110 FLS.", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 2, "GRAMPEADOR GP 104 - ATÉ 110 FLS.", 0, 1, 0, 1, 2],
  ["333903007_2", "35208-2", "GRAMPO PARA GRAMPEADOR 9/14 - 5000 UNID.", "CAIXA", "333903007", "GÊNEROS DE ALIMENTAÇÃO", "", 1, "GRAMPO PARA GRAMPEADOR 9/14 - 5000 UNID.", 0, 1, 0, 1, 1],
  ["333903016_80", "11760-1", "GRAMPO P/ GRAMPEADOR TAMANHO 23/8 - 1000 UN.", "CAIXA", "333903016", "MATERIAL DE EXPEDIENTE", "", 2, "GRAMPO P/ GRAMPEADOR TAMANHO 23/8 - 1000 UN.", 0, 1, 0, 1, 2],
  ["333903016_81", "ALM-003", "COLA BRANCA LÍQUIDA ESCOLAR, NÃO TÓXICA", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 122, "COLA BRANCA LÍQUIDA ESCOLAR, NÃO TÓXICA", 0, 10, 0, 0, 122],
  ["333903016_82", "76245-2", "CADERNO ESCOLAR; MODELO: 1/4; FECHAMENTO: BROCHURA HORIZONTAL; CAPA: DURA; TAMANHO: ALTURA 140 MM, LARGURA 200 MM; ACABAMENTO DA CAPA: LISO ; DIVISAO", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 114, "CADERNO ESCOLAR; MODELO: 1/4; FECHAMENTO: BROCHURA HORIZONTAL; CAPA: DURA; TAMANHO: ALTURA 140 MM, LARGURA 200 MM; ACABAMENTO DA CAPA: LISO ; DIVISAO", 0, 10, 0, 0, 114],
  ["333903016_83", "425256-1", "PRANCHETA PORTÁTIL, MATERIAL:EUCATEX, COMPRIMENTO:360 MM, LARGURA:240 MM, ESPESSURA:3 MM, CARACTERÍSTICAS ADICIO", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 23, "PRANCHETA PORTÁTIL, MATERIAL:EUCATEX, COMPRIMENTO:360 MM, LARGURA:240 MM, ESPESSURA:3 MM, CARACTERÍSTICAS ADICIO", 0, 1, 0, 0, 23],
  ["333903016_84", "ALM-004", "LIVRO ATAS  SEM MARGEM  200 FOLHAS - PRETO", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 2, "LIVRO ATAS  SEM MARGEM  200 FOLHAS - PRETO", 0, 3, 0, 0, 2],
  ["333903016_85", "ALM-005", "ÍNDICE TELEFÔNICO - 50 FLS", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 3, "ÍNDICE TELEFÔNICO - 50 FLS", 0, 3, 0, 0, 3],
  ["333903016_86", "ALM-006", "ALMOFADA PARA CARIMBO - COR AZUL", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 1, "ALMOFADA PARA CARIMBO - COR AZUL", 0, 1, 0, 1, 1],
  ["333903016_87", "ALM-007", "MOLHA DEDOS", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "MOLHA DEDOS", 0, 3, 0, 0, 0],
  ["333903016_88", "337770-1", "PORTA-LÁPIS/CLIPE/LEMBRETE, MATERIAL:ACRÍLICO, COR:INCOLOR, COMPRIMENTO:230 MM, LARGURA:80 MM", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "PORTA-LÁPIS/CLIPE/LEMBRETE, MATERIAL:ACRÍLICO, COR:INCOLOR, COMPRIMENTO:230 MM, LARGURA:80 MM", 0, 10, 0, 0, 0],
  ["333903016_89", "ALM-008", "BLOCO AUTO ADESIVO - 3M - 76MM X 102MM", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "BLOCO AUTO ADESIVO - 3M - 76MM X 102MM", 0, 10, 0, 0, 0],
  ["333903016_90", "ALM-009", "BLOCO DE ANOTAÇÕES - 4 BLOCOS", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "BLOCO DE ANOTAÇÕES - 4 BLOCOS", 0, 10, 0, 0, 0],
  ["333903028_8", "ALM-010", "CAPACETE DE SEGURANÇA ULTRA  MASTER BRANCO COM CARNEIRA", "UNIDADE", "333903028", "MATERIAL DE PROTEÇÃO E SEGURANÇA", "", 7, "CAPACETE DE SEGURANÇA ULTRA  MASTER BRANCO COM CARNEIRA", 0, 2, 0, 0, 7],
  ["333903016_91", "407141-1", "FITA ADESIVA, MATERIAL:PLÁSTICO, LARGURA:48 MM, COMPRIMENTO:50 M, COR:INCOLOR", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 15, "FITA ADESIVA, MATERIAL:PLÁSTICO, LARGURA:48 MM, COMPRIMENTO:50 M, COR:INCOLOR", 0, 10, 0, 0, 15],
  ["333903016_92", "424510-1", "FITA ADESIVA, MATERIAL:POLIPROPILENO, LARGURA:45 MM, COMPRIMENTO:45 M, COR:MARROM", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 138, "FITA ADESIVA, MATERIAL:POLIPROPILENO, LARGURA:45 MM, COMPRIMENTO:45 M, COR:MARROM", 0, 10, 0, 0, 138],
  ["333903016_93", "459366-1", "ENVELOPE, MATERIAL:OFFSET, MODELO:SACO PARA CD, TAMANHO (C X L):126 X 126 MM, COR:BRANCO, GRAMATURA:90 G/M2, CAIXA C/ 250 UNIDADES", "CAIXA", "333903016", "MATERIAL DE EXPEDIENTE", "", 1989, "ENVELOPE, MATERIAL:OFFSET, MODELO:SACO PARA CD, TAMANHO (C X L):126 X 126 MM, COR:BRANCO, GRAMATURA:90 G/M2, CAIXA C/ 250 UNIDADES", 0, 10, 0, 0, 1989],
  ["333903016_94", "392220-1", "REFIL TINTA, MATERIAL:TINTA, COR:AZUL, CAPACIDADE:5,50 ML, APLICAÇÃO:PINCEL QUADRO BRANCO", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 53, "REFIL TINTA, MATERIAL:TINTA, COR:AZUL, CAPACIDADE:5,50 ML, APLICAÇÃO:PINCEL QUADRO BRANCO", 0, 10, 0, 0, 53],
  ["333903016_95", "31244-1", "CAPA DE PROCESSO SIMPLES AMARELA", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 49, "CAPA DE PROCESSO SIMPLES AMARELA", 0, 3, 0, 0, 49],
  ["333903016_96", "ALM-011", "BOBINA PARA MÁQUINA DE CALCLA TAMANHO", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 99, "BOBINA PARA MÁQUINA DE CALCLA TAMANHO", 0, 3, 0, 0, 99]
];

/* Catálogo GOV ES (BrSupply) – 118 materiais com código interno CAT-001 a CAT-118 (o código vira AV-… em padronizarCodigosAV).
   Colunas: id, código interno, descrição, unidade, natureza, nome da natureza, conta, quantidade, termo de busca, imagem (imagens.js),
   limite por pedido, estoque mínimo, oculto (1 = não visível), indisponível (1 = ligado pelo gestor). */
const CATALOGO_ADICIONAL = [
  ["CAT_001", "CAT-001", "SACO PARA LIXO ALTA RESIST UP BAG ABNT PRETO 30L 50UN", "PACOTE 50 UNIDADES", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Saco para Lixo Alta Resist Up Bag ABNT Preto 30L 50UN", "cat:img001", 0, 10, 1, 0],
  ["CAT_002", "CAT-002", "SACO PARA LIXO ALTA RESIST UP BAG ABNT PRETO 50L 50UN", "PACOTE 50 UNIDADES", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Saco para Lixo Alta Resist Up Bag ABNT Preto 50L 50UN", "cat:img002", 0, 10, 1, 0],
  ["CAT_003", "CAT-003", "GUARDANAPO FOLHA SIMPLES KITCHEN 22,7X22,8CM 50UN", "PACOTE 50 UNIDADES", "333903021", "MATERIAL DE COPA E COZINHA", "", 0, "Guardanapo Folha Simples Kitchen 22,7x22,8cm 50UN", "cat:img005", 0, 10, 1, 0],
  ["CAT_004", "CAT-004", "SACO PARA LIXO FORTE UP BAG PRETO 110L 50UN", "PACOTE 50 UNIDADES", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Saco para Lixo Forte Up Bag Preto 110L 50UN", "cat:img006", 0, 10, 1, 0],
  ["CAT_005", "CAT-005", "JARRA GRADUADA SANREMO TRANSPARENTE 1L", "UNIDADE", "333903021", "MATERIAL DE COPA E COZINHA", "", 0, "Jarra Graduada Sanremo Transparente 1L", "cat:img007", 0, 1, 1, 0],
  ["CAT_006", "CAT-006", "GARRAFA TÉRMICA THERM/WELLPRO INQUEBRÁVEL INOX 1,9L", "UNIDADE", "333903021", "MATERIAL DE COPA E COZINHA", "", 0, "Garrafa Térmica Therm/WellPro Inquebrável Inox 1,9L", "cat:img008", 0, 1, 1, 0],
  ["CAT_007", "CAT-007", "PAPEL TOALHA KITCHEN MULTIUSO 2UN", "PACOTE 2 UNIDADES", "333903021", "MATERIAL DE COPA E COZINHA", "", 0, "Papel Toalha Kitchen Multiuso 2UN", "cat:img009", 0, 10, 1, 0],
  ["CAT_008", "CAT-008", "COPO CAIRO LONG DRINK 350ML LUVA C/6UN", "CAIXA 6 UNIDADES", "333903021", "MATERIAL DE COPA E COZINHA", "", 0, "Copo Cairo Long Drink 350ml Luva c/6UN", "cat:img010", 0, 1, 1, 0],
  ["CAT_009", "CAT-009", "XÍCARA DE CAPPUCCINO 200ML COM PIRES 16CM BRANCO CX 12UN", "CAIXA 12 UNIDADES", "333903021", "MATERIAL DE COPA E COZINHA", "", 0, "Xícara de Cappuccino 200ml com Pires 16cm Branco CX 12UN", "cat:img011", 0, 1, 1, 0],
  ["CAT_010", "CAT-010", "XÍCARA DE CAFÉ ESPRESSO 80ML COM PIRES BRANCO CX 12UN", "CAIXA 12 UNIDADES", "333903021", "MATERIAL DE COPA E COZINHA", "", 0, "Xícara de Café Espresso 80ml com Pires Branco CX 12UN", "cat:img012", 0, 1, 1, 0],
  ["CAT_011", "CAT-011", "GARRAFA TÉRMICA RUBI PRETA 1L", "UNIDADE", "333903021", "MATERIAL DE COPA E COZINHA", "", 0, "Garrafa Térmica Rubi Preta 1L", "cat:img013", 0, 1, 1, 0],
  ["CAT_012", "CAT-012", "SACO PARA LIXO ALTA RESISTENCIA UP BAG PRETO 60L 100UN", "PACOTE 100 UNIDADES", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Saco para Lixo Alta Resistencia Up Bag Preto 60L 100UN", "cat:img014", 0, 10, 1, 0],
  ["CAT_013", "CAT-013", "LUVA LÁTEX MEDIX DESCARTÁVEL COM PÓ GG CX 100UN", "CAIXA 100 UNIDADES", "333903028", "MATERIAL DE PROTEÇÃO E SEGURANÇA", "", 0, "Luva Látex Medix Descartável com Pó GG CX 100UN", "cat:img015", 0, 2, 1, 0],
  ["CAT_014", "CAT-014", "LUVA LÁTEX MEDIX DESCARTÁVEL COM PÓ M CX 100UN", "CAIXA 100 UNIDADES", "333903028", "MATERIAL DE PROTEÇÃO E SEGURANÇA", "", 0, "Luva Látex Medix Descartável com Pó M CX 100UN", "cat:img016", 0, 2, 1, 0],
  ["CAT_015", "CAT-015", "LUVA LÁTEX MEDIX DESCARTÁVEL COM PÓ G CX 100UN", "CAIXA 100 UNIDADES", "333903028", "MATERIAL DE PROTEÇÃO E SEGURANÇA", "", 0, "Luva Látex Medix Descartável com Pó G CX 100UN", "cat:img017", 0, 2, 1, 0],
  ["CAT_016", "CAT-016", "LUVA LÁTEX MEDIX DESCARTÁVEL COM PÓ P CX 100UN", "CAIXA 100 UNIDADES", "333903028", "MATERIAL DE PROTEÇÃO E SEGURANÇA", "", 0, "Luva Látex Medix Descartável com Pó P CX 100UN", "cat:img018", 0, 2, 1, 0],
  ["CAT_017", "CAT-017", "FITA CORRETIVA BRANCA CFT1002 5MM X 6M", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Fita Corretiva Branca CFT1002 5mm x 6M", "cat:img019", 0, 10, 1, 0],
  ["CAT_018", "CAT-018", "CADERNO ESPIRAL CAPA DURA GO OFFICE 200X275MM 96FLS", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Caderno Espiral Capa Dura Go Office 200x275mm 96fls", "cat:img020", 0, 10, 1, 0],
  ["CAT_019", "CAT-019", "CANETA MARCA TEXTO GO OFFICE AMARELA", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Caneta Marca Texto Go Office Amarela", "cat:img022", 0, 10, 1, 0],
  ["CAT_020", "CAT-020", "CANETA MARCA TEXTO GO OFFICE VERDE", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Caneta Marca Texto Go Office Verde", "cat:img023", 0, 10, 1, 0],
  ["CAT_021", "CAT-021", "CANETA MARCA TEXTO GO OFFICE ROSA", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Caneta Marca Texto Go Office Rosa", "cat:img024", 0, 10, 1, 0],
  ["CAT_022", "CAT-022", "MARCADOR PARA QUADRO BRANCO GO OFFICE AZUL RECARREGÁVEL", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Marcador para Quadro Branco Go Office Azul Recarregável", "cat:img026", 0, 10, 1, 0],
  ["CAT_023", "CAT-023", "MARCADOR PARA QUADRO BRANCO GO OFFICE PRETO RECARREGÁVEL", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Marcador para Quadro Branco Go Office Preto Recarregável", "cat:img027", 0, 10, 1, 0],
  ["CAT_024", "CAT-024", "MARCADOR PARA QUADRO BRANCO GO OFFICE VERMELHO RECARREGÁVEL", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Marcador para Quadro Branco Go Office Vermelho Recarregável", "cat:img028", 0, 10, 1, 0],
  ["CAT_025", "CAT-025", "MARCADOR PARA QUADRO BRANCO GO OFFICE VERDE RECARREGÁVEL", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Marcador para Quadro Branco Go Office Verde Recarregável", "cat:img029", 0, 10, 1, 0],
  ["CAT_026", "CAT-026", "GRAMPO GO OFFICE 26/6 GALVANIZADO CX 5.000UN", "CAIXA", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Grampo Go Office 26/6 Galvanizado CX 5.000UN", "cat:img032", 0, 3, 1, 0],
  ["CAT_027", "CAT-027", "PERCEVEJOS LATONADOS GO OFFICE 10MM CX 100UN", "CAIXA 100 UNIDADES", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Percevejos Latonados Go Office 10mm CX 100UN", "cat:img033", 0, 2, 1, 0],
  ["CAT_028", "CAT-028", "PRENDEDOR DE PAPEL GO OFFICE PRETO 25MM CX 12UN", "CAIXA 12 UNIDADES", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Prendedor de Papel Go Office Preto 25mm CX 12UN", "cat:img034", 0, 3, 1, 0],
  ["CAT_029", "CAT-029", "PRENDEDOR DE PAPEL GO OFFICE PRETO 51MM CX 12UN", "CAIXA 12 UNIDADES", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Prendedor de Papel Go Office Preto 51mm CX 12UN", "cat:img035", 0, 3, 1, 0],
  ["CAT_030", "CAT-030", "FITA CREPE SOOPER (GO OFFICE) 18MMX50M PCT 6UN", "PACOTE 6 UNIDADES", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Fita Crepe Sooper (Go Office) 18mmx50m PCT 6UN", "cat:img036", 0, 3, 1, 0],
  ["CAT_031", "CAT-031", "CADERNO 1/4 COSTURADO CAPA DURA CREDEAL AZUL 140X202MM 96FLS", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Caderno 1/4 Costurado Capa Dura Credeal Azul 140X202mm 96fls", "cat:img038", 0, 10, 1, 0],
  ["CAT_032", "CAT-032", "TESOURA GO OFFICE 21CM USO GERAL", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Tesoura Go Office 21cm Uso Geral", "cat:img040", 0, 1, 0, 0],
  ["CAT_033", "CAT-033", "BORRACHA BRANCA COM CINTA PLÁSTICA GO OFFICE", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Borracha Branca com Cinta Plástica Go Office", "cat:img042", 0, 10, 1, 0],
  ["CAT_034", "CAT-034", "COLA LÍQUIDA BRANCA 90G GO OFFICE", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Cola Líquida Branca 90g Go Office", "cat:img043", 0, 10, 1, 0],
  ["CAT_035", "CAT-035", "BLOCO ADESIVO GO OFFICE 38X50MM AMARELO 4UN", "PACOTE 4 UNIDADES", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Bloco Adesivo Go Office 38x50mm Amarelo 4UN", "cat:img048", 0, 3, 1, 0],
  ["CAT_036", "CAT-036", "BLOCO ADESIVO GO OFFICE 38X50MM NEON 4UN", "PACOTE 4 UNIDADES", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Bloco Adesivo Go Office 38x50mm Neon 4UN", "cat:img049", 0, 3, 1, 0],
  ["CAT_037", "CAT-037", "FITA ADESIVA SOOPER (GO OFFICE) TRANSPARENTE 12MMX50M 6UN", "PACOTE 6 UNIDADES", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Fita Adesiva Sooper (Go Office) Transparente 12mmx50m 6UN", "cat:img051", 0, 3, 1, 0],
  ["CAT_038", "CAT-038", "FITA ADESIVA SOOPER/GO OFFICE TRANSPARENTE 48MMX50M 4UN", "PACOTE 4 UNIDADES", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Fita Adesiva Sooper/Go Office Transparente 48mmx50m 4UN", "cat:img052", 0, 3, 1, 0],
  ["CAT_039", "CAT-039", "CLIPS GALVANIZADO GO OFFICE 2/0 FIO 1,00MM TRAD. CX 100UN", "CAIXA 100 UNIDADES", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Clips Galvanizado Go Office 2/0 Fio 1,00mm Trad. CX 100UN", "cat:img053", 0, 2, 1, 0],
  ["CAT_040", "CAT-040", "ESTILETE PLÁSTICO GO OFFICE 18MM LÂMINA LARGA", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Estilete Plástico Go Office 18mm Lâmina Larga", "cat:img054", 0, 1, 1, 0],
  ["CAT_041", "CAT-041", "BLOCO ADESIVO GO OFFICE 75X100MM AMARELO", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Bloco Adesivo Go Office 75x100mm Amarelo", "cat:img055", 0, 10, 1, 0],
  ["CAT_042", "CAT-042", "GRAMPEADOR METÁLICO GO OFFICE MÉDIO", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Grampeador Metálico Go Office Médio", "cat:img056", 0, 1, 1, 0],
  ["CAT_043", "CAT-043", "CALCULADORA DE MESA GO OFFICE 12 DÍGITOS", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Calculadora de Mesa Go Office 12 dígitos", "cat:img057", 0, 1, 1, 0],
  ["CAT_044", "CAT-044", "CLIPS GALVANIZADO GO OFFICE 4/0 FIO 1,00MM LEVE CX 50UN", "CAIXA 50 UNIDADES", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Clips Galvanizado Go Office 4/0 Fio 1,00mm Leve CX 50UN", "cat:img058", 0, 3, 1, 0],
  ["CAT_045", "CAT-045", "ARQUIVO MORTO GO OFFICE 392X185X300MM BRANCO 10UN", "PACOTE 10 UNIDADES", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Arquivo Morto Go Office 392x185x300mm Branco 10UN", "cat:img059", 0, 3, 1, 0],
  ["CAT_046", "CAT-046", "QUADRO BRANCO GO OFFICE SUPERFÍCIE U.V 120X90CM ALUMÍNIO", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Quadro Branco Go Office Superfície U.V 120x90cm Alumínio", "cat:img060", 0, 1, 1, 0],
  ["CAT_047", "CAT-047", "QUADRO BRANCO GO OFFICE SUPERFÍCIE U.V 90X60CM ALUMÍNIO", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Quadro Branco Go Office Superfície U.V 90x60cm Alumínio", "cat:img061", 0, 1, 1, 0],
  ["CAT_048", "CAT-048", "ARQUIVO MORTO GO OFFICE 360X130X250MM BRANCO 10UN", "PACOTE 10 UNIDADES", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Arquivo Morto Go Office 360x130x250mm Branco 10UN", "cat:img063", 0, 3, 1, 0],
  ["CAT_049", "CAT-049", "PASTA ABA E ELÁSTICO GO OFFICE OFÍCIO 20MM CRISTAL", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Pasta Aba e Elástico Go Office Ofício 20mm Cristal", "cat:img064", 0, 10, 1, 0],
  ["CAT_050", "CAT-050", "PASTA ABA E ELÁSTICO GO OFFICE OFÍCIO SEM LOMBO CRISTAL", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Pasta Aba e Elástico Go Office Ofício sem Lombo Cristal", "cat:img065", 0, 10, 1, 0],
  ["CAT_051", "CAT-051", "PASTA AZ CHIES LE OFÍCIO CLASSIC PRETA REF 1062 C/1UN", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Pasta AZ Chies LE Ofício Classic Preta Ref 1062 c/1UN", "cat:img068", 0, 10, 1, 0],
  ["CAT_052", "CAT-052", "PORTA CANETA TRIPLO CRISTAL", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Porta Caneta Triplo Cristal", "cat:img069", 0, 10, 1, 0],
  ["CAT_053", "CAT-053", "CLIPS GALVANIZADO GO OFFICE 4/0 FIO 1,10MM CX 50UN", "CAIXA 50 UNIDADES", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Clips Galvanizado Go Office 4/0 Fio 1,10mm CX 50UN", "cat:img070", 0, 3, 1, 0],
  ["CAT_054", "CAT-054", "CANETA ESFEROGRÁFICA COMPACTOR ECONOMIC 1.0MM AZUL", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 30, "Caneta Esferográfica Compactor Economic 1.0mm Azul", "cat:img071", 0, 10, 0, 0],
  ["CAT_055", "CAT-055", "CANETA ESFEROGRÁFICA COMPACTOR ECONOMIC 1.0MM PRETA", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 20, "Caneta Esferográfica Compactor Economic 1.0mm Preta", "cat:img072", 0, 10, 0, 0],
  ["CAT_056", "CAT-056", "CANETA ESFEROGRÁFICA COMPACTOR ECONOMIC 1.0MM VERMELHA", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 20, "Caneta Esferográfica Compactor Economic 1.0mm Vermelha", "cat:img073", 0, 10, 0, 0],
  ["CAT_057", "CAT-057", "PASTA CATÁLOGO OFÍCIO ACP PRETA 0,06M COM VISOR 100 ENV.", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Pasta Catálogo Ofício ACP Preta 0,06m com Visor 100 Env.", "cat:img075", 0, 10, 1, 0],
  ["CAT_058", "CAT-058", "ELÁSTICO DE BORRACHA PREMIER NO 18 PCT 120UN", "PACOTE 120 UNIDADES", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Elástico de Borracha Premier No 18 PCT 120UN", "cat:img077", 0, 10, 1, 0],
  ["CAT_059", "CAT-059", "LIVRO ATA SD ANIMATIVA 196X295MM 100FLS", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Livro Ata SD Animativa 196x295mm 100fls", "cat:img079", 0, 3, 1, 0],
  ["CAT_060", "CAT-060", "PERFURADOR GO OFFICE GO5867 30FLS", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Perfurador Go Office GO5867 30fls", "cat:img080", 0, 1, 1, 0],
  ["CAT_061", "CAT-061", "BLOCO ADESIVO GO OFFICE 75X100MM LARANJA FLUOR", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Bloco Adesivo Go Office 75x100mm Laranja Fluor", "cat:img081", 0, 10, 1, 0],
  ["CAT_062", "CAT-062", "BLOCO ADESIVO GO OFFICE 75X100MM ROSA PASTEL", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Bloco Adesivo Go Office 75x100mm Rosa Pastel", "cat:img082", 0, 10, 1, 0],
  ["CAT_063", "CAT-063", "BLOCO ADESIVO GO OFFICE 75X100MM AZUL PASTEL", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Bloco Adesivo Go Office 75x100mm Azul Pastel", "cat:img083", 0, 10, 1, 0],
  ["CAT_064", "CAT-064", "PASTA AZ CHIES LE OFÍCIO LINHA ECONOMIC", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Pasta AZ Chies LE Ofício Linha Economic", "cat:img088", 0, 10, 1, 0],
  ["CAT_065", "CAT-065", "PAPEL VERGÊ OFF PAPER A4 180G BRANCO PCT 50FLS", "PACOTE 50 FOLHAS", "333903016", "MATERIAL DE EXPEDIENTE", "", 0, "Papel Vergê Off Paper A4 180g Branco PCT 50fls", "cat:img090", 0, 3, 1, 0],
  ["CAT_066", "CAT-066", "BATERIA ALCALINA GO TECH 9V 6LR61", "UNIDADE", "333903026", "MATERIAL ELÉTRICO E ELETRÔNICO", "", 0, "Bateria Alcalina Go Tech 9V 6LR61", "cat:img091", 0, 10, 1, 0],
  ["CAT_067", "CAT-067", "BATERIA DE LÍTIO GO TECH CR2032 3V MOEDA 5UN", "PACOTE", "333903026", "MATERIAL ELÉTRICO E ELETRÔNICO", "", 0, "Bateria de Lítio Go Tech CR2032 3V Moeda 5UN", "cat:img094", 0, 3, 1, 0],
  ["CAT_068", "CAT-068", "CARREGADOR DE PILHAS AA/AAA/9V FLEX FX-C16-4P BIVOLT C/4PAA", "UNIDADE", "333903026", "MATERIAL ELÉTRICO E ELETRÔNICO", "", 0, "Carregador de Pilhas AA/AAA/9V Flex FX-C16-4P Bivolt C/4PAA", "cat:img095", 0, 10, 1, 0],
  ["CAT_069", "CAT-069", "PILHA RECARREGÁVEL AA 2900MAH FLEX FX-AA29B2 2UN", "PACOTE 2 UNIDADES", "333903026", "MATERIAL ELÉTRICO E ELETRÔNICO", "", 0, "Pilha Recarregável AA 2900Mah Flex FX-AA29B2 2UN", "cat:img096", 0, 3, 1, 0],
  ["CAT_070", "CAT-070", "CAFÉ EM PÓ 500G", "UNIDADE", "333903007", "GÊNEROS DE ALIMENTAÇÃO", "", 406, "Café em Pó Pacaembu Superior Vácuo 500g", "cat:img098", 0, 10, 0, 0],
  ["CAT_071", "CAT-071", "FIBRA PERFECT PRO LIMPEZA PESADA VERDE PCT 10UN", "PACOTE 10 UNIDADES", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Fibra Perfect Pro Limpeza Pesada Verde PCT 10UN", "cat:img100", 0, 3, 1, 0],
  ["CAT_072", "CAT-072", "LIXEIRA PLÁSTICA BRANCA COM PEDAL WITE 15 LITROS", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Lixeira Plástica Branca com pedal Wite 15 litros", "cat:img101", 0, 1, 1, 0],
  ["CAT_073", "CAT-073", "ESPANADOR DE PÓ SINTÉTICO BETTANIN", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Espanador de Pó Sintético Bettanin", "cat:img102", 0, 3, 1, 0],
  ["CAT_074", "CAT-074", "BALDE PLÁSTICO SHANGRILA PRETO 15L", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Balde Plástico Shangrila Preto 15L", "cat:img103", 0, 1, 1, 0],
  ["CAT_075", "CAT-075", "BARBANTE DE ALGODÃO CRU N°6", "UNIDADE", "333903019", "MATERIAL DE ACONDICIONAMENTO E EMBALAGEM", "", 0, "Barbante de Algodão Cru N°6", "cat:img104", 0, 3, 1, 0],
  ["CAT_076", "CAT-076", "PÁ DE LIXO COM CABO 80CM SANCHES", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Pá de Lixo com Cabo 80cm Sanches", "cat:img105", 0, 1, 1, 0],
  ["CAT_077", "CAT-077", "RODO ALUMÍNIO SANCHES 100CM COM CABO 1,30M", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Rodo Alumínio Sanches 100cm com Cabo 1,30m", "cat:img106", 0, 1, 1, 0],
  ["CAT_078", "CAT-078", "FLANELA EVERCLEAN (PROFI) 0,28X0,38M BRANCA PCT 6UN", "PACOTE 6 UNIDADES", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Flanela Everclean (Profi) 0,28x0,38m Branca PCT 6UN", "cat:img107", 0, 6, 1, 0],
  ["CAT_079", "CAT-079", "DISCO POLIDOR BETTANIN AMARELO 410MM", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Disco Polidor Bettanin Amarelo 410mm", "cat:img108", 0, 3, 1, 0],
  ["CAT_080", "CAT-080", "DISCO POLIDOR BETTANIN AMARELO 510MM", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Disco Polidor Bettanin Amarelo 510mm", "cat:img109", 0, 3, 1, 0],
  ["CAT_081", "CAT-081", "ESCOVA USO GERAL BETTANIN", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Escova Uso Geral Bettanin", "cat:img110", 0, 3, 1, 0],
  ["CAT_082", "CAT-082", "LIXEIRA PLÁSTICA PRETO 15L", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Lixeira Plástica Preto 15L", "cat:img111", 0, 1, 1, 0],
  ["CAT_083", "CAT-083", "ESCOVA SANTA MARIA OVAL", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Escova Santa Maria Oval", "cat:img112", 0, 3, 1, 0],
  ["CAT_084", "CAT-084", "ESCOVA SANTA MARIA VASO SANITÁRIO COM SUPORTE", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Escova Santa Maria Vaso Sanitário com Suporte", "cat:img113", 0, 1, 1, 0],
  ["CAT_085", "CAT-085", "DESENTUPIDOR DE PIA SANTA MARIA", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Desentupidor de Pia Santa Maria", "cat:img114", 0, 1, 1, 0],
  ["CAT_086", "CAT-086", "DESENTUPIDOR DE VASO SANITÁRIO SANTA MARIA", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Desentupidor de Vaso Sanitário Santa Maria", "cat:img115", 0, 1, 1, 0],
  ["CAT_087", "CAT-087", "RODO PLÁSTICO SANTA MARIA 0,40M SEM CABO", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Rodo Plástico Santa Maria 0,40m sem Cabo", "cat:img116", 0, 1, 1, 0],
  ["CAT_088", "CAT-088", "RODO PLÁSTICO SANTA MARIA 0,60M SEM CABO", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Rodo Plástico Santa Maria 0,60m sem Cabo", "cat:img117", 0, 1, 1, 0],
  ["CAT_089", "CAT-089", "LÃ DE AÇO ASSOLAN PCT 8UN", "PACOTE 8 UNIDADES", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Lã de Aço Assolan PCT 8UN", "cat:img119", 0, 3, 1, 0],
  ["CAT_090", "CAT-090", "RODO LIMPA VIDROS PROFI 39 CM", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Rodo Limpa Vidros Profi 39 cm", "cat:img120", 0, 1, 1, 0],
  ["CAT_091", "CAT-091", "FITA ISOLANTE SCOTCH 3M 19MM X 10M PRETA", "UNIDADE", "333903026", "MATERIAL ELÉTRICO E ELETRÔNICO", "", 0, "Fita Isolante Scotch 3M 19mm x 10m Preta", "cat:img121", 0, 10, 1, 0],
  ["CAT_092", "CAT-092", "PANO DE CHÃO EVERCLEAN (PROFI) BR 140G 0,50X0,70M PCT 3UN", "PACOTE 3 UNIDADES", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Pano de Chão Everclean (Profi) BR 140g 0,50x0,70m PCT 3UN", "cat:img122", 0, 6, 1, 0],
  ["CAT_093", "CAT-093", "PAPEL TOALHA INTERF SOFTPAPER BASIC FS 24G CX 2.000UN", "CAIXA 2.000 UNIDADES", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Papel Toalha Interf Softpaper Basic FS 24g CX 2.000UN", "cat:img123", 0, 10, 1, 0],
  ["CAT_094", "CAT-094", "PAPEL HIGIÊNICO ROLO 250M SOFTPAPER VIP FD 28G CX 8UN", "CAIXA 8 UNIDADES", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Papel Higiênico Rolo 250m Softpaper Vip FD 28g CX 8UN", "cat:img124", 0, 10, 1, 0],
  ["CAT_095", "CAT-095", "DISPENSER SOFTPAPER TOALHA BOBINA ALAVANCA", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Dispenser Softpaper Toalha Bobina Alavanca", "cat:img125", 0, 1, 1, 0],
  ["CAT_096", "CAT-096", "DISPENSER SABONETE LÍQUIDO 800ML", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Dispenser Sabonete Líquido 800ml", "cat:img126", 0, 1, 1, 0],
  ["CAT_097", "CAT-097", "PAPEL TOALHA BOBINA 200M SOFTPAPER VIP FS 30G FD 6UN", "FARDO 6 UNIDADES", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Papel Toalha Bobina 200m Softpaper Vip FS 30g FD 6UN", "cat:img127", 0, 10, 1, 0],
  ["CAT_098", "CAT-098", "PAPEL HIGIÊNICO ELITE FOLHA DUPLA FD 4UN", "FARDO 4 UNIDADES", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Papel Higiênico Elite Folha Dupla FD 4UN", "cat:img128", 0, 10, 1, 0],
  ["CAT_099", "CAT-099", "SABÃO EM PÓ TIXAN YPÊ PRIMAVERA 4KG", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Sabão em Pó Tixan Ypê Primavera 4Kg", "cat:img129", 0, 6, 1, 0],
  ["CAT_100", "CAT-100", "SABÃO EM PÓ YPÊ PRIMAVERA 800G", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Sabão em Pó Ypê Primavera 800g", "cat:img130", 0, 6, 1, 0],
  ["CAT_101", "CAT-101", "DETERGENTE LAVA LOUÇAS ESFRELUX NEUTRO 500ML", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Detergente Lava Louças Esfrelux Neutro 500ml", "cat:img131", 0, 6, 1, 0],
  ["CAT_102", "CAT-102", "ÁLCOOL ISOPROPÍLICO 99,8% IMPLASTEC 1L", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Álcool Isopropílico 99,8% Implastec 1L", "cat:img132", 0, 6, 1, 0],
  ["CAT_103", "CAT-103", "SABONETE LIQUIDO AUDAX KLYNE ERVA DOCE VERDE 5L", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Sabonete Liquido Audax Klyne Erva Doce Verde 5L", "cat:img133", 0, 6, 1, 0],
  ["CAT_104", "CAT-104", "SABÃO EM BARRA YPÊ CÔCO 160G", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Sabão em Barra Ypê Côco 160g", "cat:img134", 0, 6, 1, 0],
  ["CAT_105", "CAT-105", "SABÃO EM BARRA YPÊ NEUTRO 160G", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Sabão em Barra Ypê Neutro 160g", "cat:img135", 0, 6, 1, 0],
  ["CAT_106", "CAT-106", "LIMPA VIDROS FACILITA 500ML", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Limpa Vidros Facilita 500ml", "cat:img136", 0, 6, 1, 0],
  ["CAT_107", "CAT-107", "LIMPADOR MULTIUSO AUDAX FACILITA TRADICIONAL 500ML", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Limpador Multiuso Audax Facilita Tradicional 500ml", "cat:img137", 0, 6, 1, 0],
  ["CAT_108", "CAT-108", "LUSTRA MÓVEIS AZULIM LAVANDA 200ML", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Lustra Móveis Azulim Lavanda 200ml", "cat:img138", 0, 6, 1, 0],
  ["CAT_109", "CAT-109", "ALCOOL GEL 70O PUMP ALL CLEAN 1L", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Alcool Gel 70o Pump All Clean 1L", "cat:img139", 0, 6, 1, 0],
  ["CAT_110", "CAT-110", "HIPOCLORITO DE SÓDIO 5% 108 POWER BBN 5L", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Hipoclorito de Sódio 5% 108 Power BBN 5L", "cat:img140", 0, 6, 1, 0],
  ["CAT_111", "CAT-111", "DESINFETANTE AUDAX FACILITA PINHO FRESH 2L", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Desinfetante Audax Facilita Pinho Fresh 2L", "cat:img141", 0, 6, 1, 0],
  ["CAT_112", "CAT-112", "DESODORIZADOR BOM AR CAMPOS DE LAVANDA 360ML", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Desodorizador Bom Ar Campos de Lavanda 360ml", "cat:img142", 0, 6, 1, 0],
  ["CAT_113", "CAT-113", "CERA ACRÍLICA AUDAX BUTTERFLY 2EM1 5L", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Cera Acrílica Audax Butterfly 2em1 5L", "cat:img143", 0, 6, 1, 0],
  ["CAT_114", "CAT-114", "ÁGUA SANITÁRIA YPÊ 1L", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Água Sanitária Ypê 1L", "cat:img144", 0, 6, 1, 0],
  ["CAT_115", "CAT-115", "DESINFETANTE YPÊ EUCALIPTO 500ML", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Desinfetante Ypê Eucalipto 500ml", "cat:img145", 0, 6, 1, 0],
  ["CAT_116", "CAT-116", "POLIDOR DE METAIS SPARTAN BRASS POLISH 1L", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Polidor de Metais Spartan Brass Polish 1L", "cat:img146", 0, 3, 1, 0],
  ["CAT_117", "CAT-117", "DESINFETANTE USO GERAL CREO LINHAL 900ML", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Desinfetante Uso Geral Creo Linhal 900ML", "cat:img147", 0, 6, 1, 0],
  ["CAT_118", "CAT-118", "VASSOURA PIAÇAVA COM CABO PLASTIFICADO 130CM", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "", 0, "Vassoura Piaçava com Cabo Plastificado 130cm", "cat:img148", 0, 1, 1, 0]
];

/* Materiais já existentes que são os mesmos itens do Catálogo GOV ES: recebem a imagem do catálogo. */
const VINCULOS_IMAGEM = {"333903021_5": "cat:img003", "333903021_4": "cat:img004", "333903016_74": "cat:img021", "333903016_8": "cat:img025", "333903016_15": "cat:img030", "333903016_37": "cat:img031", "333903016_40": "cat:img037", "333903016_43": "cat:img039", "333903016_42": "cat:img041", "333903016_19": "cat:img044", "333903016_1": "cat:img045", "333903016_53": "cat:img046", "333903016_54": "cat:img047", "333903016_64": "cat:img050", "333903016_0": "cat:img062", "333903016_71": "cat:img066", "333903016_69": "cat:img067", "333903016_50": "cat:img074", "333903016_26": "cat:img076", "333903016_56": "cat:img078", "333903016_49": "cat:img084", "333903016_29": "cat:img085", "333903016_30": "cat:img086", "333903016_52": "cat:img087", "333903016_67": "cat:img089", "333903026_7": "cat:img092", "333903026_8": "cat:img092", "333903026_9": "cat:img093", "333903026_10": "cat:img093", "333903007_1": "cat:img097", "333903007_0": "cat:img099", "333903022_2": "cat:img118"};

/* Imagens aproximadas colocadas pela versão 5 (usadas só para retirá-las nas instalações já atualizadas). */
const IMAGENS_APROXIMADAS_V5 = {"333903009_0": "cat:ilu001", "333903011_0": "cat:ilu002", "333903016_2": "cat:ilu003", "333903016_3": "cat:ilu004", "333903016_4": "cat:img077", "333903016_5": "cat:ilu005", "333903016_6": "cat:img022", "333903016_7": "cat:ilu006", "333903016_9": "cat:ilu007", "333903016_10": "cat:ilu008", "333903016_11": "cat:ilu009", "333903016_12": "cat:ilu010", "333903016_13": "cat:ilu011", "333903016_14": "cat:ilu012", "333903016_16": "cat:img030", "333903016_17": "cat:img053", "333903016_18": "cat:img030", "333903016_20": "cat:ilu013", "333903016_21": "cat:ilu014", "333903016_22": "cat:ilu014", "333903016_23": "cat:ilu014", "333903016_24": "cat:ilu014", "333903016_25": "cat:ilu014", "333903016_27": "cat:ilu015", "333903016_28": "cat:img086", "333903016_31": "cat:img054", "333903016_32": "cat:ilu016", "333903016_33": "cat:ilu016", "333903016_34": "cat:ilu016", "333903016_35": "cat:ilu017", "333903016_36": "cat:ilu016", "333903016_38": "cat:ilu018", "333903016_39": "cat:ilu018", "333903016_41": "cat:img051", "333903016_44": "cat:img039", "333903016_45": "cat:img032", "333903016_46": "cat:img032", "333903016_47": "cat:img032", "333903016_48": "cat:img032", "333903016_51": "cat:ilu019", "333903016_55": "cat:img046", "333903016_57": "cat:img025", "333903016_58": "cat:img026", "333903016_59": "cat:img050", "333903016_60": "cat:ilu020", "333903016_61": "cat:img090", "333903016_62": "cat:ilu021", "333903016_63": "cat:img050", "333903016_65": "cat:img088", "333903016_66": "cat:img088", "333903016_68": "cat:ilu008", "333903016_70": "cat:img064", "333903016_72": "cat:img064", "333903016_73": "cat:ilu022", "333903016_75": "cat:img021", "333903016_76": "cat:ilu023", "333903016_77": "cat:img066", "333903016_78": "cat:ilu024", "333903019_0": "cat:ilu025", "333903019_1": "cat:ilu026", "333903019_2": "cat:ilu019", "333903019_3": "cat:ilu027", "333903021_0": "cat:ilu028", "333903021_1": "cat:ilu029", "333903021_2": "cat:ilu030", "333903021_3": "cat:ilu031", "333903021_6": "cat:ilu032", "333903021_7": "cat:ilu033", "333903021_8": "cat:img007", "333903021_9": "cat:img111", "333903021_10": "cat:ilu034", "333903021_11": "cat:img107", "333903021_12": "cat:img012", "333903021_13": "cat:img011", "333903022_0": "cat:img132", "333903022_1": "cat:img126", "333903023_0": "cat:ilu035", "333903024_0": "cat:ilu036", "333903024_1": "cat:ilu037", "333903024_2": "cat:ilu038", "333903024_3": "cat:ilu039", "333903026_0": "cat:ilu040", "333903026_1": "cat:ilu040", "333903026_2": "cat:ilu040", "333903026_3": "cat:ilu040", "333903026_4": "cat:ilu041", "333903026_5": "cat:ilu042", "333903026_6": "cat:ilu042", "333903026_11": "cat:img096", "333903026_12": "cat:ilu043", "333903026_13": "cat:ilu043", "333903026_14": "cat:ilu044", "333903026_15": "cat:ilu044", "333903026_16": "cat:ilu044", "333903028_0": "cat:ilu045", "333903028_1": "cat:ilu046", "333903028_2": "cat:ilu047", "333903028_3": "cat:ilu048", "333903028_4": "cat:ilu049", "333903028_5": "cat:ilu050", "333903028_6": "cat:ilu047", "333903028_7": "cat:ilu051", "333903048_0": "cat:ilu052", "333903048_1": "cat:ilu053"};

/* Versão 40 – Catálogo GOV ES (BrSupply), 148 itens. Colunas: código padronizado ("AV-" + Cód. Item do catálogo), materiais já ligados
   ao item (CAT_… = código interno CAT-…, que vira AV; os outros ids são materiais da lista original, que mantêm o código), descrição,
   unidade, natureza, nome da natureza, imagem (imagens.js) e termo de busca. Um item sem nenhum material ativo ligado é cadastrado
   por padronizarCodigosAV com o código AV, sem estoque. */
const CATALOGO_GOV_ES = [
  ["AV-026868", ["CAT_001"], "SACO PARA LIXO ALTA RESIST UP BAG ABNT PRETO 30L 50UN", "PACOTE 50 UNIDADES", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img001", "Saco para Lixo Alta Resist Up Bag ABNT Preto 30L 50UN"],
  ["AV-026872", ["CAT_002"], "SACO PARA LIXO ALTA RESIST UP BAG ABNT PRETO 50L 50UN", "PACOTE 50 UNIDADES", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img002", "Saco para Lixo Alta Resist Up Bag ABNT Preto 50L 50UN"],
  ["AV-011521", ["333903021_5"], "COPO DESCARTÁVEL PS BRANCO 50ML PCT 100UN", "PACOTE 100 UNIDADES", "333903021", "MATERIAL DE COPA E COZINHA", "cat:img003", "Copo Descartável PS Branco 50ml PCT 100UN"],
  ["AV-011524", ["333903021_4"], "COPO DESCARTÁVEL PS BRANCO 200ML 100UN", "PACOTE 100 UNIDADES", "333903021", "MATERIAL DE COPA E COZINHA", "cat:img004", "Copo Descartável PS Branco 200ml 100UN"],
  ["AV-029639", ["CAT_003"], "GUARDANAPO FOLHA SIMPLES KITCHEN 22,7X22,8CM 50UN", "PACOTE 50 UNIDADES", "333903021", "MATERIAL DE COPA E COZINHA", "cat:img005", "Guardanapo Folha Simples Kitchen 22,7x22,8cm 50UN"],
  ["AV-038845", ["CAT_004"], "SACO PARA LIXO FORTE UP BAG PRETO 110L 50UN", "PACOTE 50 UNIDADES", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img006", "Saco para Lixo Forte Up Bag Preto 110L 50UN"],
  ["AV-041910", ["CAT_005"], "JARRA GRADUADA SANREMO TRANSPARENTE 1L", "UNIDADE", "333903021", "MATERIAL DE COPA E COZINHA", "cat:img007", "Jarra Graduada Sanremo Transparente 1L"],
  ["AV-041997", ["CAT_006"], "GARRAFA TÉRMICA THERM/WELLPRO INQUEBRÁVEL INOX 1,9L", "UNIDADE", "333903021", "MATERIAL DE COPA E COZINHA", "cat:img008", "Garrafa Térmica Therm/WellPro Inquebrável Inox 1,9L"],
  ["AV-043908", ["CAT_007"], "PAPEL TOALHA KITCHEN MULTIUSO 2UN", "PACOTE 2 UNIDADES", "333903021", "MATERIAL DE COPA E COZINHA", "cat:img009", "Papel Toalha Kitchen Multiuso 2UN"],
  ["AV-050734", ["CAT_008"], "COPO CAIRO LONG DRINK 350ML LUVA C/6UN", "CAIXA 6 UNIDADES", "333903021", "MATERIAL DE COPA E COZINHA", "cat:img010", "Copo Cairo Long Drink 350ml Luva c/6UN"],
  ["AV-100013389", ["CAT_009"], "XÍCARA DE CAPPUCCINO 200ML COM PIRES 16CM BRANCO CX 12UN", "CAIXA 12 UNIDADES", "333903021", "MATERIAL DE COPA E COZINHA", "cat:img011", "Xícara de Cappuccino 200ml com Pires 16cm Branco CX 12UN"],
  ["AV-100013390", ["CAT_010"], "XÍCARA DE CAFÉ ESPRESSO 80ML COM PIRES BRANCO CX 12UN", "CAIXA 12 UNIDADES", "333903021", "MATERIAL DE COPA E COZINHA", "cat:img012", "Xícara de Café Espresso 80ml com Pires Branco CX 12UN"],
  ["AV-100013440", ["CAT_011"], "GARRAFA TÉRMICA RUBI PRETA 1L", "UNIDADE", "333903021", "MATERIAL DE COPA E COZINHA", "cat:img013", "Garrafa Térmica Rubi Preta 1L"],
  ["AV-100013491", ["CAT_012"], "SACO PARA LIXO ALTA RESISTENCIA UP BAG PRETO 60L 100UN", "PACOTE 100 UNIDADES", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img014", "Saco para Lixo Alta Resistencia Up Bag Preto 60L 100UN"],
  ["AV-100014355", ["CAT_013"], "LUVA LÁTEX MEDIX DESCARTÁVEL COM PÓ GG CX 100UN", "CAIXA 100 UNIDADES", "333903028", "MATERIAL DE PROTEÇÃO E SEGURANÇA", "cat:img015", "Luva Látex Medix Descartável com Pó GG CX 100UN"],
  ["AV-100012510", ["CAT_014"], "LUVA LÁTEX MEDIX DESCARTÁVEL COM PÓ M CX 100UN", "CAIXA 100 UNIDADES", "333903028", "MATERIAL DE PROTEÇÃO E SEGURANÇA", "cat:img016", "Luva Látex Medix Descartável com Pó M CX 100UN"],
  ["AV-100012511", ["CAT_015"], "LUVA LÁTEX MEDIX DESCARTÁVEL COM PÓ G CX 100UN", "CAIXA 100 UNIDADES", "333903028", "MATERIAL DE PROTEÇÃO E SEGURANÇA", "cat:img017", "Luva Látex Medix Descartável com Pó G CX 100UN"],
  ["AV-100012512", ["CAT_016"], "LUVA LÁTEX MEDIX DESCARTÁVEL COM PÓ P CX 100UN", "CAIXA 100 UNIDADES", "333903028", "MATERIAL DE PROTEÇÃO E SEGURANÇA", "cat:img018", "Luva Látex Medix Descartável com Pó P CX 100UN"],
  ["AV-100012711", ["CAT_017"], "FITA CORRETIVA BRANCA CFT1002 5MM X 6M", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img019", "Fita Corretiva Branca CFT1002 5mm x 6M"],
  ["AV-100010161", ["CAT_018"], "CADERNO ESPIRAL CAPA DURA GO OFFICE 200X275MM 96FLS", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img020", "Caderno Espiral Capa Dura Go Office 200x275mm 96fls"],
  ["AV-100011575", ["333903016_74"], "RÉGUA PLÁSTICA 30CM DELLO CRISTAL 1,8MM 30CM", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img021", "Régua Plástica 30cm Dello Cristal 1,8mm 30cm"],
  ["AV-050800", ["CAT_019"], "CANETA MARCA TEXTO GO OFFICE AMARELA", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img022", "Caneta Marca Texto Go Office Amarela"],
  ["AV-050802", ["CAT_020"], "CANETA MARCA TEXTO GO OFFICE VERDE", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img023", "Caneta Marca Texto Go Office Verde"],
  ["AV-050804", ["CAT_021"], "CANETA MARCA TEXTO GO OFFICE ROSA", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img024", "Caneta Marca Texto Go Office Rosa"],
  ["AV-050808", ["333903016_8"], "CANETA RETROPROJETOR CD/DVD GO OFFICE 2MM PRETA", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img025", "Caneta Retroprojetor CD/DVD Go Office 2mm Preta"],
  ["AV-050810", ["CAT_022"], "MARCADOR PARA QUADRO BRANCO GO OFFICE AZUL RECARREGÁVEL", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img026", "Marcador para Quadro Branco Go Office Azul Recarregável"],
  ["AV-050811", ["CAT_023"], "MARCADOR PARA QUADRO BRANCO GO OFFICE PRETO RECARREGÁVEL", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img027", "Marcador para Quadro Branco Go Office Preto Recarregável"],
  ["AV-050812", ["CAT_024"], "MARCADOR PARA QUADRO BRANCO GO OFFICE VERMELHO RECARREGÁVEL", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img028", "Marcador para Quadro Branco Go Office Vermelho Recarregável"],
  ["AV-050813", ["CAT_025"], "MARCADOR PARA QUADRO BRANCO GO OFFICE VERDE RECARREGÁVEL", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img029", "Marcador para Quadro Branco Go Office Verde Recarregável"],
  ["AV-050868", ["333903016_15"], "CLIPS NIQUELADO GO OFFICE N°8/0 CX 25UN", "CAIXA", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img030", "Clips Niquelado Go Office N°8/0 CX 25UN"],
  ["AV-050870", ["333903016_37"], "EXTRATOR DE GRAMPO GO OFFICE GALVANIZADO", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img031", "Extrator de Grampo Go Office Galvanizado"],
  ["AV-050877", ["CAT_026"], "GRAMPO GO OFFICE 26/6 GALVANIZADO CX 5.000UN", "CAIXA", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img032", "Grampo Go Office 26/6 Galvanizado CX 5.000UN"],
  ["AV-050883", ["CAT_027"], "PERCEVEJOS LATONADOS GO OFFICE 10MM CX 100UN", "CAIXA 100 UNIDADES", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img033", "Percevejos Latonados Go Office 10mm CX 100UN"],
  ["AV-050884", ["CAT_028"], "PRENDEDOR DE PAPEL GO OFFICE PRETO 25MM CX 12UN", "CAIXA 12 UNIDADES", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img034", "Prendedor de Papel Go Office Preto 25mm CX 12UN"],
  ["AV-050887", ["CAT_029"], "PRENDEDOR DE PAPEL GO OFFICE PRETO 51MM CX 12UN", "CAIXA 12 UNIDADES", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img035", "Prendedor de Papel Go Office Preto 51mm CX 12UN"],
  ["AV-050888", ["CAT_030"], "FITA CREPE SOOPER (GO OFFICE) 18MMX50M PCT 6UN", "PACOTE 6 UNIDADES", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img036", "Fita Crepe Sooper (Go Office) 18mmx50m PCT 6UN"],
  ["AV-050893", ["333903016_40"], "FITA DUPLA FACE SOOPER (GO OFFICE) 24MMX30M PCT 5UN", "ROLO", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img037", "Fita Dupla Face Sooper (Go Office) 24mmx30m PCT 5UN"],
  ["AV-051274", ["CAT_031"], "CADERNO 1/4 COSTURADO CAPA DURA CREDEAL AZUL 140X202MM 96FLS", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img038", "Caderno 1/4 Costurado Capa Dura Credeal Azul 140X202mm 96fls"],
  ["AV-052076", ["333903016_43"], "GRAFITE PARA LAPISEIRA GO OFFICE 0.7MM HB TUBO 12UN", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img039", "Grafite para Lapiseira Go Office 0.7mm HB Tubo 12UN"],
  ["AV-052080", ["CAT_032"], "TESOURA GO OFFICE 21CM USO GERAL", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img040", "Tesoura Go Office 21cm Uso Geral"],
  ["AV-052103", ["333903016_42"], "GRAFITE PARA LAPISEIRA GO OFFICE 0.5MM HB TUBO 12UN", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img041", "Grafite para Lapiseira Go Office 0.5mm HB Tubo 12UN"],
  ["AV-052315", ["CAT_033"], "BORRACHA BRANCA COM CINTA PLÁSTICA GO OFFICE", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img042", "Borracha Branca com Cinta Plástica Go Office"],
  ["AV-052330", ["CAT_034"], "COLA LÍQUIDA BRANCA 90G GO OFFICE", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img043", "Cola Líquida Branca 90g Go Office"],
  ["AV-052332", ["333903016_19"], "COLA EM BASTÃO GO OFFICE 40G", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img044", "Cola em Bastão Go Office 40g"],
  ["AV-052334", ["333903016_1"], "APONTADOR DE LÁPIS COM DEPÓSITO GO OFFICE", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img045", "Apontador de Lápis com Depósito Go Office"],
  ["AV-052335", ["333903016_53"], "LAPISEIRA TÉCNICA 0,5MM PRETA GO OFFICE", "01 UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img046", "Lapiseira Técnica 0,5mm Preta Go Office"],
  ["AV-052336", ["333903016_54"], "LAPISEIRA TÉCNICA 0,7MM AZUL GO OFFICE", "01 UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img047", "Lapiseira Técnica 0,7mm Azul Go Office"],
  ["AV-053603", ["CAT_035"], "BLOCO ADESIVO GO OFFICE 38X50MM AMARELO 4UN", "PACOTE 4 UNIDADES", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img048", "Bloco Adesivo Go Office 38x50mm Amarelo 4UN"],
  ["AV-053604", ["CAT_036"], "BLOCO ADESIVO GO OFFICE 38X50MM NEON 4UN", "PACOTE 4 UNIDADES", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img049", "Bloco Adesivo Go Office 38x50mm Neon 4UN"],
  ["AV-045145", ["333903016_64"], "PAPEL A4 BR GO OFFICE 75G 500FL CERTFSCMISTO70% CU COC855709", "PACOTE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img050", "Papel A4 BR Go Office 75g 500fl CertFSCMisto70% CU COC855709"],
  ["AV-044597", ["CAT_037"], "FITA ADESIVA SOOPER (GO OFFICE) TRANSPARENTE 12MMX50M 6UN", "PACOTE 6 UNIDADES", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img051", "Fita Adesiva Sooper (Go Office) Transparente 12mmx50m 6UN"],
  ["AV-044600", ["CAT_038"], "FITA ADESIVA SOOPER/GO OFFICE TRANSPARENTE 48MMX50M 4UN", "PACOTE 4 UNIDADES", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img052", "Fita Adesiva Sooper/Go Office Transparente 48mmx50m 4UN"],
  ["AV-043252", ["CAT_039"], "CLIPS GALVANIZADO GO OFFICE 2/0 FIO 1,00MM TRAD. CX 100UN", "CAIXA 100 UNIDADES", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img053", "Clips Galvanizado Go Office 2/0 Fio 1,00mm Trad. CX 100UN"],
  ["AV-043394", ["CAT_040"], "ESTILETE PLÁSTICO GO OFFICE 18MM LÂMINA LARGA", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img054", "Estilete Plástico Go Office 18mm Lâmina Larga"],
  ["AV-043415", ["CAT_041"], "BLOCO ADESIVO GO OFFICE 75X100MM AMARELO", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img055", "Bloco Adesivo Go Office 75x100mm Amarelo"],
  ["AV-043421", ["CAT_042"], "GRAMPEADOR METÁLICO GO OFFICE MÉDIO", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img056", "Grampeador Metálico Go Office Médio"],
  ["AV-043604", ["CAT_043"], "CALCULADORA DE MESA GO OFFICE 12 DÍGITOS", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img057", "Calculadora de Mesa Go Office 12 dígitos"],
  ["AV-039933", ["CAT_044"], "CLIPS GALVANIZADO GO OFFICE 4/0 FIO 1,00MM LEVE CX 50UN", "CAIXA 50 UNIDADES", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img058", "Clips Galvanizado Go Office 4/0 Fio 1,00mm Leve CX 50UN"],
  ["AV-040072", ["CAT_045"], "ARQUIVO MORTO GO OFFICE 392X185X300MM BRANCO 10UN", "PACOTE 10 UNIDADES", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img059", "Arquivo Morto Go Office 392x185x300mm Branco 10UN"],
  ["AV-040346", ["CAT_046"], "QUADRO BRANCO GO OFFICE SUPERFÍCIE U.V 120X90CM ALUMÍNIO", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img060", "Quadro Branco Go Office Superfície U.V 120x90cm Alumínio"],
  ["AV-040347", ["CAT_047"], "QUADRO BRANCO GO OFFICE SUPERFÍCIE U.V 90X60CM ALUMÍNIO", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img061", "Quadro Branco Go Office Superfície U.V 90x60cm Alumínio"],
  ["AV-040394", ["333903016_0"], "APAGADOR DE QUADRO BRANCO GO OFFICE 13X4X2,3CM EVA", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img062", "Apagador de Quadro Branco Go Office 13x4x2,3cm EVA"],
  ["AV-046308", ["CAT_048"], "ARQUIVO MORTO GO OFFICE 360X130X250MM BRANCO 10UN", "PACOTE 10 UNIDADES", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img063", "Arquivo Morto Go Office 360x130x250mm Branco 10UN"],
  ["AV-046371", ["CAT_049"], "PASTA ABA E ELÁSTICO GO OFFICE OFÍCIO 20MM CRISTAL", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img064", "Pasta Aba e Elástico Go Office Ofício 20mm Cristal"],
  ["AV-046388", ["CAT_050"], "PASTA ABA E ELÁSTICO GO OFFICE OFÍCIO SEM LOMBO CRISTAL", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img065", "Pasta Aba e Elástico Go Office Ofício sem Lombo Cristal"],
  ["AV-046397", ["333903016_71"], "PASTA L GO OFFICE OFÍCIO CRISTAL PCT 10UN", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img066", "Pasta L Go Office Ofício Cristal PCT 10UN"],
  ["AV-046628", ["333903016_69"], "PASTA GRAMPO GO OFFICE TRILHO CRISTAL PCT 10UN", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img067", "Pasta Grampo Go Office Trilho Cristal PCT 10UN"],
  ["AV-049507", ["CAT_051"], "PASTA AZ CHIES LE OFÍCIO CLASSIC PRETA REF 1062 C/1UN", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img068", "Pasta AZ Chies LE Ofício Classic Preta Ref 1062 c/1UN"],
  ["AV-049651", ["CAT_052"], "PORTA CANETA TRIPLO CRISTAL", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img069", "Porta Caneta Triplo Cristal"],
  ["AV-028353", ["CAT_053"], "CLIPS GALVANIZADO GO OFFICE 4/0 FIO 1,10MM CX 50UN", "CAIXA 50 UNIDADES", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img070", "Clips Galvanizado Go Office 4/0 Fio 1,10mm CX 50UN"],
  ["AV-029618", ["CAT_054"], "CANETA ESFEROGRÁFICA COMPACTOR ECONOMIC 1.0MM AZUL", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img071", "Caneta Esferográfica Compactor Economic 1.0mm Azul"],
  ["AV-029623", ["CAT_055"], "CANETA ESFEROGRÁFICA COMPACTOR ECONOMIC 1.0MM PRETA", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img072", "Caneta Esferográfica Compactor Economic 1.0mm Preta"],
  ["AV-029625", ["CAT_056"], "CANETA ESFEROGRÁFICA COMPACTOR ECONOMIC 1.0MM VERMELHA", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img073", "Caneta Esferográfica Compactor Economic 1.0mm Vermelha"],
  ["AV-001564", ["333903016_50"], "GRAMPO TRILHO DELLO 195X58MM BRANCO PCT 50UN", "PACOTE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img074", "Grampo Trilho Dello 195x58mm Branco PCT 50UN"],
  ["AV-001620", ["CAT_057"], "PASTA CATÁLOGO OFÍCIO ACP PRETA 0,06M COM VISOR 100 ENV.", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img075", "Pasta Catálogo Ofício ACP Preta 0,06m com Visor 100 Env."],
  ["AV-001686", ["333903016_26"], "CORRETIVO LÍQUIDO BIC ECOLUTIONS BASE ÁGUA 18ML", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img076", "Corretivo Líquido Bic Ecolutions Base Água 18ml"],
  ["AV-006674", ["CAT_058"], "ELÁSTICO DE BORRACHA PREMIER NO 18 PCT 120UN", "PACOTE 120 UNIDADES", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img077", "Elástico de Borracha Premier No 18 PCT 120UN"],
  ["AV-007053", ["333903016_56"], "LIVRO PROTOCOLO SD ANIMATIVA 152X216MM 104FLS", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img078", "Livro Protocolo SD Animativa 152x216mm 104fls"],
  ["AV-007684", ["CAT_059"], "LIVRO ATA SD ANIMATIVA 196X295MM 100FLS", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img079", "Livro Ata SD Animativa 196x295mm 100fls"],
  ["AV-031630", ["CAT_060"], "PERFURADOR GO OFFICE GO5867 30FLS", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img080", "Perfurador Go Office GO5867 30fls"],
  ["AV-031955", ["CAT_061"], "BLOCO ADESIVO GO OFFICE 75X100MM LARANJA FLUOR", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img081", "Bloco Adesivo Go Office 75x100mm Laranja Fluor"],
  ["AV-031959", ["CAT_062"], "BLOCO ADESIVO GO OFFICE 75X100MM ROSA PASTEL", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img082", "Bloco Adesivo Go Office 75x100mm Rosa Pastel"],
  ["AV-031961", ["CAT_063"], "BLOCO ADESIVO GO OFFICE 75X100MM AZUL PASTEL", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img083", "Bloco Adesivo Go Office 75x100mm Azul Pastel"],
  ["AV-035970", ["333903016_49"], "GRAMPO TRILHO DELLO ESTENDIDO 300X9X112MM BRANCO PCT 50UN", "PACOTE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img084", "Grampo Trilho Dello Estendido 300x9x112mm Branco PCT 50UN"],
  ["AV-036492", ["333903016_29"], "ENVELOPE SACO KRAFT NATURAL 310X410MM PCT 100UN", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img085", "Envelope Saco Kraft Natural 310x410mm PCT 100UN"],
  ["AV-036537", ["333903016_30"], "ENVELOPE AUTOCOL SCRITY KRAFT NATURAL 240X340MM 80G CX 100UN", "PACOTE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img086", "Envelope Autocol Scrity Kraft Natural 240x340mm 80g CX 100UN"],
  ["AV-036891", ["333903016_52"], "LÁPIS GRAFITE HB PRETO REDONDO", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img087", "Lápis Grafite HB Preto Redondo"],
  ["AV-037151", ["CAT_064"], "PASTA AZ CHIES LE OFÍCIO LINHA ECONOMIC", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img088", "Pasta AZ Chies LE Ofício Linha Economic"],
  ["AV-037152", ["333903016_67"], "PASTA AZ CHIES LL OFÍCIO LINHA ECONOMIC", "UNIDADE", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img089", "Pasta AZ Chies LL Ofício Linha Economic"],
  ["AV-037291", ["CAT_065"], "PAPEL VERGÊ OFF PAPER A4 180G BRANCO PCT 50FLS", "PACOTE 50 FOLHAS", "333903016", "MATERIAL DE EXPEDIENTE", "cat:img090", "Papel Vergê Off Paper A4 180g Branco PCT 50fls"],
  ["AV-050709", ["CAT_066"], "BATERIA ALCALINA GO TECH 9V 6LR61", "UNIDADE", "333903026", "MATERIAL ELÉTRICO E ELETRÔNICO", "cat:img091", "Bateria Alcalina Go Tech 9V 6LR61"],
  ["AV-050711", ["333903026_7", "333903026_8"], "PILHA ALCALINA GO TECH AA LR6 PEQUENA 4UN", "UNIDADE", "333903026", "MATERIAL ELÉTRICO E ELETRÔNICO", "cat:img092", "Pilha Alcalina Go Tech AA LR6 Pequena 4UN"],
  ["AV-050714", ["333903026_9", "333903026_10"], "PILHA ALCALINA GO TECH AAA LR03 PALITO 4UN", "UNIDADE", "333903026", "MATERIAL ELÉTRICO E ELETRÔNICO", "cat:img093", "Pilha Alcalina Go Tech AAA LR03 Palito 4UN"],
  ["AV-050716", ["CAT_067"], "BATERIA DE LÍTIO GO TECH CR2032 3V MOEDA 5UN", "PACOTE", "333903026", "MATERIAL ELÉTRICO E ELETRÔNICO", "cat:img094", "Bateria de Lítio Go Tech CR2032 3V Moeda 5UN"],
  ["AV-100013212", ["CAT_068"], "CARREGADOR DE PILHAS AA/AAA/9V FLEX FX-C16-4P BIVOLT C/4PAA", "UNIDADE", "333903026", "MATERIAL ELÉTRICO E ELETRÔNICO", "cat:img095", "Carregador de Pilhas AA/AAA/9V Flex FX-C16-4P Bivolt C/4PAA"],
  ["AV-100013438", ["CAT_069"], "PILHA RECARREGÁVEL AA 2900MAH FLEX FX-AA29B2 2UN", "PACOTE 2 UNIDADES", "333903026", "MATERIAL ELÉTRICO E ELETRÔNICO", "cat:img096", "Pilha Recarregável AA 2900Mah Flex FX-AA29B2 2UN"],
  ["AV-031378", ["333903007_1"], "ADOÇANTE LÍQUIDO ZERO CAL SUCRALOSE 100ML", "UNIDADE", "333903007", "GÊNEROS DE ALIMENTAÇÃO", "cat:img097", "Adoçante Líquido Zero Cal Sucralose 100ml"],
  ["AV-100012451", ["CAT_070"], "CAFÉ EM PÓ 500G", "UNIDADE", "333903007", "GÊNEROS DE ALIMENTAÇÃO", "cat:img098", "Café em Pó Pacaembu Superior Vácuo 500g"],
  ["AV-050733", ["333903007_0"], "AÇÚCAR CRISTAL ALTO ALEGRE 5KG", "SACO 5 QUILOGRAMAS", "333903007", "GÊNEROS DE ALIMENTAÇÃO", "cat:img099", "Açúcar Cristal Alto Alegre 5Kg"],
  ["AV-054835", ["CAT_071"], "FIBRA PERFECT PRO LIMPEZA PESADA VERDE PCT 10UN", "PACOTE 10 UNIDADES", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img100", "Fibra Perfect Pro Limpeza Pesada Verde PCT 10UN"],
  ["AV-053895", ["CAT_072"], "LIXEIRA PLÁSTICA BRANCA COM PEDAL WITE 15 LITROS", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img101", "Lixeira Plástica Branca com pedal Wite 15 litros"],
  ["AV-100011803", ["CAT_073"], "ESPANADOR DE PÓ SINTÉTICO BETTANIN", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img102", "Espanador de Pó Sintético Bettanin"],
  ["AV-100011824", ["CAT_074"], "BALDE PLÁSTICO SHANGRILA PRETO 15L", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img103", "Balde Plástico Shangrila Preto 15L"],
  ["AV-100013540", ["CAT_075"], "BARBANTE DE ALGODÃO CRU N°6", "UNIDADE", "333903019", "MATERIAL DE ACONDICIONAMENTO E EMBALAGEM", "cat:img104", "Barbante de Algodão Cru N°6"],
  ["AV-100013549", ["CAT_076"], "PÁ DE LIXO COM CABO 80CM SANCHES", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img105", "Pá de Lixo com Cabo 80cm Sanches"],
  ["AV-100013546", ["CAT_077"], "RODO ALUMÍNIO SANCHES 100CM COM CABO 1,30M", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img106", "Rodo Alumínio Sanches 100cm com Cabo 1,30m"],
  ["AV-038061", ["CAT_078"], "FLANELA EVERCLEAN (PROFI) 0,28X0,38M BRANCA PCT 6UN", "PACOTE 6 UNIDADES", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img107", "Flanela Everclean (Profi) 0,28x0,38m Branca PCT 6UN"],
  ["AV-009663", ["CAT_079"], "DISCO POLIDOR BETTANIN AMARELO 410MM", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img108", "Disco Polidor Bettanin Amarelo 410mm"],
  ["AV-009664", ["CAT_080"], "DISCO POLIDOR BETTANIN AMARELO 510MM", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img109", "Disco Polidor Bettanin Amarelo 510mm"],
  ["AV-011033", ["CAT_081"], "ESCOVA USO GERAL BETTANIN", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img110", "Escova Uso Geral Bettanin"],
  ["AV-006756", ["CAT_082"], "LIXEIRA PLÁSTICA PRETO 15L", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img111", "Lixeira Plástica Preto 15L"],
  ["AV-050614", ["CAT_083"], "ESCOVA SANTA MARIA OVAL", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img112", "Escova Santa Maria Oval"],
  ["AV-050616", ["CAT_084"], "ESCOVA SANTA MARIA VASO SANITÁRIO COM SUPORTE", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img113", "Escova Santa Maria Vaso Sanitário com Suporte"],
  ["AV-050628", ["CAT_085"], "DESENTUPIDOR DE PIA SANTA MARIA", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img114", "Desentupidor de Pia Santa Maria"],
  ["AV-050629", ["CAT_086"], "DESENTUPIDOR DE VASO SANITÁRIO SANTA MARIA", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img115", "Desentupidor de Vaso Sanitário Santa Maria"],
  ["AV-050633", ["CAT_087"], "RODO PLÁSTICO SANTA MARIA 0,40M SEM CABO", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img116", "Rodo Plástico Santa Maria 0,40m sem Cabo"],
  ["AV-050634", ["CAT_088"], "RODO PLÁSTICO SANTA MARIA 0,60M SEM CABO", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img117", "Rodo Plástico Santa Maria 0,60m sem Cabo"],
  ["AV-050637", ["333903022_2"], "ESPONJA ESFRELUX LAVA LOUÇAS ANTI BACTÉRIA", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img118", "Esponja Esfrelux Lava Louças Anti Bactéria"],
  ["AV-046881", ["CAT_089"], "LÃ DE AÇO ASSOLAN PCT 8UN", "PACOTE 8 UNIDADES", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img119", "Lã de Aço Assolan PCT 8UN"],
  ["AV-046913", ["CAT_090"], "RODO LIMPA VIDROS PROFI 39 CM", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img120", "Rodo Limpa Vidros Profi 39 cm"],
  ["AV-049030", ["CAT_091"], "FITA ISOLANTE SCOTCH 3M 19MM X 10M PRETA", "UNIDADE", "333903026", "MATERIAL ELÉTRICO E ELETRÔNICO", "cat:img121", "Fita Isolante Scotch 3M 19mm x 10m Preta"],
  ["AV-040672", ["CAT_092"], "PANO DE CHÃO EVERCLEAN (PROFI) BR 140G 0,50X0,70M PCT 3UN", "PACOTE 3 UNIDADES", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img122", "Pano de Chão Everclean (Profi) BR 140g 0,50x0,70m PCT 3UN"],
  ["AV-045135", ["CAT_093"], "PAPEL TOALHA INTERF SOFTPAPER BASIC FS 24G CX 2.000UN", "CAIXA 2.000 UNIDADES", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img123", "Papel Toalha Interf Softpaper Basic FS 24g CX 2.000UN"],
  ["AV-020432", ["CAT_094"], "PAPEL HIGIÊNICO ROLO 250M SOFTPAPER VIP FD 28G CX 8UN", "CAIXA 8 UNIDADES", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img124", "Papel Higiênico Rolo 250m Softpaper Vip FD 28g CX 8UN"],
  ["AV-030181", ["CAT_095"], "DISPENSER SOFTPAPER TOALHA BOBINA ALAVANCA", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img125", "Dispenser Softpaper Toalha Bobina Alavanca"],
  ["AV-100010413", ["CAT_096"], "DISPENSER SABONETE LÍQUIDO 800ML", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img126", "Dispenser Sabonete Líquido 800ml"],
  ["AV-100012716", ["CAT_097"], "PAPEL TOALHA BOBINA 200M SOFTPAPER VIP FS 30G FD 6UN", "FARDO 6 UNIDADES", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img127", "Papel Toalha Bobina 200m Softpaper Vip FS 30g FD 6UN"],
  ["AV-054574", ["CAT_098"], "PAPEL HIGIÊNICO ELITE FOLHA DUPLA FD 4UN", "FARDO 4 UNIDADES", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img128", "Papel Higiênico Elite Folha Dupla FD 4UN"],
  ["AV-054926", ["CAT_099"], "SABÃO EM PÓ TIXAN YPÊ PRIMAVERA 4KG", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img129", "Sabão em Pó Tixan Ypê Primavera 4Kg"],
  ["AV-046246", ["CAT_100"], "SABÃO EM PÓ YPÊ PRIMAVERA 800G", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img130", "Sabão em Pó Ypê Primavera 800g"],
  ["AV-052007", ["CAT_101"], "DETERGENTE LAVA LOUÇAS ESFRELUX NEUTRO 500ML", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img131", "Detergente Lava Louças Esfrelux Neutro 500ml"],
  ["AV-100013248", ["CAT_102"], "ÁLCOOL ISOPROPÍLICO 99,8% IMPLASTEC 1L", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img132", "Álcool Isopropílico 99,8% Implastec 1L"],
  ["AV-100013254", ["CAT_103"], "SABONETE LIQUIDO AUDAX KLYNE ERVA DOCE VERDE 5L", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img133", "Sabonete Liquido Audax Klyne Erva Doce Verde 5L"],
  ["AV-100011630", ["CAT_104"], "SABÃO EM BARRA YPÊ CÔCO 160G", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img134", "Sabão em Barra Ypê Côco 160g"],
  ["AV-100011633", ["CAT_105"], "SABÃO EM BARRA YPÊ NEUTRO 160G", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img135", "Sabão em Barra Ypê Neutro 160g"],
  ["AV-100012026", ["CAT_106"], "LIMPA VIDROS FACILITA 500ML", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img136", "Limpa Vidros Facilita 500ml"],
  ["AV-100012028", ["CAT_107"], "LIMPADOR MULTIUSO AUDAX FACILITA TRADICIONAL 500ML", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img137", "Limpador Multiuso Audax Facilita Tradicional 500ml"],
  ["AV-100012336", ["CAT_108"], "LUSTRA MÓVEIS AZULIM LAVANDA 200ML", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img138", "Lustra Móveis Azulim Lavanda 200ml"],
  ["AV-100013507", ["CAT_109"], "ALCOOL GEL 70O PUMP ALL CLEAN 1L", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img139", "Alcool Gel 70o Pump All Clean 1L"],
  ["AV-030886", ["CAT_110"], "HIPOCLORITO DE SÓDIO 5% 108 POWER BBN 5L", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img140", "Hipoclorito de Sódio 5% 108 Power BBN 5L"],
  ["AV-034413", ["CAT_111"], "DESINFETANTE AUDAX FACILITA PINHO FRESH 2L", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img141", "Desinfetante Audax Facilita Pinho Fresh 2L"],
  ["AV-034501", ["CAT_112"], "DESODORIZADOR BOM AR CAMPOS DE LAVANDA 360ML", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img142", "Desodorizador Bom Ar Campos de Lavanda 360ml"],
  ["AV-033472", ["CAT_113"], "CERA ACRÍLICA AUDAX BUTTERFLY 2EM1 5L", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img143", "Cera Acrílica Audax Butterfly 2em1 5L"],
  ["AV-038545", ["CAT_114"], "ÁGUA SANITÁRIA YPÊ 1L", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img144", "Água Sanitária Ypê 1L"],
  ["AV-029678", ["CAT_115"], "DESINFETANTE YPÊ EUCALIPTO 500ML", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img145", "Desinfetante Ypê Eucalipto 500ml"],
  ["AV-040253", ["CAT_116"], "POLIDOR DE METAIS SPARTAN BRASS POLISH 1L", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img146", "Polidor de Metais Spartan Brass Polish 1L"],
  ["AV-100013515", ["CAT_117"], "DESINFETANTE USO GERAL CREO LINHAL 900ML", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img147", "Desinfetante Uso Geral Creo Linhal 900ML"],
  ["AV-100013548", ["CAT_118"], "VASSOURA PIAÇAVA COM CABO PLASTIFICADO 130CM", "UNIDADE", "333903022", "MATERIAL DE LIMPEZA E PRODUÇÃO DE HIGIENIZAÇÃO", "cat:img148", "Vassoura Piaçava com Cabo Plastificado 130cm"]
];
