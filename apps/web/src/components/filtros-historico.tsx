'use client';
import { useState } from 'react';
export function useFiltro<T extends { ativo: string; lado: string; status?: string }>(linhas: T[]) {
  const [ativo, setAtivo] = useState('');
  const [status, setStatus] = useState('');
  const [lado, setLado] = useState('');
  const [pagina, setPagina] = useState(0);
  const filtradas = linhas.filter(
    (n) =>
      (!ativo || n.ativo === ativo) &&
      (!status || n.status === status) &&
      (!lado || n.lado === lado),
  );
  const ultima = Math.max(0, Math.ceil(filtradas.length / 10) - 1);
  const atual = Math.min(pagina, ultima);
  const controles = (
    <div className="filtros">
      <label>
        Filtrar ativo
        <select
          value={ativo}
          onChange={(e) => {
            setAtivo(e.target.value);
            setPagina(0);
          }}
        >
          <option value="">Todos</option>
          {[...new Set(linhas.map((n) => n.ativo))].sort().map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
      </label>
      <label>
        Filtrar lado
        <select
          value={lado}
          onChange={(e) => {
            setLado(e.target.value);
            setPagina(0);
          }}
        >
          <option value="">Todos</option>
          <option value="COMPRA">Compra</option>
          <option value="VENDA">Venda</option>
        </select>
      </label>
      {linhas.some((n) => n.status) && (
        <label>
          Filtrar status
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPagina(0);
            }}
          >
            <option value="">Todos</option>
            {['ABERTA', 'PARCIAL', 'EXECUTADA', 'CANCELADA', 'REJEITADA'].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
  const paginacao = (
    <div className="paginacao">
      <button
        type="button"
        className="secundario pequeno"
        disabled={atual === 0}
        onClick={() => setPagina(atual - 1)}
      >
        Anterior
      </button>
      <span>
        {filtradas.length} registros carregados · página {atual + 1} de {ultima + 1}
      </span>
      <button
        type="button"
        className="secundario pequeno"
        disabled={atual === ultima}
        onClick={() => setPagina(atual + 1)}
      >
        Próxima
      </button>
    </div>
  );
  return { linhas: filtradas.slice(atual * 10, atual * 10 + 10), controles, paginacao };
}
