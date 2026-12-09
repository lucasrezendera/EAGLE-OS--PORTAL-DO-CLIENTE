export interface ClipboardResult {
  ok: boolean;
  error?: string;
}

export async function copyTextToClipboard(
  text: string,
  writer?: (value: string) => Promise<void>,
): Promise<ClipboardResult> {
  try {
    if (writer) {
      await writer(text);
      return { ok: true };
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return { ok: true };
    }
    return {
      ok: false,
      error: 'A área de transferência não está disponível neste navegador ou contexto.',
    };
  } catch {
    return {
      ok: false,
      error: 'Não foi possível copiar automaticamente. Selecione e copie o código manualmente.',
    };
  }
}
