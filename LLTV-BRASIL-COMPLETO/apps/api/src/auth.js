import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

const secret = () => {
  const value = process.env.JWT_SECRET;
  if (!value || value.length < 32) throw new Error('JWT_SECRET deve ter pelo menos 32 caracteres.');
  return value;
};
export const hashPassword = (password) => bcrypt.hash(password, 12);
export const verifyPassword = (password, hash) => bcrypt.compare(password, hash);
export const signToken = (user) => jwt.sign(
  { sub: user.id, role: user.role, tenantId: user.tenant_id },
  secret(), { expiresIn: '8h', issuer: 'lltv-api' }
);
export function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) return res.status(401).json({ error: 'Autenticação necessária.' });
    req.auth = jwt.verify(token, secret(), { issuer: 'lltv-api' });
    next();
  } catch {
    return res.status(401).json({ error: 'Sessão inválida ou expirada.' });
  }
}
export const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.auth?.role) ? next() : res.status(403).json({ error: 'Permissão insuficiente.' });
