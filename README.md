# 360 Consultoria | Painel de Metas

Painel para acompanhar metas mensais de um cliente, com importação de Excel, CSV, Word `.docx` e PDF pelo navegador.

## Como abrir

Use o backend local na pasta do projeto:

```bash
node server.js
```

Depois acesse:

```text
http://localhost:4173
```

## Formato recomendado da planilha

O importador procura uma tabela com estas colunas:

```csv
Mês;Ano;Meta 1;Meta 2;Meta 3
Janeiro;2026;50000;30000;20000
Fevereiro;2026;52000;32000;21000
Março;2026;54000;34000;22000
```

Também funciona com `Mês`, valores em `R$ 10.000,00` e arquivos `.xlsx`, `.xls`, `.csv`, `.docx` ou `.pdf`.

Meta 1, Meta 2 e Meta 3 são níveis alternativos de atingimento do mesmo mês. O painel não soma essas três metas. O lançamento operacional usa um único valor de realizado do mês e compara esse valor com cada nível.

## Dados

Os lançamentos ficam salvos no backend em `data/store.json`. O navegador mantém uma cópia local apenas como fallback. A tela inicial mostra dados de exemplo; eles são descartados automaticamente quando você importa uma planilha ou registra o primeiro lançamento real.

## Publicação

Para um cliente acessar fora da sua máquina, publique esta pasta em um servidor Node.js. O comando de produção é:

```bash
npm start
```

Configure estas variáveis no servidor:

```text
PORT=4173
DATA_DIR=/caminho/persistente/para/dados
```

`PORT` pode ser definido automaticamente pela hospedagem. `DATA_DIR` deve apontar para um disco persistente; se não for configurado, os dados ficam em `data/store.json` dentro da pasta do app.

Arquivos de deploy incluídos:

- `Procfile`: útil para hospedagens que detectam apps Node.
- `Dockerfile`: útil para VPS, Render, Railway, Fly.io e outras plataformas com container.

Para uso com login, permissões por cliente e histórico completo, o próximo passo natural é trocar o arquivo JSON por um banco de dados, como PostgreSQL ou Supabase.
