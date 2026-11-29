'use client';
import type { PerfilCadastroDto } from '@bolsa/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, ErroApi } from '../api/rest';
import { salvarSessao } from '../lib/sessao';

export function FormularioCredenciais({ modo }: { modo: 'login' | 'cadastro' }) {
  const router = useRouter();
  const [nomeUsuario, setNomeUsuario] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [nome, setNome] = useState('');
  const [experiencia, setExperiencia] = useState<PerfilCadastroDto['experiencia']>('iniciante');
  const [objetivo, setObjetivo] = useState<PerfilCadastroDto['objetivo']>('aprender');
  const [aceita, setAceita] = useState(false);
  const [etapa, setEtapa] = useState(0);
  const [erro, setErro] = useState<string>();
  const [enviando, setEnviando] = useState(false);
  const [contaCriada, setContaCriada] = useState(false);
  const ocupado = useRef(false);
  const ativo = useRef(true);
  useEffect(() => {
    ativo.current = true;
    return () => {
      ativo.current = false;
    };
  }, []);
  const cadastro = modo === 'cadastro';
  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (ocupado.current) return;
    setErro(undefined);
    if (cadastro && !contaCriada) {
      if (etapa === 0) {
        if (senha !== confirmacao) {
          setErro('As senhas precisam ser iguais.');
          return;
        }
        setEtapa(1);
        return;
      }
      if (etapa === 1) {
        setEtapa(2);
        return;
      }
      if (!aceita) {
        setErro('Confirme que você compreendeu o funcionamento da simulação.');
        return;
      }
    }
    ocupado.current = true;
    setEnviando(true);
    try {
      if (cadastro && !contaCriada) {
        await api.cadastrar(nomeUsuario, senha, {
          nomeExibicao: nome.trim(),
          experiencia,
          objetivo,
          aceitaSimulacao: true,
        });
        if (!ativo.current) return;
        setContaCriada(true);
      }
      const login = await api.entrar(nomeUsuario, senha);
      if (!ativo.current) return;
      salvarSessao(login);
      router.replace('/painel/');
    } catch (e) {
      if (ativo.current)
        setErro(e instanceof ErroApi ? e.message : 'não foi possível concluir o acesso');
    } finally {
      ocupado.current = false;
      if (ativo.current) setEnviando(false);
    }
  }
  const acesso = !cadastro || etapa === 0 || contaCriada;
  return (
    <main className="tela-acesso">
      <form className="cartao acesso" onSubmit={(e) => void enviar(e)}>
        <h1>Simulador de Bolsa</h1>
        <h2>{cadastro ? 'Criar conta' : 'Entrar'}</h2>
        <p className="sutil">Mercado acadêmico. Use uma senha exclusiva e dados de demonstração.</p>
        {cadastro && !contaCriada && (
          <p className="etapas" role="status">
            Etapa {etapa + 1} de 3 ·{' '}
            {['Acesso', 'Perfil do investidor', 'Revisão e confirmação'][etapa]}
          </p>
        )}
        {contaCriada && (
          <p role="status">
            Conta criada. Se o acesso falhou, tente entrar novamente abaixo ou use a página de
            login.
          </p>
        )}
        {acesso && (
          <fieldset disabled={enviando}>
            <label>
              Usuário
              <input
                value={nomeUsuario}
                onChange={(e) => setNomeUsuario(e.target.value)}
                autoComplete="username"
                pattern="[A-Za-z0-9_.-]+"
                disabled={contaCriada}
                minLength={3}
                maxLength={50}
                required
              />
            </label>
            <label>
              Senha
              <input
                type="password"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                autoComplete={cadastro ? 'new-password' : 'current-password'}
                minLength={cadastro && !contaCriada ? 8 : 6}
                maxLength={100}
                required
              />
            </label>
            {cadastro && !contaCriada && (
              <label>
                Confirmar senha
                <input
                  type="password"
                  value={confirmacao}
                  onChange={(e) => setConfirmacao(e.target.value)}
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={100}
                  required
                />
              </label>
            )}
          </fieldset>
        )}
        {cadastro && etapa === 1 && !contaCriada && (
          <fieldset disabled={enviando}>
            <label>
              Nome de exibição
              <input
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                minLength={2}
                maxLength={60}
                autoComplete="nickname"
                required
              />
            </label>
            <label>
              Experiência
              <select
                value={experiencia}
                onChange={(e) => setExperiencia(e.target.value as PerfilCadastroDto['experiencia'])}
              >
                <option value="iniciante">Estou começando</option>
                <option value="intermediario">Conheço as operações básicas</option>
                <option value="avancado">Tenho experiência</option>
              </select>
            </label>
            <label>
              Objetivo
              <select
                value={objetivo}
                onChange={(e) => setObjetivo(e.target.value as PerfilCadastroDto['objetivo'])}
              >
                <option value="aprender">Aprender sobre o mercado</option>
                <option value="praticar">Praticar estratégias</option>
              </select>
            </label>
            <p className="sutil">
              Essas preferências descrevem seu perfil. Não alteram saldo, permissões ou regras de
              negociação.
            </p>
          </fieldset>
        )}
        {cadastro && etapa === 2 && !contaCriada && (
          <fieldset disabled={enviando}>
            <p>
              <strong>{nome}</strong> · @{nomeUsuario}
            </p>
            <p>
              Perfil: {experiencia} · objetivo: {objetivo}.
            </p>
            <p>
              O simulador guarda seu usuário, uma senha protegida por hash, preferências e as
              operações virtuais. Não há integração com bancos ou compartilhamento de dados com
              instituições.
            </p>
            <label className="aceite">
              <input
                type="checkbox"
                checked={aceita}
                onChange={(e) => setAceita(e.target.checked)}
                required
              />
              Compreendo que o dinheiro, os ativos e as cotações são simulados e que não devo
              informar CPF, dados bancários ou senhas de outros serviços.
            </label>
          </fieldset>
        )}
        {erro && (
          <p className="erro" role="alert">
            {erro}
          </p>
        )}
        <button type="submit" disabled={enviando}>
          {enviando
            ? 'Aguarde…'
            : contaCriada
              ? 'Entrar na conta criada'
              : cadastro && etapa < 2
                ? 'Continuar'
                : cadastro
                  ? 'Criar conta'
                  : 'Entrar'}
        </button>
        {cadastro && etapa > 0 && !contaCriada && (
          <button
            type="button"
            className="secundario"
            disabled={enviando}
            onClick={() => {
              setEtapa(etapa - 1);
              setErro(undefined);
            }}
          >
            Voltar
          </button>
        )}
        <p>
          {cadastro ? (
            <>
              Já tem conta? <Link href="/login/">Entrar</Link>
            </>
          ) : (
            <>
              Não tem conta? <Link href="/cadastro/">Cadastre-se</Link>
            </>
          )}
        </p>
      </form>
    </main>
  );
}
