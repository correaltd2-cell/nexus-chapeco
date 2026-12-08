'use client';
/* O cartão de contato na bolha (08/12/2026, pedido do cliente: "não recebemos contatos").
   Como no WhatsApp: a inicial, o nome e os números de cada cartão, e embaixo o que a
   equipe faz com ele. Número que já tem conversa na lista abre a conversa; número novo
   abre a Nova conversa já preenchida (sem janela de 24 horas, só sai modelo aprovado).
   As regras moram em dominio/cartao-de-contato.ts. */
import { Ic } from '@/componentes/icones';
import { avisa } from '@/componentes/aviso';
import { iniciais } from '@/lib/dominio/formato';
import {
  chamaDaqui, conversaDoNumero, numeroParaChamar, telefoneParaChamar, tipoDoTelefone, type CartaoDeContato,
} from '@/lib/dominio/cartao-de-contato';
import type { Conversa } from '@/lib/dominio/tipos';

async function copia(texto: string) {
  try {
    await navigator.clipboard.writeText(texto);
    avisa('Número copiado');
  } catch {
    avisa('Não consegui copiar. Selecione o número e copie à mão.');
  }
}

export function CartoesNaBolha({ cartoes, conversas, podeChamar, aoAbrir, aoChamar }: {
  cartoes: CartaoDeContato[];
  conversas: Conversa[];
  podeChamar: boolean;
  aoAbrir: (c: Conversa) => void;
  aoChamar: (numero: string, nome: string) => void;
}) {
  return (
    <div className="cc-lista">
      {cartoes.map((c, i) => {
        const tel = telefoneParaChamar(c);
        const numero = tel ? numeroParaChamar(tel) : '';
        const existe = numero ? conversaDoNumero(conversas, numero) : undefined;
        return (
          <div key={`${c.nome}-${i}`} className="cc">
            <div className="cc-topo">
              <span className="cc-av" aria-hidden="true">{iniciais(c.nome)}</span>
              <span className="cc-quem">
                <b>{c.nome}</b>
                {c.empresa && <small>{c.empresa}</small>}
              </span>
            </div>
            {c.telefones.length > 0 ? (
              <ul className="cc-tels">
                {c.telefones.map((t, j) => (
                  <li key={`${t.numero}-${j}`}>
                    <span className="num">{t.numero}</span>
                    {tipoDoTelefone(t.tipo) && <small>{tipoDoTelefone(t.tipo)}</small>}
                    {!t.waId && <small>sem WhatsApp confirmado</small>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="cc-nada">O cartão veio sem número.</p>
            )}
            {c.email && <p className="cc-mail">{c.email}</p>}
            {(numero || c.telefones.length > 0) && (
              <div className="cc-acoes">
                {existe ? (
                  <button type="button" onClick={() => aoAbrir(existe)} title={`Abrir a conversa com ${existe.nome}`}>
                    <Ic n="chat" />Abrir conversa
                  </button>
                ) : numero && podeChamar && chamaDaqui(numero) ? (
                  <button type="button" onClick={() => aoChamar(numero, c.nome)}
                          title="Chamar este número por um modelo aprovado">
                    <Ic n="chat" />Chamar
                  </button>
                ) : null}
                <button type="button" onClick={() => void copia(tel?.numero || c.telefones[0].numero)}
                        title="Copiar o número">
                  <Ic n="copia" />Copiar número
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
