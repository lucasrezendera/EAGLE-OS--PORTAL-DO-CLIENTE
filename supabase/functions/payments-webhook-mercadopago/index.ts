import { handleProviderWebhook } from '../_shared/payments/webhook-handler.ts';

Deno.serve((req: Request): Promise<Response> => handleProviderWebhook('mercadopago', req));
