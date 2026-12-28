import { Request, Response, NextFunction } from 'express';

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

function obterIpReal(req: Request): string {
  const cfIp = req.headers['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) return cfIp.trim();

  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }

  return req.ip || req.socket.remoteAddress || 'unknown';
}

export function createRateLimiter(options: { windowMs: number; maxRequests: number; prefix: string }) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = obterIpReal(req);
    const key = `${options.prefix}:${ip}`;
    const agora = Date.now();
    const existente = buckets.get(key);

    if (!existente || agora > existente.resetAt) {
      buckets.set(key, { count: 1, resetAt: agora + options.windowMs });
      next();
      return;
    }

    existente.count += 1;
    if (existente.count > options.maxRequests) {
      res.status(429).json({
        sucesso: false,
        mensagem: 'Muitas requisições em pouco tempo. Aguarde alguns instantes e tente novamente.'
      });
      return;
    }

    next();
  };
}
