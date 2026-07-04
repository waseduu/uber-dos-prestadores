import Redis from 'ioredis';
import dotenv from 'dotenv';
dotenv.config();

export const redis = new Redis(process.env.REDIS_URL);

export const SERVICE_CHANNEL = 'service:requests';
export const CHAT_CHANNEL = 'chat:messages';
export const LOCATION_CHANNEL = 'location:updates';

export function publish(channel, message) {
  return redis.publish(channel, JSON.stringify(message));
}
