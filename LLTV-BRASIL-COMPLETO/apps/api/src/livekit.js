import { AccessToken } from 'livekit-server-sdk';

export async function createParticipantToken({ room, identity, name, role }) {
  const key = process.env.LIVEKIT_API_KEY;
  const secret = process.env.LIVEKIT_API_SECRET;
  if (!key || !secret) throw new Error('LiveKit não configurado: defina LIVEKIT_API_KEY e LIVEKIT_API_SECRET.');
  const token = new AccessToken(key, secret, {
    identity,
    name,
    ttl: '2h',
    metadata: JSON.stringify({ role })
  });
  token.addGrant({
    roomJoin: true,
    room,
    canPublish: role !== 'viewer',
    canSubscribe: true,
    canPublishData: role !== 'viewer'
  });
  return token.toJwt();
}
