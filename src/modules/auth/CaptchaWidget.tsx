import { useEffect, useRef } from 'react';

export type CaptchaProvider = 'turnstile' | 'hcaptcha';

export const CAPTCHA_SITE_KEY = (
  (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env
    ?.VITE_CAPTCHA_SITE_KEY ?? ''
).trim();

export const CAPTCHA_PROVIDER: CaptchaProvider =
  (
    (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env
      ?.VITE_CAPTCHA_PROVIDER ?? 'turnstile'
  )
    .trim()
    .toLowerCase() === 'hcaptcha'
    ? 'hcaptcha'
    : 'turnstile';

export const IS_CAPTCHA_ENABLED = CAPTCHA_SITE_KEY.length > 0;

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      theme?: 'dark' | 'light' | 'auto';
      callback?: (token: string) => void;
      'expired-callback'?: () => void;
      'error-callback'?: () => void;
    },
  ) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
}

interface HCaptchaApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      theme?: 'dark' | 'light';
      callback?: (token: string) => void;
      'expired-callback'?: () => void;
      'error-callback'?: () => void;
    },
  ) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
    hcaptcha?: HCaptchaApi;
  }
}

const SCRIPT_URLS: Record<CaptchaProvider, string> = {
  turnstile: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',
  hcaptcha: 'https://js.hcaptcha.com/1/api.js?render=explicit',
};

function loadCaptchaScript(provider: CaptchaProvider): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (provider === 'turnstile' && window.turnstile) return Promise.resolve();
  if (provider === 'hcaptcha' && window.hcaptcha) return Promise.resolve();

  const existing = document.querySelector<HTMLScriptElement>(
    `script[data-captcha-provider="${provider}"]`,
  );
  if (existing) {
    return new Promise((resolve, reject) => {
      if (
        (provider === 'turnstile' && window.turnstile) ||
        (provider === 'hcaptcha' && window.hcaptcha)
      ) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Falha ao carregar captcha.')), {
        once: true,
      });
    });
  }

  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URLS[provider];
    script.async = true;
    script.defer = true;
    script.dataset.captchaProvider = provider;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Falha ao carregar verificação anti-robô.'));
    document.head.appendChild(script);
  });
}

export function CaptchaWidget({
  onTokenChange,
  resetSignal,
}: {
  onTokenChange: (token: string | null) => void;
  resetSignal: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenRef = useRef(onTokenChange);
  onTokenRef.current = onTokenChange;

  useEffect(() => {
    if (!IS_CAPTCHA_ENABLED) return;
    let cancelled = false;

    void loadCaptchaScript(CAPTCHA_PROVIDER)
      .then(() => {
        if (cancelled || !containerRef.current) return;
        if (CAPTCHA_PROVIDER === 'turnstile' && window.turnstile) {
          widgetIdRef.current = window.turnstile.render(containerRef.current, {
            sitekey: CAPTCHA_SITE_KEY,
            theme: 'dark',
            callback: (token) => onTokenRef.current(token),
            'expired-callback': () => onTokenRef.current(null),
            'error-callback': () => onTokenRef.current(null),
          });
        } else if (CAPTCHA_PROVIDER === 'hcaptcha' && window.hcaptcha) {
          widgetIdRef.current = window.hcaptcha.render(containerRef.current, {
            sitekey: CAPTCHA_SITE_KEY,
            theme: 'dark',
            callback: (token) => onTokenRef.current(token),
            'expired-callback': () => onTokenRef.current(null),
            'error-callback': () => onTokenRef.current(null),
          });
        }
      })
      .catch(() => {
        onTokenRef.current(null);
      });

    return () => {
      cancelled = true;
      const id = widgetIdRef.current;
      widgetIdRef.current = null;
      if (!id) return;
      try {
        if (CAPTCHA_PROVIDER === 'turnstile') window.turnstile?.remove(id);
        else window.hcaptcha?.remove(id);
      } catch {
        // Ignore cleanup errors
      }
    };
  }, []);

  useEffect(() => {
    if (!IS_CAPTCHA_ENABLED || resetSignal === 0) return;
    const id = widgetIdRef.current;
    onTokenRef.current(null);
    if (!id) return;
    try {
      if (CAPTCHA_PROVIDER === 'turnstile') window.turnstile?.reset(id);
      else window.hcaptcha?.reset(id);
    } catch {
      // Ignore reset errors
    }
  }, [resetSignal]);

  if (!IS_CAPTCHA_ENABLED) return null;

  return (
    <div className="pt-1">
      <div ref={containerRef} className="min-h-[65px] flex items-center justify-center" />
    </div>
  );
}
