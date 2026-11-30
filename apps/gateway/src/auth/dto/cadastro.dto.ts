import type { PerfilCadastroDto } from '@bolsa/contracts';
import { Type } from 'class-transformer';
import {
  Equals,
  IsIn,
  IsObject,
  Matches,
  ValidateIf,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { CredenciaisDto } from './credenciais.dto';

class PerfilDto implements PerfilCadastroDto {
  @IsString() @MinLength(2) @MaxLength(60) nomeExibicao!: string;
  @IsIn(['iniciante', 'intermediario', 'avancado']) experiencia!: PerfilCadastroDto['experiencia'];
  @IsIn(['aprender', 'praticar']) objetivo!: PerfilCadastroDto['objetivo'];
  @Equals(true, { message: 'é necessário reconhecer que se trata de uma simulação' })
  aceitaSimulacao!: true;
}
export class CadastroDto extends CredenciaisDto {
  @Matches(/^(?!agente-)[\w.-]+$/i, { message: 'este prefixo de usuário é reservado aos agentes' })
  declare nomeUsuario: string;
  @MinLength(8, { message: 'a nova senha deve ter pelo menos 8 caracteres' }) declare senha: string;
  @ValidateIf((_obj, value) => value !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => PerfilDto)
  perfil?: PerfilDto;
}
