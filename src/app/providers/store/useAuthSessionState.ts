import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import type {
  Brand,
  ClientUser,
  NotificationPreferences,
  UserRole,
} from '../../../shared/types/domain';
import {
  isSupabaseUserEmailConfirmed,
  isUnconfirmedEmailError,
  mapSupabaseAuthError,
  parseOAuthRedirectError,
} from '../../../modules/auth/authValidation';
import { supabase } from '../../supabase/config';
import {
  DEFAULT_NOTIFICATION_PREFS,
  type LoadedUserProfile,
  acceptBrandInviteToken,
  checkSystemAdminStatus,
  createBrandAtomic,
  ensureUserProfile,
  fetchUserBrandsWithRoles,
  updateBrandMemberRecord,
  updateBrandRecord,
  updateUserProfileRecord,
} from '../../supabase/portalRepository';
import { useNavigation } from '../NavigationProvider';
import { useToast } from '../ToastProvider';
import {
  ACTIVE_BRAND_STORAGE_KEY,
  EMPTY_BRAND,
  PENDING_INVITE_STORAGE_KEY,
  getPendingInviteRedirectUrl,
  type MfaTotpFactor,
} from './PortalStoreContext';

export function useAuthSessionState(options: {
  onSignedOutWorkspaceReset: () => void;
  onBrandSwitchReset: () => void;
}) {
  const { onSignedOutWorkspaceReset, onBrandSwitchReset } = options;
  const { pushToast } = useToast();
  const { navigateTo } = useNavigation();

  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [pendingConfirmationEmail, setPendingConfirmationEmail] = useState<string | null>(null);
  const [passwordRecoveryRequired, setPasswordRecoveryRequired] = useState(false);
  const [mfaRequired, setMfaRequired] = useState(false);
  const [mfaFactors, setMfaFactors] = useState<MfaTotpFactor[]>([]);
  const [userProfile, setUserProfile] = useState<LoadedUserProfile | null>(null);
  const [isSystemAdmin, setIsSystemAdmin] = useState(false);
  const [accessibleBrands, setAccessibleBrands] = useState<Brand[]>([]);
  const [brandRolesById, setBrandRolesById] = useState<Record<string, UserRole>>({});
  const [brandsLoaded, setBrandsLoaded] = useState(false);
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPreferences>(
    DEFAULT_NOTIFICATION_PREFS,
  );
  const pendingRegistrationNameRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  const hydrationSeqRef = useRef(0);
  const inFlightHydrationRef = useRef<{
    userId: string;
    seq: number;
    promise: Promise<void>;
  } | null>(null);
  const [activeBrandId, setActiveBrandId] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return window.localStorage.getItem(ACTIVE_BRAND_STORAGE_KEY) ?? '';
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const inviteToken = params.get('invite')?.trim();
    if (inviteToken) {
      window.localStorage.setItem(PENDING_INVITE_STORAGE_KEY, inviteToken);
      params.delete('invite');
    }

    const searchWithoutInvite = params.toString() ? `?${params.toString()}` : '';
    const oauthResult = parseOAuthRedirectError(searchWithoutInvite, window.location.hash);
    if (oauthResult.hasError && oauthResult.message) {
      setAuthError(oauthResult.message);
    }

    if (inviteToken || oauthResult.hasErrorParams) {
      const nextSearch = oauthResult.hasErrorParams
        ? oauthResult.cleanedSearch
        : searchWithoutInvite;
      const nextHash = oauthResult.hasErrorParams
        ? oauthResult.cleanedHash
        : window.location.hash;
      const nextUrl = `${window.location.pathname}${nextSearch}${nextHash}`;
      window.history.replaceState({}, '', nextUrl);
    }
  }, []);

  const refreshMfaStatus = useCallback(async () => {
    try {
      const [{ data: aalData }, { data: factorsData }] = await Promise.all([
        supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
        supabase.auth.mfa.listFactors(),
      ]);
      const totpFactors: MfaTotpFactor[] = (factorsData?.totp ?? []).map((f) => ({
        id: f.id,
        friendlyName: f.friendly_name ?? 'Autenticador TOTP',
        status: f.status === 'verified' ? 'verified' : 'unverified',
        createdAt: f.created_at ?? '',
      }));
      setMfaFactors(totpFactors);
      const needsChallenge = Boolean(
        aalData?.nextLevel === 'aal2' &&
          aalData?.currentLevel !== 'aal2' &&
          totpFactors.some((f) => f.status === 'verified'),
      );
      setMfaRequired(needsChallenge);
    } catch {
      setMfaFactors([]);
      setMfaRequired(false);
    }
  }, []);

  const resetSignedOutState = useCallback(() => {
    hydrationSeqRef.current += 1;
    inFlightHydrationRef.current = null;
    setUserProfile(null);
    setIsSystemAdmin(false);
    setMfaRequired(false);
    setMfaFactors([]);
    setPasswordRecoveryRequired(false);
    setAccessibleBrands([]);
    setBrandRolesById({});
    onSignedOutWorkspaceReset();
    setBrandsLoaded(true);
    setAuthReady(true);
  }, [onSignedOutWorkspaceReset]);

  const hydrateAuthenticatedUser = useCallback(
    async (supaUser: SupabaseUser) => {
      if (!mountedRef.current) return;
      if (inFlightHydrationRef.current?.userId === supaUser.id) {
        return inFlightHydrationRef.current.promise;
      }

      const seq = ++hydrationSeqRef.current;
      const run = (async () => {
        try {
          let resolvedUser = supaUser;
          if (!isSupabaseUserEmailConfirmed(resolvedUser)) {
            try {
              const { data } = await supabase.auth.getUser();
              if (data.user) {
                resolvedUser = data.user;
              }
            } catch {
              // Keep initial user when server check fails
            }
          }

          if (!mountedRef.current || hydrationSeqRef.current !== seq) return;
          if (!isSupabaseUserEmailConfirmed(resolvedUser)) {
            setPendingConfirmationEmail(resolvedUser.email ?? null);
            setAuthError(
              'Confirme seu endereço de e-mail através do link enviado para acessar o portal.',
            );
            resetSignedOutState();
            return;
          }
          setPendingConfirmationEmail(null);

          let needsMfa = false;
          let totpFactors: MfaTotpFactor[] = [];
          try {
            const [{ data: aalData }, { data: factorsData }] = await Promise.all([
              supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
              supabase.auth.mfa.listFactors(),
            ]);
            totpFactors = (factorsData?.totp ?? []).map((f) => ({
              id: f.id,
              friendlyName: f.friendly_name ?? 'Autenticador TOTP',
              status: f.status === 'verified' ? 'verified' : 'unverified',
              createdAt: f.created_at ?? '',
            }));
            needsMfa = Boolean(
              aalData?.nextLevel === 'aal2' &&
                aalData?.currentLevel !== 'aal2' &&
                totpFactors.some((f) => f.status === 'verified'),
            );
          } catch {
            totpFactors = [];
            needsMfa = false;
          }

          if (!mountedRef.current || hydrationSeqRef.current !== seq) return;
          setMfaFactors(totpFactors);
          setMfaRequired(needsMfa);

          if (needsMfa) {
            setBrandsLoaded(true);
            setAuthReady(true);
            return;
          }

          const meta = (resolvedUser.user_metadata ?? {}) as Record<string, unknown>;
          const preferredName =
            pendingRegistrationNameRef.current ||
            (typeof meta.full_name === 'string' ? meta.full_name : '') ||
            (typeof meta.name === 'string' ? meta.name : '') ||
            resolvedUser.email?.split('@')[0] ||
            'Usuário';
          pendingRegistrationNameRef.current = null;

          const profile = await ensureUserProfile({
            uid: resolvedUser.id,
            displayName: preferredName,
            email: resolvedUser.email ?? '',
          });
          if (!mountedRef.current || hydrationSeqRef.current !== seq) return;
          setUserProfile(profile);
          setNotificationPrefs(profile.notificationPrefs);

          const sysAdminDoc = await checkSystemAdminStatus(resolvedUser.id);
          if (!mountedRef.current || hydrationSeqRef.current !== seq) return;
          const appMeta = (resolvedUser.app_metadata ?? {}) as Record<string, unknown>;
          const hasAdminClaim = appMeta.admin === true || appMeta.agency === true;
          setIsSystemAdmin(Boolean(hasAdminClaim || sysAdminDoc));

          let acceptedBrandId: string | null = null;
          if (typeof window !== 'undefined') {
            const pendingToken = window.localStorage.getItem(PENDING_INVITE_STORAGE_KEY);
            if (pendingToken) {
              window.localStorage.removeItem(PENDING_INVITE_STORAGE_KEY);
              try {
                const accepted = await acceptBrandInviteToken(pendingToken);
                acceptedBrandId = accepted.brandId || null;
                if (mountedRef.current && hydrationSeqRef.current === seq) {
                  pushToast({
                    tone: 'success',
                    title: 'Convite aceito',
                    description: 'Seu acesso à marca foi liberado com sucesso.',
                  });
                }
              } catch (inviteErr) {
                if (mountedRef.current && hydrationSeqRef.current === seq) {
                  pushToast({
                    tone: 'warning',
                    title: 'Não foi possível aceitar o convite',
                    description:
                      inviteErr instanceof Error
                        ? inviteErr.message
                        : 'Convite inválido ou não corresponde a esta conta.',
                  });
                }
              }
            }
          }

          const { brands, rolesByBrand } = await fetchUserBrandsWithRoles(resolvedUser.id);
          if (!mountedRef.current || hydrationSeqRef.current !== seq) return;
          setAccessibleBrands(brands);
          setBrandRolesById(rolesByBrand);
          setActiveBrandId((prev) => {
            if (acceptedBrandId && brands.some((b) => b.id === acceptedBrandId)) {
              return acceptedBrandId;
            }
            if (prev && brands.some((b) => b.id === prev)) return prev;
            return brands[0]?.id ?? '';
          });
          setBrandsLoaded(true);
          setAuthReady(true);
        } catch (err) {
          if (!mountedRef.current || hydrationSeqRef.current !== seq) return;
          setAuthError(
            err instanceof Error
              ? err.message
              : 'Não foi possível carregar seu perfil no servidor.',
          );
          setBrandsLoaded(true);
          setAuthReady(true);
        } finally {
          if (inFlightHydrationRef.current?.seq === seq) {
            inFlightHydrationRef.current = null;
          }
        }
      })();

      inFlightHydrationRef.current = { userId: supaUser.id, seq, promise: run };
      return run;
    },
    [pushToast, resetSignedOutState],
  );

  useEffect(() => {
    mountedRef.current = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!mountedRef.current) return;
      if (!data.session?.user) {
        resetSignedOutState();
      } else {
        void hydrateAuthenticatedUser(data.session.user);
      }
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mountedRef.current) return;
      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecoveryRequired(true);
        setBrandsLoaded(true);
        setAuthReady(true);
        return;
      }
      if (!session?.user) {
        resetSignedOutState();
      } else {
        void hydrateAuthenticatedUser(session.user);
      }
    });

    return () => {
      mountedRef.current = false;
      authListener.subscription.unsubscribe();
    };
  }, [hydrateAuthenticatedUser, resetSignedOutState]);

  const activeBrand = useMemo<Brand>(() => {
    if (accessibleBrands.length === 0) return EMPTY_BRAND;
    return accessibleBrands.find((b) => b.id === activeBrandId) ?? accessibleBrands[0];
  }, [accessibleBrands, activeBrandId]);

  const mfaEnabled = useMemo(
    () => mfaFactors.some((f) => f.status === 'verified'),
    [mfaFactors],
  );

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: getPendingInviteRedirectUrl(),
          queryParams: { prompt: 'select_account' },
        },
      });
      if (error) throw error;
      setAuthLoading(false);
      return { ok: true };
    } catch (err) {
      setAuthLoading(false);
      const message = mapSupabaseAuthError(err instanceof Error ? err.message : undefined);
      setAuthError(message);
      return { ok: false, error: message };
    }
  }, []);

  const signInWithEmail = useCallback(
    async (email: string, password: string, captchaToken?: string) => {
      setAuthLoading(true);
      setAuthError(null);
      const cleanEmail = email.trim().toLowerCase();
      try {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
          options: captchaToken ? { captchaToken } : undefined,
        });
        if (error) throw error;
        setPendingConfirmationEmail(null);
        setAuthLoading(false);
        return { ok: true };
      } catch (err) {
        setAuthLoading(false);
        const rawMessage = err instanceof Error ? err.message : undefined;
        if (isUnconfirmedEmailError(rawMessage)) {
          setPendingConfirmationEmail(cleanEmail);
        }
        const message = mapSupabaseAuthError(rawMessage);
        setAuthError(message);
        return { ok: false, error: message };
      }
    },
    [],
  );

  const registerWithEmail = useCallback(
    async (input: { fullName: string; email: string; password: string; captchaToken?: string }) => {
      setAuthLoading(true);
      setAuthError(null);
      const cleanName = input.fullName.trim();
      const cleanEmail = input.email.trim().toLowerCase();
      pendingRegistrationNameRef.current = cleanName;
      try {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password: input.password,
          options: {
            data: { full_name: cleanName },
            emailRedirectTo: getPendingInviteRedirectUrl(),
            ...(input.captchaToken ? { captchaToken: input.captchaToken } : {}),
          },
        });
        if (error) throw error;
        setAuthLoading(false);
        if (!data.session) {
          setPendingConfirmationEmail(cleanEmail);
          pushToast({
            tone: 'info',
            title: 'Confirme seu e-mail',
            description: `Enviamos um link de confirmação para ${cleanEmail}. Confirme para acessar o portal.`,
          });
        }
        return { ok: true };
      } catch (err) {
        pendingRegistrationNameRef.current = null;
        setAuthLoading(false);
        const message = mapSupabaseAuthError(err instanceof Error ? err.message : undefined);
        setAuthError(message);
        return { ok: false, error: message };
      }
    },
    [pushToast],
  );

  const resendConfirmationEmail = useCallback(
    async (email: string) => {
      setAuthLoading(true);
      setAuthError(null);
      const cleanEmail = email.trim().toLowerCase();
      try {
        const { error } = await supabase.auth.resend({
          type: 'signup',
          email: cleanEmail,
          options: {
            emailRedirectTo: getPendingInviteRedirectUrl(),
          },
        });
        if (error) throw error;
        setAuthLoading(false);
        pushToast({
          tone: 'success',
          title: 'E-mail reenviado',
          description: `Enviamos um novo link de confirmação para ${cleanEmail}.`,
        });
        return { ok: true };
      } catch (err) {
        setAuthLoading(false);
        const message = mapSupabaseAuthError(err instanceof Error ? err.message : undefined);
        setAuthError(message);
        return { ok: false, error: message };
      }
    },
    [pushToast],
  );

  const clearPendingConfirmation = useCallback(() => {
    setPendingConfirmationEmail(null);
    setAuthError(null);
  }, []);

  const sendPasswordReset = useCallback(async (email: string, captchaToken?: string) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
        ...(captchaToken ? { captchaToken } : {}),
      });
      if (error) throw error;
      setAuthLoading(false);
      return { ok: true };
    } catch (err) {
      setAuthLoading(false);
      const message = mapSupabaseAuthError(err instanceof Error ? err.message : undefined);
      setAuthError(message);
      return { ok: false, error: message };
    }
  }, []);

  const updateRecoveryPassword = useCallback(
    async (newPassword: string) => {
      setAuthLoading(true);
      setAuthError(null);
      try {
        const { data, error } = await supabase.auth.updateUser({ password: newPassword });
        if (error) throw error;
        setPasswordRecoveryRequired(false);
        setAuthLoading(false);
        pushToast({
          tone: 'success',
          title: 'Senha atualizada',
          description: 'Sua nova senha foi definida com sucesso.',
        });
        if (data.user) {
          await supabase.auth.getSession();
        }
        return { ok: true };
      } catch (err) {
        setAuthLoading(false);
        const message = mapSupabaseAuthError(err instanceof Error ? err.message : undefined);
        setAuthError(message);
        return { ok: false, error: message };
      }
    },
    [pushToast],
  );

  const verifyMfaLogin = useCallback(
    async (code: string) => {
      setAuthLoading(true);
      setAuthError(null);
      try {
        const cleanCode = code.replace(/[\s-]/g, '');
        const verifiedFactor = mfaFactors.find((f) => f.status === 'verified');
        if (!verifiedFactor) {
          throw new Error('Nenhum fator TOTP verificado encontrado.');
        }
        const { error } = await supabase.auth.mfa.challengeAndVerify({
          factorId: verifiedFactor.id,
          code: cleanCode,
        });
        if (error) throw error;

        const { data: userData } = await supabase.auth.getUser();
        let refreshedUser = userData.user;
        if (!refreshedUser) {
          const { data: sessionData } = await supabase.auth.getSession();
          refreshedUser = sessionData.session?.user ?? null;
        }
        if (refreshedUser) {
          await hydrateAuthenticatedUser(refreshedUser);
        } else {
          setMfaRequired(false);
        }
        setAuthLoading(false);
        return { ok: true };
      } catch (err) {
        setAuthLoading(false);
        const message = mapSupabaseAuthError(err instanceof Error ? err.message : undefined);
        setAuthError(message);
        return { ok: false, error: message };
      }
    },
    [hydrateAuthenticatedUser, mfaFactors],
  );

  const enrollMfaTotp = useCallback(
    async (friendlyName?: string) => {
      try {
        const { data: existing } = await supabase.auth.mfa.listFactors();
        for (const factor of existing?.totp ?? []) {
          if (factor.status !== 'verified') {
            await supabase.auth.mfa.unenroll({ factorId: factor.id }).catch(() => {});
          }
        }
        const { data, error } = await supabase.auth.mfa.enroll({
          factorType: 'totp',
          friendlyName: friendlyName?.trim() || 'Portal Eagle OS',
        });
        if (error || !data) throw error ?? new Error('Falha ao iniciar cadastro de 2FA.');
        return {
          ok: true,
          factorId: data.id,
          qrCode: data.totp.qr_code,
          secret: data.totp.secret,
          uri: data.totp.uri,
        };
      } catch (err) {
        const message = mapSupabaseAuthError(err instanceof Error ? err.message : undefined);
        pushToast({ tone: 'error', title: 'Erro ao configurar 2FA', description: message });
        return { ok: false, error: message };
      }
    },
    [pushToast],
  );

  const verifyMfaEnrollment = useCallback(
    async (factorId: string, code: string) => {
      try {
        const cleanCode = code.replace(/[\s-]/g, '');
        const { error } = await supabase.auth.mfa.challengeAndVerify({
          factorId,
          code: cleanCode,
        });
        if (error) throw error;
        await refreshMfaStatus();
        pushToast({
          tone: 'success',
          title: '2FA ativado com sucesso',
          description: 'Sua conta agora exige código TOTP ao entrar.',
        });
        return { ok: true };
      } catch (err) {
        const message = mapSupabaseAuthError(err instanceof Error ? err.message : undefined);
        return { ok: false, error: message };
      }
    },
    [refreshMfaStatus, pushToast],
  );

  const unenrollMfaFactor = useCallback(
    async (factorId: string) => {
      try {
        const { error } = await supabase.auth.mfa.unenroll({ factorId });
        if (error) throw error;
        await refreshMfaStatus();
        pushToast({
          tone: 'info',
          title: '2FA desativado',
          description: 'A verificação em duas etapas foi removida da sua conta.',
        });
        return { ok: true };
      } catch (err) {
        const message = mapSupabaseAuthError(err instanceof Error ? err.message : undefined);
        pushToast({ tone: 'error', title: 'Erro ao desativar 2FA', description: message });
        return { ok: false, error: message };
      }
    },
    [refreshMfaStatus, pushToast],
  );

  const logout = useCallback(async () => {
    await supabase.auth.signOut();
    navigateTo('overview');
  }, [navigateTo]);

  const switchBrand = useCallback(
    (brandId: string) => {
      const next = accessibleBrands.find((b) => b.id === brandId);
      if (!next) return;
      setActiveBrandId(brandId);
      onBrandSwitchReset();
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(ACTIVE_BRAND_STORAGE_KEY, brandId);
      }
      pushToast({
        tone: 'info',
        title: `Marca ativa: ${next.name}`,
        description: 'Todos os módulos foram sincronizados com este workspace.',
      });
    },
    [accessibleBrands, onBrandSwitchReset, pushToast],
  );

  const createBrand = useCallback(
    async (input: {
      name: string;
      segment: string;
      cnpj: string;
      planName: string;
      accountLeadName?: string;
    }) => {
      if (!userProfile) return { ok: false, error: 'Sessão não autenticada.' };
      if (!input.name.trim()) {
        return { ok: false, error: 'Informe o nome da marca ou empresa.' };
      }
      try {
        const brand = await createBrandAtomic({
          uid: userProfile.uid,
          creatorName: userProfile.displayName,
          creatorRoleLabel: userProfile.roleLabel || 'Administrador',
          creatorEmail: userProfile.email,
          name: input.name,
          segment: input.segment,
          cnpj: input.cnpj,
          planName: input.planName,
          accountLeadName: input.accountLeadName,
        });
        setAccessibleBrands((prev) => [...prev, brand]);
        setBrandRolesById((prev) => ({ ...prev, [brand.id]: 'admin' }));
        setActiveBrandId(brand.id);
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(ACTIVE_BRAND_STORAGE_KEY, brand.id);
        }
        pushToast({
          tone: 'success',
          title: `Workspace ${brand.name} criado`,
          description: 'Sua operação real já está pronta no banco de dados.',
        });
        return { ok: true, brand };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erro ao criar marca.';
        pushToast({ tone: 'error', title: 'Erro ao criar marca', description: message });
        return { ok: false, error: message };
      }
    },
    [userProfile, pushToast],
  );

  const updateBrand = useCallback(
    async (patch: Partial<Pick<Brand, 'name' | 'segment' | 'cnpj' | 'monogram' | 'planName'>>) => {
      if (!activeBrand.id) return { ok: false, error: 'Nenhuma marca selecionada.' };
      try {
        await updateBrandRecord(activeBrand.id, patch);
        setAccessibleBrands((prev) =>
          prev.map((b) => (b.id === activeBrand.id ? { ...b, ...patch } : b)),
        );
        pushToast({ tone: 'success', title: 'Dados da marca atualizados' });
        return { ok: true };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erro ao atualizar marca.';
        pushToast({ tone: 'error', title: 'Erro ao atualizar marca', description: message });
        return { ok: false, error: message };
      }
    },
    [activeBrand.id, pushToast],
  );

  const updateProfile = useCallback(
    async (patch: Partial<Pick<ClientUser, 'name' | 'phone' | 'roleLabel'>>) => {
      if (!userProfile) return { ok: false, error: 'Sessão não autenticada.' };
      try {
        await updateUserProfileRecord(userProfile.uid, {
          displayName: patch.name,
          roleLabel: patch.roleLabel,
          phone: patch.phone,
        });
        setUserProfile((prev) =>
          prev
            ? {
                ...prev,
                displayName: patch.name ?? prev.displayName,
                roleLabel: patch.roleLabel ?? prev.roleLabel,
                phone: patch.phone ?? prev.phone,
              }
            : prev,
        );
        if (activeBrand.id && (patch.name || patch.roleLabel)) {
          await updateBrandMemberRecord(activeBrand.id, userProfile.uid, {
            name: patch.name,
            roleLabel: patch.roleLabel,
          }).catch(() => {});
        }
        pushToast({ tone: 'success', title: 'Perfil atualizado com sucesso' });
        return { ok: true };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erro ao atualizar perfil.';
        pushToast({ tone: 'error', title: 'Erro ao salvar perfil', description: message });
        return { ok: false, error: message };
      }
    },
    [userProfile, activeBrand.id, pushToast],
  );

  return {
    authReady,
    authLoading,
    authError,
    pendingConfirmationEmail,
    passwordRecoveryRequired,
    mfaRequired,
    mfaEnabled,
    mfaFactors,
    brandsLoaded,
    userProfile,
    isAuthenticated: Boolean(userProfile),
    isSystemAdmin,
    accessibleBrands,
    brandRolesById,
    activeBrand,
    notificationPrefs,
    setNotificationPrefs,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    sendPasswordReset,
    resendConfirmationEmail,
    clearPendingConfirmation,
    updateRecoveryPassword,
    verifyMfaLogin,
    enrollMfaTotp,
    verifyMfaEnrollment,
    unenrollMfaFactor,
    refreshMfaStatus,
    clearAuthError,
    logout,
    switchBrand,
    createBrand,
    updateBrand,
    updateProfile,
  };
}
