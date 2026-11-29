import { JwtService } from '@nestjs/jwt';
import type { Redis } from 'ioredis';
import type { AppConfig } from '../config/config.module';
import type { DatabaseService } from '../database/database.service';
import { AuthService } from './auth.service';
import { TentativasGuard } from './tentativas.guard';
import type { ExecutionContext } from '@nestjs/common';

const jwt = new JwtService({
  secret: 'segredo-do-teste-de-revogacao',
  signOptions: { expiresIn: '1h' },
});
const ctx = (nome = 'ana') =>
  ({
    switchToHttp: () => ({
      getRequest: () => ({
        socket: { remoteAddress: '127.0.0.1' },
        url: '/auth/login',
        body: { nomeUsuario: nome },
      }),
    }),
  }) as unknown as ExecutionContext;
it('logout revoga o token entre instâncias e nunca guarda JWT em texto', async () => {
  const mapa = new Map<string, string>();
  const redis = {
    get: jest.fn(async (k: string) => mapa.get(k)),
    set: jest.fn(async (k: string, v: string) => {
      mapa.set(k, v);
    }),
  } as unknown as Redis;
  const a = new AuthService({} as DatabaseService, jwt, {} as AppConfig, redis);
  const b = new AuthService({} as DatabaseService, jwt, {} as AppConfig, redis);
  const token = await jwt.signAsync({ sub: 7 });
  expect(await a.verificar(token)).toEqual({ id: 7 });
  await a.sair(token);
  expect(await b.verificar(token)).toBeUndefined();
  expect([...mapa.keys()][0]).toMatch(/^auth:revogado:[0-9a-f]{64}$/);
  expect(redis.set).toHaveBeenCalledWith(expect.any(String), '1', 'EX', expect.any(Number));
});
it('falha do Redis não aceita sessão nem confirma logout', async () => {
  const redis = {
    get: async () => {
      throw Error('fora');
    },
    set: async () => {
      throw Error('fora');
    },
  } as unknown as Redis;
  const auth = new AuthService({} as DatabaseService, jwt, {} as AppConfig, redis);
  const token = await jwt.signAsync({ sub: 7 });
  expect(await auth.verificar(token)).toBeUndefined();
  await expect(auth.sair(token)).rejects.toMatchObject({ httpStatus: 503 });
});
it('limite por identidade e IP é compartilhado pelas réplicas', async () => {
  const contadores = new Map<string, number>();
  const redis = {
    eval: jest.fn(async (_s: string, _n: number, k: string) => {
      const n = (contadores.get(k) ?? 0) + 1;
      contadores.set(k, n);
      return n;
    }),
  } as unknown as Redis;
  const a = new TentativasGuard(redis),
    b = new TentativasGuard(redis);
  for (let i = 0; i < 10; i++) expect(await (i % 2 ? a : b).canActivate(ctx())).toBe(true);
  await expect(b.canActivate(ctx())).rejects.toMatchObject({ httpStatus: 429 });
  expect(await a.canActivate(ctx('bruno'))).toBe(true);
  expect(redis.eval).toHaveBeenCalledWith(
    expect.stringContaining('EXPIRE'),
    1,
    expect.stringMatching(/^auth:tentativas:[0-9a-f]{64}$/),
  );
});
it('falha do limitador não libera tentativas sem proteção', async () => {
  const guard = new TentativasGuard({
    eval: async () => {
      throw Error('fora');
    },
  } as unknown as Redis);
  await expect(guard.canActivate(ctx())).rejects.toMatchObject({ httpStatus: 503 });
});
