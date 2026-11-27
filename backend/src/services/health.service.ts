import { prisma } from '../config/prisma';
import { logger } from '../config/logger';

export interface HealthStatus {
  status: 'ok' | 'degraded';
  time: string;
  db: 'up' | 'down';
}

export async function checkHealth(): Promise<HealthStatus> {
  let db: 'up' | 'down' = 'down';

  try {
    await prisma.$queryRaw`SELECT 1`;
    db = 'up';
  } catch (error) {
    logger.warn({ err: error }, 'Database health check failed');
  }

  return {
    status: db === 'up' ? 'ok' : 'degraded',
    time: new Date().toISOString(),
    db,
  };
}
