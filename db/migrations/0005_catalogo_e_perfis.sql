-- Novos ativos virtuais: os nomes remetem a setores reais; preços são da simulação.
INSERT INTO ativos (codigo, nome_empresa, preco_inicial, preco_referencia, preco_atual) VALUES
 ('PETR4', 'Petróleo Brasil (simulada)', 38.00, 38.00, 38.00),
 ('VALE3', 'Mineração Brasil (simulada)', 62.00, 62.00, 62.00),
 ('ITUB4', 'Banco Digital (simulada)', 32.00, 32.00, 32.00),
 ('WEGE3', 'Motores e Automação (simulada)', 45.00, 45.00, 45.00),
 ('ABEV3', 'Bebidas Brasil (simulada)', 13.00, 13.00, 13.00);

-- A emissão inicial de ABC3 é conservada pelas negociações. Seu total dividido pelo
-- número de investidores recupera ACOES_INICIAIS, inclusive em ambientes com valor
-- diferente de 1000. Recusa totais não divisíveis em vez de arredondar a quantidade.
DO $$
DECLARE pessoas bigint; total bigint; dotacao integer;
BEGIN
 SELECT count(*) INTO pessoas FROM investidores;
 IF pessoas > 0 THEN
  SELECT coalesce(sum(p.quantidade_disponivel::bigint + p.quantidade_reservada), 0)
   INTO total FROM posicoes p JOIN ativos a ON a.id = p.ativo_id WHERE a.codigo = 'ABC3';
  IF total % pessoas <> 0 THEN
   RAISE EXCEPTION 'Dotação histórica heterogênea: revisar a emissão dos novos ativos antes da migração';
  END IF;
  dotacao := (total / pessoas)::integer;
  INSERT INTO posicoes (investidor_id, ativo_id, quantidade_disponivel, preco_medio)
   SELECT i.id, a.id, dotacao, a.preco_inicial
   FROM investidores i CROSS JOIN ativos a
   WHERE a.codigo IN ('PETR4', 'VALE3', 'ITUB4', 'WEGE3', 'ABEV3')
   ON CONFLICT (investidor_id, ativo_id) DO NOTHING;
 END IF;
END $$;

-- Somente dados de apresentação e preferências, separados da conta financeira.
CREATE TABLE perfis_investidor (
 investidor_id integer PRIMARY KEY REFERENCES investidores(id),
 nome_exibicao varchar(60) NOT NULL,
 experiencia varchar(20) NOT NULL CHECK (experiencia IN ('iniciante','intermediario','avancado')),
 objetivo varchar(20) NOT NULL CHECK (objetivo IN ('aprender','praticar')),
 aceite_simulacao_em timestamp NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON perfis_investidor TO gateway_app;
