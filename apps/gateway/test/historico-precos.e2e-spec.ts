import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { AppModule } from '../src/app.module';
describe('histórico de mercado e encerramento de sessão com serviços reais', () => {
  let app: INestApplication;
  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication({ logger: false });
    await app.init();
  });
  afterAll(() => app.close());
  it.each(['5m', '30m', 'tudo'])(
    'consulta períodos limitados e preços persistidos %s',
    async (periodo) => {
      const r = await request(app.getHttpServer())
        .get(`/mercado/historico/WEGE3?periodo=${periodo}`)
        .expect(200);
      expect(r.body).toMatchObject({
        ativo: 'WEGE3',
        periodo,
        intervaloSegundos: expect.any(Number),
        pontos: expect.any(Array),
      });
      expect(r.body.pontos.length).toBeLessThanOrEqual(301);
    },
  );
  it('recusa período inválido e ativo desconhecido', async () => {
    await request(app.getHttpServer()).get('/mercado/historico/WEGE3?periodo=1d').expect(400);
    await request(app.getHttpServer()).get('/mercado/historico/ZZZZ99?periodo=tudo').expect(404);
  });
  it('cadastro em etapas persiste perfil e logout invalida o acesso', async () => {
    const credenciais = {
      nomeUsuario: `perfil-${randomUUID().slice(0, 8)}`,
      senha: 'senha-do-teste',
    };
    await request(app.getHttpServer())
      .post('/auth/cadastro')
      .send({
        ...credenciais,
        perfil: {
          nomeExibicao: 'Investidor de teste',
          experiencia: 'iniciante',
          objetivo: 'aprender',
          aceitaSimulacao: true,
        },
      })
      .expect(201);
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send(credenciais)
      .expect(200);
    expect(login.body.investidor.nomeExibicao).toBe('Investidor de teste');
    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('authorization', `Bearer ${login.body.token}`)
      .expect(200);
    await request(app.getHttpServer())
      .get('/carteira')
      .set('authorization', `Bearer ${login.body.token}`)
      .expect(401);
  });
});
