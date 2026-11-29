import type { MercadoRespostaDto } from '@bolsa/contracts';
import { Controller, Get, HttpStatus, Param, Query } from '@nestjs/common';
import { AppError, CodigoErro } from '../common/app-error';
import { ConsultaPrecos } from './historico-precos';
import { LivroService } from './livro.service';
import type { LivroDto } from './mercado.queries';
import { MercadoService } from './mercado.service';

@Controller('mercado')
export class MercadoController {
  constructor(
    private readonly mercado: MercadoService,
    private readonly livros: LivroService,
  ) {}

  /** RF-006: o mesmo mercado para todos, então não depende de quem pergunta. */
  @Get()
  listar(): MercadoRespostaDto {
    return this.mercado.listar();
  }

  @Get('historico/:ativo')
  historico(@Param('ativo') ativo: string, @Query() consulta: ConsultaPrecos) {
    if (!this.livros.livro(ativo))
      throw new AppError(CodigoErro.NAO_ENCONTRADO, 404, 'ativo inexistente');
    return this.mercado.historico(ativo, consulta.periodo);
  }

  /** RF-007: os 5 melhores níveis de compra e de venda do ativo, agregados por preço. */
  @Get('livro/:ativo')
  livro(@Param('ativo') ativo: string): LivroDto {
    const livro = this.livros.livro(ativo);
    if (!livro) {
      throw new AppError(CodigoErro.NAO_ENCONTRADO, HttpStatus.NOT_FOUND, 'ativo inexistente');
    }
    return livro;
  }
}
