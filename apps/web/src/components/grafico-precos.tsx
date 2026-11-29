'use client';
import { useEffect, useRef, useState } from 'react';
import type { HistoricoPrecosDto, PeriodoGrafico } from '@bolsa/contracts';
import { api } from '../api/rest';
import { formatarDinheiro, formatarHora, formatarQuantidade } from '../lib/formato';

export function GraficoPrecos({ ativo, conectado }: { ativo: string; conectado: boolean }) {
  const [periodo, setPeriodo] = useState<PeriodoGrafico>('5m');
  const [dados, setDados] = useState<HistoricoPrecosDto>();
  const [erro, setErro] = useState<string>();
  const [carregando, setCarregando] = useState(true);
  const [indice, setIndice] = useState<number>();
  const [tentativa, setTentativa] = useState(0);
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    let vigente = true;
    let ocupado = false;
    setDados((anterior) =>
      anterior?.ativo === ativo && anterior.periodo === periodo ? anterior : undefined,
    );
    setIndice(undefined);
    setCarregando(true);
    setErro(undefined);
    const buscar = async () => {
      if (ocupado) return;
      ocupado = true;
      try {
        const d = await api.precos(ativo, periodo);
        if (vigente) {
          setDados(d);
          setErro(undefined);
        }
      } catch (e) {
        if (vigente) setErro(e instanceof Error ? e.message : 'histórico indisponível');
      } finally {
        ocupado = false;
        if (vigente) setCarregando(false);
      }
    };
    void buscar();
    const timer = conectado ? setInterval(() => void buscar(), 2000) : undefined;
    return () => {
      vigente = false;
      clearInterval(timer);
    };
  }, [ativo, periodo, conectado, tentativa]);
  const pontos = dados?.pontos ?? [];
  const precos = pontos.map((p) => Number(p.fechamento));
  const minimo = Math.min(...precos);
  const maximo = Math.max(...precos);
  const margem = Math.max((maximo - minimo) * 0.12, maximo * 0.001, 0.01);
  const baixo = minimo - margem;
  const alto = maximo + margem;
  const x = (i: number) => 62 + (pontos.length < 2 ? 322 : (i * 644) / (pontos.length - 1));
  const y = (n: number) => 24 + ((alto - n) / (alto - baixo)) * 190;
  const volumeMax = Math.max(1, ...pontos.map((p) => p.volume));
  const atual = pontos[indice ?? pontos.length - 1];
  const linha = precos.map((p, i) => `${i ? 'L' : 'M'} ${x(i)} ${y(p)}`).join(' ');
  return (
    <section className="cartao grafico">
      <div className="topo-livro">
        <h2>Histórico de preços · {ativo}</h2>
        <div className="periodos" aria-label="Período do gráfico">
          {(['5m', '30m', 'tudo'] as const).map((p) => (
            <button
              key={p}
              type="button"
              className="secundario pequeno"
              aria-pressed={periodo === p}
              onClick={() => setPeriodo(p)}
            >
              {p === 'tudo' ? 'Todo o histórico' : p === '5m' ? '5 minutos' : '30 minutos'}
            </button>
          ))}
        </div>
      </div>
      <p className="sutil">
        Negociações da simulação · linha de preços e volume a cada {dados?.intervaloSegundos ?? 1}s
      </p>
      {!conectado && (
        <p className="aviso" role="status">
          Mercado desconectado ou indisponível. Os dados podem estar desatualizados.
        </p>
      )}
      {erro && (
        <p className="erro" role="alert">
          {erro}{' '}
          <button
            type="button"
            className="secundario pequeno"
            onClick={() => setTentativa((n) => n + 1)}
          >
            Tentar novamente
          </button>
        </p>
      )}
      {carregando && <p role="status">Carregando histórico…</p>}
      {!carregando && !erro && pontos.length === 0 && (
        <p className="sutil">
          Ainda não houve negociações neste período. O gráfico aparecerá após o primeiro negócio.
        </p>
      )}
      {pontos.length > 0 && (
        <>
          <svg
            ref={svg}
            viewBox="0 0 740 310"
            role="img"
            aria-label={`Evolução de ${ativo}, ${pontos.length} intervalos negociados`}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                e.preventDefault();
                setIndice((i) =>
                  Math.max(
                    0,
                    Math.min(
                      pontos.length - 1,
                      (i ?? pontos.length - 1) + (e.key === 'ArrowLeft' ? -1 : 1),
                    ),
                  ),
                );
              }
            }}
            onPointerMove={(e) => {
              const box = svg.current?.getBoundingClientRect();
              if (box)
                setIndice(
                  Math.max(
                    0,
                    Math.min(
                      pontos.length - 1,
                      Math.round(
                        ((((e.clientX - box.left) / box.width) * 740 - 62) / 644) *
                          (pontos.length - 1),
                      ),
                    ),
                  ),
                );
            }}
          >
            {[0, 0.5, 1].map((t) => {
              const valor = baixo + (alto - baixo) * t;
              return (
                <g key={t}>
                  <line x1="62" x2="706" y1={y(valor)} y2={y(valor)} className="linha-grade" />
                  <text x="4" y={y(valor) + 4}>
                    {valor.toFixed(2)}
                  </text>
                </g>
              );
            })}
            {pontos.map((p, i) => (
              <rect
                key={p.momento}
                x={x(i) - Math.max(1, 600 / pontos.length) / 2}
                y={275 - (p.volume / volumeMax) * 40}
                width={Math.max(1, 600 / pontos.length)}
                height={(p.volume / volumeMax) * 40}
                className="barra-volume"
              />
            ))}
            <path d={linha} className="linha-preco" />
            {atual && (
              <circle
                cx={x(Math.min(indice ?? pontos.length - 1, pontos.length - 1))}
                cy={y(Number(atual.fechamento))}
                r="4"
                className="ponto-preco"
              />
            )}
            <text x="62" y="300">
              {formatarHora(pontos[0]!.momento)}
            </text>
            <text x="706" y="300" textAnchor="end">
              {formatarHora(pontos[pontos.length - 1]!.momento)}
            </text>
          </svg>
          {atual && (
            <p className="detalhe-grafico" aria-live="polite">
              {new Date(atual.momento).toLocaleString('pt-BR')} · Fechamento{' '}
              <strong>{formatarDinheiro(atual.fechamento)}</strong> · Mín.{' '}
              {formatarDinheiro(atual.minima)} · Máx. {formatarDinheiro(atual.maxima)} · Volume{' '}
              {formatarQuantidade(atual.volume)} ações
            </p>
          )}
          <p className="sutil">
            Toque no gráfico ou use as setas do teclado para consultar os pontos. Intervalos sem
            negócios não geram preços novos.
          </p>
        </>
      )}
    </section>
  );
}
