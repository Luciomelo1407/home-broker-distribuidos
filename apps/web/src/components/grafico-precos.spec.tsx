// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { api } from '../api/rest';
import { GraficoPrecos } from './grafico-precos';
import { pendente } from '../test/apoio';
import type { HistoricoPrecosDto } from '@bolsa/contracts';
const dado = (ativo: string): HistoricoPrecosDto => ({
  ativo,
  periodo: '5m',
  intervaloSegundos: 1,
  pontos: [
    {
      momento: '2026-11-30T12:00:00Z',
      abertura: '25.00',
      maxima: '26.00',
      minima: '24.00',
      fechamento: '25.50',
      volume: 50,
      negocios: 3,
    },
  ],
});
describe('histórico de preços', () => {
  it('recupera histórico ao montar e permite mudar o período', async () => {
    const buscar = vi.spyOn(api, 'precos').mockResolvedValue(dado('ABC3'));
    render(<GraficoPrecos ativo="ABC3" conectado />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByRole('img').getAttribute('aria-label')).toContain('ABC3');
    expect(screen.getByText(/Fechamento/).textContent).toContain('25,50');
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '30 minutos' })));
    expect(buscar).toHaveBeenLastCalledWith('ABC3', '30m');
  });
  it('resposta atrasada do ativo anterior não substitui o novo', async () => {
    const antiga = pendente<HistoricoPrecosDto>();
    vi.spyOn(api, 'precos').mockReturnValueOnce(antiga.promessa).mockResolvedValue(dado('VALE3'));
    const { rerender } = render(<GraficoPrecos ativo="ABC3" conectado />);
    rerender(<GraficoPrecos ativo="VALE3" conectado />);
    await act(async () => {
      await Promise.resolve();
      antiga.resolver(dado('ABC3'));
    });
    expect(screen.getByRole('img').getAttribute('aria-label')).toContain('VALE3');
  });
  it('ausência de negócios não gera cotação ou gráfico fictício', async () => {
    vi.spyOn(api, 'precos').mockResolvedValue({ ...dado('ABC3'), pontos: [] });
    render(<GraficoPrecos ativo="ABC3" conectado={false} />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByText(/Ainda não houve negociações/)).toBeDefined();
    expect(screen.getByRole('status').textContent).toContain('desatualizados');
  });
  it('rajadas não se sobrepõem e desmontagem interrompe polling', async () => {
    vi.useFakeTimers();
    const p = pendente<HistoricoPrecosDto>();
    const buscar = vi.spyOn(api, 'precos').mockReturnValue(p.promessa);
    const { unmount } = render(<GraficoPrecos ativo="ABC3" conectado />);
    await act(async () => vi.advanceTimersByTimeAsync(10000));
    expect(buscar).toHaveBeenCalledTimes(1);
    unmount();
    await act(async () => {
      p.resolver(dado('ABC3'));
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(buscar).toHaveBeenCalledTimes(1);
  });
});
