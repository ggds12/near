# NEAR na nuvem

Guia para instalar o NEAR em uma VPS com Docker. Todos os comandos no servidor são executados dentro da pasta `deploy`.

```
navegador ou agente → Caddy (HTTPS, portas 80 e 443) → NEAR (interface, API e MCP) → deploy/data/workspace.sqlite
```

O contêiner do NEAR não publica porta alguma. Só o Caddy recebe conexões de fora. O banco, os anexos e as cópias diárias ficam em `deploy/data`, que o Git ignora.

## Antes de instalar

- Um registro DNS do tipo A aponta o domínio para o IP da VPS. O Caddy precisa disso para emitir o certificado.
- As portas 80 e 443 estão livres. Se outro site já usa a VPS, remova o serviço `caddy` e configure o proxy existente para encaminhar o domínio ao NEAR. Esse proxy precisa acrescentar o endereço do visitante ao fim de `X-Forwarded-For`, porque o limite de tentativas de login depende dele.
- O firewall libera apenas 80, 443 e a porta do SSH, que aceita somente chave.

## Instalar

```bash
cp example.env .env          # preencha NEAR_DOMAIN
mkdir -p data && sudo chown 1000:1000 data && sudo chmod 700 data
docker compose build
```

Se for trazer dados de outro computador, ainda não inicie. Numa instalação sem dados, pule a próxima seção: rode `docker compose up -d`, abra o link que aparece em `docker compose logs near` e crie a primeira conta. O link vale uma vez, por 7 dias, e um novo é gerado a cada reinício enquanto não houver conta.

## Levar os dados

No computador de origem, pare o NEAR e gere um banco novo. O original é aberto só para leitura e não muda.

```bash
node server/migrate.ts .near/workspace.sqlite /caminho/pasta-nova \
  --team Principal --project Lancamento \
  --person "Nome:owner:Principal,Lancamento" \
  --person "Outro nome:editor:Lancamento"
```

- `--team` recebe todo o conteúdo do espaço pessoal. Cada `--project` cria uma equipe separada, com um projeto vazio de mesmo nome. O isolamento é por equipe, portanto quem está só em Lancamento não vê Principal.
- A conta original vira dona de todas as equipes. As outras ficam reservadas até a pessoa usar o próprio link.
- O comando mostra quantas tarefas, documentos e anexos foram levados. Confira antes de seguir.

Copie o `workspace.sqlite` gerado para `deploy/data` no servidor e inicie:

```bash
sudo chown 1000:1000 data/workspace.sqlite && sudo chmod 600 data/workspace.sqlite
docker compose up -d
docker compose ps            # near deve aparecer como healthy
```

## Pessoas e senhas

```bash
docker compose exec near node server/admin.ts people
docker compose exec near node server/admin.ts link "Nome"
```

O segundo comando cria um link de uso único, válido por 7 dias, em que a pessoa define e-mail e senha. Envie em particular. Para quem perdeu a senha, o mesmo comando recupera a conta: ao usar o link, as sessões e as chaves de acesso antigas dessa pessoa deixam de valer.

Para alguém novo, use **Teams & access → Members → Create invite** na interface.

## GitHub e agentes

- **GitHub:** crie um token _fine-grained_ limitado a um repositório, com leitura de **Contents** e **Pull requests**, e coloque em `NEAR_GITHUB_TOKEN`. Depois execute `docker compose up -d`.
- **MCP:** cada pessoa cria a própria chave em **Settings → Integrations → NEAR MCP**. O endereço é `https://SEU-DOMINIO/mcp` e a chave vai no cabeçalho `Authorization: Bearer`. O agente tem as mesmas permissões da pessoa.

## Vertra Cloud

Funciona como aplicativo Node.js 26 comum, sem Docker. Aplicativos com endereço na web exigem 512 MB.

- Compile antes de enviar (`npm run build`) e envie `package.json`, `package-lock.json`, `server`, `src` e `dist`. Nunca envie bancos de dados em uma atualização.
- Início: `node server/main.ts`.
- `NEAR_ORIGIN`: o endereço exato que a Vertra mostrar, que pode incluir a região, como `https://nome.sp1.vertraweb.app`.
- `NEAR_DATA=data`
- `NEAR_LIVE_PADDING=4096`: o proxy da Vertra segura avisos pequenos, e sem isto uma pessoa não vê a mudança da outra.
- O link da primeira conta aparece nos logs do aplicativo.
- As cópias diárias ficam no mesmo servidor. Baixe snapshots pela API para guardar fora.

### Publicar a cada `feat:` ou `fix:`

Na `main`, depois que todos os testes passam, o GitHub executa `deploy/vertra.ts`:

1. Pede à Vertra um snapshot do aplicativo com os dados. Sem snapshot pronto, nada é enviado.
2. Envia o código e reinicia. A pasta `data` nunca entra no envio.
3. Ao iniciar uma versão nova, o servidor copia o banco para `data/backups/before-<versão>.sqlite` antes de abri-lo e mantém as 5 cópias mais recentes.
4. Espera o site responder com a versão nova. Se ele não responder, volta ao código anterior e a execução fica vermelha. Os dados não são alterados pela volta.

Para ligar, crie no GitHub o ambiente `site`, liberado só para a `main`, com estes segredos:

| Segredo | Valor |
|---|---|
| `VERTRA_API_KEY` | Chave da Vertra só com `apps:read`, `apps:write`, `apps:files`, `snapshots:read` e `snapshots:write` |
| `VERTRA_APP_ID` | ID do aplicativo |
| `VERTRA_WORKSPACE_ID` | Só se o aplicativo estiver em um workspace |
| `NEAR_URL` | Endereço do site, igual a `NEAR_ORIGIN` |

Por último, crie a variável do repositório `NEAR_DEPLOY` com o valor `vertra`. Sem ela, nada é publicado. Apague-a para desligar.

Não ligue ao mesmo tempo o deploy automático do painel da Vertra: ele publicaria antes dos testes e sem snapshot.

Cada publicação usa um snapshot manual da cota do plano, e eles são apagados após 30 dias. Para voltar também os dados, restaure o snapshot pelo painel. **Isso descarta tudo o que foi feito depois dele.**

## Atualizar

```bash
git pull
docker compose up -d --build
```

## Backup

O servidor grava uma cópia verificada por dia em `data/backups` e mantém as 14 mais recentes. **Elas ficam na mesma VPS** e não protegem contra a perda do servidor. Copie essa pasta, criptografada, para outro lugar. O banco contém todos os dados da equipe.

Para restaurar, use a data desejada:

```bash
docker compose stop near
sudo mkdir -p data/anterior && sudo mv data/workspace.sqlite* data/anterior/
sudo cp data/backups/near-AAAA-MM-DD.sqlite data/workspace.sqlite
sudo chown 1000:1000 data/workspace.sqlite && sudo chmod 600 data/workspace.sqlite
docker compose start near
```
