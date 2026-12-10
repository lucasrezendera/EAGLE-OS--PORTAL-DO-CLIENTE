import { ArrowLeft, Compass, Home } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button, EagleLogo } from '../../shared/ui';

interface NotFoundPageProps {
  standalone?: boolean;
  onGoHome?: () => void;
}

export function NotFoundPage({ standalone = false, onGoHome }: NotFoundPageProps) {
  const navigate = useNavigate();

  const handleGoHome = () => {
    if (onGoHome) {
      onGoHome();
      return;
    }
    navigate('/');
  };

  return (
    <div
      className={
        standalone
          ? 'min-h-screen bg-canvas text-ink-primary flex flex-col items-center justify-center px-6 py-12'
          : 'min-h-[65vh] flex flex-col items-center justify-center px-4 py-12'
      }
    >
      <div className="w-full max-w-lg rounded-[28px] bg-surface border border-white/[0.06] p-7 sm:p-9 text-center space-y-6">
        <div className="flex justify-center">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/[0.08] text-accent">
            <Compass className="w-6 h-6" />
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-[12px] font-medium uppercase tracking-widest text-accent">
            Erro 404
          </p>
          <h1 className="text-[26px] sm:text-[30px] font-normal text-ink-strong tracking-tight leading-tight">
            Página não encontrada
          </h1>
          <p className="text-[14px] text-ink-secondary leading-relaxed">
            O endereço acessado não existe ou foi movido. Verifique o link ou volte para a página inicial do portal.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
          <Button
            variant="primary"
            onClick={handleGoHome}
            leftIcon={<Home className="w-4 h-4" />}
          >
            Voltar para o início
          </Button>
          <Button
            variant="ghost"
            onClick={() => navigate(-1)}
            leftIcon={<ArrowLeft className="w-4 h-4" />}
          >
            Página anterior
          </Button>
        </div>

        {standalone && (
          <div className="pt-2 flex justify-center opacity-70">
            <EagleLogo size={18} />
          </div>
        )}
      </div>
    </div>
  );
}
