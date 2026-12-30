# Configuração do Firebase no WebToto

## Ativar a criação de salas

1. No [Firebase Console](https://console.firebase.google.com/project/webtoto-df9e4/authentication), abra Authentication. Se aparecer **Começar**, clique para iniciar.
2. Em **Método de login**, abra **Anônimo**, habilite e salve.
3. Em **Realtime Database → Regras**, cole o conteúdo de `database.rules.json` e publique.
4. Recarregue o jogo. O indicador na lista de salas deve mostrar **Conectado**.

O login anônimo cria um identificador temporário para cada navegador. As regras usam esse identificador para controlar a criação de salas, a entrada dos jogadores e a atualização das partidas.

## Publicação

Para o GitHub Pages, inclua `index.html`, `room-ui.js`, `firebase-client.js`, `training.js`, `training.css`, `match-viewport.js` e `match-viewport.css` no mesmo diretório. O arquivo `database.rules.json` precisa ser publicado nas regras do Firebase para produzir efeito no banco.

## Funcionamento da partida

O anfitrião calcula a posição da bola e sincroniza o estado pelo Realtime Database. Os demais jogadores enviam seus controles e recebem o estado compartilhado. Para resultados competitivos confiáveis, a simulação e a validação precisam rodar em um servidor confiável.
