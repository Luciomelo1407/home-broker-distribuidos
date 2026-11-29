import type { AuthCadastroRespostaDto, AuthLoginRespostaDto } from '@bolsa/contracts';
import { Body, Controller, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import type { IncomingMessage } from 'node:http';
import { UsuarioAtual, type UsuarioAutenticado } from '../common/usuario-atual';
import { CadastroDto } from './dto/cadastro.dto';
import { TentativasGuard } from './tentativas.guard';
import { CredenciaisDto } from './dto/credenciais.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  sair(@UsuarioAtual() _usuario: UsuarioAutenticado, @Req() req: IncomingMessage) {
    return this.auth.sair((req.headers.authorization ?? '').slice(7));
  }

  /** RF-001 */
  @Post('cadastro')
  @UseGuards(TentativasGuard)
  @HttpCode(HttpStatus.CREATED)
  cadastrar(@Body() dto: CadastroDto): Promise<AuthCadastroRespostaDto> {
    return this.auth.cadastrar(dto);
  }

  /** RF-002 */
  @Post('login')
  @UseGuards(TentativasGuard)
  @HttpCode(HttpStatus.OK)
  entrar(@Body() dto: CredenciaisDto): Promise<AuthLoginRespostaDto> {
    return this.auth.entrar(dto);
  }
}
