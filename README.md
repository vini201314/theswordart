# Eternal Online

MMORPG de navegador em desenvolvimento, construído com Three.js, Node.js, Express, Socket.IO e SQLite. Mantém a implementação original de mundo, personagens, NPCs, combate, missões, inventário e interface.

## Requisitos

- Node.js 18 ou superior
- npm

## Executar localmente

```sh
npm install
npm start
```

Acesse <http://localhost:3000>. O SQLite cria o banco `data/eternal.db` na primeira execução; mantenha essa pasta em armazenamento persistente no ambiente de hospedagem. Configure `PORT` conforme o provedor.

## Estrutura

- `server/`: servidor autoritativo Socket.IO, lógica do mundo e dados de jogo.
- `public/`: cliente web servido pelo Express.
- `public/js/`: cliente Three.js, interface, efeitos, mundo e áudio.
- `public/css/`: identidade visual e layout responsivo.

## Hospedagem

O processo Node precisa permanecer ativo e permitir WebSocket/Socket.IO. A implantação em hospedagem exclusivamente estática não executa o servidor. Use armazenamento persistente para `data/eternal.db` e configure TLS/proxy para suportar upgrades WebSocket.
