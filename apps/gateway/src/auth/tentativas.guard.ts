import { CanActivate, ExecutionContext, Inject, Injectable, Optional } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Redis } from 'ioredis';
import { REDIS_COMANDOS } from '../bus/bus.service';
import { AppError, CodigoErro } from '../common/app-error';

const CONTAR = `local n = redis.call('INCR', KEYS[1]); if n == 1 then redis.call('EXPIRE', KEYS[1], 60) end; return n`;
/** Contadores atômicos compartilhados entre réplicas. X-Forwarded-For não é confiado. */
@Injectable()
export class TentativasGuard implements CanActivate {
  constructor(@Optional() @Inject(REDIS_COMANDOS) private readonly redis?: Redis) {}
  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    // O módulo HTTP de testes substitui o barramento; na aplicação o Redis é global.
    if (!this.redis) return true;
    const req = ctx
      .switchToHttp()
      .getRequest<IncomingMessage & { body?: { nomeUsuario?: unknown } }>();
    const ip = req.socket.remoteAddress ?? 'local';
    const cadastro = req.url?.split('?')[0] === '/auth/cadastro';
    const nome =
      typeof req.body?.nomeUsuario === 'string' ? req.body.nomeUsuario.toLowerCase() : '';
    const hash = (s: string) => createHash('sha256').update(s).digest('hex');
    const limites: [string, number][] = [
      [hash(`${cadastro ? 'cadastro' : 'login'}:${ip}`), cadastro ? 120 : 300],
    ];
    if (!cadastro) limites.push([hash(`${ip}:${nome}`), 10]);
    try {
      for (const [chave, limite] of limites) {
        if (Number(await this.redis.eval(CONTAR, 1, `auth:tentativas:${chave}`)) > limite)
          throw new AppError(
            CodigoErro.LIMITE_TENTATIVAS,
            429,
            'muitas tentativas; aguarde um minuto antes de tentar novamente',
          );
      }
    } catch (e) {
      if (e instanceof AppError) throw e;
      throw new AppError(
        CodigoErro.MERCADO_INDISPONIVEL,
        503,
        'autenticação temporariamente indisponível',
      );
    }
    return true;
  }
}
