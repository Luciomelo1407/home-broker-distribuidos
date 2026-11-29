import { api, ErroApi } from '../api/rest';
import type { Acao, FonteLeitura } from './reducer';

/** RF-004: respostas anteriores à troca de sessão e consultas superadas são descartadas. */
export class LeiturasPainel {
  private ativa = true;
  private cursor?: { antesOrdem: number; antesNegocio: number };
  private versoes: Record<FonteLeitura | 'anteriores', number> = {
    carteira: 0,
    historico: 0,
    mercado: 0,
    anteriores: 0,
  };

  constructor(
    private readonly token: string,
    private readonly emitir: (acao: Acao) => void,
    private readonly perderSessao: () => void,
    private readonly cliente: Pick<typeof api, 'carteira' | 'historico' | 'mercado'> = api,
  ) {}

  estaAtiva(): boolean {
    return this.ativa;
  }
  cancelar(): void {
    this.ativa = false;
  }

  carteira(): Promise<void> {
    return this.buscar(
      'carteira',
      () => this.cliente.carteira(this.token),
      (carteira) => ({ tipo: 'CARTEIRA', carteira }),
    );
  }

  historico(): Promise<void> {
    return this.buscar(
      'historico',
      () => this.cliente.historico(this.token),
      (historico) => {
        if (!this.cursor) this.atualizarCursor(historico);
        return { tipo: 'HISTORICO', historico };
      },
    );
  }

  private atualizarCursor(h: Awaited<ReturnType<typeof api.historico>>) {
    this.cursor = {
      antesOrdem: h.ordens.length ? Math.min(...h.ordens.map((o) => o.id)) : 0,
      antesNegocio: h.negocios.length ? Math.min(...h.negocios.map((n) => n.id)) : 0,
    };
  }

  async anteriores(): Promise<boolean> {
    if (!this.cursor || !this.ativa) return true;
    let temMais = true;
    await this.buscar(
      'historico',
      () => this.cliente.historico(this.token, this.cursor),
      (h) => {
        this.atualizarCursor(h);
        temMais = h.ordens.length === 100 || new Set(h.negocios.map((n) => n.id)).size === 100;
        return { tipo: 'HISTORICO', historico: h };
      },
      'anteriores',
    );
    return temMais;
  }

  mercado(): Promise<void> {
    return this.buscar(
      'mercado',
      () => this.cliente.mercado(),
      (mercado) => ({ tipo: 'MERCADO', mercado }),
    );
  }

  private async buscar<T>(
    fonte: FonteLeitura,
    buscar: () => Promise<T>,
    sucesso: (valor: T) => Acao,
    canal: FonteLeitura | 'anteriores' = fonte,
  ): Promise<void> {
    const versao = ++this.versoes[canal];
    try {
      const valor = await buscar();
      if (this.ativa && versao === this.versoes[canal]) this.emitir(sucesso(valor));
    } catch (erro) {
      if (!this.ativa || versao !== this.versoes[canal]) return;
      if (erro instanceof ErroApi && erro.status === 401) {
        this.cancelar();
        this.perderSessao();
      } else {
        this.emitir({
          tipo: 'FALHA_LEITURA',
          fonte,
          mensagem: erro instanceof Error ? erro.message : 'não foi possível atualizar os dados',
        });
      }
    }
  }
}
