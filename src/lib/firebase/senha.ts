'use client';
/* Trocar a própria senha (04/12/2026). Quem troca é o navegador, com o próprio login:
   o Firebase só aceita se o login for recente; se não for, confere antes a senha atual
   (reautentica). Depois tira a marca trocarSenha do perfil, que a regra do Firestore
   deixa a própria pessoa mudar. As regras do que é senha aceitável moram em
   dominio/sessao.ts. */
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword, type User } from 'firebase/auth';
import { doc, updateDoc } from 'firebase/firestore';
import { bd } from './cliente';

export async function trocaSenha(usuario: User, nova: string, atual?: string): Promise<void> {
  if (atual) {
    if (!usuario.email) throw Object.assign(new Error('login sem e-mail'), { code: 'auth/invalid-credential' });
    await reauthenticateWithCredential(usuario, EmailAuthProvider.credential(usuario.email, atual));
  }
  await updatePassword(usuario, nova);
}

/** A senha já é da pessoa: o sistema para de pedir. */
export async function tiraPedidoDeSenha(uid: string): Promise<void> {
  await updateDoc(doc(bd(), 'perfis', uid), { trocarSenha: false });
}
