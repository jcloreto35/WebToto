# Configuração do Firebase no WebToto

## Ativar a criação de salas

1. No [Firebase Console](https://console.firebase.google.com/project/webtoto-df9e4/authentication), abra Authentication. Se aparecer **Começar**, clique para iniciar.
2. Em **Método de login**, abra **Anônimo**, habilite e salve.
3. Em **Realtime Database → Regras**, cole o conteúdo de `database.rules.json` e publique.
4. Recarregue o jogo. O indicador na lista de salas deve mostrar **Conectado**.

O login anônimo cria um identificador temporário para cada navegador. As regras usam esse identificador para controlar a criação de salas, a entrada dos jogadores e a atualização das partidas.

## Publicação

Para o GitHub Pages, publique o conteúdo do projeto no mesmo diretório do `index.html`, incluindo os arquivos JavaScript, CSS e a imagem de fundo. O arquivo `database.rules.json` precisa ser publicado separadamente nas regras do Firebase para produzir efeito no banco.

## Limpeza de salas abandonadas

Publique primeiro `database.rules.json` em **Realtime Database → Regras**. Depois publique a versão atual do site, incluindo `room-presence.js` e `firebase-client.js`.

Cada aba registra sua conexão. Ao desconectar, o Firebase remove esse registro e grava o horário da última saída. Uma sala sem conexões por mais de dois minutos fica elegível para exclusão. A limpeza verifica novamente a sala em uma transação antes de apagar. A sala é ocultada da lista pública enquanto não há jogadores conectados.

Um navegador conectado ao jogo verifica salas expiradas a cada 30 segundos. Se ninguém estiver com o jogo aberto, a exclusão acontece na próxima conexão. Para exclusão em horário fixo sem navegadores ativos, é necessário executar a limpeza em um servidor, por exemplo com uma Cloud Function agendada.

Salas antigas sem registros de conexão e com jogadores cadastrados usam uma tolerância de 24 horas desde a entrada do jogador. Salas antigas sem jogadores podem ser removidas após dois minutos da criação. A limpeza automática de segredos de salas privadas pertencentes a outros usuários exige um backend com privilégios administrativos.

## Funcionamento da partida

O anfitrião calcula a posição da bola e sincroniza o estado pelo Realtime Database. Os demais jogadores enviam seus controles e recebem o estado compartilhado. Para resultados competitivos confiáveis, a simulação e a validação precisam rodar em um servidor confiável.
