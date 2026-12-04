'use client';
/* A senha de cada um (04/12/2026, pedido do cliente: "gera aquela senha louca e depois eu
   não consigo mudar a senha... tem que dar a opção do usuário poder mudar a senha, botar
   uma mais fácil"). Duas portas para o mesmo formulário:
   - CriaSuaSenha: no primeiro acesso (login criado ou Senha nova em Configurações,
     Equipe), antes de o sistema abrir. Logo depois de entrar o Firebase troca sem pedir
     a senha provisória de novo; se o login já for antigo, pede.
   - MudarSenha: em Configurações, Sua conta, a qualquer hora, com a senha atual.
   As regras (mínimo, as duas iguais, os erros em português) ficam em dominio/sessao.ts. */
import { useState, type FormEvent } from 'react';
import { useSessao } from '@/componentes/sessao';
import { avisa } from '@/componentes/aviso';
import Logo from '@/componentes/logo';
import { Ic } from '@/componentes/icones';
import { explicaErroDaSenha, problemaDaSenhaNova, SENHA_MINIMA } from '@/lib/dominio/sessao';
import { tiraPedidoDeSenha, trocaSenha } from '@/lib/firebase/senha';

function FormDaSenha({ primeira, aoTrocar, aoCancelar }: {
  primeira: boolean; aoTrocar: () => void; aoCancelar?: () => void;
}) {
  const { usuario, perfil } = useSessao();
  /* na conta a senha atual vem sempre; no primeiro acesso, só se o Firebase pedir */
  const [pedeAtual, setPedeAtual] = useState(!primeira);
  const [atual, setAtual] = useState('');
  const [nova, setNova] = useState('');
  const [repetida, setRepetida] = useState('');
  const [ver, setVer] = useState(false);
  const [erro, setErro] = useState('');
  const [indo, setIndo] = useState(false);
  const tipo = ver ? 'text' : 'password';
  const id = primeira ? 'ps' : 'ms';

  async function salva(e: FormEvent) {
    e.preventDefault();
    if (!usuario) { setErro('Faça login de novo para trocar a senha.'); return; }
    if (pedeAtual && !atual) { setErro(primeira ? 'Escreva a senha que você usou para entrar.' : 'Escreva a senha atual.'); return; }
    const problema = problemaDaSenhaNova({ nova, repetida, atual: pedeAtual ? atual : undefined });
    if (problema) { setErro(problema); return; }
    setErro(''); setIndo(true);
    try {
      await trocaSenha(usuario, nova, pedeAtual ? atual : undefined);
    } catch (err) {
      const x = explicaErroDaSenha(String((err as { code?: string }).code || ''));
      if (x.pedeAtual) setPedeAtual(true);
      setErro(x.texto); setIndo(false);
      return;
    }
    /* a senha já mudou; se a marca do perfil não sair agora, a casca deixa entrar assim
       mesmo, e só no próximo acesso o sistema pediria de novo */
    if (perfil?.trocarSenha) await tiraPedidoDeSenha(usuario.uid).catch(() => undefined);
    setIndo(false); setAtual(''); setNova(''); setRepetida('');
    avisa('Senha trocada. Da próxima vez, entre com a senha nova.');
    aoTrocar();
  }

  return (
    <form className={primeira ? 'senha-f' : 'frm senha-f'} onSubmit={salva} noValidate>
      {/* para o gerenciador de senhas do navegador saber de quem é a senha nova */}
      <input type="email" name="username" autoComplete="username" value={usuario?.email || ''} readOnly hidden />
      {pedeAtual && (
        <div>
          <label className="cmp-l" htmlFor={`${id}-atual`}>{primeira ? 'Senha que você usou para entrar' : 'Senha atual'}</label>
          <input className="cx" id={`${id}-atual`} type={tipo} autoComplete="current-password"
                 value={atual} onChange={(e) => setAtual(e.target.value)} />
        </div>
      )}
      <div>
        <label className="cmp-l" htmlFor={`${id}-nova`}>Senha nova</label>
        <input className="cx" id={`${id}-nova`} type={tipo} autoComplete="new-password" minLength={SENHA_MINIMA}
               aria-describedby={`${id}-dica`} value={nova} onChange={(e) => setNova(e.target.value)} />
        <p className="obs" id={`${id}-dica`}>Pelo menos {SENHA_MINIMA} letras ou números. Pode ser fácil de lembrar.</p>
      </div>
      <div>
        <label className="cmp-l" htmlFor={`${id}-repete`}>Repita a senha nova</label>
        <input className="cx" id={`${id}-repete`} type={tipo} autoComplete="new-password"
               value={repetida} onChange={(e) => setRepetida(e.target.value)} />
      </div>
      <label className="login-manter">
        <input type="checkbox" checked={ver} onChange={(e) => setVer(e.target.checked)} />
        <span>Mostrar as senhas</span>
      </label>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="acoes">
        {aoCancelar && <button type="button" className="btn" onClick={aoCancelar} disabled={indo}>Cancelar</button>}
        <button className={primeira ? 'btn p larga' : 'btn p'} type="submit" disabled={indo}>
          {indo ? 'Salvando...' : primeira ? 'Salvar minha senha' : 'Mudar senha'}
        </button>
      </div>
    </form>
  );
}

/** O primeiro acesso: o sistema só abre depois que a pessoa cria a senha dela. */
export function CriaSuaSenha({ aoTrocar }: { aoTrocar: () => void }) {
  const { perfil, sair } = useSessao();
  const nome = (perfil?.nome || '').split(' ')[0];
  return (
    <div className="login"><div className="login-c senha-c">
      <Logo tamanho={64} />
      <h1>{nome ? `${nome}, crie a sua senha` : 'Crie a sua senha'}</h1>
      <p className="obs">
        A senha que você recebeu foi gerada pelo sistema. Troque por uma sua, que você
        lembre. Ela vale daqui para a frente, no computador e no celular.
      </p>
      <FormDaSenha primeira aoTrocar={aoTrocar} />
      <button type="button" className="tx-btn senha-sair" onClick={() => void sair()}>Sair sem trocar</button>
    </div></div>
  );
}

/** Em Configurações, Sua conta. */
export function MudarSenha() {
  const [aberto, setAberto] = useState(false);
  if (!aberto) {
    return (
      <div className="lin senha-lin">
        <Ic n="cadeado" />
        <span className="co">
          <b>Senha</b>
          <small>Troque quando quiser. Precisa da senha atual.</small>
        </span>
        <button type="button" className="btn" onClick={() => setAberto(true)} aria-expanded={false}>Mudar senha</button>
      </div>
    );
  }
  return <FormDaSenha primeira={false} aoTrocar={() => setAberto(false)} aoCancelar={() => setAberto(false)} />;
}
