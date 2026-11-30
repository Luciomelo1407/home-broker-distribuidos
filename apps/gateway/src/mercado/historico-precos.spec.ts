import { EMPTY } from 'rxjs';
import type { DatabaseService } from '../database/database.service';
import { MercadoService } from './mercado.service';
import { buscarPrecos, ConsultaPrecos } from './historico-precos';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

it('consultas concorrentes do mesmo gráfico compartilham a consulta e cache expira', async () => {
  jest.useFakeTimers();
  try {
    const query = jest.fn(async () => ({ rows: [] }));
    const s = new MercadoService({ query } as unknown as DatabaseService, { resultados$: EMPTY });
    await Promise.all(Array.from({ length: 50 }, () => s.historico('ABC3', '5m')));
    expect(query).toHaveBeenCalledTimes(1);
    await s.historico('ABC3', '30m');
    expect(query).toHaveBeenCalledTimes(2);
    jest.advanceTimersByTime(1501);
    await s.historico('ABC3', '5m');
    expect(query).toHaveBeenCalledTimes(3);
  } finally {
    jest.useRealTimers();
  }
});
it('falha não envenena o cache do gráfico', async () => {
  const query = jest
    .fn()
    .mockRejectedValueOnce(Error('banco fora'))
    .mockResolvedValue({ rows: [] });
  const s = new MercadoService({ query } as unknown as DatabaseService, { resultados$: EMPTY });
  await expect(s.historico('ABC3', '5m')).rejects.toThrow();
  expect((await s.historico('ABC3', '5m')).pontos).toEqual([]);
  expect(query).toHaveBeenCalledTimes(2);
});
it('retorna preços decimais e converte contadores, sem fabricar pontos', async () => {
  const query = jest.fn(async () => ({
    rows: [
      {
        momento: '2026-11-30T10:00:00.000Z',
        abertura: '25.01',
        maxima: '25.03',
        minima: '25.00',
        fechamento: '25.02',
        volume: '120',
        negocios: '3',
        intervalo: 6,
      },
    ],
  }));
  const d = await buscarPrecos({ query } as unknown as DatabaseService, 'ABC3', '30m');
  expect(d.pontos[0]).toMatchObject({ fechamento: '25.02', volume: 120, negocios: 3 });
  expect(d.intervaloSegundos).toBe(6);
  expect(query.mock.calls[0]).toBeDefined();
});
it.each(['1d', '5m; DROP TABLE ativos', '', 42])('recusa período inválido %s', async (periodo) => {
  expect((await validate(plainToInstance(ConsultaPrecos, { periodo }))).length).toBeGreaterThan(0);
});
