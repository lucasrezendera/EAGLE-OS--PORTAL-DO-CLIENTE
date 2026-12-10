import React, { useEffect, useState } from 'react';
import {
  Bell,
  Building2,
  Check,
  Copy,
  KeyRound,
  Layout,
  Link2,
  Moon,
  Palette,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  Sun,
  Trash2,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import type { UserRole } from '../../shared/types/domain';
import { maskPhoneBR } from '../../shared/masks';
import { validatePhoneBR, validateRequired } from '../../shared/validators';
import { validateInviteInput, validateTotpCode } from '../auth/authValidation';
import {
  Avatar,
  Button,
  Modal,
  RestrictedNotice,
  SegmentedControl,
  Select,
  Surface,
  TextInput,
  ToggleSwitch,
} from '../../shared/ui';
import { getRoleDisplayName, hasPermission } from '../clients/permissions';
import { BrandFormModal } from '../clients/BrandFormModal';
import { LAYOUT_MODE_OPTIONS } from '../../app/navigation/layoutMode';
import { THEME_MODE_OPTIONS } from '../../app/navigation/themeMode';
import { LayoutWireframe } from '../../app/layout/LayoutModeSwitcher';
import {
  useNavigation,
  useNotificationsModule,
  useSession,
  useSettingsModule,
} from '../../app/providers';

export function SettingsPage() {
  const {
    currentUser,
    activeBrand,
    updateProfile,
    updateBrand,
    mfaEnabled,
    mfaFactors,
    enrollMfaTotp,
    verifyMfaEnrollment,
    unenrollMfaFactor,
  } = useSession();
  const { layoutMode, setLayoutMode, themeMode, setThemeMode } = useNavigation();
  const { notificationPrefs, updateNotificationPrefs } = useNotificationsModule();
  const {
    teamMembers,
    pendingInvites,
    inviteTeamMember,
    resendInvite,
    revokeInvite,
    updateTeamMemberRole,
    removeTeamMember,
  } = useSettingsModule();

  const [tab, setTab] = useState<'profile' | 'team' | 'notifications'>('profile');
  const [name, setName] = useState(currentUser.name);
  const [phone, setPhone] = useState(currentUser.phone);
  const [roleLabel, setRoleLabel] = useState(currentUser.roleLabel);
  const [profileError, setProfileError] = useState<string | undefined>();
  const [savingProfile, setSavingProfile] = useState(false);

  const [brandName, setBrandName] = useState(activeBrand.name);
  const [brandSegment, setBrandSegment] = useState(activeBrand.segment);
  const [brandCnpj, setBrandCnpj] = useState(activeBrand.cnpj);
  const [brandPlan, setBrandPlan] = useState(activeBrand.planName);
  const [savingBrand, setSavingBrand] = useState(false);
  const [newBrandOpen, setNewBrandOpen] = useState(false);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [invName, setInvName] = useState('');
  const [invEmail, setInvEmail] = useState('');
  const [invPhone, setInvPhone] = useState('');
  const [invRole, setInvRole] = useState<UserRole>('approver');
  const [invOrganization, setInvOrganization] = useState<'client' | 'agency'>('client');
  const [invRoleLabel, setInvRoleLabel] = useState('');
  const [invError, setInvError] = useState<string | undefined>();
  const [inviting, setInviting] = useState(false);
  const [generatedInviteLink, setGeneratedInviteLink] = useState<string | null>(null);
  const [generatedInviteEmailSent, setGeneratedInviteEmailSent] = useState(false);
  const [recentInviteLinks, setRecentInviteLinks] = useState<Record<string, string>>({});
  const [resendingInviteId, setResendingInviteId] = useState<string | null>(null);
  const [copiedInviteId, setCopiedInviteId] = useState<string | null>(null);

  const [mfaModalOpen, setMfaModalOpen] = useState(false);
  const [mfaLoading, setMfaLoading] = useState(false);
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);
  const [mfaQrCode, setMfaQrCode] = useState<string | null>(null);
  const [mfaSecret, setMfaSecret] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [mfaError, setMfaError] = useState<string | null>(null);
  const [secretCopied, setSecretCopied] = useState(false);

  useEffect(() => {
    setName(currentUser.name);
    setPhone(currentUser.phone);
    setRoleLabel(currentUser.roleLabel);
  }, [currentUser.name, currentUser.phone, currentUser.roleLabel]);

  useEffect(() => {
    setBrandName(activeBrand.name);
    setBrandSegment(activeBrand.segment);
    setBrandCnpj(activeBrand.cnpj);
    setBrandPlan(activeBrand.planName);
  }, [activeBrand.id, activeBrand.name, activeBrand.segment, activeBrand.cnpj, activeBrand.planName]);

  const canManageTeam = hasPermission(currentUser.role, 'manage_team');

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProfile) return;
    const nameCheck = validateRequired(name, 'Nome completo');
    if (!nameCheck.valid) {
      setProfileError(nameCheck.message);
      return;
    }
    if (phone.trim()) {
      const phoneCheck = validatePhoneBR(phone);
      if (!phoneCheck.valid) {
        setProfileError(phoneCheck.message);
        return;
      }
    }
    setProfileError(undefined);
    setSavingProfile(true);
    try {
      await updateProfile({ name: name.trim(), phone: phone.trim(), roleLabel: roleLabel.trim() });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingBrand || !brandName.trim()) return;
    setSavingBrand(true);
    try {
      await updateBrand({
        name: brandName.trim(),
        segment: brandSegment.trim(),
        cnpj: brandCnpj.trim(),
        planName: brandPlan.trim(),
      });
    } finally {
      setSavingBrand(false);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inviting) return;
    const validation = validateInviteInput({
      fullName: invName,
      email: invEmail,
    });
    if (!validation.valid) {
      setInvError(validation.message);
      return;
    }
    setInvError(undefined);
    setInviting(true);
    try {
      const outcome = await inviteTeamMember({
        name: invName.trim(),
        email: invEmail.trim(),
        phone: invPhone.trim(),
        role: invRole,
        roleLabel: invRoleLabel.trim() || getRoleDisplayName(invRole),
        organization: invOrganization,
      });
      if (!outcome.ok) {
        setInvError(outcome.error);
        return;
      }
      setInvName('');
      setInvEmail('');
      setInvPhone('');
      setInvRoleLabel('');
      setInvOrganization('client');
      setInvError(undefined);
      if (outcome.inviteLink) {
        setGeneratedInviteLink(outcome.inviteLink);
        setGeneratedInviteEmailSent(Boolean(outcome.emailSent));
        if (outcome.inviteId) {
          const id = outcome.inviteId;
          const link = outcome.inviteLink;
          setRecentInviteLinks((prev) => ({ ...prev, [id]: link }));
        }
      } else {
        setInviteOpen(false);
      }
    } finally {
      setInviting(false);
    }
  };

  const handleResendInvite = async (inv: (typeof pendingInvites)[number]) => {
    if (resendingInviteId) return;
    setResendingInviteId(inv.id);
    try {
      const res = await resendInvite(inv);
      if (res.ok && res.inviteLink) {
        const link = res.inviteLink;
        setRecentInviteLinks((prev) => ({ ...prev, [inv.id]: link }));
      }
    } finally {
      setResendingInviteId(null);
    }
  };

  const handleOpenMfaSetup = async () => {
    setMfaError(null);
    setMfaCode('');
    setMfaQrCode(null);
    setMfaSecret(null);
    setMfaFactorId(null);
    setMfaModalOpen(true);
    setMfaLoading(true);
    try {
      const res = await enrollMfaTotp('Portal Eagle OS');
      if (!res.ok || !res.factorId) {
        setMfaError(res.error ?? 'Não foi possível iniciar o cadastro de 2FA.');
        return;
      }
      setMfaFactorId(res.factorId);
      setMfaQrCode(res.qrCode ?? null);
      setMfaSecret(res.secret ?? null);
    } finally {
      setMfaLoading(false);
    }
  };

  const handleVerifyMfaSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaFactorId || mfaLoading) return;
    const check = validateTotpCode(mfaCode);
    if (!check.valid) {
      setMfaError(check.message ?? 'Código inválido.');
      return;
    }
    setMfaError(null);
    setMfaLoading(true);
    try {
      const res = await verifyMfaEnrollment(mfaFactorId, mfaCode);
      if (!res.ok) {
        setMfaError(res.error ?? 'Código inválido ou expirado.');
        return;
      }
      setMfaModalOpen(false);
      setMfaCode('');
      setMfaFactorId(null);
      setMfaQrCode(null);
      setMfaSecret(null);
    } finally {
      setMfaLoading(false);
    }
  };

  const handleDisableMfa = async (factorId: string) => {
    setMfaLoading(true);
    try {
      await unenrollMfaFactor(factorId);
    } finally {
      setMfaLoading(false);
    }
  };

  const handleCopyInviteLink = async (link: string, key: string) => {
    try {
      await navigator.clipboard.writeText(link);
      setCopiedInviteId(key);
      window.setTimeout(() => setCopiedInviteId((prev) => (prev === key ? null : prev)), 2200);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[32px] sm:text-[38px] font-light text-ink-strong tracking-tight leading-none">
          Configurações da conta
        </h1>

        <SegmentedControl
          ariaLabel="Seções de configurações"
          value={tab}
          onChange={setTab}
          options={[
            {
              value: 'profile',
              label: 'Perfil e conta',
              icon: <User className="w-3.5 h-3.5" />,
            },
            {
              value: 'team',
              label: 'Equipe',
              count: teamMembers.length,
              icon: <Users className="w-3.5 h-3.5" />,
            },
            {
              value: 'notifications',
              label: 'Notificações',
              icon: <Bell className="w-3.5 h-3.5" />,
            },
          ]}
        />
      </div>

      {tab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Surface padding="lg" className="lg:col-span-7">
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <h2 className="text-[17px] font-semibold text-ink-strong inline-flex items-center gap-2">
                <User className="w-4 h-4 text-accent" />
                <span>Seus dados</span>
              </h2>
              <TextInput
                label="Nome completo"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <TextInput
                  label="Telefone / WhatsApp"
                  value={phone}
                  onChange={(e) => setPhone(maskPhoneBR(e.target.value))}
                  placeholder="(11) 99999-0000"
                  error={profileError}
                />
                <TextInput
                  label="Cargo"
                  value={roleLabel}
                  onChange={(e) => setRoleLabel(e.target.value)}
                  placeholder="Ex.: Diretor(a) de Marketing"
                />
              </div>
              <div className="pt-2">
                <Button type="submit" size="sm" loading={savingProfile}>
                  Salvar alterações
                </Button>
              </div>
            </form>
          </Surface>

          <Surface padding="lg" className="lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[17px] font-semibold text-ink-strong inline-flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-accent" />
                <span>Autenticação em 2 etapas (2FA)</span>
              </h2>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                  mfaEnabled
                    ? 'bg-status-success/15 text-status-success'
                    : 'bg-white/[0.06] text-ink-secondary'
                }`}
              >
                {mfaEnabled ? 'Ativo (TOTP)' : 'Desativado'}
              </span>
            </div>

            <p className="text-[12.5px] text-ink-secondary leading-relaxed">
              Proteja sua conta exigindo um código de 6 dígitos de aplicativo autenticador (Google Authenticator, 1Password, Authy) ao entrar.
            </p>

            {mfaEnabled ? (
              <div className="space-y-2.5">
                {mfaFactors
                  .filter((f) => f.status === 'verified')
                  .map((factor) => (
                    <div
                      key={factor.id}
                      className="rounded-2xl bg-elevated/50 border border-white/[0.08] p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium text-ink-strong truncate">
                          {factor.friendlyName}
                        </p>
                        <p className="text-[11.5px] text-ink-secondary">
                          TOTP verificado
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        loading={mfaLoading}
                        onClick={() => void handleDisableMfa(factor.id)}
                        leftIcon={<ShieldOff className="w-3.5 h-3.5 text-status-danger" />}
                      >
                        Desativar
                      </Button>
                    </div>
                  ))}
              </div>
            ) : (
              <div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleOpenMfaSetup()}
                  leftIcon={<KeyRound className="w-4 h-4" />}
                >
                  Ativar 2FA (QR Code)
                </Button>
              </div>
            )}

            <div className="pt-3 border-t border-white/[0.06] text-[13px] space-y-1">
              <p className="text-ink-secondary">Perfil de acesso atual</p>
              <p className="font-semibold text-accent">{getRoleDisplayName(currentUser.role)}</p>
              {currentUser.email && (
                <p className="text-[12px] text-ink-secondary pt-1">{currentUser.email}</p>
              )}
            </div>
          </Surface>

          {/* Brand Workspace Settings */}
          <Surface padding="lg" className="lg:col-span-12 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[17px] font-semibold text-ink-strong inline-flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-accent" />
                  <span>Dados da marca ativa</span>
                </h2>
                <p className="text-[13px] text-ink-secondary mt-0.5">
                  Atualize informações cadastrais de {activeBrand.name} ou crie um novo workspace.
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setNewBrandOpen(true)}
                leftIcon={<Plus className="w-4 h-4" />}
              >
                Nova marca
              </Button>
            </div>

            <form onSubmit={handleSaveBrand} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <TextInput
                  label="Nome da marca"
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  disabled={!canManageTeam}
                  required
                />
                <TextInput
                  label="Segmento"
                  value={brandSegment}
                  onChange={(e) => setBrandSegment(e.target.value)}
                  disabled={!canManageTeam}
                />
                <TextInput
                  label="CNPJ"
                  value={brandCnpj}
                  onChange={(e) => setBrandCnpj(e.target.value)}
                  disabled={!canManageTeam}
                />
                <TextInput
                  label="Plano / Escopo"
                  value={brandPlan}
                  onChange={(e) => setBrandPlan(e.target.value)}
                  disabled={!canManageTeam}
                />
              </div>
              {canManageTeam && (
                <div>
                  <Button type="submit" size="sm" loading={savingBrand}>
                    Atualizar marca
                  </Button>
                </div>
              )}
            </form>
          </Surface>

          <Surface padding="lg" className="lg:col-span-12 space-y-6">
            <div className="space-y-4">
              <div>
                <h2 className="text-[17px] font-semibold text-ink-strong inline-flex items-center gap-2">
                  <Palette className="w-4 h-4 text-accent" />
                  <span>Tema da interface</span>
                </h2>
                <p className="text-[13px] text-ink-secondary mt-0.5">
                  Alterne entre o modo escuro e o modo claro conforme sua preferência de leitura.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {THEME_MODE_OPTIONS.map((option) => {
                  const active = themeMode === option.id;
                  const isDark = option.id === 'dark';
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setThemeMode(option.id)}
                      className={`p-4 rounded-2xl border text-left flex items-center gap-4 transition-colors cursor-pointer ${
                        active
                          ? 'bg-accent/12 border-accent/45'
                          : 'bg-elevated/45 border-white/[0.06] hover:border-white/[0.14]'
                      }`}
                    >
                      <span
                        className={`w-14 h-11 rounded-xl border p-1.5 flex flex-col justify-between shrink-0 ${
                          isDark
                            ? 'bg-[#0F1115] border-white/15'
                            : 'bg-[#F3F5F8] border-black/10'
                        }`}
                      >
                        <span className="flex items-center justify-between">
                          <span
                            className={`w-5 h-1.5 rounded-full ${
                              isDark ? 'bg-[#9FDCE6]' : 'bg-[#0B7F91]'
                            }`}
                          />
                          {isDark ? (
                            <Moon className="w-3 h-3 text-[#9FDCE6]" />
                          ) : (
                            <Sun className="w-3 h-3 text-[#0B7F91]" />
                          )}
                        </span>
                        <span className="grid grid-cols-2 gap-1">
                          <span
                            className={`h-3.5 rounded ${
                              isDark ? 'bg-[#1C2129]' : 'bg-white border border-black/5'
                            }`}
                          />
                          <span
                            className={`h-3.5 rounded ${
                              isDark ? 'bg-[#F2F4F7]/90' : 'bg-[#11161D]'
                            }`}
                          />
                        </span>
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p
                            className={`text-[14px] font-medium ${
                              active ? 'text-accent' : 'text-ink-strong'
                            }`}
                          >
                            {option.label}
                          </p>
                          {active && <Check className="w-4 h-4 text-accent shrink-0" />}
                        </div>
                        <p className="text-[12px] text-ink-secondary mt-0.5 leading-snug">
                          {option.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-5 border-t border-white/[0.06] space-y-4">
              <div>
                <h2 className="text-[17px] font-semibold text-ink-strong inline-flex items-center gap-2">
                  <Layout className="w-4 h-4 text-accent" />
                  <span>Layout de navegação</span>
                </h2>
                <p className="text-[13px] text-ink-secondary mt-0.5">
                  Personalize como a navegação principal aparece no seu dispositivo.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                {LAYOUT_MODE_OPTIONS.map((option) => {
                  const active = layoutMode === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setLayoutMode(option.id)}
                      className={`p-4 rounded-2xl border text-left flex items-center gap-3.5 transition-colors cursor-pointer ${
                        active
                          ? 'bg-accent/12 border-accent/45'
                          : 'bg-elevated/45 border-white/[0.06] hover:border-white/[0.14]'
                      }`}
                    >
                      <LayoutWireframe mode={option.id} active={active} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p
                            className={`text-[14px] font-medium ${
                              active ? 'text-accent' : 'text-ink-strong'
                            }`}
                          >
                            {option.label}
                          </p>
                          {active && <Check className="w-4 h-4 text-accent shrink-0" />}
                        </div>
                        <p className="text-[12px] text-ink-secondary mt-0.5 leading-snug">
                          {option.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </Surface>
        </div>
      )}

      {tab === 'team' && (
        <Surface padding="lg" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[17px] font-semibold text-ink-strong inline-flex items-center gap-2">
                <Users className="w-4 h-4 text-accent" />
                <span>Equipe vinculada a {activeBrand.name}</span>
              </h2>
              <p className="text-[13px] text-ink-secondary mt-0.5">
                Gere links de convite por e-mail para liberar acesso com o perfil adequado em {activeBrand.name}.
              </p>
            </div>
            {canManageTeam && (
              <Button
                size="sm"
                onClick={() => {
                  setInvError(undefined);
                  setGeneratedInviteLink(null);
                  setInviteOpen(true);
                }}
                leftIcon={<UserPlus className="w-4 h-4" />}
              >
                Convidar membro
              </Button>
            )}
          </div>

          {!canManageTeam && (
            <RestrictedNotice description="Apenas Administradores da conta podem cadastrar pessoas ou alterar permissões de membros." />
          )}

          <div className="divide-y divide-white/[0.06]">
            {teamMembers.map((member) => {
              const isSelf = member.id === currentUser.id;
              return (
                <div
                  key={member.id}
                  className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={member.name} tone="client" size="sm" />
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-ink-strong truncate">
                        {member.name}
                        {isSelf && (
                          <span className="ml-2 text-[11px] font-medium text-accent">(Você)</span>
                        )}
                      </p>
                      <p className="text-[12px] text-ink-secondary truncate">
                        {member.email ? `${member.email} · ` : ''}
                        {member.roleLabel}
                      </p>
                    </div>
                  </div>

                  {canManageTeam && !isSelf ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <Select
                        aria-label={`Alterar perfil de ${member.name}`}
                        value={member.role}
                        onChange={(e) =>
                          void updateTeamMemberRole(member.id, e.target.value as UserRole)
                        }
                        options={[
                          { value: 'admin', label: 'Administrador' },
                          { value: 'approver', label: 'Aprovador' },
                          { value: 'financial', label: 'Financeiro' },
                          { value: 'viewer', label: 'Visualizador' },
                        ]}
                        className="w-40"
                      />
                      <button
                        type="button"
                        onClick={() => void removeTeamMember(member.id)}
                        aria-label={`Remover ${member.name}`}
                        title="Remover membro"
                        className="w-9 h-9 rounded-full hover:bg-status-danger/10 text-ink-secondary hover:text-status-danger inline-flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <span className="text-[12px] font-medium text-accent shrink-0">
                      {getRoleDisplayName(member.role)}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </Surface>
      )}

      {tab === 'notifications' && (
        <Surface padding="lg" className="divide-y divide-white/[0.06]">
          <ToggleSwitch
            checked={notificationPrefs.emailApprovals}
            onChange={(v) => void updateNotificationPrefs({ emailApprovals: v })}
            label="Novas entregas para aprovação"
            description="Receber aviso imediato quando a EAGLE publicar uma versão pronta para revisão."
          />
          <ToggleSwitch
            checked={notificationPrefs.emailDeadlines}
            onChange={(v) => void updateNotificationPrefs({ emailDeadlines: v })}
            label="Alertas de prazo e janela de publicação"
            description="Avisar quando uma publicação estiver a menos de 72h sem aprovação final."
          />
          <ToggleSwitch
            checked={notificationPrefs.emailFinancial}
            onChange={(v) => void updateNotificationPrefs({ emailFinancial: v })}
            label="Faturas e notas fiscais"
            description="Notificar emissão de NFS-e, boletos e confirmação de comprovantes."
          />
          <ToggleSwitch
            checked={notificationPrefs.whatsappUrgent}
            onChange={(v) => void updateNotificationPrefs({ whatsappUrgent: v })}
            label="Avisos prioritários via WhatsApp"
            description="Somente para aprovações com risco imediato de atraso na campanha."
          />
        </Surface>
      )}

      {canManageTeam && pendingInvites.length > 0 && (
        <Surface className="p-5 sm:p-6 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[14px] font-semibold text-ink-strong inline-flex items-center gap-2">
              <Link2 className="w-4 h-4 text-accent" />
              <span>Convites pendentes ({pendingInvites.length})</span>
            </h3>
          </div>
          <div className="divide-y divide-white/[0.06]">
            {pendingInvites.map((inv) => {
              const recentLink = recentInviteLinks[inv.id];
              const isCopied = copiedInviteId === inv.id;
              const isResending = resendingInviteId === inv.id;
              const expiresDate = new Date(inv.expiresAt);
              const isExpired = Number.isFinite(expiresDate.getTime()) && expiresDate.getTime() <= Date.now();
              const formattedExpiry = Number.isFinite(expiresDate.getTime())
                ? expiresDate.toLocaleDateString('pt-BR')
                : '';

              return (
                <div
                  key={inv.id}
                  className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-medium text-ink-strong truncate">
                      {inv.name} · <span className="text-ink-secondary font-normal">{inv.email}</span>
                    </p>
                    <p className="text-[12px] text-ink-secondary flex flex-wrap items-center gap-2">
                      <span>
                        {getRoleDisplayName(inv.role)} · {inv.roleLabel || 'Membro'}
                      </span>
                      {formattedExpiry && (
                        <span
                          className={
                            isExpired ? 'text-status-danger font-medium' : 'text-ink-secondary'
                          }
                        >
                          · {isExpired ? `Expirado em ${formattedExpiry}` : `Expira em ${formattedExpiry}`}
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {recentLink && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => void handleCopyInviteLink(recentLink, inv.id)}
                        leftIcon={isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      >
                        {isCopied ? 'Copiado' : 'Copiar link'}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      loading={isResending}
                      onClick={() => void handleResendInvite(inv)}
                      leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                    >
                      Reenviar
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void revokeInvite(inv.id)}
                      leftIcon={<Trash2 className="w-3.5 h-3.5 text-status-danger" />}
                    >
                      Revogar
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </Surface>
      )}

      <Modal
        open={inviteOpen}
        onClose={() => {
          setInviteOpen(false);
          setGeneratedInviteLink(null);
          setInvError(undefined);
        }}
        title="Convidar membro por link"
        subtitle={`Gere um link de convite para ${activeBrand.name}. A pessoa cria ou usa a própria conta com o e-mail convidado.`}
        size="md"
      >
        {generatedInviteLink ? (
          <div className="space-y-4">
            <div className="rounded-2xl bg-status-success/10 border border-status-success/25 p-4 space-y-2">
              <p className="text-[13px] font-medium text-status-success">
                {generatedInviteEmailSent
                  ? 'Convite gerado e enviado por e-mail'
                  : 'Link de convite gerado com sucesso'}
              </p>
              <p className="text-[12px] text-ink-secondary leading-relaxed">
                {generatedInviteEmailSent
                  ? 'Também disponibilizamos o link direto abaixo caso queira compartilhar manualmente (válido por 14 dias, uso único).'
                  : 'Envie este link para a pessoa convidada (válido por 14 dias, uso único). Ao entrar ou criar conta com o e-mail convidado (inclusive com Google), o vínculo à marca será ativado automaticamente.'}
              </p>
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  readOnly
                  value={generatedInviteLink}
                  className="flex-1 h-9 px-3 rounded-xl bg-canvas/60 border border-white/[0.1] text-[12px] text-ink-primary select-all"
                />
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleCopyInviteLink(generatedInviteLink, 'modal')}
                  leftIcon={
                    copiedInviteId === 'modal' ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )
                  }
                >
                  {copiedInviteId === 'modal' ? 'Copiado' : 'Copiar'}
                </Button>
              </div>
            </div>
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setGeneratedInviteLink(null);
                  setInviteOpen(false);
                }}
              >
                Concluir
              </Button>
            </div>
          </div>
        ) : (
        <form onSubmit={(e) => void handleInvite(e)} className="space-y-4">
          <TextInput
            label="Nome completo"
            placeholder="Ex.: Mariana Ferreira"
            value={invName}
            onChange={(e) => {
              setInvName(e.target.value);
              if (invError) setInvError(undefined);
            }}
            required
          />

          <TextInput
            label="E-mail do convidado"
            type="email"
            placeholder="mariana@empresa.com.br"
            value={invEmail}
            onChange={(e) => {
              setInvEmail(e.target.value);
              if (invError) setInvError(undefined);
            }}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Perfil de permissão"
              value={invRole}
              onChange={(e) => setInvRole(e.target.value as UserRole)}
              options={[
                { value: 'admin', label: 'Administrador da conta' },
                { value: 'approver', label: 'Aprovador de materiais' },
                { value: 'financial', label: 'Gestor financeiro' },
                { value: 'viewer', label: 'Visualizador' },
              ]}
            />
            <Select
              label="Vínculo"
              value={invOrganization}
              onChange={(e) => setInvOrganization(e.target.value as 'client' | 'agency')}
              options={[
                { value: 'client', label: 'Equipe do cliente' },
                { value: 'agency', label: 'Equipe EAGLE' },
              ]}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <TextInput
              label="Cargo"
              value={invRoleLabel}
              onChange={(e) => setInvRoleLabel(e.target.value)}
              placeholder="Ex.: Coordenação de Marketing"
            />
            <TextInput
              label="Telefone (opcional)"
              value={invPhone}
              onChange={(e) => setInvPhone(maskPhoneBR(e.target.value))}
              placeholder="(11) 99999-9999"
            />
          </div>

          {invError && (
            <div
              role="alert"
              className="rounded-2xl bg-status-danger/10 border border-status-danger/25 px-3.5 py-2.5 text-[12.5px] text-status-danger leading-relaxed"
            >
              {invError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setInviteOpen(false);
                setInvError(undefined);
              }}
            >
              Cancelar
            </Button>
            <Button type="submit" size="sm" loading={inviting}>
              Gerar link de convite
            </Button>
          </div>
        </form>
        )}
      </Modal>

      <BrandFormModal open={newBrandOpen} onClose={() => setNewBrandOpen(false)} />

      <Modal
        open={mfaModalOpen}
        onClose={() => {
          setMfaModalOpen(false);
          setMfaError(null);
          setMfaCode('');
        }}
        title="Ativar autenticação em 2 etapas (2FA)"
        subtitle="Escaneie o QR Code no aplicativo autenticador e informe o código de 6 dígitos para confirmar."
        size="md"
      >
        <form onSubmit={(e) => void handleVerifyMfaSetup(e)} className="space-y-4">
          {mfaLoading && !mfaQrCode ? (
            <div className="py-8 text-center text-[13px] text-ink-secondary">
              Gerando chave TOTP...
            </div>
          ) : (
            <>
              {mfaQrCode && (
                <div className="flex flex-col items-center gap-3 p-4 rounded-2xl bg-white text-black">
                  <img
                    src={mfaQrCode}
                    alt="QR Code para autenticação em duas etapas"
                    className="w-44 h-44 object-contain"
                  />
                </div>
              )}

              {mfaSecret && (
                <div className="rounded-2xl bg-surface border border-white/[0.08] p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] text-ink-secondary">Chave manual (se não puder escanear)</p>
                    <p className="text-[12.5px] font-mono text-ink-strong truncate select-all">
                      {mfaSecret}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      void navigator.clipboard.writeText(mfaSecret).then(() => {
                        setSecretCopied(true);
                        window.setTimeout(() => setSecretCopied(false), 2000);
                      });
                    }}
                    leftIcon={secretCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  >
                    {secretCopied ? 'Copiado' : 'Copiar'}
                  </Button>
                </div>
              )}

              {mfaQrCode && (
                <TextInput
                  label="Código de 6 dígitos"
                  inputMode="numeric"
                  maxLength={7}
                  placeholder="000000"
                  value={mfaCode}
                  onChange={(e) => {
                    setMfaCode(e.target.value);
                    if (mfaError) setMfaError(null);
                  }}
                  required
                />
              )}
            </>
          )}

          {mfaError && (
            <div
              role="alert"
              className="rounded-2xl bg-status-danger/10 border border-status-danger/25 px-3.5 py-2.5 text-[12.5px] text-status-danger leading-relaxed"
            >
              {mfaError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setMfaModalOpen(false);
                setMfaError(null);
              }}
            >
              Cancelar
            </Button>
            {mfaQrCode && (
              <Button type="submit" size="sm" loading={mfaLoading}>
                Verificar e ativar
              </Button>
            )}
          </div>
        </form>
      </Modal>
    </div>
  );
}
