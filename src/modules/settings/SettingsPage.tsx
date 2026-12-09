import React, { useEffect, useState } from 'react';
import {
  Bell,
  Building2,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Layout,
  Moon,
  Palette,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sun,
  Trash2,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import type { UserRole } from '../../shared/types/domain';
import { maskPhoneBR } from '../../shared/masks';
import { validatePhoneBR, validateRequired } from '../../shared/validators';
import {
  evaluatePasswordStrength,
  generateSecurePassword,
  validateMemberCreationInput,
} from '../auth/authValidation';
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
  const { currentUser, activeBrand, updateProfile, toggleTwoFactor, updateBrand } = useSession();
  const { layoutMode, setLayoutMode, themeMode, setThemeMode } = useNavigation();
  const { notificationPrefs, updateNotificationPrefs } = useNotificationsModule();
  const { teamMembers, inviteTeamMember, updateTeamMemberRole, removeTeamMember } =
    useSettingsModule();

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
  const [invPassword, setInvPassword] = useState('');
  const [showInvPassword, setShowInvPassword] = useState(false);
  const [invPhone, setInvPhone] = useState('');
  const [invRole, setInvRole] = useState<UserRole>('approver');
  const [invOrganization, setInvOrganization] = useState<'client' | 'agency'>('client');
  const [invRoleLabel, setInvRoleLabel] = useState('');
  const [invError, setInvError] = useState<string | undefined>();
  const [inviting, setInviting] = useState(false);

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
    const validation = validateMemberCreationInput({
      fullName: invName,
      email: invEmail,
      password: invPassword,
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
        password: invPassword,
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
      setInvPassword('');
      setShowInvPassword(false);
      setInvPhone('');
      setInvRoleLabel('');
      setInvOrganization('client');
      setInvError(undefined);
      setInviteOpen(false);
    } finally {
      setInviting(false);
    }
  };

  const memberPasswordStrength = evaluatePasswordStrength(invPassword);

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
            <h2 className="text-[17px] font-semibold text-ink-strong inline-flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-accent" />
              <span>Segurança da sessão</span>
            </h2>
            <ToggleSwitch
              checked={currentUser.twoFactorEnabled}
              onChange={(v) => void toggleTwoFactor(v)}
              label="Autenticação reforçada (2FA)"
              description="Sinaliza exigência de verificação em duas etapas na sua conta Google vinculada."
            />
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
                Cadastre pessoas e membros com nome completo, e-mail e senha para acesso direto a {activeBrand.name}.
              </p>
            </div>
            {canManageTeam && (
              <Button
                size="sm"
                onClick={() => {
                  setInvError(undefined);
                  setInviteOpen(true);
                }}
                leftIcon={<UserPlus className="w-4 h-4" />}
              >
                Cadastrar membro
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

      <Modal
        open={inviteOpen}
        onClose={() => {
          setInviteOpen(false);
          setInvPassword('');
          setInvError(undefined);
        }}
        title="Cadastrar pessoa ou membro"
        subtitle={`Crie o acesso com nome completo, e-mail e senha para ${activeBrand.name}.`}
        size="md"
      >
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
            label="E-mail de acesso"
            type="email"
            placeholder="mariana@empresa.com.br"
            value={invEmail}
            onChange={(e) => {
              setInvEmail(e.target.value);
              if (invError) setInvError(undefined);
            }}
            required
          />

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="member-initial-password"
                className="text-[13px] font-medium text-ink-primary"
              >
                Senha de acesso <span className="text-accent">*</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  setInvPassword(generateSecurePassword(12));
                  setShowInvPassword(true);
                  if (invError) setInvError(undefined);
                }}
                className="inline-flex items-center gap-1 text-[12px] font-medium text-accent hover:underline cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Gerar senha forte</span>
              </button>
            </div>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-ink-secondary absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="member-initial-password"
                type={showInvPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={invPassword}
                onChange={(e) => {
                  setInvPassword(e.target.value);
                  if (invError) setInvError(undefined);
                }}
                placeholder="Mínimo 6 caracteres"
                className="w-full h-10 pl-10 pr-11 rounded-full bg-elevated border border-white/[0.08] hover:border-white/[0.16] focus:border-accent focus:outline-none text-[13px] text-ink-strong placeholder:text-ink-secondary/65 transition-colors"
                required
              />
              <button
                type="button"
                aria-label={showInvPassword ? 'Ocultar senha' : 'Mostrar senha'}
                onClick={() => setShowInvPassword((prev) => !prev)}
                className="w-8 h-8 rounded-full text-ink-secondary hover:text-ink-strong inline-flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                {showInvPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {invPassword.length > 0 ? (
              <div className="flex items-center gap-2 pt-0.5">
                <div className="flex-1 grid grid-cols-3 gap-1">
                  <span
                    className={`h-1 rounded-full ${
                      memberPasswordStrength.level === 'weak'
                        ? 'bg-status-danger'
                        : memberPasswordStrength.level === 'medium'
                          ? 'bg-status-warning'
                          : 'bg-status-success'
                    }`}
                  />
                  <span
                    className={`h-1 rounded-full ${
                      memberPasswordStrength.level === 'medium'
                        ? 'bg-status-warning'
                        : memberPasswordStrength.level === 'strong'
                          ? 'bg-status-success'
                          : 'bg-white/[0.08]'
                    }`}
                  />
                  <span
                    className={`h-1 rounded-full ${
                      memberPasswordStrength.level === 'strong'
                        ? 'bg-status-success'
                        : 'bg-white/[0.08]'
                    }`}
                  />
                </div>
                <span className="text-[11px] font-medium text-ink-secondary">
                  Força: {memberPasswordStrength.label}
                </span>
              </div>
            ) : (
              <p className="text-[11.5px] text-ink-secondary">
                A pessoa poderá entrar imediatamente no portal usando este e-mail e senha.
              </p>
            )}
          </div>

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
                setInvPassword('');
                setInvError(undefined);
              }}
            >
              Cancelar
            </Button>
            <Button type="submit" size="sm" loading={inviting}>
              Cadastrar e liberar acesso
            </Button>
          </div>
        </form>
      </Modal>

      <BrandFormModal open={newBrandOpen} onClose={() => setNewBrandOpen(false)} />
    </div>
  );
}
