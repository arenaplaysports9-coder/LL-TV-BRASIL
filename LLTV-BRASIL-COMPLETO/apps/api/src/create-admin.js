import 'dotenv/config';
import { db } from './db.js';
import { hashPassword } from './auth.js';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => {
  if (v.startsWith('--')) a.push([v.slice(2), arr[i + 1]]);
  return a;
}, []));
const email = args.email?.toLowerCase();
const password = args.password;
if (!email || !password || password.length < 12) {
  console.error('Uso: npm run create-admin -- --email admin@dominio.com --password "SenhaCom12Caracteres+"');
  process.exit(1);
}
const totalUsers = db.prepare('SELECT COUNT(*) AS total FROM users').get().total;
if (totalUsers > 0) { console.error('O cadastro inicial já foi concluído. Use o formulário de primeiro acesso ou a gestão de usuários autenticada.'); process.exit(1); }
const password_hash = await hashPassword(password);
db.prepare('INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,?)')
  .run('Administrador LLTV', email, password_hash, 'admin');
console.log('Administrador criado. Guarde a senha em local seguro.');
