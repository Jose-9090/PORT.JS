import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const atividadesJs = readFileSync(new URL('../atividades.js', import.meta.url), 'utf8');

const HTML = `<!DOCTYPE html>
<html>
<body>
  <main>
    <section>
      <h1>Linguagens</h1>

      <h3>EIXO 1</h3>
      <div class="container" id="eixo1-ling">
        <figure>
          <img src="./img/a.png">
          <figcaption>Figura fixa do HTML</figcaption>
        </figure>
      </div>

      <div class="forma">
        <select id="eixoAtividade-ling">
          <option value="eixo1">EIXO 1</option>
        </select>
        <input type="text" id="nomeAtividade-ling">
        <input type="file" id="arquivoAtividade-ling" accept="image/*">
      </div>
    </section>
  </main>
</body>
</html>`;

const ADICIONADA = {
    id: 'local-1',
    eixo: 'eixo1',
    nome: 'Trabalho de inglês',
    imagem: './ling/trabalho.png'
};

function criarPagina({ admin = true, confirmar = true, atividades = [], destaques = null } = {}) {
    const dom = new JSDOM(HTML, {
        url: 'http://localhost/ling.html',
        runScripts: 'outside-only',
    });

    const { window } = dom;
    window.alert = () => {};
    window.confirm = () => confirmar;

    if (admin) {
        window.EMAIL_ADMIN = 'aluno@gmail.com';
        window.localStorage.setItem('usuario_logado', 'aluno@gmail.com');
    }

    if (atividades.length) {
        window.localStorage.setItem('atividades_ling', JSON.stringify(atividades));
    }

    if (destaques) {
        window.localStorage.setItem('destaques_ling', JSON.stringify(destaques));
    }

    window.eval(atividadesJs);
    return dom;
}

async function preparar(dom) {
    await dom.window.inicializarPagina('ling');
}

function adicionada(dom) {
    return dom.window.document.querySelector('figure.atividade-cloud');
}

function fixa(dom) {
    return [...dom.window.document.querySelectorAll('.container figure')]
        .find((figura) => !figura.classList.contains('atividade-cloud'));
}

function aguardar() {
    return new Promise((resolve) => setTimeout(resolve, 10));
}

test('admin vê o botão Excluir só em atividades adicionadas', async () => {
    const dom = criarPagina({ atividades: [ADICIONADA] });
    await preparar(dom);

    assert.ok(adicionada(dom).querySelector('.btn-excluir-atividade'),
        'atividade adicionada deve ter botão de excluir');
    assert.equal(fixa(dom).querySelector('.btn-excluir-atividade'), null,
        'figura fixa do HTML não deve ter botão de excluir');
});

test('visitante não vê o botão Excluir', async () => {
    const dom = criarPagina({ admin: false, atividades: [ADICIONADA] });
    await preparar(dom);

    assert.equal(adicionada(dom).querySelector('.btn-excluir-atividade'), null,
        'quem não é admin não deve ver botão de excluir');
});

test('confirmando a exclusão remove a atividade da tela e do localStorage', async () => {
    const dom = criarPagina({ atividades: [ADICIONADA] });
    await preparar(dom);

    adicionada(dom).querySelector('.btn-excluir-atividade').click();
    await aguardar();

    assert.equal(adicionada(dom), null, 'a figure deve sair da tela');
    assert.equal(dom.window.localStorage.getItem('atividades_ling'), '[]',
        'a atividade deve sair do localStorage');
});

test('exclui uma atividade adicionada na mesma sessão no modo local', async () => {
    const dom = criarPagina();
    await preparar(dom);

    const { document, File } = dom.window;
    document.getElementById('nomeAtividade-ling').value = 'Nova atividade';
    const arquivo = new File(['conteudo'], 'foto.png', { type: 'image/png' });
    Object.defineProperty(document.getElementById('arquivoAtividade-ling'), 'files', {
        value: [arquivo],
        configurable: true
    });

    dom.window.adicionarAtividade('ling');
    await new Promise((resolve) => setTimeout(resolve, 50));

    const figura = adicionada(dom);
    assert.ok(figura, 'a atividade adicionada deve aparecer na tela');
    assert.ok(figura.dataset.id, 'a atividade adicionada deve receber um id');

    figura.querySelector('.btn-excluir-atividade').click();
    await aguardar();

    assert.equal(adicionada(dom), null, 'a atividade deve sair da tela');
    assert.equal(dom.window.localStorage.getItem('atividades_ling'), '[]',
        'a atividade não deve voltar ao recarregar a página');
});

test('cancelando a confirmação a atividade permanece', async () => {
    const dom = criarPagina({ confirmar: false, atividades: [ADICIONADA] });
    await preparar(dom);
    const antes = dom.window.localStorage.getItem('atividades_ling');

    adicionada(dom).querySelector('.btn-excluir-atividade').click();
    await aguardar();

    assert.ok(adicionada(dom), 'a figure deve continuar na tela');
    assert.equal(dom.window.localStorage.getItem('atividades_ling'), antes,
        'o localStorage não deve mudar');
});

test('excluir uma atividade em destaque também limpa o destaque do eixo', async () => {
    const dom = criarPagina({
        atividades: [ADICIONADA],
        destaques: { eixo1: { nome: ADICIONADA.nome, imagem: ADICIONADA.imagem } }
    });
    await preparar(dom);

    adicionada(dom).querySelector('.btn-excluir-atividade').click();
    await aguardar();

    assert.equal(dom.window.localStorage.getItem('destaques_ling'), '{}',
        'o destaque do eixo deve ser removido junto com a atividade');
});

const ATIVIDADE_DB = {
    id: 42,
    eixo: 'eixo1',
    nome: 'Trabalho de inglês',
    imagem: 'https://example.supabase.co/storage/v1/object/public/atividades/ling/trabalho.png'
};

function criarPaginaSupabase({ falharDelete = false } = {}) {
    const dom = new JSDOM(HTML, {
        url: 'http://localhost/ling.html',
        runScripts: 'outside-only',
    });

    const { window } = dom;
    const chamadas = { delete: [], remove: [] };
    const avisos = [];

    window.alert = (mensagem) => avisos.push(mensagem);
    window.confirm = () => true;
    window.console.error = () => {};
    window.EMAIL_ADMIN = 'aluno@gmail.com';
    window.localStorage.setItem('usuario_logado', 'aluno@gmail.com');
    window.SUPABASE_URL = 'https://example.supabase.co';
    window.SUPABASE_ANON_KEY = 'chave-teste';
    window.SUPABASE_BUCKET = 'atividades';

    function resultadoSelect(tabela) {
        const dados = tabela === 'atividades' ? [ATIVIDADE_DB] : [];
        const promessa = Promise.resolve({ data: dados, error: null });
        promessa.order = () => promessa;
        return promessa;
    }

    window.supabase = {
        createClient: () => ({
            from(tabela) {
                return {
                    select() {
                        return { eq: () => resultadoSelect(tabela) };
                    },
                    delete() {
                        return {
                            eq(campo, valor) {
                                chamadas.delete.push({ tabela, campo, valor });
                                return Promise.resolve({
                                    error: falharDelete ? { message: 'falha de rede' } : null
                                });
                            }
                        };
                    }
                };
            },
            storage: {
                from(bucket) {
                    return {
                        remove(caminhos) {
                            chamadas.remove.push({ bucket, caminhos });
                            return Promise.resolve({ error: null });
                        }
                    };
                }
            }
        })
    };

    window.eval(atividadesJs);
    return { dom, chamadas, avisos };
}

test('exclui no Supabase pelo id e apaga a imagem do bucket', async () => {
    const { dom, chamadas } = criarPaginaSupabase();
    await preparar(dom);

    adicionada(dom).querySelector('.btn-excluir-atividade').click();
    await aguardar();

    assert.deepEqual(chamadas.delete, [{ tabela: 'atividades', campo: 'id', valor: 42 }],
        'a exclusão deve usar o id do registro');
    assert.equal(chamadas.remove.length, 1, 'deve chamar remove uma vez');
    assert.equal(chamadas.remove[0].bucket, 'atividades', 'bucket correto');
    assert.equal(chamadas.remove[0].caminhos[0], 'ling/trabalho.png',
        'a imagem deve ser apagada do bucket');
    assert.equal(adicionada(dom), null, 'a figure deve sair da tela');
});

test('mantém a atividade na tela quando o DELETE no Supabase falha', async () => {
    const { dom, chamadas, avisos } = criarPaginaSupabase({ falharDelete: true });
    await preparar(dom);

    adicionada(dom).querySelector('.btn-excluir-atividade').click();
    await aguardar();

    assert.ok(adicionada(dom), 'a figure deve permanecer na tela');
    assert.equal(chamadas.remove.length, 0, 'não deve apagar a imagem se o DELETE falhou');
    assert.match(avisos.join(' '), /falha de rede/, 'deve avisar o erro ao usuário');
});
