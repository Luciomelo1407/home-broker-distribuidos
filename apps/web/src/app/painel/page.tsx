'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Painel } from '../../components/painel';
import { CHAVE_SESSAO, encerrarSessao, lerSessao, type Sessao } from '../../lib/sessao';

export default function PaginaPainel() {
  const router = useRouter();
  const [sessao, setSessao] = useState<Sessao | null>();

  useEffect(() => {
    const atual = lerSessao();
    if (!atual) router.replace('/login/');
    setSessao(atual ?? null);
    const sincronizar = (evento: StorageEvent) => {
      if (evento.key !== CHAVE_SESSAO && evento.key !== null) return;
      const nova = lerSessao();
      setSessao(nova ?? null);
      if (!nova) router.replace('/login/');
    };
    window.addEventListener('storage', sincronizar);
    return () => window.removeEventListener('storage', sincronizar);
  }, [router]);

  const sair = useCallback(() => {
    setSessao(null);
    encerrarSessao();
    router.replace('/login/');
  }, [router]);

  useEffect(() => {
    if (!sessao) return;
    try {
      const payload = JSON.parse(
        atob(sessao.token.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/')),
      ) as { exp?: number };
      if (typeof payload.exp !== 'number') return;
      const restante = payload.exp * 1000 - Date.now();
      if (restante <= 0) {
        sair();
        return;
      }
      const timer = setTimeout(sair, Math.min(restante, 2147483647));
      return () => clearTimeout(timer);
    } catch {
      /* O servidor verifica assinatura e validade; tokens inválidos recebem 401. */
    }
  }, [sessao, sair]);

  if (!sessao) return null;
  return <Painel key={sessao.token} sessao={sessao} aoSair={sair} />;
}
