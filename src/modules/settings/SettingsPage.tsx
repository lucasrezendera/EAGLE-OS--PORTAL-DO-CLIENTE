import React, { useState } from 'react';
import { ShieldCheck, UserPlus, Bell, Sliders } from 'lucide-react';
import { usePortal } from '../../context/PortalContext';
import { UserRole } from '../../types/portal';
import { Avatar, Surface } from '../../components/ui/DataDisplay';
import { Button } from '../../components/ui/Button';
import {
  SegmentedControl,
  Select,
  TextInput,
  ToggleSwitch,
} from '../../components/ui/Input';
import { Modal } from '../../components/ui/Overlay';
import { getInitials } from '../../utils/formatters';
import {
  getRoleCapabilitiesSummary,
  getRoleDisplayName,
  hasPermission,
} from '../../utils/permissions';
import { maskPhoneBR } from '../../utils/masks';
import { validateEmail, validatePhoneBR, validateRequired } from '../../utils/validators';

export function SettingsPage() {
  const {
    activeBrand,
    currentUser,
    users,
    switchDemoRole,
    inviteUser,
    toggleTwoFactor,
    notificationPrefs,
    updateNotificationPrefs,
    simulatedViewState,
    setSimulatedViewState,
    navigateTo,
  } = usePortal();

  const [inviteOpen, setInviteOpen] = useState(false);
  const [invName, setInvName] = useState('');
  const [invEmail, setInvEmail] = useState('');
  const [invPhone, setInvPhone] = useState('');
  const [invRole, setInvRole] = useState<UserRole>('approver');
  const [invErrors, setInvErrors] = useState<{ name?: string; email?: string; phone?: string }>({});

  const canManageTeam = hasPermission(currentUser.role, 'manage_team');

  const handleInviteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nCheck = validateRequired(invName, 'o nome completo');
    const eCheck = validateEmail(invEmail);
    const pCheck = validatePhoneBR(invPhone);
    if (!nCheck.valid || !eCheck.valid || !pCheck.valid) {
      setInvErrors({
        name: nCheck.message,
        email: eCheck.message,
        phone: pCheck.message,
      });
      return;
    }
    const res = inviteUser({ name: invName, email: invEmail, phone: invPhone, role: invRole });
    if (res.ok) {
      setInvName('');
      setInvEmail('');
      setInvPhone('');
      setInvErrors({});
      setInviteOpen(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-[26px] font-semibold text-[#F2F4F7]">Conta, equipe e permissões</h1>
        <p className="text-[14px] text-[#A3AEBA] mt-1">
          Acesso isolado por empresa ({activeBrand.name} · CNPJ {activeBrand.cnpj}), segurança em 2 etapas e avisos.
        </p>
      </div>

      {/* Role & States Simulator for Prototype Evaluation */}
      <Surface className="p-6 space-y-4">
        <div className="flex items-center gap-2 text-[#9FDCE6]">
          <Sliders className="w-4 h-4" />
          <h2 className="text-[16px] font-semibold text-[#F2F4F7]">
            Simulador de permissões e estados do protótipo
          </h2>
        </div>
        <p className="text-[13px] text-[#A3AEBA]">
          Alterne seu perfil para comprovar que as regras de acesso protegem tanto a visualização
          quanto as ações (aprovar entregas, acessar financeiro, convidar pessoas).
        </p>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-1">
          <div className="space-y-1.5">
            <p className="text-[12px] text-[#A3AEBA]">Perfil de acesso simulado</p>
            <SegmentedControl<UserRole>
              ariaLabel="Simular perfil de permissão"
              value={currentUser.role}
              onChange={switchDemoRole}
              options={[
                { value: 'admin', label: 'Administrador' },
                { value: 'approver', label: 'Aprovador' },
                { value: 'financial', label: 'Financeiro' },
                { value: 'viewer', label: 'Visualizador' },
              ]}
            />
          </div>

          <div className="space-y-1.5">
            <p className="text-[12px] text-[#A3AEBA]">Simular estado na Visão Geral</p>
            <div className="flex items-center gap-2">
              <SegmentedControl<'normal' | 'loading' | 'error'>
                ariaLabel="Simular estado de carregamento ou falha"
                value={simulatedViewState}
                onChange={(val) => {
                  setSimulatedViewState(val);
                  if (val !== 'normal') navigateTo('overview');
                }}
                options={[
                  { value: 'normal', label: 'Normal' },
                  { value: 'loading', label: 'Carregando' },
                  { value: 'error', label: 'Falha' },
                ]}
              />
            </div>
          </div>
        </div>

        <p className="text-[12px] text-[#E6E9ED] pt-1">
          Permissões ativas agora ({getRoleDisplayName(currentUser.role)}):{' '}
          <span className="text-[#9FDCE6]">
            {getRoleCapabilitiesSummary(currentUser.role).join(' · ')}
          </span>
        </p>
      </Surface>

      {/* Account & Security */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Surface className="lg:col-span-6 p-6 space-y-5">
          <div className="flex items-center gap-2 text-[#9FDCE6]">
            <ShieldCheck className="w-4 h-4" />
            <h2 className="text-[17px] font-semibold text-[#F2F4F7]">Sua conta e segurança</h2>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <TextInput label="Nome" value={currentUser.name} readOnly />
            <TextInput label="E-mail corporativo" value={currentUser.email} readOnly />
            <TextInput label="Telefone" value={currentUser.phone} readOnly />
            <TextInput label="Empresa ativa (CNPJ)" value={activeBrand.cnpj} readOnly />
          </div>

          <div className="pt-3 border-t border-white/[0.06]">
            <ToggleSwitch
              checked={currentUser.twoFactorEnabled}
              onChange={toggleTwoFactor}
              label="Verificação adicional de identidade (2FA)"
              description="Exige código de 6 dígitos no login para proteger materiais confidenciais e faturas."
            />
          </div>
        </Surface>

        {/* Notification Preferences */}
        <Surface className="lg:col-span-6 p-6 space-y-4">
          <div className="flex items-center gap-2 text-[#9FDCE6]">
            <Bell className="w-4 h-4" />
            <h2 className="text-[17px] font-semibold text-[#F2F4F7]">Preferências de notificação</h2>
          </div>

          <div className="divide-y divide-white/[0.06]">
            <ToggleSwitch
              checked={notificationPrefs.emailApprovals}
              onChange={(v) => updateNotificationPrefs({ emailApprovals: v })}
              label="Novas entregas e versões para aprovação (E-mail)"
              description="Avisa imediatamente quando um criativo aguarda sua decisão."
            />
            <ToggleSwitch
              checked={notificationPrefs.emailDeadlines}
              onChange={(v) => updateNotificationPrefs({ emailDeadlines: v })}
              label="Alterações de prazo e risco de publicação (E-mail)"
              description="Sinaliza entregas próximas da janela do calendário."
            />
            <ToggleSwitch
              checked={notificationPrefs.emailReports}
              onChange={(v) => updateNotificationPrefs({ emailReports: v })}
              label="Relatórios mensais fechados (E-mail)"
            />
            <ToggleSwitch
              checked={notificationPrefs.emailFinancial}
              onChange={(v) => updateNotificationPrefs({ emailFinancial: v })}
              label="Faturas, vencimentos e notas fiscais (E-mail)"
            />
            <ToggleSwitch
              checked={notificationPrefs.whatsappUrgent}
              onChange={(v) => updateNotificationPrefs({ whatsappUrgent: v })}
              label="Alertas prioritários via WhatsApp"
              description="Somente itens que exigem ação urgente no mesmo dia."
            />
            <ToggleSwitch
              checked={notificationPrefs.groupSimilarUpdates}
              onChange={(v) => updateNotificationPrefs({ groupSimilarUpdates: v })}
              label="Agrupar atualizações relacionadas"
              description="Evita excesso de mensagens quando várias peças são atualizadas juntas."
            />
          </div>
        </Surface>
      </div>

      {/* Authorized People Management */}
      <Surface className="p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-semibold text-[#F2F4F7]">
              Pessoas autorizadas em {activeBrand.name}
            </h2>
            <p className="text-[13px] text-[#A3AEBA]">
              Acesso individual com permissões específicas por função
            </p>
          </div>
          <Button
            variant="primary"
            size="sm"
            disabled={!canManageTeam}
            leftIcon={<UserPlus className="w-4 h-4" />}
            onClick={() => setInviteOpen(true)}
          >
            Convidar pessoa
          </Button>
        </div>

        <div className="divide-y divide-white/[0.06]">
          {users.map((u) => (
            <div
              key={u.id}
              className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Avatar initials={getInitials(u.name)} size="md" />
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-[#F2F4F7] truncate">
                    {u.name}{' '}
                    {u.id === currentUser.id && (
                      <span className="text-[12px] font-normal text-[#9FDCE6]">(você)</span>
                    )}
                  </p>
                  <p className="text-[12px] text-[#A3AEBA] truncate">
                    {u.email} · {u.phone}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-4 text-[13px] shrink-0">
                <span className="text-[#E6E9ED]">{getRoleDisplayName(u.role)}</span>
                <span className={u.status === 'active' ? 'text-emerald-300' : 'text-amber-300'}>
                  {u.status === 'active' ? 'Ativo' : 'Convite pendente'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </Surface>

      {/* Invite User Modal */}
      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title={`Convidar acesso para ${activeBrand.name}`}
        subtitle="A pessoa receberá um convite individual para criar sua própria senha e ativar 2FA."
        footer={
          <>
            <Button variant="ghost" onClick={() => setInviteOpen(false)}>
              Cancelar
            </Button>
            <Button variant="primary" onClick={handleInviteSubmit}>
              Enviar convite
            </Button>
          </>
        }
      >
        <form onSubmit={handleInviteSubmit} noValidate className="space-y-4">
          <TextInput
            label="Nome completo"
            required
            value={invName}
            onValueChange={setInvName}
            error={invErrors.name}
            placeholder="Ex.: Beatriz Almeida"
          />
          <TextInput
            label="E-mail corporativo"
            type="email"
            required
            value={invEmail}
            onValueChange={setInvEmail}
            error={invErrors.email}
            placeholder="beatriz@empresa.com.br"
          />
          <TextInput
            label="Celular (WhatsApp)"
            required
            value={invPhone}
            maskFn={maskPhoneBR}
            onValueChange={setInvPhone}
            error={invErrors.phone}
            placeholder="(11) 99999-9999"
          />
          <Select
            label="Nível de permissão"
            value={invRole}
            onChange={(e) => setInvRole(e.target.value as UserRole)}
            options={[
              { value: 'approver', label: 'Aprovador — acompanha projetos e aprova materiais' },
              { value: 'financial', label: 'Financeiro — consulta faturas, recibos e NFS-e' },
              { value: 'viewer', label: 'Visualizador — consulta relatórios e comenta' },
              { value: 'admin', label: 'Administrador — acesso total e gestão da equipe' },
            ]}
          />
        </form>
      </Modal>
    </div>
  );
}
