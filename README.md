# AgroVision AI

Sistema de gestão de gado de corte desenvolvido como Trabalho de Graduação em Análise e Desenvolvimento de Sistemas na FATEC Araçatuba. Permite cadastrar fazendas, organizar rebanhos, registrar pesagens e acompanhar o ganho de peso e a lotação das pastagens.

Esta edição roda localmente com Docker Compose. **O primeiro acesso começa com o banco vazio.** O sistema cria as tabelas automaticamente e permite cadastrar uma conta sem chaves de mapa.

## 1. Preparar o computador

- **Windows** — instale e abra o [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/) com o mecanismo de contêineres Linux. Use o PowerShell.
- **Linux** — instale o [Docker Engine](https://docs.docker.com/engine/install/) com o [plugin Docker Compose](https://docs.docker.com/compose/install/linux/), ou use o Docker Desktop. Abra o terminal com um usuário que tenha acesso ao Docker.

Confirme que o Docker está em execução e que o Compose está disponível.

```sh
docker info
docker compose version
```

Use uma versão atual do Compose com suporte a `--wait` e ao BuildKit. A primeira execução precisa de internet para baixar as imagens e dependências. Java, Maven, Node.js, Angular CLI e MySQL são instalados dentro das imagens.

## 2. Obter o código e criar o arquivo de configuração

[Baixe o ZIP desta entrega](https://github.com/JoaoBessegatto/agrovision-ai/archive/refs/heads/entrega/tcc.zip), extraia a pasta e abra o terminal onde estão `compose.yaml` e `.env.example`. Se já recebeu a pasta da banca, use essa mesma pasta.

Quem preferir usar Git pode executar os dois comandos abaixo em vez de baixar o ZIP.

```sh
git clone --depth 1 --branch entrega/tcc https://github.com/JoaoBessegatto/agrovision-ai.git agrovision-tcc
cd agrovision-tcc
```

Na primeira execução, copie o modelo conforme o sistema operacional. Se já houver um `.env`, preserve o arquivo para manter as configurações do banco.

**Windows · PowerShell**

```powershell
Copy-Item .env.example .env
```

**Linux · terminal**

```bash
cp .env.example .env
```

Os valores de exemplo permitem uma demonstração local com dados fictícios. Para usar os mapas, veja a seção de configuração abaixo.

## 3. Iniciar no Windows ou Linux

```sh
docker compose up --build -d --wait
docker compose ps
```

A primeira compilação pode levar alguns minutos. Aguarde os quatro serviços ficarem saudáveis (`healthy`).

| Serviço | Como acessar | Função |
| --- | --- | --- |
| Frontend | [localhost:4200](http://localhost:4200) | Interface Angular servida pelo Nginx |
| Mailpit | [localhost:8025](http://localhost:8025) | Caixa de entrada local para os convites de funcionários |
| Backend | Pelo caminho `/api` da aplicação | API Spring Boot com Java 21 |
| MySQL | Rede interna do Compose | Banco de dados MySQL 8.4 |

Somente a aplicação e a caixa de entrada têm portas publicadas no computador. Os convites ficam no Mailpit e não chegam a endereços de e-mail externos.

## 4. Testar o primeiro acesso

1. Abra [Criar conta](http://localhost:4200/cadastro), preencha o formulário e entre com o e-mail e a senha cadastrados.
2. Complete o perfil de produtor e cadastre uma fazenda. Use dados fictícios para a avaliação.
3. Na etapa de demarcação, escolha **Fazer depois** se estiver sem as chaves de mapa.
4. Crie um rebanho e cadastre um animal com o peso inicial. Registre outra pesagem em uma data posterior para conferir a evolução do peso.
5. Para testar um convite de funcionário, envie o convite na aplicação e abra a mensagem no [Mailpit](http://localhost:8025).

## Configuração do .env

| Variável | Uso |
| --- | --- |
| `APP_PORT` | Porta da aplicação, inicialmente `4200`. Também define a porta dos links de convite. |
| `MAILPIT_PORT` | Porta da caixa de entrada, inicialmente `8025`. |
| `DB_NAME` | Nome do banco criado no primeiro uso. |
| `DB_USER` | Usuário da aplicação no MySQL. Escolha um nome diferente de `root`. |
| `DB_PASSWORD` | Senha desse usuário, definida ao inicializar o banco. |
| `JWT_SECRET` | Chave de assinatura dos tokens de acesso em Base64. Ao substituí-la, codifique pelo menos 32 bytes aleatórios. |
| `MAPBOX_ACCESS_TOKEN` | Token público do [Mapbox](https://account.mapbox.com/access-tokens/), iniciado por `pk.`, para o mapa da fazenda. |
| `MAPTILER_API_KEY` | Chave pública do [MapTiler](https://cloud.maptiler.com/account/keys/) para imagens de satélite. O mapa de piquetes usa as duas chaves. |

As chaves dos mapas são opcionais para iniciar o sistema. Elas ficam visíveis no navegador. Use somente chaves públicas e, se houver restrição por origem, autorize a URL local da aplicação. Depois de preencher o `.env`, execute `docker compose up -d --wait` e recarregue a página.

Os valores do modelo são públicos e destinados a testes locais. Mantenha o `.env` fora do Git e do arquivo de entrega. Preserve `DB_NAME`, `DB_USER` e `DB_PASSWORD` ao reutilizar o banco. Alterar o arquivo não atualiza um usuário já criado no MySQL.

## Parar, retomar e diagnosticar

Execute os comandos na pasta de `compose.yaml`.

| Objetivo | Comando |
| --- | --- |
| Parar e manter os dados | `docker compose down` |
| Retomar com os mesmos dados | `docker compose up -d --wait` |
| Recompilar após alterar o código | `docker compose up --build -d --wait` |
| Conferir o estado dos serviços | `docker compose ps -a` |
| Ver os últimos registros da API | `docker compose logs --tail=80 backend` |
| Validar a configuração sem exibir senhas | `docker compose config -q` |

- **Porta ocupada** — altere `APP_PORT` ou `MAILPIT_PORT` no `.env`, inicie novamente e use a nova porta no navegador.
- **Variável obrigatória ausente** — confira se o arquivo se chama `.env`, sem a extensão `.txt`, e se está ao lado de `compose.yaml`.
- **Falha na inicialização** — confira `docker compose ps -a` e consulte os registros do serviço com falha, por exemplo `docker compose logs --tail=80 mysql`. Evite compartilhar logs com credenciais.
- **Mapa indisponível** — confirme as chaves, a conexão com a internet e a origem autorizada. Os demais módulos podem ser avaliados sem o mapa.

O Compose mantém o banco e as mensagens em volumes do projeto `agrovision-tcc`. **O comando `docker compose down -v` apaga os dois volumes e todos os dados locais dessa instalação.** Use-o apenas para reiniciar a demonstração do zero.
