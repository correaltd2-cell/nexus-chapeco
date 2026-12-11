import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* a versão da publicação, a mesma na tela e no servidor: a tela que ficou aberta de
     antes da publicação percebe que ficou para trás (componentes/nova-versao.tsx) */
  env: {
    NEXT_PUBLIC_VERSAO: (process.env.VERCEL_GIT_COMMIT_SHA || "").slice(0, 12),
  },
};

export default nextConfig;
