import React, { useState } from 'react';
import { ArrowRight, Building2, LogOut } from 'lucide-react';
import { Button, EagleMark, TextInput } from '../../shared/ui';
import { useSession } from '../../app/providers';
import { ThemeToggle } from '../../app/layout/ThemeToggle';

export function BrandOnboardingScreen() {
  const { currentUser, createBrand, logout } = useSession();

  const [name, setName] = useState('');
  const [segment, setSegment] = useState('');
  const [cnpj, setCnpj] = useState('');
  const [planName, setPlanName] = useState('EAGLE OS Full Operation');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Informe o nome da sua empresa ou marca.');
      return;
    }
    setSubmitting(true);
    setError(undefined);
    const res = await createBrand({
      name,
      segment: segment || 'Marca & Performance',
      cnpj,
      planName,
      accountLeadName: currentUser.name,
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error);
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-ink-primary flex flex-col">
      <header className="w-full max-w-5xl mx-auto px-6 py-5 flex items-center justify-between">
        <div className="inline-flex items-center gap-2">
          <EagleMark size={22} />
          <span className="text-[17px] font-semibold tracking-tight text-ink-strong lowercase">
            eagle
          </span>
        </div>
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void logout()}
            leftIcon={<LogOut className="w-4 h-4" />}
          >
            Sair
          </Button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-lg rounded-[28px] bg-surface border border-white/[0.06] p-7 sm:p-9 space-y-6">
          <div className="space-y-2">
            <p className="text-[12px] font-medium text-accent">
              Bem-vindo(a), {currentUser.name || currentUser.email}
            </p>
            <h1 className="text-[28px] sm:text-[32px] font-normal text-ink-strong tracking-tight leading-tight">
              Crie sua primeira marca
            </h1>
            <p className="text-[14px] text-ink-secondary leading-relaxed">
              Configure o workspace inicial da sua operação. Todos os projetos, aprovações, calendário, conversas e financeiro serão salvos em tempo real na nuvem.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <TextInput
              label="Nome da marca ou empresa"
              placeholder="Ex.: Grupo Vértice"
              value={name}
              onChange={(e) => setName(e.target.value)}
              leftSlot={<Building2 className="w-4 h-4" />}
              required
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <TextInput
                label="Segmento"
                placeholder="Ex.: Tecnologia, Saúde, Varejo"
                value={segment}
                onChange={(e) => setSegment(e.target.value)}
              />
              <TextInput
                label="CNPJ (opcional)"
                placeholder="00.000.000/0001-00"
                value={cnpj}
                onChange={(e) => setCnpj(e.target.value)}
              />
            </div>

            <TextInput
              label="Plano / formato da operação"
              placeholder="EAGLE OS Full Operation"
              value={planName}
              onChange={(e) => setPlanName(e.target.value)}
            />

            {error && (
              <p role="alert" className="text-[12.5px] text-status-danger">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-12 rounded-full bg-contrast text-ink-on-accent hover:opacity-90 disabled:opacity-60 font-medium text-[14px] inline-flex items-center justify-center gap-2 transition-opacity cursor-pointer mt-2"
            >
              <span>{submitting ? 'Preparando workspace...' : 'Criar workspace e entrar'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
