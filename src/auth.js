import { scryptSync, randomBytes, timingSafeEqual, createHmac } from 'node:crypto';

export const hashPassword = (password) => {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${scryptSync(password, salt, 32).toString('hex')}`;
};
export const checkPassword = (password, stored) => {
  const [salt, hash] = String(stored).split(':');
  return timingSafeEqual(scryptSync(password, Buffer.from(salt, 'hex'), 32), Buffer.from(hash, 'hex'));
};
const mac = (data, secret) => createHmac('sha256', secret).update(data).digest('base64url');
export const sign = (payload, secret) => {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${data}.${mac(data, secret)}`;
};
export const verify = (token, secret) => {
  const [data, sig] = String(token || '').split('.');
  if (!data || !sig) return null;
  const good = Buffer.from(mac(data, secret));
  if (good.length !== sig.length || !timingSafeEqual(good, Buffer.from(sig))) return null;
  const payload = JSON.parse(Buffer.from(data, 'base64url'));
  return payload.exp > Date.now() ? payload : null;
};
