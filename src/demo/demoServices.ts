import type { ClientUser, OperationResult, PortalServices } from '../shared/types/domain';
import { createDemoClock } from './demoClock';

export function isDemoAutostartEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('autostart') === '1';
}

export function downloadSimulatedTextArtifact(
  fileName: string,
  content: string,
  documentKind: string,
): OperationResult<{ simulated: boolean }> {
  try {
    if (typeof document === 'undefined' || typeof URL === 'undefined') {
      return {
        ok: false,
        message: 'Ambiente sem suporte a download de arquivos no navegador.',
      };
    }

    const header = [
      '==============================================================',
      `EAGLE OS — ARQUIVO DEMONSTRATIVO (${documentKind.toUpperCase()})`,
      'ATENÇÃO: Documento textual gerado localmente em modo demonstração.',
      'Não substitui PDF oficial, nota fiscal autenticada ou recibo bancário.',
      '==============================================================',
      '',
    ].join('\n');

    const safeFileName = fileName.endsWith('.txt') ? fileName : `${fileName}.txt`;
    const blob = new Blob([`${header}${content}`], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = safeFileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    return { ok: true, data: { simulated: true } };
  } catch {
    return {
      ok: false,
      message: 'Não foi possível gerar o arquivo demonstrativo neste navegador.',
    };
  }
}

export function createDemoPortalServices(): PortalServices {
  return {
    mode: 'demo',
    clock: createDemoClock(),
    exportDocument: downloadSimulatedTextArtifact,
    authenticate: (email: string, password: string, users: ClientUser[]) => {
      if (!password || password.trim().length < 6) {
        return {
          ok: false,
          error: 'Informe uma senha com pelo menos 6 caracteres para acessar o protótipo.',
          simulated: true,
        };
      }
      const normalized = email.trim().toLowerCase();
      const matched = users.find((u) => u.email.toLowerCase() === normalized) ?? users[0];
      if (!matched) {
        return { ok: false, error: 'Nenhum usuário demonstrativo disponível.', simulated: true };
      }
      return {
        ok: true,
        user: matched,
        requiresTwoFactor: matched.twoFactorEnabled,
        simulated: true,
      };
    },
    verifyTwoFactor: (code: string) => {
      const normalized = code.replace(/\D/g, '');
      if (normalized.length !== 6) {
        return {
          ok: false,
          error: 'Informe um código de 6 dígitos para concluir a simulação de 2FA.',
          simulated: true,
        };
      }
      return { ok: true, simulated: true };
    },
  };
}
