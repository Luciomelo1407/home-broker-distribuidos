import type { HistoricoPrecosDto, PeriodoGrafico, PontoPrecoDto } from '@bolsa/contracts';
import { IsIn } from 'class-validator';
import type { Executor } from '../database/database.service';

export class ConsultaPrecos {
  @IsIn(['5m', '30m', 'tudo']) periodo: PeriodoGrafico = '5m';
}
/** Uma consulta/snapshot, no máximo 301 intervalos; preço permanece NUMERIC no SQL. */
export async function buscarPrecos(
  db: Executor,
  ativo: string,
  periodo: PeriodoGrafico,
): Promise<HistoricoPrecosDto> {
  const segundos = periodo === '5m' ? 300 : periodo === '30m' ? 1800 : null;
  const { rows } = await db.query<PontoPrecoDto & { intervalo: number }>(
    `
 WITH limites AS (
  SELECT greatest(1, ceil(coalesce($2::numeric, extract(epoch FROM (now() AT TIME ZONE 'UTC' - min(executado_em)))) / 300))::integer AS passo
  FROM negocios WHERE ativo_id = (SELECT id FROM ativos WHERE codigo = $1)
 ), base AS (
  SELECT n.*, floor(extract(epoch FROM n.executado_em) / l.passo) * l.passo AS balde, l.passo
  FROM negocios n CROSS JOIN limites l
  WHERE n.ativo_id = (SELECT id FROM ativos WHERE codigo = $1)
   AND ($2::integer IS NULL OR n.executado_em >= now() AT TIME ZONE 'UTC' - make_interval(secs => $2::integer))
 ), grupos AS (
  SELECT balde, passo, min(preco)::text AS minima, max(preco)::text AS maxima,
   (array_agg(preco ORDER BY executado_em, id))[1]::text AS abertura,
   (array_agg(preco ORDER BY executado_em DESC, id DESC))[1]::text AS fechamento,
   sum(quantidade)::text AS volume, count(*)::text AS negocios
  FROM base GROUP BY balde, passo
 )
 SELECT to_char(to_timestamp(balde) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS momento,
  abertura, maxima, minima, fechamento, volume, negocios, passo AS intervalo
 FROM grupos ORDER BY balde LIMIT 301`,
    [ativo, segundos],
  );
  return {
    ativo,
    periodo,
    intervaloSegundos: Number(rows[0]?.intervalo ?? (segundos ? segundos / 300 : 1)),
    pontos: rows.map((p) => ({
      momento: p.momento,
      abertura: p.abertura,
      maxima: p.maxima,
      minima: p.minima,
      fechamento: p.fechamento,
      volume: Number(p.volume),
      negocios: Number(p.negocios),
    })),
  };
}
