-- Ambiente de teste com dotação uniforme; parâmetros vêm do .env pelo runner.
BEGIN ISOLATION LEVEL REPEATABLE READ;
CREATE OR REPLACE TEMP VIEW verificacao_financeira AS
 SELECT 'dinheiro' AS item,
   coalesce(sum(saldo_disponivel+saldo_reservado),0)=count(*)*:saldo_inicial AS confere
 FROM investidores
 UNION ALL
 SELECT 'emissão '||a.codigo,
   coalesce(sum(p.quantidade_disponivel::bigint+p.quantidade_reservada),0)
    = (SELECT count(*) FROM investidores)*:acoes_iniciais
 FROM ativos a LEFT JOIN posicoes p ON p.ativo_id=a.id GROUP BY a.codigo
 UNION ALL
 SELECT 'reservas de dinheiro',
   coalesce((SELECT sum(saldo_reservado) FROM investidores),0)
    = coalesce((SELECT sum(preco_limite*(quantidade-quantidade_executada)) FROM ordens WHERE lado='compra' AND status IN ('ABERTA','PARCIAL')),0)
 UNION ALL
 SELECT 'reservas de ações', NOT EXISTS (
   SELECT 1 FROM posicoes p FULL JOIN (
     SELECT investidor_id,ativo_id,sum(quantidade-quantidade_executada) AS reserva
     FROM ordens WHERE lado='venda' AND status IN ('ABERTA','PARCIAL') GROUP BY investidor_id,ativo_id
   ) o ON o.investidor_id=p.investidor_id AND o.ativo_id=p.ativo_id
   WHERE coalesce(p.quantidade_reservada,0)<>coalesce(o.reserva,0)
 )
 UNION ALL
 SELECT 'nada negativo', NOT EXISTS (SELECT 1 FROM investidores WHERE saldo_disponivel<0 OR saldo_reservado<0)
  AND NOT EXISTS(SELECT 1 FROM posicoes WHERE quantidade_disponivel<0 OR quantidade_reservada<0);
TABLE verificacao_financeira;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM verificacao_financeira WHERE NOT confere OR confere IS NULL) THEN
  RAISE EXCEPTION 'Conservação financeira ou reservas inconsistentes';
 END IF;
END $$;
ROLLBACK;
