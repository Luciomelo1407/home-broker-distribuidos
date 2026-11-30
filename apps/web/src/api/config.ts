/** Endereço opcional no build; por padrão o Nginx encaminha /api para o Gateway. */
export function urlDoGateway(): string {
  const configurada = process.env.NEXT_PUBLIC_GATEWAY_URL;
  if (configurada) return configurada.replace(/\/$/, '');
  return `${window.location.protocol}//${window.location.host ?? window.location.hostname}/api`;
}
export function urlDoWebSocket(token: string): string {
  return `${urlDoGateway().replace(/^http/, 'ws')}/ws?token=${encodeURIComponent(token)}`;
}
