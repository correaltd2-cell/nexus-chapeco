import { Suspense } from 'react';
import ChatInterno from '@/componentes/chat-interno';
export const metadata = { title: 'Chat interno | Nexus Chapecó' };
/* o chat lê ?c= (o chat que o aviso abre) e ?conversa= (a conversa mandada do painel do
   contato) do endereço; a leitura precisa de Suspense em volta */
export default function Pagina() {
  return <Suspense fallback={<div className="carregando" role="status">Carregando...</div>}><ChatInterno /></Suspense>;
}
