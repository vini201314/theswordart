# Eternal Online

MMORPG de navegador em desenvolvimento, construído com Three.js, Node.js, Express, Socket.IO e MySQL gerenciado. Mantém a implementação original de mundo, personagens, NPCs, combate, missões, inventário e interface.

## Requisitos

- Node.js 22 ou superior
- npm 10.9.9

## Executar localmente

```sh
npm ci
npm run dev
```

Configure `DATABASE_URL` com uma URL MySQL compatível. A aplicação cria a tabela `chars` na primeira execução; configure `PORT` conforme o ambiente. O endpoint `/healthz` consulta o banco.

## Estrutura

- `server/`: servidor autoritativo Socket.IO, lógica do mundo e dados de jogo.
- `public/`: cliente web servido pelo Express.
- `public/js/`: cliente Three.js, interface, efeitos, mundo e áudio.
- `public/css/`: identidade visual e layout responsivo.

## Hospedagem

O container serve cliente e Socket.IO pelo mesmo processo Node. Personagens são persistidos no MySQL. O estado da simulação e as conexões ficam em memória no processo. A hospedagem escolhida é Autoscale sem Reserved; jogadores podem cair em instâncias diferentes e perder a continuidade do mundo ou da conexão.
