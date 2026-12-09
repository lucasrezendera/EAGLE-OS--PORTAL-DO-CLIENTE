import type { OperationResult, PortalClock, PortalServices } from '../../shared/types/domain';

export function createLivePortalClock(): PortalClock {
  return {
    now: () => new Date(),
    todayIso: () => new Date().toISOString().slice(0, 10),
    nowIso: () => new Date().toISOString(),
    currentPeriod: () => new Date().toISOString().slice(0, 7),
  };
}

function downloadFile(fileName: string, content: string): OperationResult<{ simulated: boolean }> {
  try {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { ok: true, data: { simulated: false } };
  } catch {
    return {
      ok: false,
      message: 'Não foi possível gerar o download do documento neste navegador.',
    };
  }
}

export function createLivePortalServices(): PortalServices {
  return {
    mode: 'live',
    clock: createLivePortalClock(),
    exportDocument: (fileName, content, documentKind) => {
      const header = [
        `EAGLE OS — ${documentKind.toUpperCase()}`,
        `Gerado em: ${new Date().toLocaleString('pt-BR')}`,
        '----------------------------------------',
        '',
      ].join('\n');
      return downloadFile(fileName, `${header}${content}`);
    },
    authenticate: () => ({
      ok: false,
      error: 'Use o login autenticado com conta Google.',
      simulated: false,
    }),
    verifyTwoFactor: () => ({
      ok: true,
      simulated: false,
    }),
  };
}
