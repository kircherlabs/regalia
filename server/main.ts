import { roomServer } from './http.ts';

const defaults = ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173', 'http://127.0.0.1:4173'];
const allow = process.env.CORS_ORIGINS?.split(',').map(value => value.trim()).filter(Boolean) || defaults;
const port = Number(process.env.PORT || 8787);
const host = process.env.HOST || '127.0.0.1';
roomServer(process.env.DATABASE_PATH || 'rooms.sqlite', allow).listen(port, host, () => {
  console.log('Regalia rooms are listening on ' + host + ':' + port);
});


