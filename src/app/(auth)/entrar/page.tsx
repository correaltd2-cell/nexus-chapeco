'use client';
/* A tela de entrar. Desde 26/11/2026 o login vale só enquanto a aba está aberta, a não
   ser que a pessoa marque "Continuar conectado neste aparelho" (dominio/sessao.ts).
   Desde 03/12/2026 ela tem capa (pedido do cliente: "faça uma capa mais bonita pra
   quando entra aqui"): no computador, a marca num painel laranja à esquerda, com os
   desenhos de escola e um pedacinho do sistema em uso, e o login à direita; no
   celular, a faixa laranja em cima e o login num cartão logo abaixo. */
import { useEffect, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { browserLocalPersistence, browserSessionPersistence, setPersistence, signInWithEmailAndPassword } from 'firebase/auth';
import { auth, configurado } from '@/lib/firebase/cliente';
import { appInstalado, limpaEntrada, marcaEntrada } from '@/lib/firebase/sessao-aparelho';
import { destinoDepoisDeEntrar, ficaConectado, saudacaoDaEntrada } from '@/lib/dominio/sessao';
import { modoDemo } from '@/lib/dados/fonte';
import { useSessao } from '@/componentes/sessao';
import { horaConhecida, useAgora } from '@/componentes/relogio';
import Logo from '@/componentes/logo';

/* o modo de exibição não muda com a página aberta: nada para ouvir */
const nadaMuda = () => () => {};

/* os desenhos dos campos (a tela de entrar fica fora da casca, onde mora o sprite) */
const Desenho = ({ d }: { d: string }) => (
  <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>
);
const CARTA = 'M4 6.5h16v11H4zM4.5 7l7.5 6 7.5-6';
const CADEADO = 'M6.5 10.5h11v9h-11zM8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5M12 14v2';
const OLHO = 'M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12zM12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z';
const OLHO_FECHADO = 'M3.5 4.5l17 15M9.8 6c.7-.2 1.4-.3 2.2-.3 6 0 9.5 6.3 9.5 6.3a17 17 0 0 1-2.6 3.4M6.4 7.6C3.9 9.3 2.5 12 2.5 12s3.5 6.3 9.5 6.3c1.6 0 3-.4 4.2-1M10 10.2a2.8 2.8 0 0 0 3.9 3.9';
const SETA = 'M5 12h13M13 6.5l5.5 5.5-5.5 5.5';

/* A capa: a marca de um lado e o que a tela precisa do outro. */
function Capa({ children }: { children: ReactNode }) {
  return (
    <div className="entra">
      <section className="entra-capa" aria-label="Nexus Chapecó">
        <div className="entra-topo">
          <span className="entra-escola">Nexus English Center</span>
          <span className="entra-unidade">Unidade Chapecó</span>
        </div>

        <div className="entra-marca">
          <Logo tamanho={92} flutua />
          <p className="entra-kicker">Central de atendimento</p>
          <h1 className="entra-nome">Nexus Chapecó</h1>
          <p className="entra-lema">Todas as conversas da escola num lugar só.</p>
        </div>

        {/* um pedacinho do sistema em uso, só de enfeite: leitor de tela pula */}
        <div className="entra-vitrine" aria-hidden="true">
          <div className="ev-bolha ev-chega">
            Oi! Preciso da 2ª via do boleto 🙂
            <span className="ev-hora">17:42</span>
          </div>
          <div className="ev-bolha ev-sai">
            Claro! Já te passo para o Financeiro.
            <span className="ev-hora">17:43 <span className="ev-visto">✓✓</span></span>
          </div>
          <div className="ev-cartao">
            <span className="ev-cartao-hora">17:43 · Transferida</span>
            <strong>Financeiro</strong>
            <span className="ev-cartao-st"><i /> Setor avisado</span>
          </div>
          <div className="ev-setor">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 5.5h15v11h-9l-4.5 3.5v-3.5h-1.5z" /></svg>
            Recepção
          </div>
        </div>
      </section>

      <main className="entra-lado">
        <div className="entra-miolo">{children}</div>
        <p className="entra-pe">Nexus English Center · Chapecó</p>
      </main>
    </div>
  );
}

export default function Entrar() {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [verSenha, setVerSenha] = useState(false);
  const [erro, setErro] = useState('');
  const [indo, setIndo] = useState(false);
  const [continuar, setContinuar] = useState(false);
  /* no aplicativo instalado o login fica até Sair (dominio/sessao.ts, 09/12/2026) */
  const instalado = useSyncExternalStore(nadaMuda, appInstalado, () => false);
  const { estado, sair } = useSessao();
  const router = useRouter();
  const agora = useAgora();
  const ola = saudacaoDaEntrada(horaConhecida(agora) ? agora.getHours() : null);
  /* a tela que a pessoa tentou abrir (lida na hora, para não precisar de Suspense) */
  const destino = () => destinoDepoisDeEntrar(new URLSearchParams(window.location.search).get('volta'));

  /* quem já está dentro (continuou conectado) não fica parado aqui */
  useEffect(() => { if (estado === 'dentro' && !modoDemo) router.replace(destino()); }, [estado, router]);

  /* sem Firebase (demonstração) ou em modo simulação, não há login: vai para as conversas */
  useEffect(() => { if (modoDemo) router.replace('/conversas'); }, [router]);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(''); setIndo(true);
    try {
      const fica = ficaConectado({ marcou: continuar, appInstalado: appInstalado() });
      marcaEntrada(fica);
      await setPersistence(auth(), fica ? browserLocalPersistence : browserSessionPersistence);
      await signInWithEmailAndPassword(auth(), email.trim(), senha);
      router.replace(destino());
    } catch (err) {
      limpaEntrada();
      const codigo = (err as { code?: string }).code || '';
      setErro(
        codigo === 'auth/invalid-credential' || codigo === 'auth/wrong-password' || codigo === 'auth/user-not-found'
          ? 'E-mail ou senha não conferem. Confira e tente de novo.'
          : codigo === 'auth/too-many-requests'
            ? 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.'
            : 'Não consegui entrar agora. Tente de novo em instantes.',
      );
      setIndo(false);
    }
  }

  if (!configurado) {
    return (
      <Capa>
        <h2 className="entra-ola">Quase lá</h2>
        <p className="obs forte">O sistema ainda não está ligado ao Firebase.</p>
        <p className="obs">Preencha o arquivo .env.local com as chaves do projeto e recarregue a página.</p>
      </Capa>
    );
  }

  if (estado === 'sem-perfil') {
    return (
      <Capa>
        <h2 className="entra-ola">Acesso ainda não liberado</h2>
        <p className="obs forte">Seu login existe, mas ninguém liberou o acesso ainda.</p>
        <p className="obs">Peça para a administração liberar em Configurações, Equipe.</p>
        <button className="btn larga entra-btn" onClick={() => void sair()}>Sair</button>
      </Capa>
    );
  }

  return (
    <Capa>
      <form className="entra-form" onSubmit={enviar}>
        <h2 className="entra-ola">{ola}</h2>
        <p className="entra-sub">Entre com o e-mail da escola para abrir a central.</p>

        <label className="cmp-l" htmlFor="email">E-mail</label>
        <div className="entra-campo">
          <Desenho d={CARTA} />
          <input className="cx" id="email" type="email" autoComplete="username" required
                 value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>

        <label className="cmp-l" htmlFor="senha">Senha</label>
        <div className="entra-campo">
          <Desenho d={CADEADO} />
          <input className="cx" id="senha" type={verSenha ? 'text' : 'password'} autoComplete="current-password" required
                 value={senha} onChange={(e) => setSenha(e.target.value)} />
          <button type="button" className="entra-olho" onClick={() => setVerSenha((v) => !v)}
                  aria-label={verSenha ? 'Esconder a senha' : 'Mostrar a senha'} aria-pressed={verSenha}>
            <Desenho d={verSenha ? OLHO_FECHADO : OLHO} />
          </button>
        </div>

        {instalado ? (
          <p className="obs login-manter-obs">
            No aplicativo instalado, você fica conectado até tocar em Sair.
          </p>
        ) : (
          <>
            <label className="login-manter">
              <input type="checkbox" checked={continuar} onChange={(e) => setContinuar(e.target.checked)} />
              <span>Continuar conectado neste aparelho</span>
            </label>
            <p className="obs login-manter-obs">
              {continuar
                ? 'Este aparelho entra direto até alguém tocar em Sair. Não marque em computador que outras pessoas usam.'
                : 'Ao fechar a aba, o sistema pede o login de novo.'}
            </p>
          </>
        )}
        {erro && <p className="erro" role="alert">{erro}</p>}
        <button className="btn p larga entra-btn" type="submit" disabled={indo}>
          {indo ? 'Entrando...' : <>Entrar <Desenho d={SETA} /></>}
        </button>
        <p className="entra-ajuda">Esqueceu a senha ou ainda não tem acesso? Fale com a administração da escola.</p>
      </form>
    </Capa>
  );
}
